/**
 * Dispatches a custom event that ControlPlaneShell listens to,
 * allowing any child component to trigger a section navigation
 * without needing direct access to the shell's state setter.
 */
export function navigateCPSection(section: string): void {
  window.dispatchEvent(
    new CustomEvent('navigate-control-plane-section', { detail: { section } })
  );
}
