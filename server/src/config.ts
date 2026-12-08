export interface ServerSecurityConfig {
  host?: string | undefined;
  publicUrl?: string | undefined;
  adminToken?: string | undefined;
}

export function isLoopbackHost(value: string): boolean {
  const host = value.trim().toLowerCase();
  const hostname = host === "::1" ? host : host.startsWith("[") ? host.slice(1, host.indexOf("]")) : host.split(":")[0]!;
  if (hostname === "localhost" || hostname === "::1") return true;
  const match = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  return Boolean(match && match.slice(1).every((part) => Number(part) <= 255));
}

export function validateServerSecurity(config: ServerSecurityConfig): void {
  const host = config.host || "127.0.0.1";
  if ((!isLoopbackHost(host) || config.publicUrl) && !config.adminToken) {
    throw new Error("DREX_ADMIN_TOKEN is required when DREX_HOST is not loopback or DREX_PUBLIC_URL is set");
  }
}
