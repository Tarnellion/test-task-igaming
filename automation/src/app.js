'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { withLock, findWalletByUserId } = require('./store');
const { verify: verifySignature } = require('./signature');
const { toMinorUnits, isWithinRange, toMajor } = require('./money');

const JWT_SECRET = 'mock-jwt-secret'; // только для мока, в проде секрет так не хранят
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Выполняет apply() максимум раз на ключ; ключ резервируется синхронно,
// до первого await — в этом и есть фикс гонки из BUG-001.
async function withIdempotency(store, tenantId, idempotencyKey, apply) {
  const key = `${tenantId}:${idempotencyKey}`;
  const existing = store.idempotency.get(key);
  if (existing) {
    const priorBody = await existing;
    return { status: 200, body: { ...priorBody, applied: false, duplicate: true } };
  }

  let resolveFn;
  let rejectFn;
  const promise = new Promise((res, rej) => {
    resolveFn = res;
    rejectFn = rej;
  });
  store.idempotency.set(key, promise); // резервируем синхронно — выше не должно быть await

  try {
    const result = await apply();
    if (result.status !== 200) {
      // деловой отказ (например insufficient_funds) не должен блокировать повтор с тем же ключом
      store.idempotency.delete(key);
    }
    resolveFn(result.body);
    return result;
  } catch (err) {
    store.idempotency.delete(key);
    rejectFn(err);
    throw err;
  }
}

function validateAmount(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return { error: { status: 400, body: { error: 'invalid_amount', field: 'amount' } } };
  }
  const minor = toMinorUnits(amount);
  if (minor === null) {
    return { error: { status: 422, body: { error: 'invalid_precision', field: 'amount' } } };
  }
  if (!isWithinRange(minor)) {
    return { error: { status: 422, body: { error: 'amount_out_of_range', field: 'amount' } } };
  }
  return { minor };
}

const moneyResponse = (wallet, applied) => ({
  balance: toMajor(wallet.balanceMinor),
  applied,
  duplicate: false,
});

// Неизвестный tenantId не может дать валидную подпись (нет секрета, которым
// её проверить) — поэтому это тоже 401, а не отдельная ветка на 404.
function verifyCallbackSignature(store, req) {
  const signature = req.get('X-Signature');
  const tenantId = req.body && req.body.tenantId;
  const tenant = tenantId && store.tenants.get(tenantId);
  if (!tenant) return false;
  return verifySignature(req.rawBody || '', tenant.secret, signature);
}

