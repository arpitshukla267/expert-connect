import crypto from 'node:crypto';
import { Category, Expert, Otp, User } from '../../models/index.js';
import { SESSION_COOKIE } from '../../constants.js';
import { env } from '../../config/env.js';
import { AppError, assert, isDuplicateKey } from '../../utils/errors.js';
import { burnPasswordCheck, hashPassword, sha256Hex, verifyPassword } from '../../lib/security.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { expertSlug } from '../experts/expert.service.js';
import { serializeUser } from '../users/user.serializer.js';
import { createSession, destroyUserSessions } from './session.service.js';
import { sendOtpEmail } from '../../integrations/mailer.js';

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_OTP_ATTEMPTS = 5;

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Step 1 of Signup: Validates input, hashes password, saves pending registration with an OTP, and sends email.
 */
export async function register(req, res, input) {
  await rateLimit(`register:${req.ip}`, 20);

  // In test mode only, allow direct registration if requested by test runner
  if (env.isTest && req.headers['x-skip-otp'] === 'true') {
    return directRegister(req, res, input);
  }

  const existing = await User.findOne({ email: input.email }).lean();
  if (existing) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  if (input.role === 'EXPERT') {
    const category = await Category.findOne({ enabled: true }).sort({ name: 1 }).lean();
    assert(category, 'Categories have not been configured.', 503);
  }

  const passwordHash = await hashPassword(input.password);
  const otp = generateOtp();

  await Otp.findOneAndUpdate(
    { email: input.email, purpose: 'SIGNUP' },
    {
      email: input.email,
      otpHash: sha256Hex(otp),
      purpose: 'SIGNUP',
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      attempts: 0,
      lastSentAt: new Date(),
      pendingData: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        phone: input.phone || '',
        city: input.city || '',
      },
    },
    { upsert: true, new: true },
  );

  const mailResult = await sendOtpEmail({ to: input.email, otp, purpose: 'SIGNUP' });

  return {
    requireOtp: true,
    email: input.email,
    message: 'Verification code sent to your email.',
    ...(mailResult?.testOtp ? { testOtp: mailResult.testOtp } : {}),
  };
}

/**
 * Step 2 of Signup: Verifies the email OTP, activates/creates user account in DB, starts session.
 */
export async function verifyRegisterOtp(req, res, { email, otp }) {
  await rateLimit(`verify-otp:${email}`, 20);

  const record = await Otp.findOne({ email, purpose: 'SIGNUP' });
  assert(record, 'Verification code has expired or was not requested. Please request a new code.', 400);
  assert(record.expiresAt > new Date(), 'Verification code has expired. Please request a new code.', 400);
  assert(record.attempts < MAX_OTP_ATTEMPTS, 'Too many incorrect attempts. Please request a new verification code.', 429);

  if (record.otpHash !== sha256Hex(otp)) {
    record.attempts += 1;
    await record.save();
    throw new AppError(400, 'Invalid verification code. Please check and try again.');
  }

  const pending = record.pendingData;
  assert(pending, 'Registration data expired. Please register again.', 400);

  let category = null;
  if (pending.role === 'EXPERT') {
    category = await Category.findOne({ enabled: true }).sort({ name: 1 }).lean();
    assert(category, 'Categories have not been configured.', 503);
  }

  let user;
  try {
    user = await User.create({
      name: pending.name,
      email: pending.email,
      passwordHash: pending.passwordHash,
      role: pending.role,
      phone: pending.phone,
      city: pending.city,
    });
  } catch (err) {
    if (isDuplicateKey(err)) throw new AppError(409, 'An account with this email already exists.');
    throw err;
  }

  if (category) {
    try {
      await Expert.create({
        userId: user._id,
        slug: expertSlug(user.name, user._id),
        headline: 'Complete your consultant profile',
        categoryId: category._id,
        status: 'DRAFT',
      });
    } catch (err) {
      await User.deleteOne({ _id: user._id });
      throw err;
    }
  }

  await Otp.deleteOne({ _id: record._id });
  await createSession(req, res, user._id);
  return serializeUser(user);
}

/**
 * Step 1 of Login: Verifies credentials, generates OTP and sends to registered email.
 */
