import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    otpHash: { type: String, required: true },
    purpose: { type: String, enum: ['SIGNUP', 'LOGIN'], required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: Date.now },
    pendingData: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true },
);

// MongoDB TTL index cleans up expired OTP documents automatically
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSchema.index({ email: 1, purpose: 1 });

export const Otp = mongoose.model('Otp', otpSchema);
