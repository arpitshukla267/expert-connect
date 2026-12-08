import { z } from 'zod';
import { OBJECT_ID_RE } from '../../utils/ids.js';
import { isValidTimeZone } from '../../lib/zoned-time.js';

export const safeUrl = z
  .string()
  .max(2000)
  .refine((v) => !v || /^https:\/\//i.test(v), 'Use an https URL.');

export const expertInput = z.object({
  headline: z.string().trim().min(5).max(150),
  category_id: z.string().regex(OBJECT_ID_RE, 'Choose an active category.'),
  bio: z.string().trim().min(30).max(5000),
  experience: z.number().int().min(0).max(70),
  education: z.string().max(1000).default(''),
  companies: z.string().max(1000).default(''),
  certifications: z.string().max(1000).default(''),
  skills: z.array(z.string().trim().min(1).max(60)).max(20),
  languages: z.array(z.string().min(1).max(40)).min(1).max(10),
  photo: safeUrl.default(''),
  portfolio: safeUrl.default(''),
  timezone: z.string().refine(isValidTimeZone, 'Choose a valid timezone.').default('Asia/Kolkata'),
});

export const serviceInput = z.object({
  id: z.string().regex(OBJECT_ID_RE).optional(),
  title: z.string().trim().min(3).max(100),
  duration: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]),
  price: z.number().int().min(100).max(10_000_000), // paise
});

export const serviceRemoveInput = z.object({ id: z.string().regex(OBJECT_ID_RE) });

export const availabilityInput = z.object({
  ranges: z
    .array(
      z
        .object({
          weekday: z.number().int().min(0).max(6),
          start_minute: z.number().int().min(0).max(1439),
          end_minute: z.number().int().min(1).max(1440),
        })
        .refine((v) => v.end_minute > v.start_minute, 'End time must be after start time.'),
    )
    .max(21),
});

export const blockedInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(200).default(''),
  remove: z.boolean().default(false),
});
