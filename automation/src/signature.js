'use strict';

const crypto = require('crypto');

function sign(rawBody, secret) {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

function verify(rawBody, secret, signature) {
  if (!signature || typeof signature !== 'string') return false;
  const expected = sign(rawBody, secret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = { sign, verify };
