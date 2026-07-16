import { test, expect } from '@playwright/test';
import { WalletApiClient } from './fixtures/apiClient';
import { TENANT_A } from './fixtures/tenants';
import { countOutcomes, uniqueKey } from './fixtures/testData';

// R5 (TEST-PLAN §5.1, HIGH), TC-19 — та же гонка, что и BUG-001, но на GSP-эндпоинте
test('two identical GSP win callbacks racing in parallel still credit exactly once', async ({ request }) => {
  const client = new WalletApiClient(request);
  const { userId, token } = await client.registerUser(TENANT_A, 'gsp');

  const idempotencyKey = uniqueKey('idem');
  const callback = {
    userId,
    roundId: uniqueKey('round'),
    type: 'win' as const,
    amount: 50,
    currency: 'EUR',
    idempotencyKey,
  };

  const [first, second] = await Promise.all([
    client.gspCallback(TENANT_A, callback),
    client.gspCallback(TENANT_A, callback),
  ]);

  const outcome = await countOutcomes([first, second]);
  expect(outcome.applied).toBe(1);
  expect(outcome.duplicate).toBe(1);

  const balanceRes = await client.getBalance(TENANT_A.id, token);
  expect((await balanceRes.json()).balance).toBe(50); // никогда не 100
});
