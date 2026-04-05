import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { proxyRequest } from "../src/proxy";

describe("proxyRequest", () => {
  let testServer: ReturnType<typeof Bun.serve>;
  const testPort = 19879;

  beforeAll(() => {
    testServer = Bun.serve({
      port: testPort,
      fetch(req) {
        const url = new URL(req.url);
        if (url.pathname === "/api/data") {
          return new Response(JSON.stringify({ hello: "world" }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.pathname === "/echo-headers") {
          return new Response(req.headers.get("x-custom") || "none");
        }
        return new Response("root");
      },
    });
  });

  afterAll(() => {
    testServer.stop();
  });

  test("proxies GET request to target port", async () => {
    const req = new Request(`http://localhost:7777/proxy/${testPort}/`);
    const res = await proxyRequest(req, testPort, "/");
    expect(await res.text()).toBe("root");
  });

  test("proxies path correctly", async () => {
    const req = new Request(`http://localhost:7777/proxy/${testPort}/api/data`);
    const res = await proxyRequest(req, testPort, "/api/data");
    const json = await res.json();
    expect(json).toEqual({ hello: "world" });
  });

  test("forwards headers", async () => {
    const req = new Request(`http://localhost:7777/proxy/${testPort}/echo-headers`, {
      headers: { "x-custom": "test-value" },
    });
    const res = await proxyRequest(req, testPort, "/echo-headers");
    expect(await res.text()).toBe("test-value");
  });

  test("returns 502 for unreachable port", async () => {
    const req = new Request("http://localhost:7777/proxy/19899/");
    const res = await proxyRequest(req, 19899, "/");
    expect(res.status).toBe(502);
  });
});
