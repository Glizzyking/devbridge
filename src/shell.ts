import type { IPty } from "node-pty";

type ShellCallback = (data: string) => void;

export class ShellManager {
  private shells: Map<string, IPty> = new Map();
  private listeners: Map<string, Set<ShellCallback>> = new Map();

  async spawn(id: string, cwd?: string): Promise<void> {
    if (this.shells.has(id)) return;

    const pty = await import("node-pty");
    const shell = process.platform === "win32" ? "powershell.exe" : "bash";

    const ptyProcess = pty.spawn(shell, [], {
      name: "xterm-256color",
      cols: 120,
      rows: 30,
      cwd: cwd || process.env.HOME || process.env.USERPROFILE || ".",
      env: process.env as Record<string, string>,
    });

    this.shells.set(id, ptyProcess);
    if (!this.listeners.has(id)) this.listeners.set(id, new Set());

    ptyProcess.onData((data: string) => {
      const callbacks = this.listeners.get(id);
      if (callbacks) {
        for (const cb of callbacks) cb(data);
      }
    });

    ptyProcess.onExit(() => {
      this.shells.delete(id);
      const callbacks = this.listeners.get(id);
      if (callbacks) {
        for (const cb of callbacks) cb("\r\n[Process exited]\r\n");
      }
    });
  }

  write(id: string, data: string): void {
    const shell = this.shells.get(id);
    if (shell) shell.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    const shell = this.shells.get(id);
    if (shell) shell.resize(cols, rows);
  }

  kill(id: string): void {
    const shell = this.shells.get(id);
    if (shell) {
      shell.kill();
      this.shells.delete(id);
    }
  }

  isRunning(id: string): boolean {
    return this.shells.has(id);
  }

  addListener(id: string, callback: ShellCallback): void {
    if (!this.listeners.has(id)) this.listeners.set(id, new Set());
    this.listeners.get(id)!.add(callback);
  }

  removeListener(id: string, callback: ShellCallback): void {
    this.listeners.get(id)?.delete(callback);
  }

  getActiveShells(): string[] {
    return Array.from(this.shells.keys());
  }
}
