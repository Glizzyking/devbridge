import type { Subprocess } from "bun";

export interface ClaudeMessage {
  type: "user" | "assistant" | "tool_use" | "tool_result" | "thinking" | "status" | "error" | "raw";
  content: string;
  toolName?: string;
  toolInput?: string;
}

type MessageCallback = (msg: ClaudeMessage) => void;

export class ClaudeBridge {
  private process: Subprocess | null = null;
  private sessionId: string | null = null;
  private claudeCommand: string;
  private listeners: Set<MessageCallback> = new Set();
  private buffer: string = "";

  constructor(claudeCommand: string = "claude") {
    this.claudeCommand = claudeCommand;
  }

  isRunning(): boolean {
    return this.process !== null;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  addListener(callback: MessageCallback): void {
    this.listeners.add(callback);
  }

  removeListener(callback: MessageCallback): void {
    this.listeners.delete(callback);
  }

  private emit(msg: ClaudeMessage): void {
    for (const listener of this.listeners) {
      listener(msg);
    }
  }

  static parseStreamLine(line: string): ClaudeMessage | null {
    try {
      const data = JSON.parse(line);

      // Assistant text content
      if (data.type === "assistant" && data.message?.content) {
        const messages: ClaudeMessage[] = [];
        for (const part of data.message.content) {
          if (part.type === "text" && part.text) {
            return { type: "assistant", content: part.text };
          }
          if (part.type === "tool_use") {
            return {
              type: "tool_use",
              content: JSON.stringify(part.input, null, 2),
              toolName: part.name,
              toolInput: JSON.stringify(part.input, null, 2),
            };
          }
          if (part.type === "thinking" && part.thinking) {
            return { type: "thinking", content: part.thinking };
          }
        }
      }

      // Content block delta (streaming)
      if (data.type === "content_block_delta") {
        if (data.delta?.type === "text_delta" && data.delta.text) {
          return { type: "assistant", content: data.delta.text };
        }
        if (data.delta?.type === "thinking_delta" && data.delta.thinking) {
          return { type: "thinking", content: data.delta.thinking };
        }
        if (data.delta?.type === "input_json_delta" && data.delta.partial_json) {
          return { type: "raw", content: data.delta.partial_json };
        }
      }

      // Content block start (tool use start)
      if (data.type === "content_block_start") {
        if (data.content_block?.type === "tool_use") {
          return {
            type: "tool_use",
            content: "",
            toolName: data.content_block.name,
          };
        }
        if (data.content_block?.type === "thinking") {
          return { type: "thinking", content: "" };
        }
      }

      // Tool result
      if (data.type === "tool_result" || (data.type === "result" && data.subtype === "tool_result")) {
        const content = typeof data.output === "string" ? data.output : JSON.stringify(data.output, null, 2);
        return { type: "tool_result", content: content || "(no output)" };
      }

      // System messages
      if (data.type === "system" && data.message) {
        return { type: "status", content: data.message };
      }

      // Final result
      if (data.type === "result" && data.result) {
        return { type: "assistant", content: data.result };
      }

      return null;
    } catch {
      return null;
    }
  }

  async start(resumeSessionId?: string): Promise<void> {
    if (this.process) return;

    const args = [
      "--print",
      "--output-format", "stream-json",
      "--verbose",
    ];

    if (resumeSessionId) {
      args.push("--resume", resumeSessionId);
      this.sessionId = resumeSessionId;
    }

    this.emit({ type: "status", content: "Claude session starting..." });
  }

  async send(message: string): Promise<void> {
    const args = [
      "--print",
      "--output-format", "stream-json",
      "--verbose",
    ];

    if (this.sessionId) {
      args.push("--resume", this.sessionId);
    }

    args.push(message);

    this.emit({ type: "status", content: "thinking" });

    const proc = Bun.spawn([this.claudeCommand, ...args], {
      stdout: "pipe",
      stderr: "pipe",
    });

    this.process = proc;

    // Stream stderr for errors
    this.streamStderr(proc.stderr);

    const reader = proc.stdout.getReader();
    const decoder = new TextDecoder();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        this.buffer += decoder.decode(value, { stream: true });
        const lines = this.buffer.split("\n");
        this.buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          const parsed = ClaudeBridge.parseStreamLine(trimmed);
          if (parsed) {
            this.emit(parsed);
          }

          // Capture session ID from stream
          try {
            const data = JSON.parse(trimmed);
            if (data.session_id) {
              this.sessionId = data.session_id;
            }
          } catch {}
        }
      }
    } finally {
      this.process = null;
      this.emit({ type: "status", content: "done" });
    }
  }

  private async streamStderr(stderr: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stderr.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true }).trim();
        if (text) {
          this.emit({ type: "error", content: text });
        }
      }
    } catch {}
  }

  stop(): void {
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }
}
