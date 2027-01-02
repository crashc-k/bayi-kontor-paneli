// İstemci tarafı API katmanı. Sözleşme: panel/README.md. Hata biçimi { error: { code, message } }.

export type DemoMode = "SUCCESS" | "FORCE_FAIL" | "FORCE_TIMEOUT";
export const IS_DEV = process.env.NODE_ENV !== "production";

let demoMode: DemoMode = "SUCCESS";
export function setDemoMode(m: DemoMode) {
  demoMode = m;
}

export type TxStatus = "SUCCESS" | "FAILED" | "UNKNOWN_PENDING" | "PENDING";

export type Dashboard = {
  balance: string;
  currency: string;
  todayVolume: string;
  pendingCount: number;
  successRate: string | null;
  last7Days: { day: string; volume: string; count: number }[];
};

export type PublicStats = {
  activePackages: number;
  operatorCount: number;
  countryCount: number;
  digitalBrandCount: number;
};

export type DealerApplicationItem = {
  id: string;
  full_name: string;
  company_name: string | null;
  phone: string;
  email: string;
  city: string | null;
  message: string | null;
  status: "NEW" | "CONTACTED" | "APPROVED" | "REJECTED";
  admin_note: string | null;
  created_at: string;
  updated_at: string;
};

export type ApiCategory = "VOICE" | "SMS" | "DATA" | "MIXED" | "TOPUP" | "EPIN";

export type Pkg = {
  id: string;
  type: "domestic" | "international" | "digital";
  countryCode: string;
  operator: string;
  title: string;
  price: string;
  category: ApiCategory | null; // null = "Diğer"
};

export type Tx = {
  id: string;
  status: TxStatus;
  target_phone: string;
  amount: string;
  provider_ref: string | null;
  error_message: string | null;
  reconcile_attempts?: number;
  created_at: string;
  updated_at: string;
  package_title: string | null;
  operator?: string | null;
  country?: string | null;
  refunded?: boolean; // FAILED + REFUND ledger kaydı = iade edildi
};

export type TxEvent = { status: TxStatus; note: string | null; created_at: string };
export type TxDetail = { transaction: Tx; events: TxEvent[]; eventsDerived: boolean };

export type TxQuery = { status?: string; operator?: string; refunded?: boolean; from?: string; to?: string; phone?: string };

export type TopupResult = {
  duplicate: boolean;
  transaction: { id: string; status: TxStatus; provider_ref: string | null; error_message: string | null; amount: string };
};

export type LedgerEntry = {
  id: string;
  entry_type: "CREDIT" | "DEBIT" | "REFUND";
  amount: string;
  balance_after: string;
  transaction_id: string | null;
  created_at: string;
  note: string | null;
};

export type Statement = {
  entries: LedgerEntry[];
  totals: { credit: string; debit: string; refund: string; total_entries: number };
};

export type DepositRequest = {
  id: string;
  amount: string;
  bankReference: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  hasReceipt: boolean;
  createdAt: string;
  decidedAt: string | null;
  decidedNote: string | null;
  userEmail?: string;
};
export type DepositResult = { duplicate: boolean; request: DepositRequest };

export type ProviderStatusItem = {
  code: string;
  configured: boolean;
  mode: string;
};

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  dealerCode?: string | null;
  mustChangePassword?: boolean;
};

export type AdminUserItem = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  dealer_code?: string | null;
  created_at: string;
  has_password: boolean;
  must_change_password: boolean;
  is_active: boolean;
  has_reset_request?: boolean;
  password_changed_at: string | null;
  balance: string;
  currency: string;
};

export type AuditLogItem = {
  id: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string | null;
  note: string | null;
  created_at: string;
};

export type ExchangeRateItem = {
  currency: string;
  try_rate: string;
  markup_pct: string;
  updated_at: string;
};

export type FavoriteItem = {
  id: string;
  label: string;
  target_phone: string;
  package_id: string | null;
  package_title: string | null;
  operator: string | null;
  country: string | null;
  category: string | null;
  created_at: string;
};

