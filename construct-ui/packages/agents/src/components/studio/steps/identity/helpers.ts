import { tenantUserDisplayName, type TenantUser } from '../../../../api/users';
import type { StudioFormState } from '../../../../types/studio';

export type IdentityPatch = (partial: Partial<StudioFormState>) => void;

export function matchTenantUser(tenantUsers: TenantUser[], name: string): TenantUser | undefined {
  const key = name.trim().toLowerCase();
  if (!key) return undefined;
  return tenantUsers.find((user) => tenantUserDisplayName(user).toLowerCase() === key);
}
