// Reloadly Airtime API adaptörü (sandbox / live).
// Anahtarlar yalnız ortam değişkenlerinden okunur: RELOADLY_CLIENT_ID, RELOADLY_CLIENT_SECRET, RELOADLY_ENV (varsayılan: sandbox).
// Ağ/timeout/5xx hatalarında timeout=true döner -> iade YAPILMAZ, işlem UNKNOWN_PENDING olarak mutabakata alınır.

export type ReloadlyEnv = 'sandbox' | 'live';

export interface ReloadlyConfig {
  env: ReloadlyEnv;
  clientId: string;
  clientSecret: string;
  authUrl: string;
  apiBaseUrl: string;
}

export type ProviderCallResult =
  | { ok: true; timeout: false; providerRef: string }
  | { ok: false; timeout: boolean; error: string };

const DEFAULT_TIMEOUT_MS = 15_000;

export function getReloadlyConfig(): ReloadlyConfig | null {
  const clientId = (process.env.RELOADLY_CLIENT_ID ?? '').trim();
  const clientSecret = (process.env.RELOADLY_CLIENT_SECRET ?? '').trim();
  if (!clientId || !clientSecret) return null;
  const env: ReloadlyEnv = process.env.RELOADLY_ENV === 'live' ? 'live' : 'sandbox';
  return {
    env,
    clientId,
    clientSecret,
    authUrl: 'https://auth.reloadly.com/oauth/token',
    apiBaseUrl: env === 'live' ? 'https://topups.reloadly.com' : 'https://topups-sandbox.reloadly.com',
  };
}

export function isReloadlyConfigured(): boolean {
  return getReloadlyConfig() !== null;
}

let cachedToken: { key: string; token: string; expiresAt: number } | null = null;

async function getAccessToken(cfg: ReloadlyConfig): Promise<string> {
  const cacheKey = `${cfg.env}:${cfg.clientId}`;
  if (cachedToken && cachedToken.key === cacheKey && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(cfg.authUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        grant_type: 'client_credentials',
        audience: cfg.apiBaseUrl,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`RELOADLY_AUTH_HTTP_${res.status}`);
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) throw new Error('RELOADLY_AUTH_NO_TOKEN');
    const ttlMs = (data.expires_in ?? 3600) * 1000;
    cachedToken = { key: cacheKey, token: data.access_token, expiresAt: Date.now() + ttlMs };
    return data.access_token;
  } finally {
    clearTimeout(timer);
  }
}

export interface ReloadlyTopupInput {
  externalPackageId: string; // biçim: "<operatorId>:<amount>" ör. "341:5"
  countryCode: string;
  targetPhone: string;
  customIdentifier: string; // idempotency / transactionId
}

function parseExternalPackageId(raw: string): { operatorId: number; amount: number } {
  const [opStr, amtStr] = raw.split(':');
  const operatorId = Number(opStr);
  const amount = Number(amtStr);
  if (!Number.isInteger(operatorId) || operatorId <= 0 || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('RELOADLY_INVALID_EXTERNAL_PACKAGE_ID');
  }
  return { operatorId, amount };
}

