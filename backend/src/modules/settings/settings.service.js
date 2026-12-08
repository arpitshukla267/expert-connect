import { Settings } from '../../models/index.js';

export const DEFAULT_SETTINGS = Object.freeze({
  brand: 'ExpertConnect',
  commissionBps: 1500,
  feeBps: 500,
  taxBps: 1800,
  rescheduleHours: 12,
  fullRefundHours: 24,
  partialRefundHours: 6,
  partialRefundPercent: 50,
  supportEmail: 'support@expertconnect.local',
});

let cache = { value: null, until: 0 };
const TTL_MS = 15_000;

/** Platform settings (lean). Created from defaults on first use so a fresh database still works. */
export async function getSettings() {
  if (cache.value && cache.until > Date.now()) return cache.value;
  let doc = await Settings.findById('platform').lean();
  if (!doc) {
    await Settings.updateOne({ _id: 'platform' }, { $setOnInsert: structuredClone(DEFAULT_SETTINGS) }, { upsert: true });
    doc = await Settings.findById('platform').lean();
  }
  cache = { value: doc, until: Date.now() + TTL_MS };
  return doc;
}

export async function updateSettings(values) {
  await Settings.updateOne({ _id: 'platform' }, { $set: values }, { upsert: true });
  cache = { value: null, until: 0 };
  return getSettings();
}

/** `canSeeCommission`: customers and anonymous visitors never see the platform's commission rate. */
export function serializeSettings(s, { canSeeCommission = false } = {}) {
  return {
    id: 'platform',
    brand: s.brand,
    commission_bps: canSeeCommission ? s.commissionBps : 0,
    fee_bps: s.feeBps,
    tax_bps: s.taxBps,
    reschedule_hours: s.rescheduleHours,
    full_refund_hours: s.fullRefundHours,
    partial_refund_hours: s.partialRefundHours,
    partial_refund_percent: s.partialRefundPercent,
    support_email: s.supportEmail,
  };
}

export const viewerSeesCommission = (user) => user?.role === 'EXPERT' || user?.role === 'ADMIN';
