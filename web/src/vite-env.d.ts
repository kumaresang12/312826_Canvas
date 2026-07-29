/// <reference types="vite/client" />

declare module 'canvasEmWeb/EnterpriseMemoryAdminApp' {
  import type { ComponentType } from 'react';

  const EnterpriseMemoryAdminApp: ComponentType<Record<string, never>>;
  export default EnterpriseMemoryAdminApp;
}

interface ImportMetaEnv {
  readonly VITE_KEYCLOAK_URL: string;
  readonly VITE_KEYCLOAK_REALM: string;
  readonly VITE_KEYCLOAK_CLIENT_ID: string;
  readonly VITE_KEYCLOAK_REDIRECT_URI: string;
  readonly VITE_KEYCLOAK_POST_LOGOUT_REDIRECT_URI: string;
  readonly VITE_KEYCLOAK_IDENTITY_PROVIDER?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_CP_API_BASE_URL?: string;
  readonly VITE_OPA_URL?: string;
  readonly VITE_NOTIFICATION_API_URL?: string;
  readonly VITE_USE_MOCK_STREAM?: string;
  readonly VITE_USE_PKCE?: string;
  readonly VITE_CANVAS_AMS_DASHBOARD?: string;
  readonly VITE_CANVAS_EM_DASHBOARD?: string;
  readonly VITE_PROJECT_RBAC_DEMO_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
