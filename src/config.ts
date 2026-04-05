import { mkdir, writeFile } from "fs/promises";
import { dirname } from "path";

export interface DevBridgeConfig {
  port: number;
  host: string;
  portsToScan: number[];
  scanIntervalSeconds: number;
  claudeCommand: string;
  pin: string | null;
}

export const DEFAULT_CONFIG: DevBridgeConfig = {
  port: 7777,
  host: "0.0.0.0",
  portsToScan: [3000, 3001, 4000, 5173, 5174, 8000, 8080, 8888],
  scanIntervalSeconds: 30,
  claudeCommand: "claude",
  pin: null,
};

export async function loadConfig(
  configPath: string = `${process.env.HOME || process.env.USERPROFILE}/.devbridge/config.json`
): Promise<DevBridgeConfig> {
  const file = Bun.file(configPath);

  if (await file.exists()) {
    const userConfig = await file.json();
    return { ...DEFAULT_CONFIG, ...userConfig };
  }

  await mkdir(dirname(configPath), { recursive: true });
  await writeFile(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2));
  return { ...DEFAULT_CONFIG };
}
