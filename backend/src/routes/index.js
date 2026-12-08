import { Router } from 'express';
import auth from '../modules/auth/auth.routes.js';
import users from '../modules/users/user.routes.js';
import catalog from '../modules/catalog/catalog.routes.js';
import experts from '../modules/experts/expert.routes.js';
import bookings from '../modules/bookings/booking.routes.js';
import payments from '../modules/payments/payment.routes.js';
import reviews from '../modules/reviews/review.routes.js';
import tickets from '../modules/tickets/ticket.routes.js';
import workshops from '../modules/workshops/workshop.routes.js';
import notifications from '../modules/notifications/notification.routes.js';
import dashboard from '../modules/dashboard/dashboard.routes.js';
import admin from '../modules/admin/admin.routes.js';
import health from '../modules/health/health.routes.js';
import host from '../modules/host/host.routes.js';

const router = Router();
for (const module of [health, auth, users, catalog, experts, bookings, payments, reviews, tickets, workshops, notifications, dashboard, admin, host]) {
  router.use(module);
}
export default router;
