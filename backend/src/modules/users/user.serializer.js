import { toSec } from '../../utils/time.js';

/** The `User` shape the frontend expects (lib/domain.ts). `doc` may be a lean document or a Mongoose document. */
export function serializeUser(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    phone: doc.phone ?? '',
    city: doc.city ?? '',
    contact_email: doc.contactEmail ?? '',
    created_at: toSec(doc.createdAt),
  };
}

/** Admin list rows also carry `disabled` as 0/1, matching the previous API. */
export const serializeAdminUser = (doc) => ({ ...serializeUser(doc), disabled: doc.disabled ? 1 : 0 });
