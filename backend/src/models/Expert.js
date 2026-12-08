import mongoose from 'mongoose';
import { EXPERT_STATUS } from '../constants.js';

const { Schema } = mongoose;

// Services are soft-deleted (`enabled: false`) because past bookings reference them.
const serviceSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  duration: { type: Number, required: true, enum: [15, 30, 45, 60] },
  price: { type: Number, required: true, min: 0 }, // paise
  enabled: { type: Boolean, default: true },
});

const availabilitySchema = new Schema({
  weekday: { type: Number, required: true, min: 0, max: 6 }, // 0 = Sunday, in the expert's time zone
  startMinute: { type: Number, required: true, min: 0, max: 1439 },
  endMinute: { type: Number, required: true, min: 1, max: 1440 },
});

const blockedDateSchema = new Schema(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    reason: { type: String, default: '', maxlength: 200 },
  },
  { _id: false },
);

const expertSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    slug: { type: String, required: true, unique: true },
    headline: { type: String, required: true, trim: true, maxlength: 150 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    bio: { type: String, default: '', maxlength: 5000 },
    experience: { type: Number, default: 0, min: 0, max: 70 },
    education: { type: String, default: '', maxlength: 1000 },
    companies: { type: String, default: '', maxlength: 1000 },
    certifications: { type: String, default: '', maxlength: 1000 },
    skills: { type: [String], default: [] },
    languages: { type: [String], default: ['English'] },
    photo: { type: String, default: '', maxlength: 2000 },
    portfolio: { type: String, default: '', maxlength: 2000 },
    timezone: { type: String, default: 'Asia/Kolkata' },

    status: { type: String, enum: EXPERT_STATUS, default: 'DRAFT' },
    approvalNote: { type: String, default: '', maxlength: 1000 },
    commissionBps: { type: Number, default: null, min: 0, max: 10_000 }, // null = platform default

    services: { type: [serviceSchema], default: [] },
    availability: { type: [availabilitySchema], default: [] },
    blockedDates: { type: [blockedDateSchema], default: [] },

    // Denormalised so marketplace listings need no aggregation. Kept in sync by the review and booking services.
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    completedSessions: { type: Number, default: 0 },
  },
  { timestamps: true },
);
expertSchema.index({ status: 1, categoryId: 1 });

export const Expert = mongoose.model('Expert', expertSchema);
