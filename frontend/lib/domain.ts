export type Role = "CUSTOMER" | "EXPERT" | "ADMIN" | "HOST";
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone: string;
  city: string;
  contact_email?: string;
  created_at: number;
};
export type Settings = {
  id: string;
  brand: string;
  commission_bps: number;
  fee_bps: number;
  tax_bps: number;
  reschedule_hours: number;
  full_refund_hours: number;
  partial_refund_hours: number;
  partial_refund_percent: number;
  support_email: string;
};
export type Category = { id: string; name: string; slug: string; enabled: number };
export type Service = {
  id: string;
  expert_id: string;
  title: string;
  duration: number;
  price: number;
  enabled: number;
};
export type Availability = {
  id: string;
  expert_id: string;
  weekday: number;
  start_minute: number;
  end_minute: number;
};
export type Expert = {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  headline: string;
  category_id: string;
  category: string;
  bio: string;
  experience: number;
  education: string;
  companies: string;
  certifications: string;
  skills: string[];
  languages: string[];
  photo: string;
  portfolio: string;
  timezone: string;
  status: string;
  approval_note: string;
  commission_bps: number | null;
  rating: number;
  review_count: number;
  sessions: number;
  price: number;
  services: Service[];
  availability: Availability[];
};
export type Booking = {
  id: string;
  customer_id: string;
  expert_id: string;
  service_id: string;
  start_at: number;
  end_at: number;
  status: string;
  note: string;
  amount: number;
  fee: number;
  tax: number;
  total: number;
  commission: number;
  expires_at: number;
  payment_mode: string;
  meet_link: string | null;
  calendar_event_id: string | null;
  calendar_status: string;
  created_at: number;
  updated_at: number;
  expert_name: string;
  expert_slug: string;
  customer_name: string;
  service_title: string;
  payment_status?: string;
  review_id?: string;
};
export type Review = {
  id: string;
  rating: number;
  body: string;
  name: string;
  created_at: number;
  hidden: number;
};
export type Workshop = {
  id: string;
  slug: string;
  expert_id: string;
  expert_name: string;
  title: string;
  description: string;
  start_at: number;
  duration: number;
  price: number;
  capacity: number;
  published: number;
  booked: number;
};
export type Ledger = {
  id: string;
  booking_id: string;
  expert_id: string;
  expert_name: string;
  gross: number;
  commission: number;
  net: number;
  status: string;
  mode: string;
  created_at: number;
};
export type Ticket = {
  id: string;
  user_id: string;
  name: string;
  subject: string;
  message: string;
  status: string;
  reply: string;
  created_at: number;
};
export type Notification = {
  id: string;
  title: string;
  body: string;
  read: number;
  created_at: number;
};
export type Dashboard = {
  user: User;
  settings: Settings;
  categories: Category[];
  expert: Expert | null;
  bookings: Booking[];
  experts: Expert[];
  users: User[];
  hosts?: (User & { disabled?: number; contact_email?: string })[];
  ledger: Ledger[];
  notifications: Notification[];
  tickets: Ticket[];
  workshops: Workshop[];
  saved: Expert[];
  reviews: Review[];
  blocked: { id: string; date: string; reason: string }[];
  passes: {
    id: string;
    title: string;
    start_at: number;
    status: string;
    amount: number;
    mode: string;
  }[];
  jobs: { id: string; type: string; status: string; error: string | null }[];
  integrations: { testMode: boolean; payments: boolean; calendar: boolean; email: boolean };
  payouts: { id: string; expert_name: string; amount: number; status: string; reference: string }[];
};
export type HostAssignment = {
  id: string;
  booking_id: string;
  host_id: string;
  status: string;
  joined_at: number | null;
  left_at: number | null;
  notes: string;
  created_at: number;
  booking: {
    id: string;
    start_at: number;
    end_at: number;
    status: string;
    service_title: string;
    expert_name: string;
    customer_name: string;
    meet_link: string | null;
    calendar_status: string;
  };
};
export type PoolSession = {
  id: string;
  service_title: string;
  expert_name: string;
  customer_name: string;
  start_at: number;
  end_at: number;
  status: string;
  meet_link: string | null;
  host_id: string | null;
  host_name: string | null;
  is_claimed: boolean;
  is_claimed_by_me: boolean;
  is_in_progress: boolean;
  is_live: boolean;
  is_upcoming: boolean;
};
export type HostDashboard = {
  user: User;
  settings: Settings;
  assignments: HostAssignment[];
  pool?: PoolSession[];
  stats: {
    total_assigned: number;
    active: number;
    completed: number;
    pool_available?: number;
  };
  googleIntegration?: {
    connected: boolean;
    connectedBy: string | null;
    isFirstHost: boolean;
    calendarId: string;
  };
};
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(paise / 100);
// Keep calendar badges consistent across server and browser time zones.
export const dateDay = (seconds: number) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" }).format(
    new Date(seconds * 1000),
  );
export const dateMonth = (seconds: number) =>
  new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).format(
    new Date(seconds * 1000),
  );
export const dateTime = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
export const roleHome = (role: Role) =>
  role === "ADMIN" ? "/admin" : role === "HOST" ? "/dashboard/host" : `/dashboard/${role === "EXPERT" ? "expert" : "customer"}`;
