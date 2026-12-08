import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { randomBytes, pbkdf2Sync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { experts as samples } from "../lib/marketplace.ts";
const root = resolve(import.meta.dirname, "..");
process.chdir(root);
if (!existsSync("dist/server/wrangler.json"))
  throw new Error("Run npm run build before npm run setup:local.");
mkdirSync(".wrangler", { recursive: true });
mkdirSync("../outputs", { recursive: true });
const vars = existsSync(".dev.vars") ? readFileSync(".dev.vars", "utf8") : "";
const password =
  vars.match(/^LOCAL_DEMO_PASSWORD="?([^"\n]+)/m)?.[1] ||
  `Local-${randomBytes(12).toString("base64url")}`;
if (!vars.includes("LOCAL_DEMO_PASSWORD"))
  writeFileSync(".dev.vars", `${vars}\nLOCAL_TEST_MODE=true\nLOCAL_DEMO_PASSWORD="${password}"\n`, {
    mode: 0o600,
  });
const hash = `pbkdf2:100000:local-demo-salt:${pbkdf2Sync(password, "local-demo-salt", 100000, 32, "sha256").toString("hex")}`;
const state = existsSync(".wrangler/setup-state.json")
  ? JSON.parse(readFileSync(".wrangler/setup-state.json", "utf8"))
  : { migrations: [] };
