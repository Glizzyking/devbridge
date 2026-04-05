import { describe, test, expect } from "bun:test";
import { ClaudeBridge, type ClaudeMessage } from "../src/claude-bridge";

describe("ClaudeBridge", () => {
  test("creates a new session", () => {
    const bridge = new ClaudeBridge("echo");
    expect(bridge.isRunning()).toBe(false);
    expect(bridge.getSessionId()).toBeNull();
  });

  test("parses assistant message from stream JSON", () => {
    const line = JSON.stringify({
      type: "assistant",
      message: {
        content: [{ type: "text", text: "Hello from Claude" }],
      },
    });
    const parsed = ClaudeBridge.parseStreamLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe("assistant");
    expect(parsed!.content).toBe("Hello from Claude");
  });

  test("returns null for non-message stream lines", () => {
    const line = JSON.stringify({ type: "ping" });
    const parsed = ClaudeBridge.parseStreamLine(line);
    expect(parsed).toBeNull();
  });

  test("handles malformed JSON gracefully", () => {
    const parsed = ClaudeBridge.parseStreamLine("not json");
    expect(parsed).toBeNull();
  });
});
