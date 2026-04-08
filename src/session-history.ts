import { readdir, stat, readFile } from "fs/promises";
import { join, basename } from "path";

export interface SessionSummary {
  sessionId: string;
  project: string;
  projectPath: string;
  firstMessage: string;
  messageCount: number;
  timestamp: string;
  modified: string;
}

export interface SessionMessage {
  type: string;
  role?: string;
  content?: string;
  timestamp?: string;
  toolName?: string;
}

export class SessionHistory {
  private claudeDir: string;

  constructor(claudeDir?: string) {
    this.claudeDir = claudeDir || join(process.env.HOME || process.env.USERPROFILE || "", ".claude");
  }

  async getProjects(): Promise<string[]> {
    const projectsDir = join(this.claudeDir, "projects");
    try {
      const entries = await readdir(projectsDir);
      const dirs: string[] = [];
      for (const entry of entries) {
        const s = await stat(join(projectsDir, entry));
        if (s.isDirectory()) {
          // Only include actual project dirs (not session subdirs which are UUIDs)
          if (!entry.match(/^[0-9a-f]{8}-/)) {
            dirs.push(entry);
          }
        }
      }
      return dirs;
    } catch {
      return [];
    }
  }

  async getSessionsForProject(encodedProject: string, limit: number = 20): Promise<SessionSummary[]> {
    const projectDir = join(this.claudeDir, "projects", encodedProject);
    const results: SessionSummary[] = [];

    try {
      const files = await readdir(projectDir);
      const jsonlFiles = files.filter((f) => f.endsWith(".jsonl"));

      // Get mtime for sorting
      const withMtime: { file: string; mtime: number }[] = [];
      for (const file of jsonlFiles) {
        try {
          const s = await stat(join(projectDir, file));
          withMtime.push({ file, mtime: s.mtimeMs });
        } catch {}
      }

      // Sort by most recent first
      withMtime.sort((a, b) => b.mtime - a.mtime);

      for (const { file, mtime } of withMtime.slice(0, limit)) {
        const sessionId = file.replace(".jsonl", "");
        try {
          const content = await readFile(join(projectDir, file), "utf-8");
          const lines = content.split("\n").filter(Boolean);

          let firstMessage = "";
          let messageCount = 0;
          let timestamp = "";

          for (const line of lines) {
            try {
              const data = JSON.parse(line);
              if (data.type === "user" && data.message?.content) {
                messageCount++;
                if (!firstMessage) {
                  firstMessage = typeof data.message.content === "string"
                    ? data.message.content.slice(0, 120)
                    : "(complex message)";
                  timestamp = data.timestamp || "";
                }
              }
              if (data.type === "assistant") {
                messageCount++;
              }
            } catch {}
          }

          // Decode project name: C--Users-gsdan-Desktop-myapp → myapp
          const parts = encodedProject.split("-").filter(Boolean);
          const projectName = parts[parts.length - 1] || encodedProject;

          results.push({
            sessionId,
            project: projectName,
            projectPath: encodedProject,
            firstMessage: firstMessage || "(empty session)",
            messageCount,
            timestamp,
            modified: new Date(mtime).toISOString(),
          });
        } catch {}
      }
    } catch {}

    return results;
  }

  async getSessionTranscript(encodedProject: string, sessionId: string): Promise<SessionMessage[]> {
    const filePath = join(this.claudeDir, "projects", encodedProject, `${sessionId}.jsonl`);
    const messages: SessionMessage[] = [];

    try {
      const content = await readFile(filePath, "utf-8");
      const lines = content.split("\n").filter(Boolean);

      for (const line of lines) {
        try {
          const data = JSON.parse(line);

          if (data.type === "user" && data.message?.content) {
            messages.push({
              type: "user",
              role: "user",
              content: typeof data.message.content === "string"
                ? data.message.content
                : JSON.stringify(data.message.content),
              timestamp: data.timestamp,
            });
          }

          if (data.type === "assistant" && data.message?.content) {
            const content = data.message.content;
            if (Array.isArray(content)) {
              for (const block of content) {
                if (block.type === "text" && block.text) {
                  messages.push({
                    type: "assistant",
                    role: "assistant",
                    content: block.text,
                    timestamp: data.timestamp,
                  });
                }
                if (block.type === "tool_use") {
                  messages.push({
                    type: "tool_use",
                    toolName: block.name,
                    content: JSON.stringify(block.input, null, 2),
                    timestamp: data.timestamp,
                  });
                }
              }
            }
          }
        } catch {}
      }
    } catch {}

    return messages;
  }
}