function createApp(store) {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

  // ---- identity ----

  app.post('/api/v1/auth/register', (req, res) => {
    const { email, password, tenantId } = req.body || {};
    const tenant = tenantId && store.tenants.get(tenantId);
    if (!tenant) return res.status(400).json({ error: 'unknown_tenant', field: 'tenantId' });
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'invalid_email', field: 'email' });
    }
    if (typeof password !== 'string' || password.length < 1) {
      return res.status(400).json({ error: 'invalid_password', field: 'password' });
    }
    const userKey = `${tenantId}:${email}`;
    if (store.users.has(userKey)) {
      return res.status(409).json({ error: 'email_already_registered' });
    }
    const userId = crypto.randomUUID();
    store.users.set(userKey, { userId, tenantId, email, password });
    store.wallets.set(userId, { tenantId, balanceMinor: 0, currency: 'EUR' });
    const token = jwt.sign({ userId, tenantId }, JWT_SECRET, { expiresIn: '1h' });
    return res.status(201).json({ userId, token });
  });

  app.post('/api/v1/auth/login', (req, res) => {
    const tenantId = req.get('X-Tenant-ID');
    const tenant = tenantId && store.tenants.get(tenantId);
    if (!tenant) return res.status(400).json({ error: 'unknown_tenant' });
    const { email, password } = req.body || {};
    const user = store.users.get(`${tenantId}:${email}`);
    // Один и тот же ответ на неверный пароль и на несуществующий email —
    // иначе по коду можно перебором узнать, какие аккаунты есть (TC-06).
    if (!user || user.password !== password) {
      return res.status(401).json({ error: 'invalid_credentials' });
    }
    const token = jwt.sign({ userId: user.userId, tenantId }, JWT_SECRET, { expiresIn: '1h' });
    return res.status(200).json({ token });
  });

  app.get('/api/v1/wallet/balance', (req, res) => {
    const authHeader = req.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    let claims;
    try {
      claims = token && jwt.verify(token, JWT_SECRET);
    } catch {
      claims = null;
    }
    if (!claims) return res.status(401).json({ error: 'unauthorized' });

    const headerTenant = req.get('X-Tenant-ID');
    // Кросс-тенантный доступ — всегда 404, не 403: не подтверждаем и не
    // опровергаем существование чужого ресурса (TEST-PLAN §1.1).
    if (headerTenant !== claims.tenantId) {
      return res.status(404).json({ error: 'not_found' });
    }
    const wallet = findWalletByUserId(store, claims.tenantId, claims.userId);
    if (!wallet) return res.status(404).json({ error: 'not_found' });
    return res.status(200).json({ balance: toMajor(wallet.balanceMinor), currency: wallet.currency });
  });

  // ---- psp deposit callback ----

  app.post('/api/v1/psp/callback', async (req, res, next) => {
    try {
      if (!verifyCallbackSignature(store, req)) {
        return res.status(401).json({ error: 'invalid_signature' });
      }
      const { tenantId, userId, amount, currency, status, idempotencyKey } = req.body || {};
      if (!idempotencyKey) {
        return res.status(400).json({ error: 'missing_idempotency_key', field: 'idempotencyKey' });
      }
      const wallet = findWalletByUserId(store, tenantId, userId);
      if (!wallet) return res.status(404).json({ error: 'not_found' });

      const { minor, error } = validateAmount(amount);
      if (error) return res.status(error.status).json(error.body);
      if (currency !== wallet.currency) {
        return res.status(422).json({ error: 'currency_mismatch', field: 'currency' });
      }
      if (status !== 'SUCCESS') {
        return res.status(200).json(moneyResponse(wallet, false));
      }

      const result = await withIdempotency(store, tenantId, idempotencyKey, async () => {
        await withLock(store.walletLocks, `${tenantId}:${userId}`, async () => {
          wallet.balanceMinor += minor;
        });
        return { status: 200, body: moneyResponse(wallet, true) };
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  // ---- gsp bet/win callback ----

  app.post('/api/v1/gsp/callback', async (req, res, next) => {
    try {
      if (!verifyCallbackSignature(store, req)) {
        return res.status(401).json({ error: 'invalid_signature' });
      }
      // roundId есть в контракте и в подписи, но состояние раунда мок не
      // отслеживает (win без ставки и т.п.) — вне объёма этого пакета.
      const { tenantId, userId, type, amount, currency, idempotencyKey } = req.body || {};
      if (!idempotencyKey) {
        return res.status(400).json({ error: 'missing_idempotency_key', field: 'idempotencyKey' });
      }
      if (type !== 'bet' && type !== 'win') {
        return res.status(400).json({ error: 'invalid_type', field: 'type' });
      }
      const wallet = findWalletByUserId(store, tenantId, userId);
      if (!wallet) return res.status(404).json({ error: 'not_found' });

      const { minor, error } = validateAmount(amount);
      if (error) return res.status(error.status).json(error.body);
      if (currency !== wallet.currency) {
        return res.status(422).json({ error: 'currency_mismatch', field: 'currency' });
      }

      const result = await withIdempotency(store, tenantId, idempotencyKey, async () => {
        return withLock(store.walletLocks, `${tenantId}:${userId}`, async () => {
          if (type === 'bet') {
            if (wallet.balanceMinor < minor) {
              return { status: 422, body: { error: 'insufficient_funds' } };
            }
            wallet.balanceMinor -= minor;
          } else {
            wallet.balanceMinor += minor;
          }
          return { status: 200, body: moneyResponse(wallet, true) };
        });
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  return app;
}

module.exports = { createApp };
