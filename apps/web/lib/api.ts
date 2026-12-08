const DEFAULT_PROD_API = "https://signalsdr-api.onrender.com";

export const DIRECT_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production" ? DEFAULT_PROD_API : "http://localhost:8000")
).replace(/\/$/, "");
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

export type ApiRequestOptions = RequestInit & {
  isFormData?: boolean;
  preferDirect?: boolean;
  timeoutMs?: number;
};

function isProxyTransportFailure(status: number, bodyText: string): boolean {
  if (status === 502 || status === 504) return true;
  if (/ROUTER_EXTERNAL_TARGET_ERROR|FUNCTION_INVOCATION_TIMEOUT|EDGE_FUNCTION_INVOCATION_TIMEOUT/i.test(bodyText)) {
    return true;
  }
  if (status === 503 && !bodyText.trim().startsWith("{")) return true;
  return false;
}

function formatErrorMessage(status: number, text: string): string {
  if (/ROUTER_EXTERNAL_TARGET_ERROR|FUNCTION_INVOCATION_TIMEOUT|EDGE_FUNCTION_INVOCATION_TIMEOUT/i.test(text)) {
    return "The server took too long to respond or is waking up. Please retry in a few seconds.";
  }
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (data && (data.detail || data.message)) {
    const msg = data.detail || data.message;
    return typeof msg === "string" ? msg : JSON.stringify(msg);
  }
  const stripped = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (stripped && !stripped.toLowerCase().startsWith("an error occurred with this application")) {
    return stripped.slice(0, 260);
  }
  return `Request failed with HTTP ${status}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  if (typeof AbortController === "undefined" || timeoutMs <= 0) {
    return fetch(url, init);
  }
  const ctrl = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => ctrl.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      ctrl.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { isFormData, preferDirect, timeoutMs, ...fetchInit } = options;
  const token = getAuthToken();
  const headers = new Headers(fetchInit.headers || {});
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const candidateBases: string[] = isLocalBrowser()
    ? [DIRECT_API_BASE]
    : preferDirect && DIRECT_API_BASE
    ? [DIRECT_API_BASE, ""]
    : DIRECT_API_BASE
    ? ["", DIRECT_API_BASE]
    : [""];

  const reqTimeout = timeoutMs ?? (preferDirect ? 120000 : 35000);
  let lastErr: unknown = null;

  for (let i = 0; i < candidateBases.length; i++) {
    const base = candidateBases[i];
    const hasNext = i < candidateBases.length - 1;
    let res: Response;
    try {
      res = await fetchWithTimeout(`${base}${path}`, { ...fetchInit, headers }, reqTimeout);
    } catch (err) {
      lastErr = err;
      if (hasNext) continue;
      if (err instanceof Error && err.name === "AbortError") {
        throw new ApiError("Request timed out while waiting for the backend. Please retry.", 504);
      }
      throw err;
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    if (!res.ok) {
      if (hasNext && isProxyTransportFailure(res.status, text)) {
        lastErr = new ApiError(formatErrorMessage(res.status, text), res.status);
        continue;
      }
      throw new ApiError(formatErrorMessage(res.status, text), res.status);
    }

    try {
      return (text ? JSON.parse(text) : null) as T;
    } catch {
      return { detail: text } as T;
    }
  }

  throw lastErr instanceof Error ? lastErr : new ApiError("Request failed.", 502);
}

export interface BackgroundJobStatus<T = any> {
  id: string;
  queue_name: string;
  job_type: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "DLQ";
  processed_items: number;
  total_items: number;
  result_meta?: T & { stage?: string };
  error_message?: string | null;
}

export async function pollBackgroundJob<T = any>(
  jobId: string,
  opts: {
    intervalMs?: number;
    timeoutMs?: number;
    onProgress?: (job: BackgroundJobStatus<T>) => void;
  } = {}
): Promise<T> {
  const intervalMs = opts.intervalMs ?? 1500;
  const timeoutMs = opts.timeoutMs ?? 210000;
  const deadline = Date.now() + timeoutMs;
  let consecutiveErrors = 0;

  while (Date.now() < deadline) {
    try {
      const job = await apiRequest<BackgroundJobStatus<T>>(`/api/v1/settings/jobs/${jobId}`, {
        cache: "no-store",
      });
      consecutiveErrors = 0;
      opts.onProgress?.(job);
      if (job.status === "COMPLETED") {
        return (job.result_meta ?? {}) as T;
      }
      if (job.status === "FAILED" || job.status === "DLQ") {
        throw new ApiError(job.error_message || "Background autopilot job failed.", 500);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
        throw err;
      }
      consecutiveErrors += 1;
      if (consecutiveErrors >= 5) {
        throw err;
      }
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  throw new ApiError("Autopilot is still running in the background. Open Campaigns to check progress.", 504);
}
