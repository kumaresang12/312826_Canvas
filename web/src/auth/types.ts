export type AuthStatus =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

export interface User {
  id: string;
  email: string;
  name: string;
  roles?: string[];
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
  jobTitle?: string;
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
  exp: number;
  iat: number;
}
