export function matchesRequestOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    const expected = new URL(request.url), supplied = new URL(origin);
    const host = request.headers.get("host");
    if (host && supplied.host !== host) return false;
    if (supplied.origin === expected.origin) return true;
    // Next dev can normalize 127.0.0.1 to localhost internally.
    const loopback = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
    return process.env.NODE_ENV === "development" && !!host && loopback(expected.hostname) && loopback(supplied.hostname) && supplied.protocol === expected.protocol && supplied.port === expected.port;
  } catch { return false; }
}




export function rejectForeignRequest(request: Request): Response | null {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.split(";")[0].trim().toLowerCase() !== "application/json") {
    return Response.json({ message: "Send the request as JSON." }, { status: 415 });
  }

  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ message: "Origin not allowed." }, { status: 403 });
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (!matchesRequestOrigin(request)) {
        return Response.json({ message: "Origin not allowed." }, { status: 403 });
      }
    } catch {
      return Response.json({ message: "Origin not allowed." }, { status: 403 });
    }
  }

  return null;
}
