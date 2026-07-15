const DEFAULT_ROLE = 'Client Account Lead';

/** Display role under the user's name; not sourced from auth/API. */
export function getRoleByEmail(_email: string | null | undefined): string {
  return DEFAULT_ROLE;
}
