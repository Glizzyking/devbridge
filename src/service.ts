import { resolve } from "path";

export async function installService(): Promise<void> {
  const { Service } = await import("node-windows");

  const svc = new Service({
    name: "DevBridge",
    description: "Cross-device localhost and Claude Code access",
    script: resolve(import.meta.dir, "index.ts"),
    execPath: resolve(process.env.HOME || process.env.USERPROFILE || "", ".bun/bin/bun.exe"),
    nodeHome: resolve(process.env.HOME || process.env.USERPROFILE || "", ".bun/bin"),
  });

  svc.on("install", () => {
    console.log("DevBridge service installed successfully.");
    svc.start();
  });

  svc.on("alreadyinstalled", () => {
    console.log("DevBridge service is already installed.");
  });

  svc.on("start", () => {
    console.log("DevBridge service started.");
  });

  svc.on("error", (err: Error) => {
    console.error("Service error:", err.message);
  });

  svc.install();
}

export async function uninstallService(): Promise<void> {
  const { Service } = await import("node-windows");

  const svc = new Service({
    name: "DevBridge",
    description: "Cross-device localhost and Claude Code access",
    script: resolve(import.meta.dir, "index.ts"),
  });

  svc.on("uninstall", () => {
    console.log("DevBridge service uninstalled.");
  });

  svc.uninstall();
}
