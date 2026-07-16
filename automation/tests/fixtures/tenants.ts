// Секреты — прямо из мок-сервера, чтобы тесты и SUT не разъезжались
const { TENANT_SECRETS } = require('../../src/tenants') as { TENANT_SECRETS: Record<string, string> };

export const TENANT_A = { id: 'tenant-a', secret: TENANT_SECRETS['tenant-a'] };
export const TENANT_B = { id: 'tenant-b', secret: TENANT_SECRETS['tenant-b'] };
