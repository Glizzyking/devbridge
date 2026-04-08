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
    const contentType = responseHeaders.get("content-type") || "";

    // Rewrite redirect Location headers to go through proxy
    const location = responseHeaders.get("location");
    if (location && location.startsWith("/")) {
      responseHeaders.set("location", `/proxy/${targetPort}${location}`);
    }

    // For HTML responses, inject a <base> tag so relative URLs resolve through the proxy
    if (contentType.includes("text/html")) {
      let html = await response.text();
      const baseTag = `<base href="/proxy/${targetPort}/">`;

      if (html.includes("<head>")) {
        html = html.replace("<head>", `<head>${baseTag}`);
      } else if (html.includes("<HEAD>")) {
        html = html.replace("<HEAD>", `<HEAD>${baseTag}`);
      } else if (html.includes("<html")) {
        html = html.replace(/(<html[^>]*>)/i, `$1${baseTag}`);
      } else {
        html = baseTag + html;
      }

      responseHeaders.delete("content-length");
      responseHeaders.delete("content-encoding");

      return new Response(html, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    }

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
