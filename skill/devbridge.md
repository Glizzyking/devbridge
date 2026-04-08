---
name: devbridge
description: Check DevBridge status, manage tools, browse files, shared clipboard, and proxied localhost services
---

# DevBridge Skill

DevBridge is a local server that provides cross-device access to localhost services, Claude Code, file browser, tool launcher, and shared clipboard — all via Tailscale.

## Available Actions

### Check if DevBridge is running

```bash
curl -s http://localhost:7777/api/status | python -m json.tool
```

### List active localhost services

```bash
curl -s http://localhost:7777/api/ports | python -m json.tool
```

### Trigger a port rescan

```bash
curl -s -X POST http://localhost:7777/api/ports/scan | python -m json.tool
```

### Open a proxied service

`http://localhost:7777/proxy/<PORT>/`

### Manage tools

```bash
# List tools
curl -s http://localhost:7777/api/tools | python -m json.tool

# Register a tool
curl -s -X POST http://localhost:7777/api/tools -H "Content-Type: application/json" -d '{"name":"Dev Server","command":"bun run dev","cwd":"/path","description":"My server","autoStart":false}'

# Start/stop a tool
curl -s -X POST http://localhost:7777/api/tools/<id>/start
curl -s -X POST http://localhost:7777/api/tools/<id>/stop

# View logs
curl -s http://localhost:7777/api/tools/<id>/logs?lines=50 | python -m json.tool

# Remove a tool
curl -s -X DELETE http://localhost:7777/api/tools/<id>
```

### Browse files

```bash
# List roots
curl -s http://localhost:7777/api/files/roots | python -m json.tool

# List directory
curl -s "http://localhost:7777/api/files/list?path=/some/dir" | python -m json.tool

# Read file
curl -s "http://localhost:7777/api/files/read?path=/some/file.txt" | python -m json.tool
```

### Shared clipboard

```bash
# Get clipboard history
curl -s http://localhost:7777/api/clipboard | python -m json.tool

# Push to clipboard
curl -s -X POST http://localhost:7777/api/clipboard -H "Content-Type: application/json" -d '{"content":"hello","source":"cli"}'

# Clear clipboard
curl -s -X DELETE http://localhost:7777/api/clipboard
```

### Start DevBridge

```bash
cd ~/Desktop/devbridge && bun run dev
```

### Install/uninstall as Windows service

```bash
cd ~/Desktop/devbridge && bun run install-service
cd ~/Desktop/devbridge && bun run uninstall-service
```

## Configuration

Config file: `~/.devbridge/config.json`

- `port` — server port (default: 7777)
- `host` — bind address (default: "::")
- `portsToScan` — localhost ports to monitor
- `scanIntervalSeconds` — scan interval (default: 30)
- `claudeCommand` — path to claude CLI (default: "claude")
- `pin` — optional PIN for web UI access
- `fileBrowser.roots` — directories to expose in file browser
- `fileBrowser.hiddenPatterns` — files/dirs to hide
- `fileBrowser.maxUploadSizeMB` — max upload size
- `tools` — array of registered tools
- `clipboard.maxHistory` — max clipboard items (default: 50)
