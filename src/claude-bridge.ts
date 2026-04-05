import type { Subprocess } from "bun";

export interface ClaudeMessage {
  type: "user" | "assistant" | "status" | "error";
  content: string;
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

      if (data.type === "assistant" && data.message?.content) {
        const textParts = data.message.content
          .filter((part: { type: string }) => part.type === "text")
          .map((part: { text: string }) => part.text)
          .join("");
        if (textParts) {
          return { type: "assistant", content: textParts };
        }
      }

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
    }
  }

  stop(): void {
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }
}
