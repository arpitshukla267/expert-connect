/** All amounts are integer paise. Fee and tax are charged on top of the expert's price. */
export function priceBooking({ price, feeBps, taxBps, commissionBps }) {
  const amount = price;
  const fee = Math.round((amount * feeBps) / 10_000);
  const tax = Math.round(((amount + fee) * taxBps) / 10_000);
  const commission = Math.round((amount * commissionBps) / 10_000);
  return { amount, fee, tax, total: amount + fee + tax, commission };
}
