export type Role = "user" | "admin" | "moderator";

/** The account as returned by GET /api/auth/me and the login response. */
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "active" | "suspended" | "deactivated";
  phone: string | null;
  preferredCurrency: string;
  mustChangePassword: boolean;
  /** ACC-02: travellers confirm their email before they can book. */
  emailVerified: boolean;
  moderatorProviderType: "hotel" | "airline" | null;
  moderatorProviderId: string | null;
};

/** Error body produced by the backend's global exception filter. */
export type ApiErrorBody = {
  statusCode: number;
  message: string | string[];
  path?: string;
  timestamp?: string;
};

/** Page-based list shape used by every backend list endpoint (GEN-05). */
export type Page<T> = {
  items: T[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
};

export type Currency = { code: string; name: string; symbol: string };
