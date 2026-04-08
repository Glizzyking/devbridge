import { readdir, stat } from "fs/promises";
import { join, basename } from "path";

export interface LiveSession {
  sessionId: string;
  pid: number;
  cwd: string;
  projectName: string;
  startedAt: number;
  isActive: boolean;
  kind: string;
}

interface SessionFile {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: number;
  kind: string;
  entrypoint: string;
}

function encodeCwd(cwd: string): string {
  // C:\Users\gsdan → C--Users-gsdan
  return cwd.replace(/:\\/g, "--").replace(/[/\\]/g, "-");
}

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export class SessionScanner {
  private claudeDir: string;
  private activeThresholdMs: number;

  constructor(claudeDir?: string, activeThresholdMinutes: number = 10) {
    this.claudeDir = claudeDir || join(process.env.HOME || process.env.USERPROFILE || "", ".claude");
    this.activeThresholdMs = activeThresholdMinutes * 60 * 1000;
  }

  async getLiveSessions(): Promise<LiveSession[]> {
    const sessionsDir = join(this.claudeDir, "sessions");
    const projectsDir = join(this.claudeDir, "projects");
    const results: LiveSession[] = [];

    let files: string[];
    try {
      files = await readdir(sessionsDir);
    } catch {
      return [];
    }

    const jsonFiles = files.filter((f) => f.endsWith(".json"));

    for (const file of jsonFiles) {
      try {
        const content = await Bun.file(join(sessionsDir, file)).json() as SessionFile;
        const { pid, sessionId, cwd, startedAt, kind } = content;

        // Check if PID is alive
        let active = isPidAlive(pid);

        // Also check .jsonl mtime as fallback (especially on Windows)
        if (!active) {
          const encoded = encodeCwd(cwd);
          const jsonlDir = join(projectsDir, encoded);
          try {
            const jsonlFiles = await readdir(jsonlDir);
            const sessionJsonl = jsonlFiles.find((f) => f.includes(sessionId));
            if (sessionJsonl) {
              const s = await stat(join(jsonlDir, sessionJsonl));
              const age = Date.now() - s.mtimeMs;
              if (age < this.activeThresholdMs) {
                active = true;
              }
            }
          } catch {}
        }

        if (active) {
          const pathParts = cwd.replace(/\\/g, "/").split("/");
          const projectName = pathParts[pathParts.length - 1] || cwd;

          results.push({
            sessionId,
            pid,
            cwd,
            projectName,
            startedAt,
            isActive: true,
            kind: kind || "interactive",
          });
        }
      } catch {}
    }

    return results;
  }
}
