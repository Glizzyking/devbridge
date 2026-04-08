import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { SessionScanner } from "../src/session-scanner";
import { mkdtemp, rm, writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

describe("SessionScanner", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "devbridge-sessions-"));
    await mkdir(join(tempDir, "sessions"));
    await mkdir(join(tempDir, "projects"), { recursive: true });
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true });
  });

  test("returns empty array when no sessions exist", async () => {
    const scanner = new SessionScanner(tempDir);
    const sessions = await scanner.getLiveSessions();
    expect(sessions).toEqual([]);
  });

  test("returns empty when sessions dir missing", async () => {
    await rm(join(tempDir, "sessions"), { recursive: true });
    const scanner = new SessionScanner(tempDir);
    const sessions = await scanner.getLiveSessions();
    expect(sessions).toEqual([]);
  });

  test("detects session with alive PID (current process)", async () => {
    const pid = process.pid; // current process is alive
    const sessionData = {
      pid,
      sessionId: "test-session-123",
      cwd: "C:\\Users\\test\\myproject",
      startedAt: Date.now(),
      kind: "interactive",
      entrypoint: "cli",
    };
    await writeFile(
      join(tempDir, "sessions", `${pid}.json`),
      JSON.stringify(sessionData)
    );

    const scanner = new SessionScanner(tempDir);
    const sessions = await scanner.getLiveSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].sessionId).toBe("test-session-123");
    expect(sessions[0].projectName).toBe("myproject");
    expect(sessions[0].isActive).toBe(true);
  });

  test("ignores session with dead PID and old jsonl", async () => {
    const sessionData = {
      pid: 999999, // unlikely to be alive
      sessionId: "dead-session",
      cwd: "C:\\Users\\test\\oldproject",
      startedAt: Date.now() - 3600000, // 1 hour ago
      kind: "interactive",
      entrypoint: "cli",
    };
    await writeFile(
      join(tempDir, "sessions", "999999.json"),
      JSON.stringify(sessionData)
    );

    const scanner = new SessionScanner(tempDir);
    const sessions = await scanner.getLiveSessions();
    expect(sessions).toHaveLength(0);
  });

  test("detects session via recent jsonl mtime even with dead PID", async () => {
    const encodedCwd = "C--Users-test-recentproject";
    const sessionId = "recent-session";

    // Create project dir with recent jsonl
    const projectDir = join(tempDir, "projects", encodedCwd);
    await mkdir(projectDir, { recursive: true });
    await writeFile(join(projectDir, `${sessionId}.jsonl`), "{}");

    const sessionData = {
      pid: 999998, // dead PID
      sessionId,
      cwd: "C:\\Users\\test\\recentproject",
      startedAt: Date.now(),
      kind: "interactive",
      entrypoint: "cli",
    };
    await writeFile(
      join(tempDir, "sessions", "999998.json"),
      JSON.stringify(sessionData)
    );

    const scanner = new SessionScanner(tempDir, 10);
    const sessions = await scanner.getLiveSessions();
    // jsonl was just written so mtime is recent
    expect(sessions).toHaveLength(1);
    expect(sessions[0].projectName).toBe("recentproject");
  });

  test("derives project name from cwd", async () => {
    const pid = process.pid;
    const sessionData = {
      pid,
      sessionId: "name-test",
      cwd: "C:\\Users\\gsdan\\Desktop\\my-cool-app",
      startedAt: Date.now(),
      kind: "interactive",
      entrypoint: "cli",
    };
    await writeFile(
      join(tempDir, "sessions", `${pid}.json`),
      JSON.stringify(sessionData)
    );

    const scanner = new SessionScanner(tempDir);
    const sessions = await scanner.getLiveSessions();
    expect(sessions[0].projectName).toBe("my-cool-app");
  });
});
