import { loadConfig, type DevBridgeConfig } from "./config";
import { proxyRequest } from "./proxy";
import { scanPorts, type PortInfo } from "./port-scanner";
import { ClaudeBridge, type ClaudeMessage } from "./claude-bridge";
import { SharedClipboard, type ClipboardMessage } from "./clipboard";
import { ToolLauncher, type ToolMessage } from "./tool-launcher";
import { FileBrowser } from "./file-browser";
import { SessionScanner } from "./session-scanner";
import { SessionHistory } from "./session-history";
import { ShellManager } from "./shell";
import { getGitStatus, getGitLog, getGitBranches, getGitDiff } from "./git";
import { join } from "path";

interface WsData {
  channel: "claude" | "clipboard" | "tool" | "shell";
  toolId?: string;
  shellId?: string;
  listener?: (msg: any) => void;
}

let cachedPorts: PortInfo[] = [];
let claudeBridge: ClaudeBridge;
let clipboard: SharedClipboard;
let toolLauncher: ToolLauncher;
let fileBrowser: FileBrowser;
let sessionScanner: SessionScanner;
let sessionHistory: SessionHistory;
let shellManager: ShellManager;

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
  clipboard = new SharedClipboard(config.clipboard.maxHistory);
  toolLauncher = new ToolLauncher(config, configPath);
  fileBrowser = new FileBrowser(config.fileBrowser.roots, config.fileBrowser.hiddenPatterns, config.fileBrowser.maxUploadSizeMB);
  sessionScanner = new SessionScanner(undefined, config.sessions.activeThresholdMinutes);
  sessionHistory = new SessionHistory();
  shellManager = new ShellManager();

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

      // WebSocket upgrades
      if (url.pathname === "/claude") {
        const upgraded = server.upgrade(req, { data: { channel: "claude" } as WsData });
        if (!upgraded) return new Response("WebSocket upgrade failed", { status: 400 });
        return undefined as unknown as Response;
      }
      if (url.pathname === "/ws/clipboard") {
        const upgraded = server.upgrade(req, { data: { channel: "clipboard" } as WsData });
        if (!upgraded) return new Response("WebSocket upgrade failed", { status: 400 });
        return undefined as unknown as Response;
      }
      const toolWsMatch = url.pathname.match(/^\/ws\/tools\/(.+)$/);
      if (toolWsMatch) {
        const upgraded = server.upgrade(req, { data: { channel: "tool", toolId: toolWsMatch[1] } as WsData });
        if (!upgraded) return new Response("WebSocket upgrade failed", { status: 400 });
        return undefined as unknown as Response;
      }
      const shellWsMatch = url.pathname.match(/^\/ws\/shell\/(.+)$/);
      if (shellWsMatch) {
        const upgraded = server.upgrade(req, { data: { channel: "shell", shellId: shellWsMatch[1] } as WsData });
        if (!upgraded) return new Response("WebSocket upgrade failed", { status: 400 });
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

      // API: live sessions
      if (url.pathname === "/api/sessions/live") {
        const sessions = await sessionScanner.getLiveSessions();
        return new Response(JSON.stringify(sessions), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: session history
      if (url.pathname === "/api/sessions/projects") {
        const projects = await sessionHistory.getProjects();
        return new Response(JSON.stringify(projects), {
          headers: { "Content-Type": "application/json" },
        });
      }
      const sessionsMatch = url.pathname.match(/^\/api\/sessions\/history\/([^/]+)$/);
      if (sessionsMatch) {
        const sessions = await sessionHistory.getSessionsForProject(sessionsMatch[1]);
        return new Response(JSON.stringify(sessions), {
          headers: { "Content-Type": "application/json" },
        });
      }
      const transcriptMatch = url.pathname.match(/^\/api\/sessions\/transcript\/([^/]+)\/([^/]+)$/);
      if (transcriptMatch) {
        const messages = await sessionHistory.getSessionTranscript(transcriptMatch[1], transcriptMatch[2]);
        return new Response(JSON.stringify(messages), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: git
      if (url.pathname === "/api/git/status") {
        const cwd = url.searchParams.get("cwd") || process.cwd();
        const status = await getGitStatus(cwd);
        return new Response(JSON.stringify(status), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/git/log") {
        const cwd = url.searchParams.get("cwd") || process.cwd();
        const count = parseInt(url.searchParams.get("count") || "20", 10);
        const log = await getGitLog(cwd, count);
        return new Response(JSON.stringify(log), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/git/branches") {
        const cwd = url.searchParams.get("cwd") || process.cwd();
        const branches = await getGitBranches(cwd);
        return new Response(JSON.stringify(branches), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/git/diff") {
        const cwd = url.searchParams.get("cwd") || process.cwd();
        const staged = url.searchParams.get("staged") === "true";
        const diff = await getGitDiff(cwd, staged);
        return new Response(JSON.stringify({ diff }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: clipboard
      if (url.pathname === "/api/clipboard" && req.method === "GET") {
        return new Response(JSON.stringify(clipboard.getHistory()), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/clipboard" && req.method === "POST") {
        const body = await req.json();
        const item = clipboard.push(body.content, body.source || "unknown");
        return new Response(JSON.stringify(item), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/clipboard" && req.method === "DELETE") {
        clipboard.clear();
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: tools
      if (url.pathname === "/api/tools" && req.method === "GET") {
        return new Response(JSON.stringify(toolLauncher.getTools()), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/tools" && req.method === "POST") {
        const body = await req.json();
        const tool = await toolLauncher.registerTool(body);
        return new Response(JSON.stringify(tool), {
          headers: { "Content-Type": "application/json" },
        });
      }
      const toolActionMatch = url.pathname.match(/^\/api\/tools\/([^/]+)\/(start|stop|logs)$/);
      if (toolActionMatch) {
        const [, toolId, action] = toolActionMatch;
        if (action === "start" && req.method === "POST") {
          toolLauncher.startTool(toolId);
          return new Response(JSON.stringify({ ok: true }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        if (action === "stop" && req.method === "POST") {
          toolLauncher.stopTool(toolId);
          return new Response(JSON.stringify({ ok: true }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        if (action === "logs" && req.method === "GET") {
          const lines = parseInt(url.searchParams.get("lines") || "100", 10);
          return new Response(JSON.stringify(toolLauncher.getLogs(toolId, lines)), {
            headers: { "Content-Type": "application/json" },
          });
        }
      }
      const toolDeleteMatch = url.pathname.match(/^\/api\/tools\/([^/]+)$/);
      if (toolDeleteMatch && req.method === "DELETE") {
        await toolLauncher.removeTool(toolDeleteMatch[1]);
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // API: file browser
      if (url.pathname === "/api/files/roots" && req.method === "GET") {
        return new Response(JSON.stringify(fileBrowser.getRoots()), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.pathname === "/api/files/list" && req.method === "GET") {
        const dir = url.searchParams.get("path");
        if (!dir) return new Response(JSON.stringify({ error: "path required" }), { status: 400, headers: { "Content-Type": "application/json" } });
        try {
          const entries = await fileBrowser.listDirectory(dir);
          const parent = fileBrowser.getParentPath(dir);
          return new Response(JSON.stringify({ entries, parent }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err.message }), { status: 403, headers: { "Content-Type": "application/json" } });
        }
      }
      if (url.pathname === "/api/files/read" && req.method === "GET") {
        const filePath = url.searchParams.get("path");
        if (!filePath) return new Response(JSON.stringify({ error: "path required" }), { status: 400, headers: { "Content-Type": "application/json" } });
        try {
          const result = await fileBrowser.readFile(filePath);
          return new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err.message }), { status: 403, headers: { "Content-Type": "application/json" } });
        }
      }
      if (url.pathname === "/api/files/save" && req.method === "POST") {
        const body = await req.json();
        if (!body.path) return new Response(JSON.stringify({ error: "path required" }), { status: 400, headers: { "Content-Type": "application/json" } });
        try {
          const content = new TextEncoder().encode(body.content);
          await fileBrowser.writeFile(body.path, content);
          return new Response(JSON.stringify({ ok: true }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err.message }), { status: 403, headers: { "Content-Type": "application/json" } });
        }
      }
      if (url.pathname === "/api/files/upload" && req.method === "POST") {
        const uploadPath = url.searchParams.get("path");
        if (!uploadPath) return new Response(JSON.stringify({ error: "path required" }), { status: 400, headers: { "Content-Type": "application/json" } });
        try {
          const data = new Uint8Array(await req.arrayBuffer());
          await fileBrowser.writeFile(uploadPath, data);
          return new Response(JSON.stringify({ ok: true }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err.message }), { status: 403, headers: { "Content-Type": "application/json" } });
        }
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
      async open(ws) {
        const data = ws.data as WsData;
        if (data.channel === "claude") {
          const listener = (msg: ClaudeMessage) => { ws.send(JSON.stringify(msg)); };
          data.listener = listener;
          claudeBridge.addListener(listener);
          ws.send(JSON.stringify({
            type: "status",
            content: claudeBridge.isRunning() ? "connected" : "ready",
            sessionId: claudeBridge.getSessionId(),
          }));
        }
        if (data.channel === "clipboard") {
          const listener = (msg: ClipboardMessage) => { ws.send(JSON.stringify(msg)); };
          data.listener = listener;
          clipboard.addListener(listener);
          ws.send(JSON.stringify({ type: "clipboard", action: "history", items: clipboard.getHistory() }));
        }
        if (data.channel === "tool" && data.toolId) {
          const listener = (msg: ToolMessage) => { ws.send(JSON.stringify(msg)); };
          data.listener = listener;
          toolLauncher.addListener(data.toolId, listener);
          ws.send(JSON.stringify({ type: "tool", action: "status", toolId: data.toolId, content: toolLauncher.isRunning(data.toolId) ? "running" : "stopped", timestamp: Date.now() }));
        }
        if (data.channel === "shell" && data.shellId) {
          const id = data.shellId;
          if (!shellManager.isRunning(id)) {
            await shellManager.spawn(id);
          }
          const listener = (output: string) => {
            ws.send(JSON.stringify({ type: "shell", action: "output", data: output }));
          };
          data.listener = listener;
          shellManager.addListener(id, listener);
          ws.send(JSON.stringify({ type: "shell", action: "ready" }));
        }
      },
      async message(ws, message) {
        const data = ws.data as WsData;
        if (data.channel === "claude") {
          try {
            const msg = JSON.parse(String(message));
            if (msg.type === "message" && msg.content) await claudeBridge.send(msg.content);
            if (msg.type === "stop") claudeBridge.stop();
          } catch {
            ws.send(JSON.stringify({ type: "error", content: "Invalid message format" }));
          }
        }
        if (data.channel === "shell" && data.shellId) {
          try {
            const msg = JSON.parse(String(message));
            if (msg.type === "input") {
              shellManager.write(data.shellId, msg.data);
            }
            if (msg.type === "resize") {
              shellManager.resize(data.shellId, msg.cols, msg.rows);
            }
          } catch {}
        }
      },
      close(ws) {
        const data = ws.data as WsData;
        if (data.channel === "claude" && data.listener) {
          claudeBridge.removeListener(data.listener);
        }
        if (data.channel === "clipboard" && data.listener) {
          clipboard.removeListener(data.listener);
        }
        if (data.channel === "tool" && data.toolId && data.listener) {
          toolLauncher.removeListener(data.toolId, data.listener);
        }
        if (data.channel === "shell" && data.shellId && data.listener) {
          shellManager.removeListener(data.shellId, data.listener);
        }
      },
    },
  });

  console.log(`DevBridge running at http://${config.host}:${config.port}`);
  return { server, scanInterval };
}
