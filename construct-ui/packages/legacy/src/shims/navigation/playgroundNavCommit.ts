/**
 * Pure commit policy used by PlaygroundTabNavigateProvider.
 * Kept separate so we can unit-test without mounting the router.
 */
export function shouldReplacePlaygroundCommit(args: {
  currentPathname: string;
  nextPathname: string | null;
  rewrittenPreferReplace: boolean;
}): boolean {
  const { currentPathname, nextPathname, rewrittenPreferReplace } = args;
  const samePath = Boolean(nextPathname && nextPathname === currentPathname);
  return samePath || rewrittenPreferReplace;
}
