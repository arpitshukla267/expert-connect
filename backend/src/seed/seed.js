// npm run seed          → settings, categories and the admin account (from ADMIN_EMAIL / ADMIN_PASSWORD)
// npm run seed:demo     → also a demo customer and sample experts (refused in production)
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Category, Expert, User } from '../models/index.js';
import { hashPassword } from '../lib/security.js';
import { slugify } from '../utils/text.js';
import { DEFAULT_SETTINGS } from '../modules/settings/settings.service.js';
import { Settings } from '../models/index.js';

const CATEGORIES = ['Business', 'Design', 'Technology', 'Finance', 'Marketing', 'Career', 'Legal', 'Wellness', 'Education', 'Leadership'];

const DEMO_EXPERTS = [
  ['Aarav Mehta', 'Business', 'Startup & product strategy', 899, 12],
  ['Kabir Shah', 'Marketing', 'Growth marketing & brand strategy', 649, 9],
  ['Ananya Rao', 'Career', 'Career clarity & interview preparation', 699, 8],
  ['Vikram Malhotra', 'Legal', 'Contracts & business legal guidance', 999, 14],
  ['Ishita Jain', 'Wellness', 'Mindful habits & workplace wellbeing', 599, 7],
  ['Aditya Sen', 'Technology', 'Cloud architecture & engineering', 1099, 13],
];
const SERVICE_TITLES = { 15: 'Quick clarity', 30: 'Focused consultation', 45: 'Deep-dive session', 60: 'Extended working session' };

async function upsertUser({ name, email, role, password, city = '' }) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) return existing;
  return User.create({ name, email, role, city, passwordHash: await hashPassword(password) });
}

await connectDatabase();
await Settings.updateOne(
  { _id: "platform" },
  { $setOnInsert: structuredClone(DEFAULT_SETTINGS) },
  { upsert: true },
);
for (const name of CATEGORIES) await Category.updateOne({ slug: slugify(name) }, { $setOnInsert: { name, enabled: true } }, { upsert: true });
console.log(`✔ settings and ${CATEGORIES.length} categories`);

if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
  if (env.ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
  await upsertUser({ name: 'Platform Admin', email: env.ADMIN_EMAIL, role: 'ADMIN', password: env.ADMIN_PASSWORD });
  console.log(`✔ admin account ${env.ADMIN_EMAIL}`);
} else {
  console.log('• ADMIN_EMAIL / ADMIN_PASSWORD not set — no admin created');
}

if (process.argv.includes('--demo')) {
  if (env.isProd) throw new Error('Refusing to seed demo data in production.');
  const password = env.DEMO_PASSWORD || `Demo-${crypto.randomBytes(9).toString('base64url')}`;
  await upsertUser({ name: 'Priya Sharma', email: 'user@expertconnect.local', role: 'CUSTOMER', password, city: 'Mumbai' });

  for (const [name, categoryName, headline, rupeesPer30, years] of DEMO_EXPERTS) {
    const user = await upsertUser({ name, email: `${slugify(name)}@expertconnect.local`, role: 'EXPERT', password, city: 'India' });
    if (await Expert.exists({ userId: user._id })) continue;
    const category = await Category.findOne({ slug: slugify(categoryName) });
    await Expert.create({
      userId: user._id,
      slug: slugify(name),
      headline,
      categoryId: category._id,
      bio: `I help people make confident progress in ${headline.toLowerCase()}. Bring your questions and we will work through them together and agree on practical next steps.`,
      experience: years,
      skills: [categoryName, 'Practical planning', 'Mentoring'],
      languages: ['English', 'Hindi'],
      timezone: 'Asia/Kolkata',
      status: 'APPROVED',
      services: [15, 30, 45, 60].map((duration) => ({
        title: SERVICE_TITLES[duration],
        duration,
        price: Math.round((rupeesPer30 * 100 * duration) / 30), // paise
      })),
      availability: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMinute: 600, endMinute: 1260 })), // 10:00–21:00
    });
  }
  console.log(`✔ demo customer + ${DEMO_EXPERTS.length} experts. Password for every demo account: ${password}`);
  console.log('  (demo accounts: user@expertconnect.local and <expert-name>@expertconnect.local)');
}

await disconnectDatabase();
