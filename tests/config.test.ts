import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { loadConfig, DEFAULT_CONFIG, type DevBridgeConfig } from "../src/config";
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
    expect(config.host).toBe("0.0.0.0");
    expect(config.portsToScan).toEqual([3000, 3001, 4000, 5173, 5174, 8000, 8080, 8888]);
    expect(config.scanIntervalSeconds).toBe(30);
    expect(config.claudeCommand).toBe("claude");
    expect(config.pin).toBeNull();
  });

  test("merges user config with defaults", async () => {
    const configPath = join(tempDir, "config.json");
    await writeFile(configPath, JSON.stringify({ port: 9999, pin: "1234" }));
    const config = await loadConfig(configPath);
    expect(config.port).toBe(9999);
    expect(config.pin).toBe("1234");
    expect(config.host).toBe("0.0.0.0");
  });

  test("creates config directory and default file when missing", async () => {
    const nested = join(tempDir, "subdir", "config.json");
    const config = await loadConfig(nested);
    expect(config.port).toBe(7777);
    const file = Bun.file(nested);
    expect(await file.exists()).toBe(true);
  });
});
