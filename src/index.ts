import { startServer } from "./server";

const command = process.argv[2];

switch (command) {
  case "dev":
    console.log("DevBridge starting in dev mode...");
    await startServer();
    break;
  case "install": {
    const { installService } = await import("./service");
    await installService();
    break;
  }
  case "uninstall": {
    const { uninstallService } = await import("./service");
    await uninstallService();
    break;
  }
  case "status": {
    try {
      const res = await fetch("http://localhost:7777/api/status");
      const data = await res.json();
      console.log("DevBridge Status:", JSON.stringify(data, null, 2));
    } catch {
      console.log("DevBridge is not running.");
    }
    break;
  }
  default:
    await startServer();
    break;
}
