'use strict';

// Общий источник секретов тенантов — используют и сервер, и тесты, чтобы не разъезжались
const TENANT_SECRETS = {
  'tenant-a': 'secret-a',
  'tenant-b': 'secret-b',
};

module.exports = { TENANT_SECRETS };
