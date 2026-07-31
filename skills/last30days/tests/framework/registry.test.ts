import { describe, it, expect } from "vitest";
import { ToolRegistry, registerAllProviders } from "../../scripts/framework/registry.js";
import { z } from "zod";

describe("framework/registry", () => {
  it("ToolRegistry.register stores a tool", () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "test_tool",
      description: "A test tool",
      schema: z.object({ query: z.string() }),
      handler: async () => ({ items: [], artifact: {} }),
    });
    expect(registry.has("test_tool")).toBe(true);
  });

  it("ToolRegistry.get returns undefined for unknown tools", () => {
    const registry = new ToolRegistry();
    expect(registry.get("missing")).toBeUndefined();
  });

  it("ToolRegistry.list returns all registered names", () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "tool_a", description: "", schema: z.object({}), handler: async () => ({ items: [], artifact: {} }),
    });
    registry.register({
      name: "tool_b", description: "", schema: z.object({}), handler: async () => ({ items: [], artifact: {} }),
    });
    expect(registry.list()).toContain("tool_a");
    expect(registry.list()).toContain("tool_b");
    expect(registry.list()).toHaveLength(2);
  });

  it("ToolRegistry.getAll returns all definitions", () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "tool_a", description: "", schema: z.object({}), handler: async () => ({ items: [], artifact: {} }),
    });
    expect(registry.getAll()).toHaveLength(1);
  });

  it("registerProvider is a shorthand for register", () => {
    const registry = new ToolRegistry();
    registry.registerProvider(
      "my_provider",
      z.object({ topic: z.string() }),
      async () => ({ items: [], artifact: {} }),
      "My provider description",
    );
    expect(registry.has("my_provider")).toBe(true);
    const tool = registry.get("my_provider");
    expect(tool?.description).toBe("My provider description");
  });

  describe("registerAllProviders", () => {
    it("registers all four target providers", () => {
      const registry = new ToolRegistry();
      registerAllProviders(registry);
      expect(registry.has("search_reddit")).toBe(true);
      expect(registry.has("search_techmeme")).toBe(true);
      expect(registry.has("search_perplexity")).toBe(true);
      expect(registry.has("search_xai")).toBe(true);
    });

    it("each registered tool has a valid Zod schema", () => {
      const registry = new ToolRegistry();
      registerAllProviders(registry);
      for (const name of registry.list()) {
        const tool = registry.get(name);
        expect(tool?.schema).toBeDefined();
      }
    });
  });
});

