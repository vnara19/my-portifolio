


export function rejectForeignRequest(request: Request): Response | null {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.split(";")[0].trim().toLowerCase() !== "application/json") {
    return Response.json({ message: "Send the request as JSON." }, { status: 415 });
  }

  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ message: "Origin not allowed." }, { status: 403 });
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (origin) {
    try {
      const expected = new URL(request.url);
      const supplied = new URL(origin);
      if (supplied.origin !== expected.origin || (host && supplied.host !== host)) {
        return Response.json({ message: "Origin not allowed." }, { status: 403 });
      }
    } catch {
      return Response.json({ message: "Origin not allowed." }, { status: 403 });
    }
  }

  return null;
}
