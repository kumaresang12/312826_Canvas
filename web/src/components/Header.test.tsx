import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import Header from "./Header";

const setModeMock = vi.fn();
const togglePanelMock = vi.fn();

vi.mock("../contexts/ThemeProvider", () => ({
  useTheme: () => ({ mode: "light", setMode: setModeMock }),
}));

vi.mock("../stores/notificationStore", () => ({
  useNotificationStore: (selector: (state: { unreadCount: number; togglePanel: () => void }) => unknown) =>
    selector({ unreadCount: 2, togglePanel: togglePanelMock }),
}));

vi.mock("../stores/canvasSessionStore", () => ({
  useCanvasSessionStore: { getState: () => ({ clearSession: vi.fn() }) },
  clearCanvasTabPersistence: vi.fn(),
}));

vi.mock("../stores/stepProgressStore", () => ({
  useStepProgressStore: { getState: () => ({ resetProgress: vi.fn() }) },
}));

vi.mock("../stores/useTabContentStore", () => ({
  useTabContentStore: { getState: () => ({ clearAll: vi.fn() }) },
}));

vi.mock("../utils/assets", () => ({
  img: (asset: string) => asset,
}));

vi.mock("../workspace/workspaceAccess", () => {
  let selectedWorkspaceId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const menuItems = [
    {
      id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      label: "Master Tenant",
      section: "tenant",
    },
    {
      id: "6a01270b-8ac7-4268-b933-4f87b044fb1e",
      label: "Takeda Intelligent Service Platform",
      section: "workspace",
    },
    {
      id: "7f6bf5f3-e5c5-491f-b8e7-1fae03c03fca",
      label: "Takeda Supply Chain",
      section: "workspace",
    },
  ];

  return {
    initializeWorkspaceAccess: vi.fn(async () => {}),
    getWorkspaceSelectionSnapshot: () => ({
      menuItems,
      selectedWorkspaceId,
      userEmail: "ajith.b.rajendran@accenture.com",
      workspaceAccess: null,
    }),
    subscribeToWorkspaceAccess: (listener: () => void) => {
      listener();
      return () => {};
    },
    setSelectedWorkspaceId: vi.fn(async (id: string) => {
      selectedWorkspaceId = id;
    }),
  };
});

describe("Header tenant dropdown", () => {
  it("opens and closes the tenant menu", async () => {
    render(
      <MemoryRouter>
        <Header isFixed={false} />
      </MemoryRouter>
    );

    const trigger = screen.getByRole("button", { name: /select tenant and workspace/i });
    fireEvent.click(trigger);

    expect(screen.getByRole("menu")).toBeInTheDocument();
  expect(await screen.findByRole("menuitem", { name: /master tenant/i })).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("updates selected label when choosing a workspace", async () => {
    render(
      <MemoryRouter>
        <Header isFixed={false} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /select tenant and workspace/i }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /takeda supply chain/i }));

    expect(screen.getByText("Takeda Supply Chain")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
