export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return Response.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  }
  console.error("Internal server error", error instanceof Error ? error.name : "non-Error");
  return Response.json(
    { error: { code: "internal", message: "Internal server error", details: {} } },
    { status: 500 },
  );
}

export function object(value: unknown, label = "request body"): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "invalid_request", `${label} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

export function knownFields(value: Record<string, unknown>, allowed: readonly string[], label = "request"): void {
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length) {
    throw new HttpError(400, "invalid_request", `Unknown ${label} field${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}`, {
      fields: unknown,
    });
  }
}

export function requiredString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, "invalid_request", `${name} must be a non-empty string`);
  }
  return value;
}

export function optionalString(value: unknown, name: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new HttpError(400, "invalid_request", `${name} must be a string or null`);
  return value;
}

export function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim();
}

export function id(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
}

export function token(prefix: "owner" | "read" | "ingest"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `drx_${prefix}_${Buffer.from(bytes).toString("base64url")}`;
}

export function tokenHash(value: string): string {
  return new Bun.CryptoHasher("sha256").update(value).digest("hex");
}

export function now(): string {
  return new Date().toISOString().replace(".000Z", "Z");
}

export function publicBase(request: Request, configured?: string): string {
  return (configured || new URL(request.url).origin).replace(/\/$/, "");
}

export function bearer(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) throw new HttpError(401, "unauthorized", "Malformed Authorization header");
  return match[1]!;
}

export async function readBodyLimited(request: Request, maxBytes: number): Promise<Uint8Array> {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw new HttpError(413, "payload_too_large", "Request body is too large");
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "payload_too_large", "Request body is too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function jsonBody(request: Request, maxBytes = 2 * 1024 * 1024): Promise<unknown> {
  const bytes = await readBodyLimited(request, maxBytes);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, "invalid_request", "Request body is not valid JSON");
  }
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export function parsePositiveInt(value: string | null, name: string, fallback?: number): number | undefined {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) throw new HttpError(400, "invalid_request", `${name} must be an integer`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new HttpError(400, "invalid_request", `${name} is too large`);
  return parsed;
}
