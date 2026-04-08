import { mkdir, writeFile } from "fs/promises";
import { dirname } from "path";

export interface ToolConfig {
  id: string;
  name: string;
  command: string;
  cwd: string;
  description: string;
  autoStart: boolean;
}

export interface DevBridgeConfig {
  port: number;
  host: string;
  portsToScan: number[];
  scanIntervalSeconds: number;
  claudeCommand: string;
  pin: string | null;
  fileBrowser: {
    roots: string[];
    hiddenPatterns: string[];
    maxUploadSizeMB: number;
  };
  tools: ToolConfig[];
  clipboard: {
    maxHistory: number;
  };
  sessions: {
    scanIntervalSeconds: number;
    activeThresholdMinutes: number;
  };
}

export const DEFAULT_CONFIG: DevBridgeConfig = {
  port: 7777,
  host: "::",
  portsToScan: [3000, 3001, 4000, 5173, 5174, 8000, 8080, 8888],
  scanIntervalSeconds: 30,
  claudeCommand: "claude",
  pin: null,
  fileBrowser: {
    roots: [],
    hiddenPatterns: [".git", "node_modules", ".env*", "*.pem", "*.key", ".ssh"],
    maxUploadSizeMB: 100,
  },
  tools: [],
  clipboard: {
    maxHistory: 50,
  },
  sessions: {
    scanIntervalSeconds: 5,
    activeThresholdMinutes: 10,
  },
};

export async function loadConfig(
  configPath: string = `${process.env.HOME || process.env.USERPROFILE}/.devbridge/config.json`
): Promise<DevBridgeConfig> {
  const file = Bun.file(configPath);

  if (await file.exists()) {
    const userConfig = await file.json();
    return {
      ...DEFAULT_CONFIG,
      ...userConfig,
      fileBrowser: { ...DEFAULT_CONFIG.fileBrowser, ...userConfig.fileBrowser },
      clipboard: { ...DEFAULT_CONFIG.clipboard, ...userConfig.clipboard },
      sessions: { ...DEFAULT_CONFIG.sessions, ...userConfig.sessions },
      tools: userConfig.tools ?? DEFAULT_CONFIG.tools,
    };
  }

  await mkdir(dirname(configPath), { recursive: true });
  await writeFile(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2));
  return { ...DEFAULT_CONFIG };
}

export async function saveConfig(
  config: DevBridgeConfig,
  configPath: string = `${process.env.HOME || process.env.USERPROFILE}/.devbridge/config.json`
): Promise<void> {
  await mkdir(dirname(configPath), { recursive: true });
  await writeFile(configPath, JSON.stringify(config, null, 2));
}
