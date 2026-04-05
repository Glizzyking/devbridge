import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { loadConfig, saveConfig, DEFAULT_CONFIG, type DevBridgeConfig } from "../src/config";
import { mkdtemp, rm, writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

describe("loadConfig", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "devbridge-test-"));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true });
  });

  test("returns default config when no config file exists", async () => {
    const config = await loadConfig(join(tempDir, "config.json"));
    expect(config.port).toBe(7777);
    expect(config.host).toBe("::");
    expect(config.portsToScan).toEqual([3000, 3001, 4000, 5173, 5174, 8000, 8080, 8888]);
    expect(config.scanIntervalSeconds).toBe(30);
    expect(config.claudeCommand).toBe("claude");
    expect(config.pin).toBeNull();
  });

  test("returns default fileBrowser config", async () => {
    const config = await loadConfig(join(tempDir, "config.json"));
    expect(config.fileBrowser.roots).toEqual([]);
    expect(config.fileBrowser.hiddenPatterns).toEqual([
      ".git", "node_modules", ".env*", "*.pem", "*.key", ".ssh",
    ]);
    expect(config.fileBrowser.maxUploadSizeMB).toBe(100);
  });

  test("returns default tools and clipboard config", async () => {
    const config = await loadConfig(join(tempDir, "config.json"));
    expect(config.tools).toEqual([]);
    expect(config.clipboard.maxHistory).toBe(50);
  });

  test("merges user config with defaults", async () => {
    const configPath = join(tempDir, "config.json");
    await writeFile(configPath, JSON.stringify({ port: 9999, pin: "1234" }));
    const config = await loadConfig(configPath);
    expect(config.port).toBe(9999);
    expect(config.pin).toBe("1234");
    expect(config.host).toBe("::");
  });

  test("deep merges fileBrowser — user partial override preserves defaults", async () => {
    const configPath = join(tempDir, "config.json");
    await writeFile(configPath, JSON.stringify({ port: 9999, fileBrowser: { maxUploadSizeMB: 200 } }));
    const config = await loadConfig(configPath);
    expect(config.port).toBe(9999);
    expect(config.fileBrowser.maxUploadSizeMB).toBe(200);
    expect(config.fileBrowser.roots).toEqual([]);
    expect(config.fileBrowser.hiddenPatterns).toEqual([
      ".git", "node_modules", ".env*", "*.pem", "*.key", ".ssh",
    ]);
  });

  test("deep merges clipboard — user partial override preserves defaults", async () => {
    const configPath = join(tempDir, "config.json");
    await writeFile(configPath, JSON.stringify({ clipboard: { maxHistory: 100 } }));
    const config = await loadConfig(configPath);
    expect(config.clipboard.maxHistory).toBe(100);
  });

  test("uses user tools array when provided", async () => {
    const configPath = join(tempDir, "config.json");
    const tool = { id: "t1", name: "My Tool", command: "echo hi", cwd: "/tmp", description: "test", autoStart: false };
    await writeFile(configPath, JSON.stringify({ tools: [tool] }));
    const config = await loadConfig(configPath);
    expect(config.tools).toHaveLength(1);
    expect(config.tools[0].id).toBe("t1");
  });

  test("creates config directory and default file when missing", async () => {
    const nested = join(tempDir, "subdir", "config.json");
    const config = await loadConfig(nested);
    expect(config.port).toBe(7777);
    const file = Bun.file(nested);
    expect(await file.exists()).toBe(true);
  });
});

describe("saveConfig", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "devbridge-test-"));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true });
  });

  test("writes config to disk and can be read back", async () => {
    const configPath = join(tempDir, "config.json");
    const modified: DevBridgeConfig = {
      ...DEFAULT_CONFIG,
      port: 8888,
      pin: "5678",
      fileBrowser: { ...DEFAULT_CONFIG.fileBrowser, maxUploadSizeMB: 250 },
    };
    await saveConfig(modified, configPath);
    const config = await loadConfig(configPath);
    expect(config.port).toBe(8888);
    expect(config.pin).toBe("5678");
    expect(config.fileBrowser.maxUploadSizeMB).toBe(250);
    expect(config.fileBrowser.roots).toEqual([]);
  });

  test("creates missing directories when saving", async () => {
    const nested = join(tempDir, "nested", "deep", "config.json");
    await saveConfig(DEFAULT_CONFIG, nested);
    const file = Bun.file(nested);
    expect(await file.exists()).toBe(true);
  });
});
