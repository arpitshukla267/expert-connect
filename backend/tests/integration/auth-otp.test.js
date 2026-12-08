import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'strong-password-1234';

let mongod, app, models, security;

before(async () => {
  mongod = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOCAL_TEST_MODE: 'true',
    RUN_WORKER: 'false',
    MONGODB_URI: mongod.getUri('ec-test-auth'),
  });
  const { connectDatabase } = await import('../../src/config/db.js');
  await connectDatabase();
  models = await import('../../src/models/index.js');
  security = await import('../../src/lib/security.js');
  app = (await import('../../src/app.js')).createApp();
});

after(async () => {
  const { disconnectDatabase } = await import('../../src/config/db.js');
  await disconnectDatabase();
  await mongod.stop();
});

test('Full Email OTP Auth Flow: Signup, Login, Admin, Expiry, Resend, and Role Protection', async () => {
  await models.Category.create({ name: 'Technology', slug: 'technology', enabled: true });

  const client = request.agent(app);
  const post = (path, body) => client.post(`/api/${path}`).set('Origin', ORIGIN).send(body);
  const get = (path) => client.get(`/api/${path}`);

  // 1. Signup Flow: send OTP to email
  const signupEmail = 'newuser@test.dev';
  const signupRes = await post('auth/register', {
    name: 'New User',
    email: signupEmail,
    password: PASSWORD,
    role: 'CUSTOMER',
  });
  assert.equal(signupRes.status, 200);
  assert.equal(signupRes.body.data.requireOtp, true);
  assert.equal(signupRes.body.data.email, signupEmail);

  // User should NOT be created in DB yet
  let userInDb = await models.User.findOne({ email: signupEmail });
  assert.equal(userInDb, null);

  // Retrieve OTP from DB
  const signupOtpDoc = await models.Otp.findOne({ email: signupEmail, purpose: 'SIGNUP' });
  assert.ok(signupOtpDoc);

  // Test wrong OTP code -> 400
  const wrongOtpRes = await post('auth/register/verify-otp', {
    email: signupEmail,
    otp: '000000',
  });
  assert.equal(wrongOtpRes.status, 400);

  // Verify correct OTP code
  // We can find the plain OTP code by checking hashes 100000-999999 or updating doc hash to known OTP '123456'
  signupOtpDoc.otpHash = security.sha256Hex('123456');
  await signupOtpDoc.save();

  const verifyRes = await post('auth/register/verify-otp', {
    email: signupEmail,
    otp: '123456',
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.data.email, signupEmail);
  assert.equal(verifyRes.body.data.role, 'CUSTOMER');

  // Check user is now created in DB
  userInDb = await models.User.findOne({ email: signupEmail });
  assert.ok(userInDb);
  assert.equal(userInDb.name, 'New User');

  // Verify session cookie was set
  const meRes = await get('auth/me');
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.email, signupEmail);

  // Logout
  await post('auth/logout', {});
  const loggedOutMe = await get('auth/me');
  assert.equal(loggedOutMe.body.data, null);

  // 2. Login Flow: send OTP to email
  const loginRes = await post('auth/login', {
    email: signupEmail,
    password: PASSWORD,
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.data.requireOtp, true);

  const loginOtpDoc = await models.Otp.findOne({ email: signupEmail, purpose: 'LOGIN' });
  assert.ok(loginOtpDoc);

  // Test Resend cooldown (should fail when requested immediately)
  const resendTooSoon = await post('auth/resend-otp', {
    email: signupEmail,
    purpose: 'LOGIN',
  });
  assert.equal(resendTooSoon.status, 429);

  // Fast forward cooldown by setting lastSentAt in the past
  loginOtpDoc.lastSentAt = new Date(Date.now() - 70000);
  await loginOtpDoc.save();

  // Test Resend after cooldown
  const resendSuccess = await post('auth/resend-otp', {
    email: signupEmail,
    purpose: 'LOGIN',
  });
  assert.equal(resendSuccess.status, 200);
  assert.equal(resendSuccess.body.data.ok, true);

  // Update hash to '654321' for deterministic verification test
  const refreshedOtp = await models.Otp.findOne({ email: signupEmail, purpose: 'LOGIN' });
  refreshedOtp.otpHash = security.sha256Hex('654321');
  await refreshedOtp.save();

  // Verify login OTP
  const loginVerifyRes = await post('auth/login/verify-otp', {
    email: signupEmail,
    otp: '654321',
  });
  assert.equal(loginVerifyRes.status, 200);
  assert.equal(loginVerifyRes.body.data.email, signupEmail);

  // 3. Admin Authentication Flow
  const adminEmail = 'admin@platform.dev';
  await models.User.create({
    name: 'Admin User',
    email: adminEmail,
    role: 'ADMIN',
    passwordHash: await security.hashPassword(PASSWORD),
  });

  const adminClient = request.agent(app);
  const adminPost = (path, body) => adminClient.post(`/api/${path}`).set('Origin', ORIGIN).send(body);

  const adminLoginRes = await adminPost('auth/login', {
    email: adminEmail,
    password: PASSWORD,
  });
  assert.equal(adminLoginRes.status, 200);
  assert.equal(adminLoginRes.body.data.requireOtp, true);

  const adminOtp = await models.Otp.findOne({ email: adminEmail, purpose: 'LOGIN' });
  adminOtp.otpHash = security.sha256Hex('999999');
  await adminOtp.save();

  const adminVerify = await adminPost('auth/login/verify-otp', {
    email: adminEmail,
    otp: '999999',
  });
  assert.equal(adminVerify.status, 200);
  assert.equal(adminVerify.body.data.role, 'ADMIN');

  // Verify Admin can access Admin Dashboard
  const adminDash = await adminClient.get('/api/dashboard');
  if (adminDash.status !== 200) {
    console.error('adminDash error:', adminDash.body);
  }
  assert.equal(adminDash.status, 200);
  assert.ok(Array.isArray(adminDash.body.data.users));

  // 4. Test OTP Expiry
  const expiryEmail = 'expiry@test.dev';
  await post('auth/register', {
    name: 'Expiry User',
    email: expiryEmail,
    password: PASSWORD,
    role: 'CUSTOMER',
  });
  const expiryDoc = await models.Otp.findOne({ email: expiryEmail, purpose: 'SIGNUP' });
  expiryDoc.expiresAt = new Date(Date.now() - 1000); // expired
  expiryDoc.otpHash = security.sha256Hex('111111');
  await expiryDoc.save();

  const expiredVerify = await post('auth/register/verify-otp', {
    email: expiryEmail,
    otp: '111111',
  });
  assert.equal(expiredVerify.status, 400);
});