export async function sendReloadlyTopup(input: ReloadlyTopupInput): Promise<ProviderCallResult> {
  const cfg = getReloadlyConfig();
  if (!cfg) return { ok: false, timeout: false, error: 'RELOADLY_NOT_CONFIGURED' };

  let parsed: { operatorId: number; amount: number };
  try {
    parsed = parseExternalPackageId(input.externalPackageId);
  } catch (e) {
    return { ok: false, timeout: false, error: e instanceof Error ? e.message : 'RELOADLY_INVALID_PACKAGE' };
  }

  let token: string;
  try {
    token = await getAccessToken(cfg);
  } catch (e) {
    // Token alınamadıysa istek sağlayıcıya hiç gitmedi -> kesin başarısız (güvenli iade).
    return { ok: false, timeout: false, error: e instanceof Error ? e.message : 'RELOADLY_AUTH_FAILED' };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.apiBaseUrl}/topups`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/com.reloadly.topups-v1+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        operatorId: parsed.operatorId,
        amount: parsed.amount,
        useLocalAmount: false,
        customIdentifier: input.customIdentifier,
        recipientPhone: {
          countryCode: input.countryCode.toUpperCase(),
          number: input.targetPhone.replace(/^\+/, ''),
        },
      }),
      signal: ctrl.signal,
    });

    const body = (await res.json().catch(() => null)) as {
      transactionId?: number | string;
      errorCode?: string;
      message?: string;
    } | null;

    if (res.ok) {
      if (body?.transactionId !== undefined) {
        return { ok: true, timeout: false, providerRef: `RLD-${body.transactionId}` };
      }
      // 2xx ancak yanıt gövdesi bozuk veya transactionId eksik -> işlem gerçekleşmiş olabilir, iade ETME!
      return { ok: false, timeout: true, error: 'RELOADLY_AMBIGUOUS_2XX_RESPONSE' };
    }
    if (res.status === 408 || res.status === 429 || res.status >= 500) {
      return { ok: false, timeout: true, error: body?.errorCode ?? `RELOADLY_HTTP_${res.status}` };
    }
    return { ok: false, timeout: false, error: body?.errorCode ?? body?.message ?? `RELOADLY_HTTP_${res.status}` };
  } catch (err) {
    // Ağ kesintisi / zaman aşımı: istek ulaşmış olabilir -> timeout=true (otomatik iade yok).
    return {
      ok: false,
      timeout: true,
      error: `RELOADLY_NETWORK_ERROR: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function queryReloadlyStatusByCustomId(
  customIdentifier: string
): Promise<{ status: 'SUCCESS' | 'FAILED' | 'UNKNOWN'; providerRef?: string; error?: string }> {
  const cfg = getReloadlyConfig();
  if (!cfg) return { status: 'UNKNOWN', error: 'RELOADLY_NOT_CONFIGURED' };
  const token = await getAccessToken(cfg);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(
      `${cfg.apiBaseUrl}/topups/reports/transactions?customIdentifier=${encodeURIComponent(customIdentifier)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/com.reloadly.topups-v1+json',
        },
        signal: ctrl.signal,
      }
    );
    if (!res.ok) return { status: 'UNKNOWN', error: `RELOADLY_QUERY_HTTP_${res.status}` };
    const data = (await res.json()) as {
      content?: { transactionId?: number | string; customIdentifier?: string; status?: string; errorCode?: string }[];
    };
    // Süzgece güvenme: kimliği birebir eşleşmeyen kayıt başka bir işleme ait olabilir, sonucu uygulanmaz.
    const item = data.content?.find((i) => i.customIdentifier === customIdentifier);
    if (!item) return { status: 'UNKNOWN' };
    if (item.status === 'SUCCESSFUL' && item.transactionId !== undefined) {
      return { status: 'SUCCESS', providerRef: `RLD-${item.transactionId}` };
    }
    if (item.status === 'FAILED' || item.status === 'REFUNDED') {
      return { status: 'FAILED', error: item.errorCode ?? `RELOADLY_${item.status}` };
    }
    return { status: 'UNKNOWN' };
  } finally {
    clearTimeout(timer);
  }
}

export async function getReloadlyBalance(): Promise<{ balance: number; currencyCode: string } | null> {
  const cfg = getReloadlyConfig();
  if (!cfg) return null;
  const token = await getAccessToken(cfg);
  const res = await fetch(`${cfg.apiBaseUrl}/accounts/balance`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/com.reloadly.topups-v1+json',
    },
  });
  if (!res.ok) throw new Error(`RELOADLY_BALANCE_HTTP_${res.status}`);
  return (await res.json()) as { balance: number; currencyCode: string };
}
