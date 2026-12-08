import type {
  Expert,
  Settings,
  Category,
  Review,
  Workshop,
  Booking,
} from "@/lib/domain";

const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:5000";

type CatalogData = {
  experts: Expert[];
  categories: Category[];
  settings: Settings;
  workshops: Workshop[];
};

async function getCatalog(): Promise<CatalogData> {
  const res = await fetch(`${BACKEND_URL}/api/catalog`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to load catalog from backend: HTTP ${res.status}`);
  }
  const json = (await res.json()) as { data: CatalogData };
  return json.data;
}

export async function listExperts(
  _where?: string,
  _values?: (string | number)[],
): Promise<Expert[]> {
  try {
    const catalog = await getCatalog();
    return catalog.experts || [];
  } catch (err) {
    console.error("Error in listExperts:", err);
    return [];
  }
}

export async function expertBySlug(slug: string): Promise<Expert | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/experts/${encodeURIComponent(slug)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data: { expert: Expert } };
    return json.data?.expert || null;
  } catch (err) {
    console.error("Error in expertBySlug:", err);
    return null;
  }
}

export async function expertById(expertId: string, _publicOnly = true): Promise<Expert | null> {
  return expertBySlug(expertId);
}

export async function ownExpert(userId: string): Promise<Expert | null> {
  try {
    const catalog = await getCatalog();
    return catalog.experts.find((e) => e.user_id === userId) || null;
  } catch {
    return null;
  }
}

export async function platformSettings(): Promise<Settings> {
  const catalog = await getCatalog();
  return catalog.settings;
}

export async function listCategories(): Promise<Category[]> {
  const catalog = await getCatalog();
  return catalog.categories || [];
}

export async function expertReviews(idOrSlug: string): Promise<Review[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/experts/${encodeURIComponent(idOrSlug)}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data: { reviews: Review[] } };
    return json.data?.reviews || [];
  } catch (err) {
    console.error("Error in expertReviews:", err);
    return [];
  }
}

export async function listWorkshops(
  _where?: string,
  values?: (string | number)[],
): Promise<Workshop[]> {
  try {
    const catalog = await getCatalog();
    const workshops = catalog.workshops || [];
    if (values && values.length > 0 && typeof values[0] === "string") {
      const slug = values[0];
      const match = workshops.filter((w) => w.slug === slug);
      if (match.length) return match;
    }
    return workshops;
  } catch (err) {
    console.error("Error in listWorkshops:", err);
    return [];
  }
}

export async function listBookings(
  _where: string,
  _values: (string | number)[] = [],
): Promise<Booking[]> {
  return [];
}
