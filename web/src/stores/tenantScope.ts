/**
 * Module-level tenant scope tracker.
 *
 * Stores are created at module load time — before React and auth are available.
 * This module holds the current tenant ID so persist storage adapters can
 * namespace their localStorage keys correctly.
 *
 * Usage:
 *   1. Call setTenantScope(tenantId) once auth resolves (e.g. in ControlPlaneShell).
 *   2. Call rehydrateControlPlaneStores() immediately after to reload persisted data
 *      for the correct tenant.
 *   3. All subsequent reads/writes automatically use the scoped key.
 */

let _tenantId = 'default';

export function setTenantScope(tenantId: string): void {
  _tenantId = tenantId;
}

export function getTenantScope(): string {
  return _tenantId;
}
