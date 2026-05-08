/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KEYCLOAK_URL: string;
  readonly VITE_KEYCLOAK_REALM: string;
  readonly VITE_KEYCLOAK_CLIENT_ID: string;
  readonly VITE_FRONTEND_APP_URL?: string;
  readonly VITE_KEYCLOAK_REDIRECT_URI: string;
  readonly VITE_KEYCLOAK_POST_LOGOUT_REDIRECT_URI: string;
  readonly VITE_KEYCLOAK_IDENTITY_PROVIDER?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_NOTIFICATION_API_URL?: string;
  readonly VITE_USE_MOCK_STREAM?: string;
  readonly VITE_USE_PKCE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}