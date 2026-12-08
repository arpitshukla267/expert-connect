import mongoose from 'mongoose';

const workshopSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    expertId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expert', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, maxlength: 4000 },
    startAt: { type: Number, required: true }, // unix seconds
    duration: { type: Number, required: true, min: 15, max: 480 }, // minutes
    price: { type: Number, required: true, min: 0 }, // paise per seat
    capacity: { type: Number, required: true, min: 1 },
    booked: { type: Number, default: 0, min: 0 }, // seats taken; moved atomically so capacity cannot be exceeded
    published: { type: Boolean, default: true },
  },
  { timestamps: true },
);
workshopSchema.index({ published: 1, startAt: 1 });

export const Workshop = mongoose.model('Workshop', workshopSchema);
