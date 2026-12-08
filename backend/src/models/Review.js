import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true }, // one review per session
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expertId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expert', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    body: { type: String, required: true, maxlength: 2000 },
    hidden: { type: Boolean, default: false },
  },
  { timestamps: true },
);
reviewSchema.index({ expertId: 1, createdAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
