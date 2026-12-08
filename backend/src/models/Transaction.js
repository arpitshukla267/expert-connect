import mongoose from 'mongoose';
import { PAYMENT_MODE, TX_STATUS } from '../constants.js';

const { Schema } = mongoose;

const eventSchema = new Schema(
  {
    type: { type: String, required: true },
    at: { type: Date, default: Date.now },
    ref: String,
    detail: { type: String, maxlength: 500 },
  },
  { _id: false },
);

/** One row per booking: the Razorpay order, the payment, and any refund. Amounts are paise. */
const transactionSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: TX_STATUS, required: true, default: 'PENDING' },
    mode: { type: String, enum: PAYMENT_MODE, required: true },

    razorpayOrderId: String,
    razorpayPaymentId: String,
    razorpayRefundId: String,
    method: String, // card, upi, netbanking … as reported by Razorpay
    capturedAt: Date,

    refundAmount: { type: Number, default: 0, min: 0 },
    failedAttempts: { type: Number, default: 0 },
    lastFailure: { type: String, maxlength: 300 },
    note: { type: String, maxlength: 300 },

    events: { type: [eventSchema], default: [] }, // small audit trail for support
  },
  { timestamps: true },
);
// Unique only when present, so rows without an order or payment yet never collide.
transactionSchema.index({ razorpayOrderId: 1 }, { unique: true, partialFilterExpression: { razorpayOrderId: { $type: 'string' } } });
transactionSchema.index({ razorpayPaymentId: 1 }, { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: 'string' } } });
transactionSchema.index({ status: 1, createdAt: -1 });

export const Transaction = mongoose.model('Transaction', transactionSchema);
