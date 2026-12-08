import { earningsAfterRefund } from './refunds.js';

const PAID = new Set(['SUCCESSFUL', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED']);

/**
 * Read-only earnings line for a booking, derived from the booking and its transaction.
 * There is no separate ledger collection and no payout system — this only feeds the earnings table.
 * Returns null while nothing has been paid.
 */
export function deriveLedgerEntry(booking, transaction) {
  if (!transaction || !PAID.has(transaction.status)) return null;
  const base = { amount: booking.amount, commission: booking.commission };
  const refundedPercent = booking.total ? Math.round((transaction.refundAmount * 100) / booking.total) : 0;
  const cancelled = booking.status.startsWith('CANCELLED');

  if (cancelled) {
    const kept = earningsAfterRefund(base, refundedPercent);
    return { ...kept, status: refundedPercent >= 100 ? 'CANCELLED' : 'AVAILABLE' };
  }
  const full = earningsAfterRefund(base, 0);
  return { ...full, status: booking.status === 'COMPLETED' ? 'AVAILABLE' : 'PENDING' };
}