export type ProfitReport = {
  scope: "all" | "self";
  summary: {
    txCount: number;
    grossSales: string;
    // Maliyet/kâr alanları yalnız ADMIN yanıtında bulunur.
    totalCost?: string;
    netProfit?: string;
    marginPct?: string;
    todayCount: number;
    todaySales: string;
    todayProfit?: string;
  };
  byOperator: { operator: string; country: string; tx_count: number; gross_sales: string; total_cost?: string; net_profit?: string }[];
  byCategory: { category: string; tx_count: number; gross_sales: string; total_cost?: string; net_profit?: string }[];
  byDealer: { email: string; full_name: string; tx_count: number; gross_sales: string; total_cost: string; net_profit: string }[];
};

export type TaxType = "OZEL_MATRAH" | "KDV_20" | "YURTDISI";
export type AccountingTaxBucket = {
  taxType: TaxType;
  txCount: number;
  grossSales: string;
  totalCost: string;
  grossMargin: string;
  estimatedVat: string;
};
export type AccountingReport = {
  from: string | null;
  to: string | null;
  byTaxType: AccountingTaxBucket[];
  totals: {
    txCount: number;
    grossSales: string;
    totalCost: string;
    grossMargin: string;
    estimatedVat: string;
    refundedCount: number;
    refundedTotal: string;
    pendingCount: number;
    pendingTotal: string;
    depositCount: number;
    depositTotal: string;
  };
};

export class ApiFailure extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new ApiFailure("NETWORK", "network", 0);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* gövde yok */
  }
  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiFailure(err?.code ?? `HTTP_${res.status}`, err?.message ?? res.statusText, res.status);
  }
  return body as T;
}

