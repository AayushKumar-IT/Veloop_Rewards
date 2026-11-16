const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';
const ACCESS_TOKEN_KEY = 'veloop-access-token';
const LEGACY_ACCESS_TOKEN_KEY = 'veloop-demo-token';

export function getAccessToken() {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) return token;
  const legacyToken = localStorage.getItem(LEGACY_ACCESS_TOKEN_KEY);
  if (!legacyToken) return null;
  localStorage.setItem(ACCESS_TOKEN_KEY, legacyToken);
  localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
  return legacyToken;
}

export function storeAccessToken(token) {
  localStorage.setItem(ACCESS_TOKEN_KEY, token);
  localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
}

export function clearAccessToken() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
}

export async function apiRequest(path, options = {}) {
  const token = getAccessToken();
  let deviceId = localStorage.getItem('veloop-device-id');
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem('veloop-device-id', deviceId);
  }
  const isJoin = options.method === 'POST' && path.endsWith('/join');
  const idempotencyStorageKey = `veloop-idempotency:${path}`;
  let idempotencyKey = isJoin ? sessionStorage.getItem(idempotencyStorageKey) : null;
  if (isJoin && !idempotencyKey) {
    idempotencyKey = crypto.randomUUID();
    sessionStorage.setItem(idempotencyStorageKey, idempotencyKey);
  }
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('The account service cannot be reached. Check the backend startup logs and MongoDB connection, then try again.');
    }
    throw error;
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status >= 500) {
      if (response.status === 503 && body.code?.startsWith('EMAIL_DELIVERY_') && body.message) {
        throw new Error(body.message);
      }
      throw new Error('The account service is unavailable. Check the backend startup logs and MongoDB connection, then try again.');
    }
    const error = new Error(body.message ?? 'We could not complete that request. Please try again.');
    error.code = body.code;
    error.status = response.status;
    throw error;
  }
  return body;
}
