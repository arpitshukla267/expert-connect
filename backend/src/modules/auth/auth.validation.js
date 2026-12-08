import { z } from 'zod';

export const profileInput = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().max(30).default(''),
  city: z.string().max(100).default(''),
});

const email = z
  .string()
  .email()
  .max(254)
  .transform((s) => s.toLowerCase());

export const registerInput = profileInput.extend({
  email,
  password: z.string().min(12).max(128),
  role: z.enum(['CUSTOMER', 'EXPERT']).default('CUSTOMER'), // admins are created by the seed script; hosts by admin
});

export const loginInput = z.object({
  email,
  password: z.string().min(1).max(128),
});

export const passwordInput = z.object({
  current: z.string().min(1).max(128),
  next: z.string().min(12).max(128),
});

export const verifyOtpInput = z.object({
  email,
  otp: z.string().trim().regex(/^\d{6}$/, 'Verification code must be a 6-digit number'),
  purpose: z.enum(['SIGNUP', 'LOGIN']),
});

export const resendOtpInput = z.object({
  email,
  purpose: z.enum(['SIGNUP', 'LOGIN']),
});
