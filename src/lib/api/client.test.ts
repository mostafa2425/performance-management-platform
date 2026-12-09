import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./client";

describe("API rate-limit metadata", () => {
  it("parses Retry-After seconds from an API response", () => {
    const error = new ApiRequestError(429, {
      error: { code: "too_many_requests", message: "Rate limited" },
    }, "Request failed", "18");
    expect(error.status).toBe(429);
    expect(error.code).toBe("too_many_requests");
    expect(error.retryAfterSeconds).toBe(18);
  });

  it("rounds fractional Retry-After values up", () => {
    const error = new ApiRequestError(429, undefined, "Rate limited", "2.2");
    expect(error.retryAfterSeconds).toBe(3);
  });

  it("leaves invalid or absent Retry-After values undefined", () => {
    expect(new ApiRequestError(429, undefined, "Rate limited").retryAfterSeconds).toBeUndefined();
    expect(new ApiRequestError(429, undefined, "Rate limited", "unknown").retryAfterSeconds).toBeUndefined();
    expect(new ApiRequestError(429, undefined, "Rate limited", "0").retryAfterSeconds).toBeUndefined();
  });
});
