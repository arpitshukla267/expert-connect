import mongoose from 'mongoose';
import { BOOKING_STATUS, CALENDAR_STATUS, PAYMENT_MODE } from '../constants.js';

const { Schema } = mongoose;

const bookingSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expertId: { type: Schema.Types.ObjectId, ref: 'Expert', required: true },
    serviceId: { type: Schema.Types.ObjectId, required: true },
    serviceTitle: { type: String, required: true }, // snapshot: the expert may rename or remove the service later

    startAt: { type: Number, required: true }, // unix seconds
    endAt: { type: Number, required: true },
    status: { type: String, enum: BOOKING_STATUS, required: true, default: 'PENDING_PAYMENT' },
    note: { type: String, default: '', maxlength: 2000 },

    // Paise. total = amount + fee + tax. commission is the platform's share of `amount`.
    amount: { type: Number, required: true, min: 0 },
    fee: { type: Number, required: true, min: 0 },
    tax: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    commission: { type: Number, required: true, min: 0 },

    expiresAt: { type: Number, required: true }, // end of the unpaid slot hold (unix seconds)
    paymentMode: { type: String, enum: PAYMENT_MODE, required: true },

    meetLink: { type: String, default: null },
    calendarEventId: { type: String, default: null },
    calendarStatus: { type: String, enum: CALENDAR_STATUS, default: 'NOT_CREATED' },

    hostId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    hostAssignedAt: { type: Number, default: null },

    // ── Double-booking guard ──────────────────────────────────────────────
    // `slotKeys` lists every 15-minute cell the booking occupies. While `holdsSlot` is true, the partial unique
    // index below lets exactly one booking own a given (expert, cell). Unpaid holds that expire are released by
    // setting holdsSlot=false; cancelled bookings release immediately.
    slotKeys: { type: [Number], default: [] },
    holdsSlot: { type: Boolean, default: false },
  },
  { timestamps: true },
);

bookingSchema.index(
  { expertId: 1, slotKeys: 1 },
  { unique: true, partialFilterExpression: { holdsSlot: true }, name: 'one_booking_per_expert_cell' },
);
bookingSchema.index({ customerId: 1, startAt: -1 });
bookingSchema.index({ expertId: 1, startAt: -1 });
bookingSchema.index({ status: 1, endAt: 1 }); // auto-complete sweep
bookingSchema.index({ status: 1, expiresAt: 1 }); // expired-hold sweep

export const Booking = mongoose.model('Booking', bookingSchema);
