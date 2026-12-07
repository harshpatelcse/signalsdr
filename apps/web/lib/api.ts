export const DIRECT_API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
export const API_BASE = DIRECT_API_BASE;
const TOKEN_STORAGE_KEY = "signalsdr_access_token";

export function isLocalBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export function getApiBase(): string {
  if (typeof window === "undefined") return DIRECT_API_BASE;
  // On deployed domains (e.g. signalsdr.vercel.app), route same-origin through Next.js rewrites
  // so mobile carriers that throttle or block *.onrender.com connect reliably via Vercel edge.
  return isLocalBrowser() ? DIRECT_API_BASE : "";
}

export function getPublicWebhookUrl(path: string): string {
  if (!path) return "";
  if (typeof window !== "undefined" && !isLocalBrowser()) {
    return `${window.location.origin}${path}`;
  }
  return `${DIRECT_API_BASE}${path}`;
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearAuthToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { isFormData?: boolean } = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!options.isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const base = getApiBase();
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...options,
      headers,
    });
  } catch (primaryErr) {
    if (base === "" && DIRECT_API_BASE) {
      res = await fetch(`${DIRECT_API_BASE}${path}`, {
        ...options,
        headers,
      });
    } else {
      throw primaryErr;
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!res.ok) {
    const msg =
      (data && (data.detail || data.message)) ||
      `Request failed with HTTP ${res.status}`;
    throw new ApiError(typeof msg === "string" ? msg : JSON.stringify(msg), res.status);
  }

  return data as T;
}
