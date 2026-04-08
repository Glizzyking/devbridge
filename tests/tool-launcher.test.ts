import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { ToolLauncher } from "../src/tool-launcher";
import { loadConfig, type DevBridgeConfig, DEFAULT_CONFIG } from "../src/config";
import { mkdtemp, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

describe("ToolLauncher", () => {
  let tempDir: string;
  let config: DevBridgeConfig;
  let configPath: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "devbridge-tools-"));
    configPath = join(tempDir, "config.json");
    config = await loadConfig(configPath);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true });
  });

  test("getTools returns empty list initially", () => {
    const launcher = new ToolLauncher(config, configPath);
    expect(launcher.getTools()).toEqual([]);
  });

  test("registerTool adds a tool and persists", async () => {
    const launcher = new ToolLauncher(config, configPath);
    const tool = await launcher.registerTool({
      name: "Test Server",
      command: "echo hello",
      cwd: tempDir,
      description: "A test tool",
      autoStart: false,
    });
    expect(tool.id).toBe("test-server");
    expect(launcher.getTools()).toHaveLength(1);
    expect(launcher.getTools()[0].name).toBe("Test Server");
  });

  test("removeTool removes a tool", async () => {
    const launcher = new ToolLauncher(config, configPath);
    const tool = await launcher.registerTool({
      name: "Remove Me",
      command: "echo bye",
      cwd: tempDir,
      description: "Will be removed",
      autoStart: false,
    });
    await launcher.removeTool(tool.id);
    expect(launcher.getTools()).toHaveLength(0);
  });

  test("startTool runs a command and captures output", async () => {
    const launcher = new ToolLauncher(config, configPath);
    await launcher.registerTool({
      name: "Echo Test",
      command: "echo hello-world",
      cwd: tempDir,
      description: "Echoes hello",
      autoStart: false,
    });

    const messages: any[] = [];
    launcher.addListener("echo-test", (msg) => messages.push(msg));
    launcher.startTool("echo-test");

    // Wait for process to finish
    await new Promise((r) => setTimeout(r, 1000));

    const logs = launcher.getLogs("echo-test");
    expect(logs.some((l) => l.includes("hello-world"))).toBe(true);
  });

  test("stopTool kills the process", async () => {
    const launcher = new ToolLauncher(config, configPath);
    await launcher.registerTool({
      name: "Long Runner",
      command: "sleep 60",
      cwd: tempDir,
      description: "Runs for a while",
      autoStart: false,
    });

    launcher.startTool("long-runner");
    expect(launcher.isRunning("long-runner")).toBe(true);
    launcher.stopTool("long-runner");
    expect(launcher.isRunning("long-runner")).toBe(false);
  });

  test("getLogs returns buffered output", async () => {
    const launcher = new ToolLauncher(config, configPath);
    await launcher.registerTool({
      name: "Multi Line",
      command: "echo line1 && echo line2 && echo line3",
      cwd: tempDir,
      description: "Multi-line output",
      autoStart: false,
    });

    launcher.startTool("multi-line");
    await new Promise((r) => setTimeout(r, 1000));

    const logs = launcher.getLogs("multi-line");
    expect(logs.length).toBeGreaterThanOrEqual(3);
    const lastTwo = launcher.getLogs("multi-line", 2);
    expect(lastTwo).toHaveLength(2);
  });
});
