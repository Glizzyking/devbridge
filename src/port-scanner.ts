export interface PortInfo {
  port: number;
  active: boolean;
  name: string | null;
}

async function checkPort(port: number): Promise<PortInfo> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const response = await fetch(`http://localhost:${port}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    let name: string | null = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      const html = await response.text();
      const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (match) {
        name = match[1].trim();
      }
    }

    return { port, active: true, name };
  } catch {
    return { port, active: false, name: null };
  }
}

export async function scanPorts(ports: number[]): Promise<PortInfo[]> {
  return Promise.all(ports.map(checkPort));
}
