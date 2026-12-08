import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(),
  phone: text("phone").notNull().default(""),
  city: text("city").notNull().default(""),
  disabled: integer("disabled").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});
export const sessions = sqliteTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  hits: integer("hits").notNull(),
  expiresAt: integer("expires_at").notNull(),
});
export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  enabled: integer("enabled").notNull().default(1),
});
export const experts = sqliteTable(
  "experts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id),
    slug: text("slug").notNull().unique(),
    headline: text("headline").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    bio: text("bio").notNull().default(""),
    experience: integer("experience").notNull().default(0),
    education: text("education").notNull().default(""),
    companies: text("companies").notNull().default(""),
    certifications: text("certifications").notNull().default(""),
    skills: text("skills").notNull().default("[]"),
    languages: text("languages").notNull().default('["English"]'),
    photo: text("photo").notNull().default(""),
    portfolio: text("portfolio").notNull().default(""),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    status: text("status").notNull().default("SUBMITTED"),
    approvalNote: text("approval_note").notNull().default(""),
    commissionBps: integer("commission_bps"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("experts_category_status").on(t.categoryId, t.status)],
);
export const services = sqliteTable(
  "services",
  {
    id: text("id").primaryKey(),
    expertId: text("expert_id")
      .notNull()
      .references(() => experts.id),
    title: text("title").notNull(),
    duration: integer("duration").notNull(),
    price: integer("price").notNull(),
    enabled: integer("enabled").notNull().default(1),
  },
  (t) => [index("services_expert").on(t.expertId)],
);
export const availability = sqliteTable(
  "availability",
  {
    id: text("id").primaryKey(),
    expertId: text("expert_id")
      .notNull()
      .references(() => experts.id),
    weekday: integer("weekday").notNull(),
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
  },
  (t) => [index("availability_expert").on(t.expertId)],
);
export const blockedDates = sqliteTable(
  "blocked_dates",
  {
    id: text("id").primaryKey(),
    expertId: text("expert_id")
      .notNull()
      .references(() => experts.id),
    date: text("date").notNull(),
    reason: text("reason").notNull().default(""),
  },
  (t) => [uniqueIndex("blocked_expert_date").on(t.expertId, t.date)],
);
export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    customerId: text("customer_id")
      .notNull()
      .references(() => users.id),
    expertId: text("expert_id")
      .notNull()
      .references(() => experts.id),
    serviceId: text("service_id")
      .notNull()
      .references(() => services.id),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    status: text("status").notNull(),
    note: text("note").notNull().default(""),
    amount: integer("amount").notNull(),
    fee: integer("fee").notNull(),
    tax: integer("tax").notNull(),
    total: integer("total").notNull(),
    commission: integer("commission").notNull(),
    expiresAt: integer("expires_at").notNull(),
    paymentMode: text("payment_mode").notNull(),
    meetLink: text("meet_link"),
    calendarEventId: text("calendar_event_id"),
    calendarStatus: text("calendar_status").notNull().default("NOT_CREATED"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("bookings_expert_time").on(t.expertId, t.startAt, t.endAt),
    index("bookings_customer").on(t.customerId),
  ],
);
export const bookingHistory = sqliteTable("booking_history", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id")
    .notNull()
    .references(() => bookings.id),
  actorId: text("actor_id"),
  status: text("status").notNull(),
  detail: text("detail").notNull(),
  createdAt: integer("created_at").notNull(),
});
export const payments = sqliteTable("payments", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id")
    .notNull()
    .unique()
    .references(() => bookings.id),
  orderId: text("order_id").unique(),
  providerPaymentId: text("provider_payment_id").unique(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("INR"),
  status: text("status").notNull(),
  mode: text("mode").notNull(),
  refundAmount: integer("refund_amount").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});
export const ledger = sqliteTable("ledger", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id")
    .notNull()
    .unique()
    .references(() => bookings.id),
  expertId: text("expert_id")
    .notNull()
    .references(() => experts.id),
  gross: integer("gross").notNull(),
  commission: integer("commission").notNull(),
  net: integer("net").notNull(),
  status: text("status").notNull(),
  mode: text("mode").notNull(),
  createdAt: integer("created_at").notNull(),
});
export const payouts = sqliteTable("payouts", {
  id: text("id").primaryKey(),
  expertId: text("expert_id")
    .notNull()
    .references(() => experts.id),
  amount: integer("amount").notNull(),
  status: text("status").notNull(),
  reference: text("reference").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});
export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id")
      .notNull()
      .unique()
      .references(() => bookings.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => users.id),
    expertId: text("expert_id")
      .notNull()
      .references(() => experts.id),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    hidden: integer("hidden").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("reviews_expert").on(t.expertId)],
);
export const favourites = sqliteTable(
  "favourites",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    expertId: text("expert_id")
      .notNull()
      .references(() => experts.id),
  },
  (t) => [uniqueIndex("favourite_pair").on(t.userId, t.expertId)],
);
export const workshops = sqliteTable("workshops", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  expertId: text("expert_id")
    .notNull()
    .references(() => experts.id),
  title: text("title").notNull(),
  description: text("description").notNull(),
  startAt: integer("start_at").notNull(),
  duration: integer("duration").notNull(),
  price: integer("price").notNull(),
  capacity: integer("capacity").notNull(),
  published: integer("published").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});
export const workshopBookings = sqliteTable(
  "workshop_bookings",
  {
    id: text("id").primaryKey(),
    workshopId: text("workshop_id")
      .notNull()
      .references(() => workshops.id),
    customerId: text("customer_id")
      .notNull()
      .references(() => users.id),
    status: text("status").notNull(),
    amount: integer("amount").notNull(),
    mode: text("mode").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("workshop_customer").on(t.workshopId, t.customerId)],
);
export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    read: integer("read").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("notifications_user").on(t.userId)],
);
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    resourceId: text("resource_id").notNull(),
    status: text("status").notNull().default("PENDING"),
    runAt: integer("run_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("job_resource_type").on(t.type, t.resourceId),
    index("jobs_due").on(t.status, t.runAt),
  ],
);
export const tickets = sqliteTable("tickets", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("OPEN"),
  reply: text("reply").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});
export const settings = sqliteTable("settings", {
  id: text("id").primaryKey(),
  brand: text("brand").notNull(),
  commissionBps: integer("commission_bps").notNull(),
  feeBps: integer("fee_bps").notNull(),
  taxBps: integer("tax_bps").notNull(),
  rescheduleHours: integer("reschedule_hours").notNull(),
  fullRefundHours: integer("full_refund_hours").notNull(),
  partialRefundHours: integer("partial_refund_hours").notNull(),
  partialRefundPercent: integer("partial_refund_percent").notNull(),
  supportEmail: text("support_email").notNull(),
});
