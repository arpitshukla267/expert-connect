import mongoose from 'mongoose';
import { ROLES, TICKET_STATUS } from '../constants.js';

const ticketSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userRole: { type: String, enum: ROLES, required: true }, // customer or expert at the time of filing
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, maxlength: 3000 },
    status: { type: String, enum: TICKET_STATUS, default: 'OPEN' },
    reply: { type: String, default: '', maxlength: 3000 },
    repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    repliedAt: Date,
  },
  { timestamps: true },
);
ticketSchema.index({ status: 1, createdAt: -1 });

export const Ticket = mongoose.model('Ticket', ticketSchema);
