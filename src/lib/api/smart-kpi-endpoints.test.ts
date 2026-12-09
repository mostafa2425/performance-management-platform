import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({
  apiClient: {},
  apiGet: vi.fn(),
  apiGetRaw: vi.fn(),
  apiSend: vi.fn(),
  apiSendRaw: vi.fn(),
}));

import { apiSend } from "./client";
import { plansApi } from "./endpoints";

const sendMock = vi.mocked(apiSend);

describe("SMART plan endpoints", () => {
  beforeEach(() => sendMock.mockReset());

  it("posts the current KPI and objective content for SMART analysis", async () => {
    const body = {
      kpi: {
        name: { en: "Resolve support requests", ar: "حل طلبات الدعم" },
        measurement_type: "percentage",
        direction: "higher" as const,
        target: 95,
      },
      objective: {
        text: { en: "Improve customer support", ar: "تحسين دعم العملاء" },
        category_id: 4,
      },
    };
    sendMock.mockResolvedValueOnce({ status: "passed" } as never);

    await plansApi.smartAnalysis(12, body);

    expect(sendMock).toHaveBeenCalledWith("post", "/plans/12/smart-analysis", body);
  });

  it("posts bilingual KPI wording requests without applying suggestions", async () => {
    const body = {
      type: "kpi" as const,
      text: { en: "Support quality", ar: "جودة الدعم" },
      objective_text: { en: "Improve customer support", ar: "تحسين دعم العملاء" },
      kpi: { measurement_type: "percentage", direction: "higher" as const, target: 95 },
    };
    sendMock.mockResolvedValueOnce({ needs_improvement: true } as never);

    await plansApi.wordingSuggestions(12, body);

    expect(sendMock).toHaveBeenCalledWith("post", "/plans/12/wording-suggestions", body);
  });

  it("posts the required reason for an Admin SMART override", async () => {
    sendMock.mockResolvedValueOnce({ status: "passed", kind: "override" } as never);

    await plansApi.smartOverride(12, 83, "Reviewed and approved by Admin.");

    expect(sendMock).toHaveBeenCalledWith("post", "/plans/12/kpis/83/smart-override", {
      reason: "Reviewed and approved by Admin.",
    });
  });
});
