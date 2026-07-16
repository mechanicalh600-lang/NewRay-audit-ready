const SESSION_KEY = 'sessionToken';
const SESSION_EXP_KEY = 'sessionExpiresAt';
const SESSION_REQUIRED_KEY = 'sessionRequired';

function notifySessionChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('session-token-changed'));
  }
}

export function setSessionToken(token: string, expiresAt: number): void {
  localStorage.setItem(SESSION_KEY, token);
  localStorage.setItem(SESSION_EXP_KEY, String(expiresAt));
  localStorage.setItem(SESSION_REQUIRED_KEY, 'true');
  notifySessionChange();
}

export function getSessionToken(): string | null {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return null;
  const exp = Number(localStorage.getItem(SESSION_EXP_KEY) || 0);
  if (exp && Date.now() > exp) {
    clearSessionToken();
    return null;
  }
  return token;
}

export function clearSessionToken(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_EXP_KEY);
  localStorage.removeItem(SESSION_REQUIRED_KEY);
  notifySessionChange();
}

export function isSessionRequiredClient(): boolean {
  return localStorage.getItem(SESSION_REQUIRED_KEY) === 'true';
}

export const MIN_PASSWORD_LENGTH = 8;

export function sessionAuthHeaders(): Record<string, string> {
  const token = getSessionToken();
  return token ? { 'x-session-token': token } : {};
}
