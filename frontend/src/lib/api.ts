import type { ApiErrorBody } from "./types";

/**
 * An error response from the backend. `messages` holds every validation message;
 * `forField()` picks the ones about one form field, so forms can show them inline (GEN-02).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly messages: string[];

  constructor(status: number, messages: string[]) {
    super(messages[0] ?? "Something went wrong. Please try again.");
    this.status = status;
    this.messages = messages;
  }

  /** class-validator messages start with the property name, e.g. "email must be an email". */
  forField(field: string): string[] {
    return this.messages.filter((m) => m.toLowerCase().startsWith(field.toLowerCase() + " "));
  }

  /** Messages not tied to any of the given fields, shown above the form. */
  general(fields: string[]): string[] {
    return this.messages.filter((m) => !fields.some((f) => m.toLowerCase().startsWith(f.toLowerCase() + " ")));
  }
}

type Options = Omit<RequestInit, "body"> & { body?: unknown };

const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];
let refreshing: Promise<boolean> | null = null;

/** Renews the session once, shared by every request that hit an expired access token. */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/**
 * Calls the backend from the browser through the same-origin /api proxy. The session lives
 * in httpOnly cookies the browser sends automatically; no token is ever visible to scripts.
 */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const send = () =>
    fetch(`/api${path}`, {
      ...rest,
      credentials: "same-origin",
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let response: Response;
  try {
    response = await send();
    if (response.status === 401 && !NO_REFRESH.includes(path) && (await refreshSession())) {
      response = await send();
    }
  } catch {
    throw new ApiError(0, ["Could not reach the server. Check your connection and try again."]);
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as ApiErrorBody | null)?.message;
    const messages = Array.isArray(message) ? message : message ? [message] : [`Request failed (${response.status}).`];
    throw new ApiError(response.status, messages);
  }
  return data as T;
}
