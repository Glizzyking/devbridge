export async function proxyRequest(
  originalRequest: Request,
  targetPort: number,
  targetPath: string
): Promise<Response> {
  const targetUrl = `http://localhost:${targetPort}${targetPath}`;

  try {
    const headers = new Headers(originalRequest.headers);
    headers.delete("host");

    const response = await fetch(targetUrl, {
      method: originalRequest.method,
      headers,
      body: originalRequest.body,
      redirect: "manual",
    });

    const responseHeaders = new Headers(response.headers);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch {
    return new Response(JSON.stringify({ error: "Service unavailable" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }
}
