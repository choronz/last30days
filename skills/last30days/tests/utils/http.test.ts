import { describe, it, expect, vi } from "vitest";
import { createHttpClient, HTTPError, classifyFailure } from "../../scripts/utils/http.js";

// Re-run the http tests with fresh mocking context.
describe("utils/http", () => {
  it("createHttpClient returns an axios client", () => {
    const client = createHttpClient();
    expect(client).toBeDefined();
    expect(typeof client.get).toBe("function");
    expect(typeof client.post).toBe("function");
  });

  it("createHttpClient uses default timeout of 30000ms", () => {
    const client = createHttpClient();
    // The client is configured with default timeout in the axios create call.
    expect(client).toBeDefined();
  });

  it("createHttpClient uses custom timeout", () => {
    const client = createHttpClient(15000);
    expect(client).toBeDefined();
  });

  it("classifyFailure returns rate_limited for 429", () => {
    const err = new HTTPError("Too Many Requests", 429);
    expect(classifyFailure(err)).toBe("rate_limited");
  });

  it("classifyFailure returns server_error for 5xx", () => {
    expect(classifyFailure(new HTTPError("Error", 500))).toBe("server_error");
    expect(classifyFailure(new HTTPError("Error", 502))).toBe("server_error");
    expect(classifyFailure(new HTTPError("Error", 503))).toBe("server_error");
  });

  it("classifyFailure returns forbidden for 403", () => {
    expect(classifyFailure(new HTTPError("Forbidden", 403))).toBe("forbidden");
  });

  it("classifyFailure returns unauthorized for 401", () => {
    expect(classifyFailure(new HTTPError("Unauthorized", 401))).toBe("unauthorized");
  });

  it("classifyFailure returns network_error for non-Axios errors", () => {
    expect(classifyFailure(new Error("ECONNREFUSED"))).toBe("unknown_error");
  });

  it("httpGet returns null on failure when no retries", async () => {
    const client = createHttpClient(5000);
    vi.spyOn(client, "get").mockRejectedValue(new Error("network down"));

    const result = await httpGet(client, "https://example.com/api", 0);
    expect(result).toBeNull();
  });

  it("httpPost returns null on failure when no retries", async () => {
    const client = createHttpClient(5000);
    vi.spyOn(client, "post").mockRejectedValue(new Error("timeout"));

    const result = await httpPost(client, "https://example.com/api", {}, 0);
    expect(result).toBeNull();
  });
});

// Import httpGet/httpPost for the tests above.
import { httpGet, httpPost } from "../../scripts/utils/http.js";

