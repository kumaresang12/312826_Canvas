/**
 * When New chat should show the sidebar gradient highlight.
 * Legacy web defaulted activeItem to "NewChat" on /home and left it on for playground.
 * Pair with shell SidebarNavItem `action` + `active={...}` (route match alone is not enough).
 */
export function isNewChatSidebarActive(pathname: string): boolean {
  if (pathname === '/home' || pathname === '/home/') return true;
  if (pathname === '/playground' || pathname.startsWith('/playground/')) return true;
  return false;
}
