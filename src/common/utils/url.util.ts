export function parseRedisUrl(
  redisUrl: string | undefined,
): { host: string; port: number; username?: string; password?: string } {
  const fallback = { host: 'redis', port: 6379 as number };
  if (!redisUrl) return fallback;

  const parsed = new URL(redisUrl);
  const port = parsed.port ? Number(parsed.port) : 6379;

  return {
    host: parsed.hostname || fallback.host,
    port: Number.isFinite(port) ? port : fallback.port,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
  };
}

