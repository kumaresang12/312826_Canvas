/**
 * Generate cryptographically random code verifier
 * Length: 43-128 characters (we use 43 for efficiency)
 */
export function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64URLEncode(array);
}

/**
 * Generate code challenge from verifier using SHA-256
 * code_challenge = BASE64URL(SHA256(ASCII(code_verifier)))
 */
export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return base64URLEncode(new Uint8Array(hashBuffer));
}

/**
 * Generate random state for CSRF protection
 */
export function generateState(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return base64URLEncode(array);
}

/**
 * Convert Uint8Array to base64url encoding (URL-safe, no padding)
 */
function base64URLEncode(array: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...array));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/**
 * Store PKCE parameters in sessionStorage for better security
 * PKCE params should only exist for the duration of the current authentication flow
 */
export function storePKCEParams(verifier: string, state: string): void {
  sessionStorage.setItem('pkce_code_verifier', verifier);
  sessionStorage.setItem('pkce_state', state);
  sessionStorage.setItem('pkce_timestamp', Date.now().toString());
}

/**
 * Retrieve stored PKCE parameters
 */
export function retrievePKCEParams(): { codeVerifier: string; state: string } | null {
  const codeVerifier = sessionStorage.getItem('pkce_code_verifier');
  const state = sessionStorage.getItem('pkce_state');

  if (!codeVerifier || !state) return null;

  return { codeVerifier, state };
}

/**
 * Clear PKCE parameters after use
 */
export function clearPKCEParams(): void {
  sessionStorage.removeItem('pkce_code_verifier');
  sessionStorage.removeItem('pkce_state');
  sessionStorage.removeItem('pkce_timestamp');
}

/**
 * Validate state parameter (CSRF protection)
 */
export function validateState(receivedState: string): boolean {
  const storedState = sessionStorage.getItem('pkce_state');
  return storedState === receivedState;
}
