import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import {
  changePassword,
  login,
  register,
  resendOtp,
  verifyLoginOtp,
  verifyRegisterOtp,
} from './auth.service.js';
import { destroyCurrentSession } from './session.service.js';
import {
  loginInput,
  passwordInput,
  registerInput,
  resendOtpInput,
  verifyOtpInput,
} from './auth.validation.js';

const router = Router();

// `null` (not 401) when signed out, so the UI can call this on every page load without an error.
router.get('/auth/me', (req, res) => send(res, req.user));

// Signup step 1: Validate input, send OTP to email
router.post(
  '/auth/register',
  body(registerInput),
  asyncHandler(async (req, res) => send(res, await register(req, res, req.body))),
);

// Signup step 2: Verify OTP, create account & login
router.post(
  '/auth/register/verify-otp',
  body(verifyOtpInput.pick({ email: true, otp: true })),
  asyncHandler(async (req, res) =>
    send(res, await verifyRegisterOtp(req, res, { ...req.body, purpose: 'SIGNUP' })),
  ),
);

// Login step 1: Check password, send OTP to email
router.post(
  '/auth/login',
  body(loginInput),
  asyncHandler(async (req, res) => send(res, await login(req, res, req.body))),
);

// Login step 2: Verify OTP & login
router.post(
  '/auth/login/verify-otp',
  body(verifyOtpInput.pick({ email: true, otp: true })),
  asyncHandler(async (req, res) =>
    send(res, await verifyLoginOtp(req, res, { ...req.body, purpose: 'LOGIN' })),
  ),
);

// Generic OTP verification endpoint supporting either purpose
router.post(
  '/auth/verify-otp',
  body(verifyOtpInput),
  asyncHandler(async (req, res) => {
    if (req.body.purpose === 'SIGNUP') {
      send(res, await verifyRegisterOtp(req, res, req.body));
    } else {
      send(res, await verifyLoginOtp(req, res, req.body));
    }
  }),
);

// Resend OTP endpoint with cooldown
router.post(
  '/auth/resend-otp',
  body(resendOtpInput),
  asyncHandler(async (req, res) => send(res, await resendOtp(req, req.body))),
);

router.post(
  '/auth/logout',
  asyncHandler(async (req, res) => {
    await destroyCurrentSession(req, res);
    send(res, { ok: true });
  }),
);

router.post(
  '/auth/password',
  requireAuth(),
  body(passwordInput),
  asyncHandler(async (req, res) => {
    await changePassword(req, req.user, req.body);
    send(res, { ok: true });
  }),
);

export default router;
