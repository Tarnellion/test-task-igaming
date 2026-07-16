import { test, expect } from '@playwright/test';
import { WalletApiClient } from './fixtures/apiClient';
import { TENANT_A, TENANT_B } from './fixtures/tenants';
import { uniqueKey } from './fixtures/testData';

// R3 (TEST-PLAN §5.1), TC-15 — без подписи или с чужой подписью деньги не должны двигаться
test('unsigned and forged callbacks are rejected with no money effect', async ({ request }) => {
  const client = new WalletApiClient(request);
  const { userId, token } = await client.registerUser(TENANT_A, 'sig');

  const baseCallback = { userId, amount: 100, currency: 'EUR', status: 'SUCCESS' };

  await test.step('missing X-Signature is rejected', async () => {
    const res = await client.pspCallback(
      TENANT_A,
      { ...baseCallback, idempotencyKey: uniqueKey('idem') },
      { omitSignature: true }
    );
    expect(res.status()).toBe(401);
  });

  await test.step('signature computed with the wrong tenant secret is rejected', async () => {
    const res = await client.pspCallback(
      TENANT_A,
      { ...baseCallback, idempotencyKey: uniqueKey('idem') },
      { signAs: TENANT_B }
    );
    expect(res.status()).toBe(401);
  });

  const balanceRes = await client.getBalance(TENANT_A.id, token);
  expect((await balanceRes.json()).balance).toBe(0);
});
