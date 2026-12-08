import mongoose from 'mongoose';
import { ROLES } from '../constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: 'CUSTOMER', index: true },
    phone: { type: String, default: '', maxlength: 30 },
    city: { type: String, default: '', maxlength: 100 },
    contactEmail: { type: String, default: '', lowercase: true, trim: true, maxlength: 254 },
    disabled: { type: Boolean, default: false },
    lastLoginAt: Date,
  },
  { timestamps: true },
);
userSchema.index({ createdAt: -1 });

export const User = mongoose.model('User', userSchema);
