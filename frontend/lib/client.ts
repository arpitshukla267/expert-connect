export async function api<T = unknown>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const result = (await response.json()) as { data: T; error?: string };
  if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
  return result.data;
}