export async function login(req, res, { email, password }) {
  await rateLimit(`login:${email}`);
  await rateLimit(`login-ip:${req.ip}`, 100);

  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = user && !user.disabled ? await verifyPassword(password, user.passwordHash) : (await burnPasswordCheck(password), false);
  assert(valid, 'Email or password is incorrect.', 401);
  assert(!user.disabled, 'This account has been disabled.', 403);

  // In test mode only, allow direct login if requested
  if (env.isTest && req.headers['x-skip-otp'] === 'true') {
    user.lastLoginAt = new Date();
    await user.save();
    await createSession(req, res, user._id);
    return serializeUser(user);
  }

  const otp = generateOtp();

  await Otp.findOneAndUpdate(
    { email, purpose: 'LOGIN' },
    {
      email,
      otpHash: sha256Hex(otp),
      purpose: 'LOGIN',
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      attempts: 0,
      lastSentAt: new Date(),
    },
    { upsert: true, new: true },
  );

  const mailResult = await sendOtpEmail({ to: email, otp, purpose: 'LOGIN' });

  return {
    requireOtp: true,
    email: user.email,
    message: 'Verification code sent to your registered email.',
    ...(mailResult?.testOtp ? { testOtp: mailResult.testOtp } : {}),
  };
}

/**
 * Step 2 of Login: Verifies the email OTP, creates session and logs in user.
 */
export async function verifyLoginOtp(req, res, { email, otp }) {
  await rateLimit(`verify-otp:${email}`, 20);

  const record = await Otp.findOne({ email, purpose: 'LOGIN' });
  assert(record, 'Verification code has expired or was not requested. Please request a new code.', 400);
  assert(record.expiresAt > new Date(), 'Verification code has expired. Please request a new code.', 400);
  assert(record.attempts < MAX_OTP_ATTEMPTS, 'Too many incorrect attempts. Please request a new verification code.', 429);

  if (record.otpHash !== sha256Hex(otp)) {
    record.attempts += 1;
    await record.save();
    throw new AppError(400, 'Invalid verification code. Please check and try again.');
  }

  const user = await User.findOne({ email });
  assert(user && !user.disabled, 'Account not found or disabled.', 404);

  await Otp.deleteOne({ _id: record._id });
  user.lastLoginAt = new Date();
  await user.save();
  await createSession(req, res, user._id);
  return serializeUser(user);
}

/**
 * Resend OTP: checks cooldown, generates new code and sends email.
 */
export async function resendOtp(req, { email, purpose }) {
  await rateLimit(`resend-otp:${email}`, 10);

  const record = await Otp.findOne({ email, purpose });
  assert(record, 'No pending verification found. Please start again.', 400);

  const elapsed = Date.now() - new Date(record.lastSentAt).getTime();
  if (elapsed < RESEND_COOLDOWN_MS) {
    const remaining = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
    throw new AppError(429, `Please wait ${remaining} seconds before requesting another code.`);
  }

  const otp = generateOtp();
  record.otpHash = sha256Hex(otp);
  record.expiresAt = new Date(Date.now() + OTP_TTL_MS);
  record.attempts = 0;
  record.lastSentAt = new Date();
  await record.save();

  const mailResult = await sendOtpEmail({ to: email, otp, purpose });

  return {
    ok: true,
    message: 'A new verification code has been sent to your email.',
    ...(mailResult?.testOtp ? { testOtp: mailResult.testOtp } : {}),
  };
}

/** Direct registration helper for test runner */
async function directRegister(req, res, input) {
  let category = null;
  if (input.role === 'EXPERT') {
    category = await Category.findOne({ enabled: true }).sort({ name: 1 }).lean();
    assert(category, 'Categories have not been configured.', 503);
  }

  let user;
  try {
    user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      phone: input.phone,
      city: input.city,
    });
  } catch (err) {
    if (isDuplicateKey(err)) throw new AppError(409, 'An account with this email already exists.');
    throw err;
  }

  if (category) {
    try {
      await Expert.create({
        userId: user._id,
        slug: expertSlug(user.name, user._id),
        headline: 'Complete your consultant profile',
        categoryId: category._id,
        status: 'DRAFT',
      });
    } catch (err) {
      await User.deleteOne({ _id: user._id });
      throw err;
    }
  }

  await createSession(req, res, user._id);
  return serializeUser(user);
}

export async function changePassword(req, user, { current, next }) {
  const row = await User.findById(user.id).select('+passwordHash');
  assert(row && (await verifyPassword(current, row.passwordHash)), 'Your current password is incorrect.', 403);
  row.passwordHash = await hashPassword(next);
  await row.save();
  await destroyUserSessions(user.id, req.cookies?.[SESSION_COOKIE]);
}
