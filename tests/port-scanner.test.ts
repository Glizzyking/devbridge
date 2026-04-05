import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { scanPorts, type PortInfo } from "../src/port-scanner";

describe("scanPorts", () => {
  let testServer: ReturnType<typeof Bun.serve>;
  const testPort = 19876;

  beforeAll(() => {
    testServer = Bun.serve({
      port: testPort,
      fetch() {
        return new Response("<html><head><title>Test App</title></head></html>", {
          headers: { "Content-Type": "text/html" },
        });
      },
    });
  });

  afterAll(() => {
    testServer.stop();
  });

  test("detects an active port", async () => {
    const results = await scanPorts([testPort]);
    expect(results).toHaveLength(1);
    expect(results[0].port).toBe(testPort);
    expect(results[0].active).toBe(true);
  });

  test("detects title from HTML response", async () => {
    const results = await scanPorts([testPort]);
    expect(results[0].name).toBe("Test App");
  });

  test("marks inactive ports", async () => {
    const results = await scanPorts([19877]);
    expect(results).toHaveLength(1);
    expect(results[0].active).toBe(false);
  });

  test("scans multiple ports", async () => {
    const results = await scanPorts([testPort, 19877, 19878]);
    const active = results.filter((r) => r.active);
    const inactive = results.filter((r) => !r.active);
    expect(active).toHaveLength(1);
    expect(inactive).toHaveLength(2);
  });
});
