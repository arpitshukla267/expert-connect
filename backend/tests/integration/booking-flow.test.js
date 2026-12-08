// End-to-end: register → approve expert → book → pay (local test checkout) → double-booking guard → cancel/refund.
// Needs `npm install` (mongodb-memory-server downloads a MongoDB binary on first run). Run: npm run test:integration
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'correct-horse-battery';
let mongod, app, models, security, tz;

before(async () => {
  mongod = await MongoMemoryServer.create();
  Object.assign(process.env, { NODE_ENV: 'test', LOCAL_TEST_MODE: 'true', RUN_WORKER: 'false', MONGODB_URI: mongod.getUri('ec-test') });
  const { connectDatabase } = await import('../../src/config/db.js');
  await connectDatabase();
  models = await import('../../src/models/index.js');
  security = await import('../../src/lib/security.js');
  tz = await import('../../src/lib/zoned-time.js');
  app = (await import('../../src/app.js')).createApp();
});
after(async () => {
  const { disconnectDatabase } = await import('../../src/config/db.js');
  await disconnectDatabase();
  await mongod.stop();
});

const as = () => {
  const agent = request.agent(app);
  const post = (path, body) => agent.post(`/api/${path}`).set('Origin', ORIGIN).set('x-skip-otp', 'true').send(body);
  return { agent, post, get: (path) => agent.get(`/api/${path}`) };
};

test('the full consultation flow and the double-booking guard', async () => {
  const category = await models.Category.create({ name: 'Business', slug: 'business' });
  await models.User.create({ name: 'Admin', email: 'admin@test.dev', role: 'ADMIN', passwordHash: await security.hashPassword(PASSWORD) });

  // Expert signs up, completes the profile and submits for review.
  const expert = as();
  const registered = await expert.post('auth/register', { name: 'Test Expert', email: 'expert@test.dev', password: PASSWORD, role: 'EXPERT' });
  assert.equal(registered.status, 200);
  await expert.post('expert/profile', {
    headline: 'Startup strategy coach', category_id: String(category._id), bio: 'I help founders turn rough ideas into a focused plan they can execute.',
    experience: 8, skills: ['Strategy'], languages: ['English'], timezone: 'Asia/Kolkata',
  }).expect(200);
  await expert.post('expert/services', { title: 'Focused consultation', duration: 30, price: 50_000 }).expect(200);
  await expert.post('expert/availability', { ranges: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start_minute: 600, end_minute: 1260 })) }).expect(200);
  await expert.post('expert/submit', {}).expect(200);

  // Admin approves.
  const admin = as();
  await admin.post('auth/login', { email: 'admin@test.dev', password: PASSWORD }).expect(200);
  const profile = (await expert.get('dashboard')).body.data.expert;
  await admin.post('admin/expert', { id: profile.id, status: 'APPROVED', note: 'Welcome' }).expect(200);

  // Two customers race for the same slot.
  const date = tz.dateInZone(Math.floor(Date.now() / 1000) + 2 * 86_400, 'Asia/Kolkata');
  const serviceId = profile.services[0].id;
  const slots = (await request(app).get(`/api/slots?expert=${profile.id}&service=${serviceId}&date=${date}`)).body.data;
  assert.ok(slots.length > 4);
  const start = slots[2].start;

  const alice = as(), bob = as();
  for (const [c, name] of [[alice, 'alice'], [bob, 'bob']]) await c.post('auth/register', { name, email: `${name}@test.dev`, password: PASSWORD }).expect(200);
  const [a, b] = await Promise.all([
    alice.post('bookings', { expertId: profile.id, serviceId, start }),
    bob.post('bookings', { expertId: profile.id, serviceId, start }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409], 'exactly one customer gets the slot');
  const winner = a.status === 200 ? alice : bob;
  const booking = (a.status === 200 ? a : b).body.data;
  assert.equal(booking.status, 'PENDING_PAYMENT');
  assert.equal(booking.total, booking.amount + booking.fee + booking.tax);

  // An overlapping slot (15 minutes later) is also refused while the first is held.
  const overlap = await winner.post('bookings', { expertId: profile.id, serviceId, start: start + 900 });
  assert.equal(overlap.status, 409);

  // Pay, then the booking is confirmed.
  await winner.post('payments/test', { bookingId: booking.id }).expect(200);
  const detail = (await winner.get(`bookings/${booking.id}`)).body.data;
  assert.equal(detail.booking.status, 'CONFIRMED');
  assert.equal(detail.payment.status, 'SUCCESSFUL');

  // Customers cannot see another customer's booking.
  const loser = winner === alice ? bob : alice;
  assert.equal((await loser.get(`bookings/${booking.id}`)).status, 403);

  // Cancelling frees the slot and refunds.
  const cancelled = await winner.post(`bookings/${booking.id}/action`, { action: 'cancel', reason: 'Plans changed' });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.data.status, 'CANCELLED_BY_USER');
  assert.equal((await winner.get(`bookings/${booking.id}`)).body.data.payment.status, 'REFUNDED');
  assert.equal((await loser.post('bookings', { expertId: profile.id, serviceId, start })).status, 200, 'slot is free again');
});

test('API rejects cross-origin writes and unauthenticated access', async () => {
  const noOrigin = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
  assert.equal(noOrigin.status, 403);
  assert.equal((await request(app).get('/api/dashboard')).status, 401);
  assert.equal((await request(app).get('/api/auth/me')).body.data, null);
});
