import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const base = "http://localhost:5173",
  password = readFileSync(".dev.vars", "utf8").match(/^LOCAL_DEMO_PASSWORD="?([^"\n]+)/m)?.[1];
const checks = [];
function client() {
  let cookie = "";
  return async function request(path, body, status = 200) {
    const res = await fetch(`${base}/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Origin: base,
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const result = await res.json();
    assert.equal(res.status, status, `${path}: ${JSON.stringify(result)}`);
    return result.data ?? result;
  };
}
const admin = client(),
  customer = client(),
  expert = client(),
  outsider = client(),
  applicant = client();
await admin("auth/login", { email: "admin@expertconnect.local", password });
await customer("auth/login", { email: "user@expertconnect.local", password });
await expert("auth/login", { email: "aarav@expertconnect.local", password });
checks.push("All three account roles can sign in.");
const catalog = await customer("catalog");
assert.equal(catalog.experts.filter((e) => e.id.startsWith("demo-")).length, 20);
assert.equal(catalog.categories.length, 10);
assert.equal(catalog.workshops.length, 5);
checks.push("Database returns 20 demo consultants, 10 categories and 5 workshops.");
await customer("admin/settings", { ...catalog.settings, brand: "Forbidden" }, 403);
await customer("expert/services", { title: "Invalid", duration: 30, price: 10000 }, 403);
await outsider("dashboard", undefined, 401);
checks.push("Customer cannot access consultant/admin actions; anonymous dashboard is protected.");
const suffix = randomUUID().slice(0, 8),
  testEmail = `qa-${suffix}@example.test`;
await outsider("auth/register", {
  name: "QA Customer",
  email: testEmail,
  password: "Testing-only-12345",
  role: "CUSTOMER",
});
await applicant("auth/register", {
  name: "QA Consultant",
  email: `consultant-${suffix}@example.test`,
  password: "Testing-only-12345",
  role: "EXPERT",
});
const draft = (await applicant("dashboard")).expert;
assert.equal(draft.status, "DRAFT");
assert(!(await customer("catalog")).experts.some((e) => e.id === draft.id));
const profile = {
  headline: "Product planning and growth",
  category_id: catalog.categories[0].id,
  bio: "A detailed consultant profile used to verify the onboarding and approval workflow.",
  experience: 8,
  education: "Demo university",
  companies: "Demo company",
  certifications: "",
  skills: ["Planning"],
  languages: ["English"],
  photo: "",
  portfolio: "",
  timezone: "Asia/Kolkata",
};
await applicant("expert/profile", profile);
await applicant("expert/services", { title: "Planning session", duration: 30, price: 50000 });
await applicant("expert/availability", {
  ranges: [{ weekday: 1, start_minute: 600, end_minute: 1080 }],
});
await applicant("expert/submit", {});
await admin("admin/expert", { id: draft.id, status: "APPROVED", note: "QA approval" });
assert((await customer("catalog")).experts.some((e) => e.id === draft.id));
await applicant("expert/profile", { ...profile, bio: `${profile.bio} Updated profile.` });
assert.equal((await applicant("dashboard")).expert.status, "SUBMITTED");
await admin("admin/expert", {
  id: draft.id,
  status: "SUSPENDED",
  note: "QA profile hidden after verification.",
});
checks.push("Consultant onboarding, approval, edit review and suspension work.");
const e = catalog.experts.find((e) => e.id === "demo-expert-1"),
  service = e.services.find((s) => s.duration === 30),
  date = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
let slots = await customer(`slots?expert=${e.id}&service=${service.id}&date=${date}`);
assert(slots.length > 4);
const start = slots[0].start,
  body = { expertId: e.id, serviceId: service.id, start, note: "QA session", amount: 1, total: 1 };
// Two independent HTTP requests compete for one reservation. Database protection must select one winner.
const race = await Promise.allSettled([customer("bookings", body), customer("bookings", body)]);
assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
const loser = race.find((r) => r.status === "rejected");
assert.equal(loser.reason.actual, 409);
const first = race.find((r) => r.status === "fulfilled").value;
assert.equal(first.amount, service.price);
assert(first.total > service.price);
await outsider("bookings", body, 409);
await outsider(`bookings/${first.id}`, undefined, 403);
await applicant(`bookings/${first.id}`, undefined, 403);
await expert("payments/test", { bookingId: first.id }, 403);
checks.push(
  "Prices are server-calculated; slot collisions and cross-account booking access are blocked.",
);
await customer(
  "reviews",
  { bookingId: first.id, rating: 5, body: "Not a completed session." },
  403,
);
await customer("payments/test", { bookingId: first.id });
await customer("payments/test", { bookingId: first.id });
let detail = await customer(`bookings/${first.id}`);
assert.equal(detail.booking.status, "CONFIRMED");
assert.equal(detail.payment.status, "SUCCESSFUL");
assert.equal(detail.booking.meet_link, null);
assert.equal((await expert("dashboard")).ledger.filter((l) => l.booking_id === first.id).length, 1);
checks.push(
  "Test checkout is idempotent; only one earnings entry is recorded, without a fake Meet link.",
);
slots = await customer(
  `slots?expert=${e.id}&service=${service.id}&date=${date}&exclude=${first.id}`,
);
const newTime = slots.find((s) => s.start > start + 3600);
await customer(`bookings/${first.id}/action`, { action: "reschedule", start: newTime.start });
assert.equal((await customer(`bookings/${first.id}`)).booking.start_at, newTime.start);
await customer(`bookings/${first.id}/action`, { action: "cancel" });
detail = await customer(`bookings/${first.id}`);
assert.equal(detail.booking.status, "CANCELLED_BY_USER");
assert.equal(detail.payment.status, "REFUNDED");
assert.equal(detail.payment.refund_amount, first.total);
checks.push("Rescheduling updates the time; advance cancellation records the full test refund.");
await customer("favourites", { expertId: e.id, saved: true });
assert((await customer("dashboard")).saved.some((s) => s.id === e.id));
await customer("favourites", { expertId: e.id, saved: false });
await outsider("profile", { name: "QA Updated Customer", phone: "", city: "Pune" });
assert.equal((await outsider("dashboard")).user.city, "Pune");
await outsider("tickets", {
  subject: "QA support request",
  message: "Please confirm the local support workflow.",
});
assert((await admin("dashboard")).tickets.some((t) => t.subject === "QA support request"));
checks.push("Saved experts, account changes and support requests persist in the database.");
const w = catalog.workshops[0];
await outsider("workshops/book", { id: w.id });
assert((await outsider("dashboard")).passes.some((p) => p.title === w.title));
await outsider("workshops/book", { id: w.id }, 409);
checks.push("Workshop seats persist and duplicate reservations are rejected.");
await outsider("auth/logout", {});
await outsider("dashboard", undefined, 401);
checks.push("Signing out invalidates the session.");
// Hide only the temporary QA accounts; the seeded demo accounts remain unchanged.
const accounts = (await admin("dashboard")).users.filter((u) => u.email.includes(suffix));
for (const u of accounts) await admin("admin/user", { id: u.id, disabled: true });
writeFileSync(
  "../outputs/verification.md",
  `# Local verification\n\n${new Date().toISOString()}\n\n${checks.map((c) => `- Passed: ${c}`).join("\n")}\n\nLive payment capture, external email and Google Calendar are not tested without provider credentials.\n`,
);
console.log(checks.map((c) => `PASS ${c}`).join("\n"));
