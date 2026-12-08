import { z } from 'zod';
import { OBJECT_ID_RE } from '../../utils/ids.js';

export const bookingInput = z.object({
  expertId: z.string().regex(OBJECT_ID_RE, 'Expert is not available.'),
  serviceId: z.string().regex(OBJECT_ID_RE, 'Service not found.'),
  start: z.number().int().positive(),
  note: z.string().max(2000).default(''),
});

export const bookingActionInput = z.object({
  action: z.enum(['cancel', 'reschedule', 'complete']),
  start: z.number().int().positive().optional(),
  reason: z.string().max(500).optional(),
});
