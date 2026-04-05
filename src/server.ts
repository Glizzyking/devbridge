import { loadConfig, type DevBridgeConfig } from "./config";
import { proxyRequest } from "./proxy";
import { scanPorts, type PortInfo } from "./port-scanner";
import { ClaudeBridge, type ClaudeMessage } from "./claude-bridge";
import { join } from "path";

let cachedPorts: PortInfo[] = [];
let claudeBridge: ClaudeBridge;

function getContentType(path: string): string {
  if (path.endsWith(".html")) return "text/html";
  if (path.endsWith(".css")) return "text/css";
  if (path.endsWith(".js")) return "application/javascript";
  if (path.endsWith(".json")) return "application/json";
  return "application/octet-stream";
}

export async function startServer(configPath?: string) {
  const config = await loadConfig(configPath);
  claudeBridge = new ClaudeBridge(config.claudeCommand);

  // Start port scanning loop
  const scan = async () => {
    cachedPorts = await scanPorts(config.portsToScan);
  };
  await scan();
  const scanInterval = setInterval(scan, config.scanIntervalSeconds * 1000);

  const publicDir = join(import.meta.dir, "..", "public");

  const server = Bun.serve({
    port: config.port,
    hostname: config.host,

    async fetch(req, server) {
      const url = new URL(req.url);

      // WebSocket upgrade for Claude
      if (url.pathname === "/claude") {
        const upgraded = server.upgrade(req);
        if (!upgraded) {
          return new Response("WebSocket upgrade failed", { status: 400 });
        }
        return undefined as unknown as Response;
      }

      // API: list ports
      if (url.pathname === "/api/ports") {
        return new Response(JSON.stringify(cachedPorts), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: trigger rescan
      if (url.pathname === "/api/ports/scan" && req.method === "POST") {
        cachedPorts = await scanPorts(config.portsToScan);
        return new Response(JSON.stringify(cachedPorts), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: status
      if (url.pathname === "/api/status") {
        return new Response(
          JSON.stringify({
            running: true,
            claude: claudeBridge.isRunning(),
            sessionId: claudeBridge.getSessionId(),
            activePorts: cachedPorts.filter((p) => p.active).length,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }

      // Proxy: /proxy/:port/...
      const proxyMatch = url.pathname.match(/^\/proxy\/(\d+)(\/.*)?$/);
      if (proxyMatch) {
        const targetPort = parseInt(proxyMatch[1], 10);
        const targetPath = proxyMatch[2] || "/";
        return proxyRequest(req, targetPort, targetPath);
      }

      // Static files
      let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
      const fullPath = join(publicDir, filePath);
      const file = Bun.file(fullPath);

      if (await file.exists()) {
        return new Response(file, {
          headers: { "Content-Type": getContentType(fullPath) },
        });
      }

      // SPA fallback
      return new Response(Bun.file(join(publicDir, "index.html")), {
        headers: { "Content-Type": "text/html" },
      });
    },

    websocket: {
      open(ws) {
        const listener = (msg: ClaudeMessage) => {
          ws.send(JSON.stringify(msg));
        };
        (ws as any)._listener = listener;
        claudeBridge.addListener(listener);

        ws.send(
          JSON.stringify({
            type: "status",
            content: claudeBridge.isRunning() ? "connected" : "ready",
            sessionId: claudeBridge.getSessionId(),
          })
        );
      },
      async message(ws, message) {
        try {
          const data = JSON.parse(String(message));

          if (data.type === "message" && data.content) {
            await claudeBridge.send(data.content);
          }

          if (data.type === "stop") {
            claudeBridge.stop();
          }
        } catch (err) {
          ws.send(JSON.stringify({ type: "error", content: "Invalid message format" }));
        }
      },
      close(ws) {
        const listener = (ws as any)._listener;
        if (listener) {
          claudeBridge.removeListener(listener);
        }
      },
    },
  });

  console.log(`DevBridge running at http://${config.host}:${config.port}`);
  return { server, scanInterval };
}
