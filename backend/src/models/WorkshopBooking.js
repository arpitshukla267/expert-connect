import mongoose from 'mongoose';

const workshopBookingSchema = new mongoose.Schema(
  {
    workshopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workshop', required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['CONFIRMED'], default: 'CONFIRMED' },
    amount: { type: Number, required: true, min: 0 },
    mode: { type: String, enum: ['FREE', 'TEST', 'LIVE'], required: true },
  },
  { timestamps: true },
);
workshopBookingSchema.index({ workshopId: 1, customerId: 1 }, { unique: true });

export const WorkshopBooking = mongoose.model('WorkshopBooking', workshopBookingSchema);
