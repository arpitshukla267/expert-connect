import mongoose from 'mongoose';
import { JOB_STATUS } from '../constants.js';

const jobSchema = new mongoose.Schema(
  {
    type: { type: String, required: true }, // CALENDAR, EMAIL_CONFIRMATION, REMINDER_3600, REFUND …
    resourceId: { type: String, required: true }, // booking id
    status: { type: String, enum: JOB_STATUS, default: 'PENDING' },
    runAt: { type: Number, required: true }, // unix seconds
    attempts: { type: Number, default: 0 },
    error: { type: String, default: null },
    lockedAt: { type: Number, default: null },
  },
  { timestamps: true },
);
jobSchema.index({ type: 1, resourceId: 1 }, { unique: true });
jobSchema.index({ status: 1, runAt: 1 });

export const Job = mongoose.model('Job', jobSchema);
