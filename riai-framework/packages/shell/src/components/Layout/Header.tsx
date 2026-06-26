import React from "react";
import { HeaderBar } from "@riai/canvas-ui";
import { HeaderBrand } from "./HeaderBrand";
import { HeaderActions } from "./HeaderActions";

/**
 * Shell header — a thin composition of the slotted HeaderBar (@riai/canvas-ui) with
 * the brand region on the left and the actions region on the right.
 *
 * Ported in spirit from web/src/components/Header.tsx (the real RIAI shell),
 * but deliberately componentised because the UX is still undecided:
 *   - Presentation (bar layout/styling) lives in @riai/canvas-ui `HeaderBar`.
 *   - Wiring lives in the small `HeaderBrand` / `HeaderActions` pieces.
 *   - Swap any region by changing a slot here, or replace the whole header by
 *     passing a different `header` to <Layout/>.
 *
 * Intentional differences from the RIAI original: no app-coupled store imports,
 * inert notifications bell, and no Support link yet (no support destination in
 * the plugin shell).
 */
export const Header: React.FC = () => (
  <HeaderBar left={<HeaderBrand />} right={<HeaderActions />} />
);
