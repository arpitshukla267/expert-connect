/**
 * Share (0–100) of the amount paid that is refunded on cancellation.
 * Experts and admins cancelling always refund in full; customers follow the platform policy.
 */
export function refundPercent({ actor, hoursUntilStart, settings }) {
  if (actor !== 'CUSTOMER') return 100;
  if (hoursUntilStart >= settings.fullRefundHours) return 100;
  if (hoursUntilStart >= settings.partialRefundHours) return settings.partialRefundPercent;
  return 0;
}

export const refundAmount = (total, percent) => Math.round((total * percent) / 100);

/** Expert earnings that remain after a (possibly partial) refund. */
export function earningsAfterRefund({ amount, commission }, percent) {
  const gross = Math.round((amount * (100 - percent)) / 100);
  const kept = Math.round((commission * (100 - percent)) / 100);
  return { gross, commission: kept, net: gross - kept };
}
