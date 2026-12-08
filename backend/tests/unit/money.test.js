import test from 'node:test';
import assert from 'node:assert/strict';
import { priceBooking } from '../../src/lib/pricing.js';
import { earningsAfterRefund, refundAmount, refundPercent } from '../../src/lib/refunds.js';
import { deriveLedgerEntry } from '../../src/lib/ledger.js';

const settings = { fullRefundHours: 24, partialRefundHours: 6, partialRefundPercent: 50 };

test('priceBooking adds fee then tax on (price + fee) and takes commission on the price only', () => {
  const p = priceBooking({ price: 89_900, feeBps: 500, taxBps: 1800, commissionBps: 1500 });
  assert.deepEqual(p, { amount: 89_900, fee: 4495, tax: 16_991, total: 111_386, commission: 13_485 });
  assert.equal(p.total, p.amount + p.fee + p.tax);
});

test('refund policy: customers follow the windows, experts and admins always refund fully', () => {
  assert.equal(refundPercent({ actor: 'CUSTOMER', hoursUntilStart: 30, settings }), 100);
  assert.equal(refundPercent({ actor: 'CUSTOMER', hoursUntilStart: 24, settings }), 100);
  assert.equal(refundPercent({ actor: 'CUSTOMER', hoursUntilStart: 10, settings }), 50);
  assert.equal(refundPercent({ actor: 'CUSTOMER', hoursUntilStart: 2, settings }), 0);
  assert.equal(refundPercent({ actor: 'EXPERT', hoursUntilStart: 1, settings }), 100);
  assert.equal(refundPercent({ actor: 'ADMIN', hoursUntilStart: 0, settings }), 100);
  assert.equal(refundAmount(111_386, 50), 55_693);
});

test('earningsAfterRefund shrinks gross and commission together', () => {
  assert.deepEqual(earningsAfterRefund({ amount: 10_000, commission: 1500 }, 0), { gross: 10_000, commission: 1500, net: 8500 });
  assert.deepEqual(earningsAfterRefund({ amount: 10_000, commission: 1500 }, 50), { gross: 5000, commission: 750, net: 4250 });
  assert.deepEqual(earningsAfterRefund({ amount: 10_000, commission: 1500 }, 100), { gross: 0, commission: 0, net: 0 });
});

test('deriveLedgerEntry follows the booking lifecycle', () => {
  const booking = { amount: 10_000, commission: 1500, total: 12_000, status: 'CONFIRMED' };
  assert.equal(deriveLedgerEntry(booking, { status: 'PENDING', refundAmount: 0 }), null);
  assert.deepEqual(deriveLedgerEntry(booking, { status: 'SUCCESSFUL', refundAmount: 0 }), {
    gross: 10_000, commission: 1500, net: 8500, status: 'PENDING',
  });
  assert.equal(deriveLedgerEntry({ ...booking, status: 'COMPLETED' }, { status: 'SUCCESSFUL', refundAmount: 0 }).status, 'AVAILABLE');
  const full = deriveLedgerEntry({ ...booking, status: 'CANCELLED_BY_USER' }, { status: 'REFUNDED', refundAmount: 12_000 });
  assert.deepEqual(full, { gross: 0, commission: 0, net: 0, status: 'CANCELLED' });
  const half = deriveLedgerEntry({ ...booking, status: 'CANCELLED_BY_USER' }, { status: 'REFUNDED', refundAmount: 6000 });
  assert.deepEqual(half, { gross: 5000, commission: 750, net: 4250, status: 'AVAILABLE' });
});