function execute(file) {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./scripts/sites-env.mjs",
      "./node_modules/wrangler/bin/wrangler.js",
      "d1",
      "execute",
      "DB",
      "--local",
      "--config",
      "dist/server/wrangler.json",
      "--persist-to",
      ".wrangler/state",
      "--file",
      file,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0)
    throw new Error(`Local database setup failed: ${result.stderr}\n${result.stdout}`);
}
for (const file of readdirSync("drizzle")
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  if (state.migrations.includes(file)) continue;
  execute(`drizzle/${file}`);
  state.migrations.push(file);
  writeFileSync(".wrangler/setup-state.json", JSON.stringify(state));
  console.log(`Applied ${file}`);
}
const sql = [];
const quote = (v) =>
  v === null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`;
function insert(table, values) {
  sql.push(
    `INSERT OR IGNORE INTO ${table}(${Object.keys(values).join(",")}) VALUES(${Object.values(values).map(quote).join(",")});`,
  );
}
const now = Math.floor(Date.now() / 1000),
  slug = (s) => s.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
insert("settings", {
  id: "platform",
  brand: "ExpertConnect",
  commission_bps: 1500,
  fee_bps: 500,
  tax_bps: 1800,
  reschedule_hours: 12,
  full_refund_hours: 24,
  partial_refund_hours: 6,
  partial_refund_percent: 50,
  support_email: "support@expertconnect.local",
});
const categories = [
  "Business",
  "Design",
  "Technology",
  "Finance",
  "Marketing",
  "Career",
  "Legal",
  "Wellness",
  "Education",
  "Leadership",
];
for (const name of categories)
  insert("categories", { id: `cat-${slug(name)}`, name, slug: slug(name) });
for (const [id, name, email, role] of [
  ["demo-admin", "Platform Admin", "admin@expertconnect.local", "ADMIN"],
  ["demo-customer", "Priya Sharma", "user@expertconnect.local", "CUSTOMER"],
])
  insert("users", {
    id,
    name,
    email,
    role,
    password_hash: hash,
    phone: "",
    city: "Mumbai",
    created_at: now,
  });
const extra = [
  ["Kabir Shah", "Marketing", "Growth marketing & brand strategy"],
  ["Ananya Rao", "Career", "Career clarity & interview preparation"],
  ["Vikram Malhotra", "Legal", "Contracts & business legal guidance"],
  ["Ishita Jain", "Wellness", "Mindful habits & workplace wellbeing"],
  ["Arjun Nair", "Education", "Learning strategies & study planning"],
  ["Sana Ali", "Leadership", "People management & leadership"],
  ["Dev Patel", "Business", "Business models & operations"],
  ["Tara Menon", "Design", "Brand identity & visual communication"],
  ["Aditya Sen", "Technology", "Cloud architecture & engineering"],
  ["Riya Bansal", "Finance", "Financial literacy & budgeting"],
  ["Neel Joshi", "Marketing", "Content strategy & storytelling"],
  ["Kavya Desai", "Career", "Career transitions & confidence"],
  ["Rahul Khanna", "Legal", "Startup compliance & documentation"],
  ["Maya Thomas", "Wellness", "Work-life balance & positive routines"],
  ["Zoya Ahmed", "Education", "Learning design & teaching"],
  ["Karan Sinha", "Leadership", "Team building & management"],
];
const profiles = [
  ...samples,
  ...extra.map(([name, category, role], i) => ({
    name,
    category,
    role,
    price: 599 + i * 50,
    experience: 6 + (i % 9),
    languages: "English, Hindi",
    skills: [category, "Practical planning", "Mentoring"],
    photo: "",
    description: `I help people make confident progress in ${role.toLowerCase()}. Bring your questions and we will work through them together, identify practical next steps and create a plan you can use after our conversation.`,
  })),
];
for (const [i, p] of profiles.entries()) {
  const eid = `demo-expert-${i + 1}`,
    uid = `demo-consultant-${i + 1}`;
  insert("users", {
    id: uid,
    name: p.name,
    email: i === 0 ? "aarav@expertconnect.local" : `${slug(p.name)}@expertconnect.local`,
    password_hash: hash,
    role: "EXPERT",
    city: "India",
    created_at: now + i,
  });
  insert("experts", {
    id: eid,
    user_id: uid,
    slug: slug(p.name),
    headline: p.role,
    category_id: `cat-${slug(p.category)}`,
    bio: `${p.description}\n\nEvery conversation starts with your goals. We can review what you have already tried, explore your options and agree on practical next steps. You are welcome to bring a document, a project or simply a question.\n\nThis is a demonstration consultant profile for the local platform.`,
    experience: p.experience,
    education: "Demonstration educational background",
    companies: `${p.experience} years of experience in ${p.category.toLowerCase()} · Demo profile`,
    certifications: "Credentials can be added by the consultant and reviewed by the platform.",
    skills: JSON.stringify(p.skills),
    languages: JSON.stringify(p.languages.split(", ")),
    photo: p.photo,
    timezone: "Asia/Kolkata",
    status: "APPROVED",
    created_at: now + i,
    updated_at: now,
  });
  for (const duration of [15, 30, 45, 60])
    insert("services", {
      id: `${eid}-${duration}`,
      expert_id: eid,
      title:
        duration === 15
          ? "Quick clarity"
          : duration === 30
            ? "Focused consultation"
            : duration === 45
              ? "Deep-dive session"
              : "Extended working session",
      duration,
      price: Math.round((p.price * 100 * duration) / 30),
    });
  for (let day = 0; day < 7; day++)
    insert("availability", {
      id: `${eid}-day-${day}`,
      expert_id: eid,
      weekday: day,
      start_minute: 600,
      end_minute: 1260,
    });
  if (i < 4) {
    const bid = `demo-completed-${i + 1}`,
      amount = p.price * 100,
      fee = Math.round(amount * 0.05),
      tax = Math.round((amount + fee) * 0.18),
      commission = Math.round(amount * 0.15),
      start = now - 86400 * (i + 2);
    insert("bookings", {
      id: bid,
      customer_id: "demo-customer",
      expert_id: eid,
      service_id: `${eid}-30`,
      start_at: start,
      end_at: start + 1800,
      status: "COMPLETED",
      note: "Sample completed consultation for exploring your dashboard.",
      amount,
      fee,
      tax,
      total: amount + fee + tax,
      commission,
      expires_at: start - 1800,
      payment_mode: "TEST",
      created_at: start - 86400,
      updated_at: start + 1800,
    });
    insert("payments", {
      id: `${bid}-payment`,
      booking_id: bid,
      provider_payment_id: `test_${bid}`,
      amount: amount + fee + tax,
      status: "SUCCESSFUL",
      mode: "TEST",
      created_at: start,
    });
    insert("ledger", {
      id: `${bid}-ledger`,
      booking_id: bid,
      expert_id: eid,
      gross: amount,
      commission,
      net: amount - commission,
      status: "AVAILABLE",
      mode: "TEST",
      created_at: start,
    });
    insert("booking_history", {
      id: `${bid}-history`,
      booking_id: bid,
      status: "COMPLETED",
      detail: "Demo session completed",
      created_at: start + 1800,
    });
    if (i < 3)
      insert("reviews", {
        id: `demo-review-${i + 1}`,
        booking_id: bid,
        customer_id: "demo-customer",
        expert_id: eid,
        rating: 5,
        body: [
          "A focused conversation that helped me turn a big question into a practical plan. Sample review.",
          "Thoughtful feedback and clear next steps for my portfolio. Sample review.",
          "The architecture discussion made my choices much clearer. Sample review.",
        ][i],
        created_at: start + 3600,
      });
  }
}
for (const [i, title] of [
  "Build a fundable startup story",
  "Design a portfolio that opens doors",
  "Make better engineering decisions",
  "Know your numbers. Grow with confidence.",
  "Find your next career direction",
].entries())
  insert("workshops", {
    id: `demo-workshop-${i + 1}`,
    slug: slug(title),
    expert_id: `demo-expert-${i === 4 ? 6 : i + 1}`,
    title,
    description:
      "Join a practical small-group conversation with room for questions, examples and a fresh perspective. We will explore the core ideas together, work through a real-world example and leave time for your questions. This is a local demonstration workshop.",
    start_at: now + 86400 * (7 + i * 2),
    duration: 60,
    price: 44900 + i * 5000,
    capacity: 20,
    published: 1,
    created_at: now,
  });
insert("favourites", {
  id: "demo-favourite",
  user_id: "demo-customer",
  expert_id: "demo-expert-2",
});
writeFileSync(".wrangler/seed.sql", sql.join("\n"), { mode: 0o600 });
execute(".wrangler/seed.sql");
writeFileSync(
  "../outputs/local-access.md",
  `# ExpertConnect local access\n\nOpen http://localhost:5173/\n\n| Account | Email |\n| --- | --- |\n| Platform admin | admin@expertconnect.local |\n| Consultant (Aarav) | aarav@expertconnect.local |\n| Customer | user@expertconnect.local |\n\nShared local demo password: \`${password}\`\n\nThese accounts and profiles are only for local testing. Local test checkout does not charge money, send email or create Google Meet links. Data persists in the local database.\n`,
  { mode: 0o600 },
);
console.log(
  "Local setup complete: 20 consultants, 10 categories, 5 workshops. Demo logins are saved in outputs/local-access.md.",
);
