import { test, expect } from '@playwright/test';
import { WalletApiClient } from './fixtures/apiClient';
import { TENANT_A, TENANT_B } from './fixtures/tenants';
import { uniqueKey } from './fixtures/testData';

// R2 (TEST-PLAN §5.1, самый дорогой риск в матрице), TC-25 — регрессия на BUG-002
test('a tenant-A-signed callback cannot credit a user that only exists in tenant B', async ({ request }) => {
  const client = new WalletApiClient(request);
  const { userId, token } = await client.registerUser(TENANT_B, 'leak');

  const res = await client.pspCallback(TENANT_A, {
    userId, // принадлежит tenant-b, не tenant-a
    amount: 100,
    currency: 'EUR',
    status: 'SUCCESS',
    idempotencyKey: uniqueKey('idem'),
  });

  expect(res.status()).toBe(404);

  const balanceRes = await client.getBalance(TENANT_B.id, token);
  expect((await balanceRes.json()).balance).toBe(0); // баланс tenant-b не тронут
});
