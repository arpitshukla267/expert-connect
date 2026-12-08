import { Category } from '../../models/index.js';

export const serializeCategory = (c) => ({ id: String(c._id), name: c.name, slug: c.slug, enabled: c.enabled ? 1 : 0 });

export async function listCategories() {
  const rows = await Category.find().sort({ name: 1 }).lean();
  return rows.map(serializeCategory);
}