function qs(params: Record<string, string | number | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// status virgüllü liste olabilir ("SUCCESS,PENDING"); refunded=1 yalnız iadeli (FAILED) işlemler.
function txParams(p: TxQuery & { limit?: number; offset?: number }) {
  const { refunded, ...rest } = p;
  return { ...rest, refunded: refunded === undefined ? undefined : refunded ? "1" : "0" };
}

export const api = {
  me: () => request<{ user: AuthUser }>("/api/auth/me"),
  login: (body: { email?: string; identifier?: string; password: string; totpCode?: string; rememberMe?: boolean }) =>
    request<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  forgotPassword: (body: { identifier: string }) =>
    request<{ ok: boolean; mode: "email" | "admin" }>("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  resetPassword: (body: { token: string; newPassword: string; confirmPassword: string }) =>
    request<{ ok: boolean }>("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  register: (body: { fullName: string; email: string; password: string; confirmPassword: string }) =>
    request<{ user: AuthUser }>("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  totpStatus: () => request<{ enabled: boolean }>("/api/auth/2fa"),
  totpAction: (body: { action: "setup" | "enable" | "disable"; code?: string }) =>
    request<{ enabled?: boolean; secret?: string; otpauthUrl?: string }>("/api/auth/2fa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  auditLogs: (limit = 30) => request<{ logs: AuditLogItem[] }>(`/api/admin/audit?limit=${limit}`),
  fxRates: () => request<{ rates: ExchangeRateItem[] }>("/api/admin/fx"),
  saveFxRate: (body: { currency: string; tryRate: number; markupPct: number; reprice?: boolean }) =>
    request<{ ok: boolean; currency: string; updatedPackages: number; notice: string | null }>("/api/admin/fx", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  changePassword: (body: { currentPassword: string; newPassword: string; confirmPassword: string; totpCode?: string }) =>
    request<{ ok: boolean; mustChangePassword: boolean }>("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  adminUsers: () => request<{ users: AdminUserItem[] }>("/api/admin/users"),
  adminCreateUser: (body: { email: string; fullName: string; password: string; role?: "DEALER" | "ADMIN"; mustChangePassword?: boolean }) =>
    request<{ user: AdminUserItem }>("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  adminSetUserPassword: (body: { userId: string; password?: string; mustChangePassword?: boolean; isActive?: boolean }) =>
    request<{ ok: boolean }>("/api/admin/users/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  dashboard: () => request<Dashboard>("/api/dashboard"),
  publicStats: () => request<PublicStats>("/api/public/stats"),
  publicCatalog: (p: { type?: "domestic" | "international" | "digital"; q?: string }) =>
    request<{ packages: Pkg[] }>(`/api/public/catalog${qs(p)}`),
  submitDealerApplication: (body: {
    fullName: string;
    companyName?: string;
    phone: string;
    email: string;
    city?: string;
    message?: string;
  }) =>
    request<{ application: { id: string; status: string; created_at: string } }>("/api/public/dealer-applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  adminDealerApplications: () => request<{ applications: DealerApplicationItem[] }>("/api/admin/dealer-applications"),
  updateDealerApplication: (body: { id: string; status: DealerApplicationItem["status"]; adminNote?: string }) =>
    request<{ application: DealerApplicationItem }>("/api/admin/dealer-applications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  packages: (p: { type?: "domestic" | "international" | "digital"; country?: string; operator?: string }) =>
    request<{ packages: Pkg[] }>(`/api/packages${qs(p)}`),
  transactions: (p: TxQuery & { limit?: number; offset?: number }) =>
    request<{ transactions: Tx[]; limit: number; offset: number; hasMore: boolean }>(`/api/transactions${qs(txParams(p))}`),
  transaction: (id: string) => request<TxDetail>(`/api/transactions/${encodeURIComponent(id)}`),
  transactionsCsvUrl: (p: TxQuery) => `/api/transactions${qs({ ...txParams(p), format: "csv" })}`,
  statement: (p: { from?: string; to?: string; limit?: number; offset?: number }) =>
    request<Statement>(`/api/wallet/statement${qs(p)}`),
  statementCsvUrl: (p: { from?: string; to?: string }) => `/api/wallet/statement${qs({ ...p, format: "csv" })}`,
  profitReport: (p: { from?: string; to?: string }) => request<ProfitReport>(`/api/reports/profit${qs(p)}`),
  invoiceDraftUrl: (p: { from?: string; to?: string; format: "csv" | "json" }) =>
    `/api/admin/invoices/draft${qs(p)}`,
  favorites: () => request<{ favorites: FavoriteItem[] }>("/api/favorites"),
  addFavorite: (body: { label: string; targetPhone: string; packageId?: string | null }) =>
    request<{ favorite: FavoriteItem }>("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteFavorite: (id: string) =>
    request<{ ok: boolean }>(`/api/favorites?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
  topup: (body: { packageId: string; phone: string; idempotencyKey: string }) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (IS_DEV && demoMode !== "SUCCESS") headers["x-demo-mode"] = demoMode;
    return request<TopupResult>("/api/topup", { method: "POST", headers, body: JSON.stringify(body) });
  },
  receiptUrl: (id: string) => `/api/wallet/deposit/${encodeURIComponent(id)}/receipt`,
  depositRequests: () => request<{ requests: DepositRequest[] }>("/api/wallet/deposit"),
  // Yalnız dev/yerel: yönetici onayı (demo düğmesi). Üretimde uç 403 döner.
  approveDeposit: (id: string) =>
    request<{ request: DepositRequest; balanceAfter: string }>(`/api/admin/deposits/${encodeURIComponent(id)}/approve`, { method: "POST" }),
  rejectDeposit: (id: string, note?: string) =>
    request<{ request: DepositRequest }>(`/api/admin/deposits/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note ? { note } : {}),
    }),
  providers: () => request<{ providers: ProviderStatusItem[] }>("/api/admin/providers"),
  deposit: (body: { amount: string; bankReference: string; idempotencyKey: string; receiptData?: string | null }) =>
    request<DepositResult>("/api/wallet/deposit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  // Yalnız dev/yerel: SMMM / muhasebe raporu (gerçek auth gelene kadar üretimde 403 döner).
  accounting: (p: { from?: string; to?: string }) => request<AccountingReport>(`/api/admin/accounting${qs(p)}`),
  accountingCsvUrl: (p: { from?: string; to?: string; part: "sales" | "deposits" }) =>
    `/api/admin/accounting${qs({ ...p, format: "csv" })}`,
};

export function newIdempotencyKey(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  // Güvenli olmayan bağlamda (http + IP) randomUUID yok: getRandomValues ile 32 hex karakter.
  const b = c.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x: number) => x.toString(16).padStart(2, "0")).join("");
}
