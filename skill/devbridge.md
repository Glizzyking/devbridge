---
name: devbridge
description: Check DevBridge status, list proxied localhost services, and manage the DevBridge server
---

# DevBridge Skill

DevBridge is a local server that provides cross-device access to localhost services and Claude Code.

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

To access a localhost service through DevBridge, open:
`http://localhost:7777/proxy/<PORT>/`

For example, to access a React dev server on port 3000:
`http://localhost:7777/proxy/3000/`

### Start DevBridge (development mode)

```bash
cd ~/devbridge && bun run dev
```

### Install as Windows service

```bash
cd ~/devbridge && bun run install-service
```

### Uninstall Windows service

```bash
cd ~/devbridge && bun run uninstall-service
```

## Configuration

Config file location: `~/.devbridge/config.json`

Editable fields:
- `port` — server port (default: 7777)
- `host` — bind address (default: "0.0.0.0")
- `portsToScan` — array of localhost ports to monitor
- `scanIntervalSeconds` — how often to scan (default: 30)
- `claudeCommand` — path to claude CLI (default: "claude")
- `pin` — optional PIN for web UI access (default: null)
