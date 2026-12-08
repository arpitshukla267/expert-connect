import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true }, // x-razorpay-event-id
    event: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
webhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
