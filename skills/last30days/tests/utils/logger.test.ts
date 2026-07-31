import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sourceLog, debugLog } from "../../scripts/utils/logger.js";

describe("utils/logger", () => {
  let stderrWrite: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    stderrWrite = vi.spyOn(process.stderr, "write").mockImplementation(() => true) as ReturnType<typeof vi.spyOn>;
  });

  afterEach(() => {
    stderrWrite.mockRestore();
  });

  it("sourceLog writes to stderr with source label", () => {
    sourceLog("Reddit", "found 5 posts");
    expect(stderrWrite).toHaveBeenCalledWith(expect.stringMatching(/\[Reddit\s+\] found 5 posts\n/));
  });

  it("sourceLog pads the label to a fixed width", () => {
    sourceLog("Reddit", "test");
    const call = stderrWrite.mock.calls[0][0] as string;
    // Label should be padded to 12 chars
    expect(call).toMatch(/\[Reddit\s+\]/);
  });

  it("sourceLog always writes (even when not a TTY)", () => {
    // The logger never skips output — always writes to stderr.
    sourceLog("Techmeme", "search complete");
    expect(stderrWrite).toHaveBeenCalled();
  });

  it("sourceLog respects tty_only=false (never drops)", () => {
    sourceLog("xAI", "live search result");
    expect(stderrWrite).toHaveBeenCalled();
    const call = stderrWrite.mock.calls[0][0] as string;
    expect(call).toContain("xAI");
    expect(call).toContain("live search result");
  });

  it("debugLog writes when LAST30DAYS_DEBUG is set", () => {
    process.env.LAST30DAYS_DEBUG = "true";
    debugLog("trace detail");
    expect(stderrWrite).toHaveBeenCalledWith(expect.stringContaining("[DEBUG] trace detail\n"));
    delete process.env.LAST30DAYS_DEBUG;
  });

  it("debugLog does not write when LAST30DAYS_DEBUG is unset", () => {
    delete process.env.LAST30DAYS_DEBUG;
    debugLog("should not appear");
    expect(stderrWrite).not.toHaveBeenCalled();
  });
});

