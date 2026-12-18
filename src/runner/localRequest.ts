export function isLocalRequest(request: Request) {
  const host = request.headers.get("host");
  if (!host || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false;
  // Next may normalize the URL hostname to localhost even when the browser used 127.0.0.1.
  const origin = request.headers.get("origin");
  return origin === null || origin === `${new URL(request.url).protocol}//${host}`;
}
