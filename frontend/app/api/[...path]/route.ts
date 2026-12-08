import { NextRequest } from "next/server";

const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:5000";

type Context = { params: Promise<{ path: string[] }> };

async function proxy(request: Request | NextRequest, context: Context) {
  const { path } = await context.params;
  const subpath = (path || []).join("/");
  const requestUrl = new URL(request.url);
  const targetUrl = `${BACKEND_URL}/api/${subpath}${requestUrl.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== "host" && lower !== "connection") {
      headers.set(key, value);
    }
  });

  // Ensure origin is set for backend CSRF check
  if (!headers.get("origin")) {
    headers.set("origin", requestUrl.origin || "http://localhost:3000");
  }

  const method = request.method;
  let body: BodyInit | null = null;
  if (method !== "GET" && method !== "HEAD") {
    body = await request.arrayBuffer();
  }

  try {
    const backendResponse = await fetch(targetUrl, {
      method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    backendResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie") {
        responseHeaders.set(key, value);
      }
    });

    // Forward all Set-Cookie headers from Express (e.g. ec_session)
    const rawCookies =
      typeof (backendResponse.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
        ? (backendResponse.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : [backendResponse.headers.get("set-cookie")].filter(Boolean);

    for (const cookie of rawCookies) {
      if (cookie) {
        responseHeaders.append("set-cookie", cookie);
      }
    }

    const responseBody = await backendResponse.arrayBuffer();

    return new Response(responseBody, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error(`Failed to proxy ${method} ${targetUrl} to backend:`, err);
    return new Response(
      JSON.stringify({
        error: `Could not connect to backend server at ${BACKEND_URL}. Please ensure the Express backend is running.`,
      }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const PATCH = proxy;
export const HEAD = proxy;
export const OPTIONS = proxy;
