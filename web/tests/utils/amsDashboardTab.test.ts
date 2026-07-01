import { describe, expect, it } from "vitest";

import {
  findGenericAmsDashboardTab,
  isGenericAmsDashboardTab,
} from "../../src/utils/amsDashboardTab";

describe("amsDashboardTab", () => {
  it("identifies generic AMS dashboard tabs", () => {
    expect(
      isGenericAmsDashboardTab({
        id: "ams-1",
        isAmsDashboard: true,
      }),
    ).toBe(true);
  });

  it("rejects ServiceNow remediate AMS tabs", () => {
    expect(
      isGenericAmsDashboardTab({
        isAmsDashboard: true,
        chatSessionId: "chat-uuid-1",
        amsForceAskAi: true,
      }),
    ).toBe(false);
  });

  it("rejects AMS tabs bound to a chat session", () => {
    expect(
      isGenericAmsDashboardTab({
        isAmsDashboard: true,
        chatSessionId: "chat-uuid-2",
      }),
    ).toBe(false);
  });

  it("finds the generic AMS tab when remediate tabs are listed first", () => {
    const tabs = [
      {
        id: "ams-snow-1",
        isAmsDashboard: true,
        chatSessionId: "snow-chat-1",
        amsForceAskAi: true,
      },
      {
        id: "ams-generic",
        isAmsDashboard: true,
      },
      {
        id: "chat-1",
        chatSessionId: "normal-chat-1",
      },
    ];

    expect(findGenericAmsDashboardTab(tabs)?.id).toBe("ams-generic");
  });

  it("returns undefined when only remediate AMS tabs exist", () => {
    const tabs = [
      {
        id: "ams-snow-1",
        isAmsDashboard: true,
        chatSessionId: "snow-chat-1",
        amsForceAskAi: true,
      },
    ];

    expect(findGenericAmsDashboardTab(tabs)).toBeUndefined();
  });
});
