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

  test("parses tool_use from stream JSON", () => {
    const line = JSON.stringify({
      type: "assistant",
      message: {
        content: [{ type: "tool_use", name: "Read", input: { file_path: "/test.txt" } }],
      },
    });
    const parsed = ClaudeBridge.parseStreamLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe("tool_use");
    expect(parsed!.toolName).toBe("Read");
  });

  test("parses thinking from stream JSON", () => {
    const line = JSON.stringify({
      type: "assistant",
      message: {
        content: [{ type: "thinking", thinking: "Let me consider this..." }],
      },
    });
    const parsed = ClaudeBridge.parseStreamLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe("thinking");
    expect(parsed!.content).toBe("Let me consider this...");
  });

  test("parses content_block_delta text", () => {
    const line = JSON.stringify({
      type: "content_block_delta",
      delta: { type: "text_delta", text: "streaming text" },
    });
    const parsed = ClaudeBridge.parseStreamLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe("assistant");
    expect(parsed!.content).toBe("streaming text");
  });

  test("parses content_block_start for tool_use", () => {
    const line = JSON.stringify({
      type: "content_block_start",
      content_block: { type: "tool_use", name: "Bash" },
    });
    const parsed = ClaudeBridge.parseStreamLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe("tool_use");
    expect(parsed!.toolName).toBe("Bash");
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
