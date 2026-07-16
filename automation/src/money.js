'use strict';

const { MAX_AMOUNT_MINOR } = require('./store');

function toMinorUnits(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  const minor = Math.round(amount * 100);
  // если после округления сумма "не сходится" — значит было больше 2 знаков
  if (Math.abs(minor / 100 - amount) > 1e-9) return null;
  return minor;
}

function isWithinRange(minor) {
  return minor > 0 && minor <= MAX_AMOUNT_MINOR;
}

function toMajor(minor) {
  return Math.round(minor) / 100;
}

module.exports = { toMinorUnits, isWithinRange, toMajor };
