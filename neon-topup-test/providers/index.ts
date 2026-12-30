import { isReloadlyConfigured, queryReloadlyStatusByCustomId, sendReloadlyTopup, type ProviderCallResult } from './reloadly';

export type { ProviderCallResult };

export interface ProviderTopupInput {
  providerCode: string;
  externalPackageId: string;
  countryCode: string;
  targetPhone: string;
  transactionId: string;
}

export interface ProviderStatusQueryResult {
  status: 'SUCCESS' | 'FAILED' | 'UNKNOWN';
  providerRef?: string;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 15_000;

interface GenericHttpProviderEnv {
  url: string;
  apiKey: string;
  prefix: string;
}

function getHttpProviderEnv(providerCode: string): GenericHttpProviderEnv | null {
  if (providerCode === 'BEST_KONTOR') {
    const url = (process.env.BEST_KONTOR_API_URL ?? '').trim().replace(/\/$/, '');
    const apiKey = (process.env.BEST_KONTOR_API_KEY ?? '').trim();
    return url && apiKey ? { url, apiKey, prefix: 'BK' } : null;
  }
  if (providerCode === 'ASIA_TELECOM') {
    const url = (process.env.ASIA_TELECOM_API_URL ?? '').trim().replace(/\/$/, '');
    const apiKey = (process.env.ASIA_TELECOM_API_KEY ?? '').trim();
    return url && apiKey ? { url, apiKey, prefix: 'AT' } : null;
  }
  return null;
}

export function listProviderStatuses() {
  return [
    { code: 'BEST_KONTOR', configured: getHttpProviderEnv('BEST_KONTOR') !== null, mode: 'http' as const },
    { code: 'ASIA_TELECOM', configured: getHttpProviderEnv('ASIA_TELECOM') !== null, mode: 'http' as const },
    {
      code: 'RELOADLY',
      configured: isReloadlyConfigured(),
      mode: (process.env.RELOADLY_ENV === 'live' ? 'live' : 'sandbox') as 'live' | 'sandbox',
    },
  ];
}

export function isProviderConfigured(providerCode: string): boolean {
  if (providerCode === 'RELOADLY') return isReloadlyConfigured();
  return getHttpProviderEnv(providerCode) !== null;
}

async function callGenericHttpProvider(env: GenericHttpProviderEnv, input: ProviderTopupInput): Promise<ProviderCallResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${env.url}/topup`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        externalPackageId: input.externalPackageId,
        countryCode: input.countryCode,
        target: input.targetPhone,
        referenceId: input.transactionId,
      }),
      signal: ctrl.signal,
    });
    const body = (await res.json().catch(() => null)) as { providerRef?: string; id?: string; error?: string } | null;
    if (res.ok) {
      const ref = body?.providerRef ?? body?.id;
      if (ref) return { ok: true, timeout: false, providerRef: `${env.prefix}-${ref}` };
      return { ok: false, timeout: true, error: `${input.providerCode}_AMBIGUOUS_2XX_RESPONSE` };
    }
    if (res.status === 408 || res.status === 429 || res.status >= 500) {
      return { ok: false, timeout: true, error: body?.error ?? `${input.providerCode}_HTTP_${res.status}` };
    }
    return { ok: false, timeout: false, error: body?.error ?? `${input.providerCode}_HTTP_${res.status}` };
  } catch (err) {
    return {
      ok: false,
      timeout: true,
      error: `${input.providerCode}_NETWORK_ERROR: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchProviderTopup(input: ProviderTopupInput): Promise<ProviderCallResult | null> {
  if (input.providerCode === 'RELOADLY' && isReloadlyConfigured()) {
    return sendReloadlyTopup({
      externalPackageId: input.externalPackageId,
      countryCode: input.countryCode,
      targetPhone: input.targetPhone,
      customIdentifier: input.transactionId,
    });
  }
  const httpEnv = getHttpProviderEnv(input.providerCode);
  if (httpEnv) return callGenericHttpProvider(httpEnv, input);
  return null;
}

export async function queryConfiguredProviderStatus(
  providerCode: string | null | undefined,
  transactionId: string
): Promise<ProviderStatusQueryResult | null> {
  if (providerCode === 'RELOADLY' && isReloadlyConfigured()) {
    return queryReloadlyStatusByCustomId(transactionId);
  }
  if (!providerCode) return null;
  const httpEnv = getHttpProviderEnv(providerCode);
  if (!httpEnv) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${httpEnv.url}/topup/${encodeURIComponent(transactionId)}`, {
      headers: { Authorization: `Bearer ${httpEnv.apiKey}` },
      signal: ctrl.signal,
    });
    if (!res.ok) return { status: 'UNKNOWN', error: `${providerCode}_QUERY_HTTP_${res.status}` };
    const data = (await res.json().catch(() => null)) as
      | { status?: string; referenceId?: string; providerRef?: string; error?: string }
      | null;
    // Yanıt, sorulan işlemin kimliğini (POST'ta gönderilen referenceId) birebir taşımıyorsa
    // başka bir işleme ait olabilir: ne başarı ne iade yazılır.
    if (data?.referenceId !== transactionId) return { status: 'UNKNOWN', error: `${providerCode}_QUERY_REFERENCE_MISMATCH` };
    if (data?.status === 'SUCCESS' && data.providerRef) {
      return { status: 'SUCCESS', providerRef: `${httpEnv.prefix}-${data.providerRef}` };
    }
    if (data?.status === 'FAILED') return { status: 'FAILED', error: data.error ?? `${providerCode}_FAILED` };
    return { status: 'UNKNOWN' };
  } catch {
    return { status: 'UNKNOWN' };
  } finally {
    clearTimeout(timer);
  }
}
