import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'platform' }, // there is exactly one settings document
    brand: { type: String, required: true, maxlength: 40 },
    commissionBps: { type: Number, required: true, min: 0, max: 10_000 },
    feeBps: { type: Number, required: true, min: 0, max: 5000 },
    taxBps: { type: Number, required: true, min: 0, max: 5000 },
    rescheduleHours: { type: Number, required: true, min: 0, max: 168 },
    fullRefundHours: { type: Number, required: true, min: 0, max: 720 },
    partialRefundHours: { type: Number, required: true, min: 0, max: 720 },
    partialRefundPercent: { type: Number, required: true, min: 0, max: 100 },
    supportEmail: { type: String, required: true },
    googleClientId: { type: String, default: '' },
    googleClientSecret: { type: String, default: '' },
    googleRefreshToken: { type: String, default: '' },
    googleCalendarId: { type: String, default: 'primary' },
    googleConnectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    googleConnectedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Settings = mongoose.model('Settings', settingsSchema);
