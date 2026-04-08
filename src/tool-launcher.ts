import type { Subprocess } from "bun";
import { type ToolConfig, type DevBridgeConfig, saveConfig } from "./config";

export interface ToolStatus extends ToolConfig {
  running: boolean;
  pid: number | null;
}

export interface ToolMessage {
  type: "tool";
  action: "stdout" | "stderr" | "status";
  toolId: string;
  content: string;
  timestamp: number;
}

type ToolCallback = (msg: ToolMessage) => void;

export class ToolLauncher {
  private config: DevBridgeConfig;
  private configPath: string;
  private processes: Map<string, Subprocess> = new Map();
  private logs: Map<string, string[]> = new Map();
  private listeners: Map<string, Set<ToolCallback>> = new Map();
  private maxLogLines = 1000;

  constructor(config: DevBridgeConfig, configPath?: string) {
    this.config = { ...config, tools: [...config.tools] };
    this.configPath = configPath || `${process.env.HOME || process.env.USERPROFILE}/.devbridge/config.json`;
  }

  getTools(): ToolStatus[] {
    return this.config.tools.map((tool) => ({
      ...tool,
      running: this.processes.has(tool.id),
      pid: this.processes.get(tool.id)?.pid ?? null,
    }));
  }

  getTool(id: string): ToolConfig | undefined {
    return this.config.tools.find((t) => t.id === id);
  }

  async registerTool(tool: Omit<ToolConfig, "id">): Promise<ToolConfig> {
    const id = tool.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const newTool: ToolConfig = { id, ...tool };
    this.config.tools.push(newTool);
    await saveConfig(this.config, this.configPath);
    return newTool;
  }

  async removeTool(id: string): Promise<void> {
    this.stopTool(id);
    this.config.tools = this.config.tools.filter((t) => t.id !== id);
    await saveConfig(this.config, this.configPath);
  }

  startTool(id: string): void {
    const tool = this.getTool(id);
    if (!tool) throw new Error(`Tool not found: ${id}`);
    if (this.processes.has(id)) return;

    const logBuffer: string[] = [];
    this.logs.set(id, logBuffer);

    const proc = Bun.spawn(["sh", "-c", tool.command], {
      cwd: tool.cwd,
      stdout: "pipe",
      stderr: "pipe",
    });

    this.processes.set(id, proc);
    this.emit(id, { type: "tool", action: "status", toolId: id, content: "started", timestamp: Date.now() });

    // Stream stdout
    this.streamOutput(id, proc.stdout, "stdout", logBuffer);
    // Stream stderr
    this.streamOutput(id, proc.stderr, "stderr", logBuffer);

    // Handle exit
    proc.exited.then(() => {
      this.processes.delete(id);
      this.emit(id, { type: "tool", action: "status", toolId: id, content: "stopped", timestamp: Date.now() });
    });
  }

  private async streamOutput(id: string, stream: ReadableStream<Uint8Array>, action: "stdout" | "stderr", logBuffer: string[]): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        const lines = text.split("\n");
        for (const line of lines) {
          if (!line) continue;
          logBuffer.push(line);
          if (logBuffer.length > this.maxLogLines) logBuffer.shift();
          this.emit(id, { type: "tool", action, toolId: id, content: line, timestamp: Date.now() });
        }
      }
    } catch {}
  }

  stopTool(id: string): void {
    const proc = this.processes.get(id);
    if (proc) {
      proc.kill();
      this.processes.delete(id);
    }
  }

  isRunning(id: string): boolean {
    return this.processes.has(id);
  }

  getLogs(id: string, lines?: number): string[] {
    const log = this.logs.get(id) || [];
    return lines ? log.slice(-lines) : [...log];
  }

  addListener(id: string, callback: ToolCallback): void {
    if (!this.listeners.has(id)) this.listeners.set(id, new Set());
    this.listeners.get(id)!.add(callback);
  }

  removeListener(id: string, callback: ToolCallback): void {
    this.listeners.get(id)?.delete(callback);
  }

  private emit(id: string, msg: ToolMessage): void {
    const callbacks = this.listeners.get(id);
    if (callbacks) {
      for (const cb of callbacks) cb(msg);
    }
  }
}
