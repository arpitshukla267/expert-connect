import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'strong-password-1234';

let mongod, app, models, security, tz;

before(async () => {
  mongod = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOCAL_TEST_MODE: 'true',
    RUN_WORKER: 'false',
    MONGODB_URI: mongod.getUri('ec-test-host'),
  });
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
  const get = (path) => agent.get(`/api/${path}`);
  return { agent, post, get };
};

test('Host Role: Admin-Only Creation, Public Login with OTP, Shared Google Setup, Auto-Assignment, Moderation, and Admin Management', async () => {
  const category = await models.Category.create({ name: 'Finance', slug: 'finance', enabled: true });

  // 1. Verify HOST is removed from public signup
  const publicClient = as();
  const publicHostSignup = await publicClient.post('auth/register', {
    name: 'Unauthorized Host',
    email: 'hacker@platform.dev',
    password: PASSWORD,
    role: 'HOST',
  });
  assert.equal(publicHostSignup.status, 400); // Validation rejects HOST role on public register

  // Create Admin
  const adminClient = as();
  await models.User.create({
    name: 'System Admin',
    email: 'admin@platform.dev',
    role: 'ADMIN',
    passwordHash: await security.hashPassword(PASSWORD),
  });
  const adminLogin = await adminClient.post('auth/login', { email: 'admin@platform.dev', password: PASSWORD });
  assert.equal(adminLogin.status, 200);

  // 2. Admin creates the first Host account with all required fields:
  // Full Name, Phone Number, Profile/Contact Email, Host Login Email, Password
  const host1Email = 'host1.login@platform.dev';
  const host1Contact = 'host1.contact@personal.org';
  const createHost1Res = await adminClient.post('admin/host/create', {
    name: 'Primary Host',
    phone: '+91 9876543210',
    contactEmail: host1Contact,
    email: host1Email,
    password: PASSWORD,
  });
  assert.equal(createHost1Res.status, 200);
  assert.equal(createHost1Res.body.data.role, 'HOST');
  assert.equal(createHost1Res.body.data.name, 'Primary Host');
  assert.equal(createHost1Res.body.data.contact_email, host1Contact);

  // 3. First Host logs in on the public login page using their dedicated Host Login Email and Password
  const host1Client = as();
  const host1Login = await host1Client.post('auth/login', {
    email: host1Email,
    password: PASSWORD,
  });
  assert.equal(host1Login.status, 200);
  assert.equal(host1Login.body.data.role, 'HOST');

  // Verify first host dashboard shows isFirstHost and not connected initially
  const host1DashInitial = await host1Client.get('host/dashboard');
  assert.equal(host1DashInitial.status, 200);
  assert.equal(host1DashInitial.body.data.googleIntegration.isFirstHost, true);
  assert.equal(host1DashInitial.body.data.googleIntegration.connected, false);

  // 4. First host sets up the shared Google Meet/Calendar integration
  const setupRes = await host1Client.post('host/google/setup', {
    clientId: '123456789-mock.apps.googleusercontent.com',
    clientSecret: 'GOCSPX-mocksecret',
    refreshToken: '1//mockrefreshtoken',
    calendarId: 'primary',
  });
  assert.equal(setupRes.status, 200);
  assert.equal(setupRes.body.data.ok, true);

  // Verify Google integration is now connected
  const host1DashAfter = await host1Client.get('host/dashboard');
  assert.equal(host1DashAfter.body.data.googleIntegration.connected, true);
  assert.equal(host1DashAfter.body.data.googleIntegration.connectedBy, 'Primary Host');

  // 5. Admin creates second Host account
  const host2Email = 'host2.login@platform.dev';
  const createHost2Res = await adminClient.post('admin/host/create', {
    name: 'Secondary Host',
    phone: '+91 9123456780',
    contactEmail: 'host2.contact@personal.org',
    email: host2Email,
    password: PASSWORD,
  });
  assert.equal(createHost2Res.status, 200);
  const host2Id = createHost2Res.body.data.id;

  // 6. Admin views and edits the Host accounts
  const listHostsRes = await adminClient.get('admin/hosts');
  assert.equal(listHostsRes.status, 200);
  assert.equal(listHostsRes.body.data.length, 2);

  // Admin edits Host 2
  const editHost2Res = await adminClient.post('admin/host/update', {
    id: host2Id,
    name: 'Secondary Host Updated',
    phone: '+91 9999988888',
  });
  assert.equal(editHost2Res.status, 200);
  assert.equal(editHost2Res.body.data.name, 'Secondary Host Updated');

  // Admin deactivates and reactivates Host 2
  const deactRes = await adminClient.post('admin/host/update', {
    id: host2Id,
    disabled: true,
  });
  assert.equal(deactRes.status, 200);
  assert.equal(deactRes.body.data.disabled, 1);

  const reactRes = await adminClient.post('admin/host/update', {
    id: host2Id,
    disabled: false,
  });
  assert.equal(reactRes.status, 200);
  assert.equal(reactRes.body.data.disabled, 0);

  // 7. Second Host logs in via public login page
  const host2Client = as();
  const host2Login = await host2Client.post('auth/login', {
    email: host2Email,
    password: PASSWORD,
  });
  assert.equal(host2Login.status, 200);
  assert.equal(host2Login.body.data.role, 'HOST');

  const host2Dash = await host2Client.get('host/dashboard');
  assert.equal(host2Dash.status, 200);
  assert.equal(host2Dash.body.data.googleIntegration.connected, true); // Shared across all hosts!
  assert.equal(host2Dash.body.data.assignments.length, 0); // Separate panel: only their own assignments

  // 8. Create Expert & Customer for booking
  const expertClient = as();
  await expertClient.post('auth/register', { name: 'Finance Pro', email: 'pro@test.dev', password: PASSWORD, role: 'EXPERT' });
  await expertClient.post('expert/profile', {
    headline: 'Chartered Financial Analyst',
    category_id: String(category._id),
    bio: 'Guiding smart investments and financial planning.',
    experience: 10,
    skills: ['Tax Planning'],
    languages: ['English'],
    timezone: 'Asia/Kolkata',
  });
  await expertClient.post('expert/services', { title: 'Tax Consultation', duration: 30, price: 30_000 });
  await expertClient.post('expert/availability', { ranges: [0, 1, 2, 3, 4, 5, 6].map((w) => ({ weekday: w, start_minute: 0, end_minute: 1440 })) });
  await expertClient.post('expert/submit', {});

  const expertDoc = await models.Expert.findOne();
  // Admin approves expert
  await adminClient.post('admin/expert', { id: String(expertDoc._id), status: 'APPROVED', note: 'Approved' });

  // Customer creates a booking
  const customerClient = as();
  await customerClient.post('auth/register', { name: 'Investor Client', email: 'client@test.dev', password: PASSWORD, role: 'CUSTOMER' });
  const date = tz.dateInZone(Math.floor(Date.now() / 1000) + 86_400, 'Asia/Kolkata');
  const service = expertDoc.services[0];
  const slotsRes = await customerClient.get(`slots?expert=${expertDoc._id}&service=${service._id}&date=${date}`);
  const slot = slotsRes.body.data[0];

  const bookRes = await customerClient.post('bookings', {
    expertId: String(expertDoc._id),
    serviceId: String(service._id),
    start: slot.start,
    note: 'Need review on tax strategy',
  });
  assert.equal(bookRes.status, 200);
  const bookingId = bookRes.body.data.id;

  // 9. Booking confirmed -> Enters the Sessions Pool
  await customerClient.post('payments/test', { bookingId });

  const bookingAfterPayment = await models.Booking.findById(bookingId).lean();
  assert.equal(bookingAfterPayment.status, 'CONFIRMED');
  assert.ok(bookingAfterPayment.meetLink);

  // Both hosts see the booking in the shared Sessions Pool
  const poolHost1 = await host1Client.get('host/pool');
  assert.equal(poolHost1.status, 200);
  const poolItem1 = poolHost1.body.data.find((p) => p.id === bookingId);
  assert.ok(poolItem1);
  assert.equal(poolItem1.is_claimed, false);

  const poolHost2 = await host2Client.get('host/pool');
  assert.equal(poolHost2.status, 200);
  const poolItem2 = poolHost2.body.data.find((p) => p.id === bookingId);
  assert.ok(poolItem2);
  assert.equal(poolItem2.is_claimed, false);

  // 10. Host 1 claims and joins the session from the pool (with confirmation)
  const joinPoolRes = await host1Client.post('host/pool/join', { bookingId });
  assert.equal(joinPoolRes.status, 200);
  assert.equal(joinPoolRes.body.data.ok, true);
  assert.ok(joinPoolRes.body.data.meetLink);
  const assignmentId = joinPoolRes.body.data.assignmentId;

  // Host 1 sees the meeting in their Host Panel (Assigned Meetings)
  const host1Dash = await host1Client.get('host/dashboard');
  assert.equal(host1Dash.status, 200);
  assert.equal(host1Dash.body.data.stats.total_assigned, 1);
  assert.equal(host1Dash.body.data.assignments[0].booking_id, bookingId);
  assert.equal(host1Dash.body.data.assignments[0].status, 'JOINED');

  // Host 2 sees the session as IN PROGRESS in the pool
  const poolHost2After = await host2Client.get('host/pool');
  const poolItem2After = poolHost2After.body.data.find((p) => p.id === bookingId);
  assert.ok(poolItem2After);
  assert.equal(poolItem2After.is_claimed, true);
  assert.equal(poolItem2After.is_in_progress, true);
  assert.equal(poolItem2After.host_name, 'Primary Host');

  // Host 2 attempts to claim the same session -> rejected with 409 (strictly 1 host per session)
  const host2TryJoin = await host2Client.post('host/pool/join', { bookingId });
  assert.equal(host2TryJoin.status, 409);

  // Host 2 still has 0 assigned meetings
  const host2DashAfter = await host2Client.get('host/dashboard');
  assert.equal(host2DashAfter.body.data.assignments.length, 0);

  // 11. Host 1 completes moderation and adds notes
  const completeRes = await host1Client.post(`host/assignments/${assignmentId}/status`, {
    status: 'COMPLETED',
    notes: 'Session conducted smoothly. Both parties adhered to professional guidelines.',
  });
  assert.equal(completeRes.status, 200);
  assert.equal(completeRes.body.data.status, 'COMPLETED');
  assert.equal(completeRes.body.data.notes, 'Session conducted smoothly. Both parties adhered to professional guidelines.');
  assert.ok(completeRes.body.data.leftAt);

  // 12. Role-based Isolation & Security
  const assignedClient = host1Client;
  const otherClient = host2Client;
  // Host cannot access Admin endpoints
  const hostTryAdmin = await assignedClient.post('admin/expert', { id: String(expertDoc._id), status: 'SUSPENDED' });
  assert.equal(hostTryAdmin.status, 403);

  // Host cannot access Expert endpoints
  const hostTryExpert = await assignedClient.post('expert/services', { title: 'Fake', duration: 15, price: 1000 });
  assert.equal(hostTryExpert.status, 403);

  // Customer cannot access Host endpoints
  const customerTryHost = await customerClient.get('host/dashboard');
  assert.equal(customerTryHost.status, 403);

  // Expert cannot access Host endpoints
  const expertTryHost = await expertClient.get('host/dashboard');
  assert.equal(expertTryHost.status, 403);

  // Unassigned host cannot view the booking
  const unassignedHostTryBooking = await otherClient.get(`bookings/${bookingId}`);
  assert.equal(unassignedHostTryBooking.status, 403);

  // Assigned host CAN view the booking detail
  const assignedHostBooking = await assignedClient.get(`bookings/${bookingId}`);
  assert.equal(assignedHostBooking.status, 200);
});
