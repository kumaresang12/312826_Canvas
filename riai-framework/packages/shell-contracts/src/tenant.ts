export interface TenantContextValue {
  tenantId: string | null;
  setTenantId: (id: string) => void;
}
