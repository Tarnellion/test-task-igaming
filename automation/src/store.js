'use strict';

// Стор пересоздаётся при каждом запуске (start.js); изоляция тестов — через
// уникальные email/idempotencyKey на каждый запуск, а не сброс стора.

const { TENANT_SECRETS } = require('./tenants');

const MAX_AMOUNT_MINOR = 100_000_000; // 1 000 000.00 в минорных единицах — TEST-PLAN §1.3

function createStore() {
  return {
    tenants: new Map(Object.entries(TENANT_SECRETS).map(([id, secret]) => [id, { id, secret }])),
    users: new Map(), // `${tenantId}:${email}` -> user
    wallets: new Map(), // userId -> { balanceMinor, currency, tenantId }
    idempotency: new Map(), // `${tenantId}:${idempotencyKey}` -> Promise с результатом
    walletLocks: new Map(), // `${tenantId}:${userId}` -> цепочка промисов
  };
}

// Гонку из BUG-001 закрывает не эта функция, а синхронная резервация ключа
// в withIdempotency (app.js). withLock — соседняя защита: сериализует запросы
// с разными ключами на один кошелёк (например, две параллельные ставки).
function withLock(map, key, fn) {
  const previous = map.get(key) || Promise.resolve();
  const next = previous.then(fn, fn);
  map.set(key, next.catch(() => {})); // чтобы отказ одного не блокировал следующих
  return next;
}

function findWalletByUserId(store, tenantId, userId) {
  const wallet = store.wallets.get(userId);
  if (!wallet || wallet.tenantId !== tenantId) return undefined;
  return wallet;
}

module.exports = {
  createStore,
  withLock,
  findWalletByUserId,
  MAX_AMOUNT_MINOR,
};
