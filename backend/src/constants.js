export const ROLES = ['CUSTOMER', 'EXPERT', 'ADMIN', 'HOST'];

export const EXPERT_STATUS = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'SUSPENDED'];

export const BOOKING_STATUS = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'RESCHEDULED',
  'COMPLETED',
  'CANCELLED_BY_USER',
  'CANCELLED_BY_EXPERT',
  'CANCELLED_BY_ADMIN',
];
/** Paid, upcoming sessions. */
export const ACTIVE_BOOKING = ['CONFIRMED', 'RESCHEDULED'];
export const CANCELLED_BOOKING = ['CANCELLED_BY_USER', 'CANCELLED_BY_EXPERT', 'CANCELLED_BY_ADMIN'];
/** Statuses in which the Google Meet link may be shown. */
export const MEET_VISIBLE = [...ACTIVE_BOOKING, 'COMPLETED'];

export const PAYMENT_MODE = ['LIVE', 'TEST'];

export const TX_STATUS = [
  'PENDING', // created with the booking, no Razorpay order yet
  'PROCESSING', // Razorpay order created, waiting for the customer
  'SUCCESSFUL', // payment captured and booking confirmed
  'REVIEW_REQUIRED', // refund could not be completed automatically; needs a human
  'CANCELLED', // booking cancelled before payment
  'REFUND_PENDING', // refund owed / in flight
  'REFUNDED', // refund processed (refundAmount may be partial)
];
/** Transaction states where the customer's money has actually been captured. */
export const PAID_TX = ['SUCCESSFUL', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED'];

export const CALENDAR_STATUS = ['NOT_CREATED', 'PENDING', 'READY', 'SETUP_REQUIRED', 'CANCELLED'];

export const JOB_STATUS = ['PENDING', 'RUNNING', 'DONE', 'BLOCKED', 'SKIPPED'];
export const JOB_MAX_ATTEMPTS = 8;
export const REMINDER_OFFSETS = [86_400, 3_600, 600];

export const TICKET_STATUS = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

export const SESSION_COOKIE = 'ec_session';
