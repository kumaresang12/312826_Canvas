export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface User {
  id: string;
  email: string;
  name: string;
  roles?: string[];
  // Keycloak group memberships (RIAI-4147 coarse-grained gate).
  // Leading slash from the group-membership mapper is stripped on read.
  // Fine-grained, dynamic group/role mapping is a follow-up.
  groups?: string[];
  tenant?: string;
}

export interface AuthState {
  status: AuthStatus;
  user: User | null;
  error: string | null;
}

export interface TokenData {
  accessToken: string;
  refreshToken: string;
  idToken: string;
  expiresIn: number;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  id_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export interface UserInfo {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  preferred_username: string;
  given_name?: string;
  family_name?: string;
}

export interface IdTokenClaims {
  sub: string;
  email: string;
  name: string;
  preferred_username?: string;
  given_name?: string;
  family_name?: string;
  realm_access?: {
    roles: string[];
  };
  resource_access?: {
    [clientId: string]: {
      roles: string[];
    };
  };
  // Keycloak group-membership mapper output. Default format is paths like
  // "/312826-RIAI-ump-N-marketeer" — we strip the leading slash on read.
  groups?: string[];
  exp: number;
  iat: number;
}
