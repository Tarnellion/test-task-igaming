import { test, expect } from '@playwright/test';
import { WalletApiClient } from './fixtures/apiClient';
import { TENANT_A } from './fixtures/tenants';
import { countOutcomes, uniqueKey } from './fixtures/testData';

// Критичный путь по R1 (TEST-PLAN §5.1) — дубль PSP-коллбэка не должен кредитовать дважды. TC-07/17/18.
test.describe('PSP deposit callback', () => {
  test('successful signed deposit credits the wallet by the exact amount', async ({ request }) => {
    const client = new WalletApiClient(request);
    const { userId, token } = await client.registerUser(TENANT_A, 'psp');

    const res = await client.pspCallback(TENANT_A, {
      userId,
      amount: 100,
      currency: 'EUR',
      status: 'SUCCESS',
      idempotencyKey: uniqueKey('idem'),
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.applied).toBe(true);
    expect(body.duplicate).toBe(false);

    // независимая проверка: баланс читаем отдельным запросом, а не верим телу коллбэка
    const balanceRes = await client.getBalance(TENANT_A.id, token);
    expect((await balanceRes.json()).balance).toBe(100);
  });

  test('replaying the same idempotencyKey does not credit the wallet twice', async ({ request }) => {
    const client = new WalletApiClient(request);
    const { userId, token } = await client.registerUser(TENANT_A, 'psp');
    const idempotencyKey = uniqueKey('idem');
    const callback = { userId, amount: 100, currency: 'EUR', status: 'SUCCESS', idempotencyKey };

    const first = await client.pspCallback(TENANT_A, callback);
    expect((await first.json()).applied).toBe(true);

    const second = await client.pspCallback(TENANT_A, callback);
    expect(second.status()).toBe(200);
    const secondBody = await second.json();
    expect(secondBody.duplicate).toBe(true);
    expect(secondBody.applied).toBe(false);

    const balanceRes = await client.getBalance(TENANT_A.id, token);
    expect((await balanceRes.json()).balance).toBe(100); // не 200 — кредит один раз
  });

  test('two identical callbacks racing in parallel still credit exactly once (BUG-001 regression)', async ({
    request,
  }) => {
    const client = new WalletApiClient(request);
    const { userId, token } = await client.registerUser(TENANT_A, 'psp');
    const idempotencyKey = uniqueKey('idem');
    const callback = { userId, amount: 100, currency: 'EUR', status: 'SUCCESS', idempotencyKey };

    // Оба запроса без ожидания между ними — так и проявлялся BUG-001
    const [first, second] = await Promise.all([
      client.pspCallback(TENANT_A, callback),
      client.pspCallback(TENANT_A, callback),
    ]);

    const outcome = await countOutcomes([first, second]);
    expect(outcome.applied).toBe(1);
    expect(outcome.duplicate).toBe(1);

    const balanceRes = await client.getBalance(TENANT_A.id, token);
    expect((await balanceRes.json()).balance).toBe(100); // никогда не 200
  });
});
