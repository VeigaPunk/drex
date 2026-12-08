import { afterEach } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { get as httpGet } from "node:http";
import type { IncomingMessage } from "node:http";
import { createApp } from "../src/server.ts";
import type { AppOptions } from "../src/server.ts";
import type { Account, IngestResult, Owner } from "../src/types.ts";

const ROOT = "/fast/scratch/drex/backend";
mkdirSync(ROOT, { recursive: true });

export interface TestContext {
  app: ReturnType<typeof createApp>;
  server: ReturnType<typeof Bun.serve>;
  base: string;
  directory: string;
  dbPath: string;
  adminToken?: string;
}

const running: TestContext[] = [];

export function startServer(options: AppOptions = {}): TestContext {
  const directory = mkdtempSync(join(ROOT, "http-"));
  const dbPath = join(directory, "drex.db");
  const app = createApp({ ...options, dbPath });
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, maxRequestBodySize: 2 * 1024 * 1024, fetch: app.fetch });
  const context: TestContext = { app, server, base: `http://127.0.0.1:${server.port}`, directory, dbPath, ...(options.adminToken ? { adminToken: options.adminToken } : {}) };
  running.push(context);
  return context;
}

afterEach(async () => {
  while (running.length) {
    const context = running.pop()!;
    await context.server.stop(true);
    context.app.store.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

export interface RequestOptions {
  method?: string;
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function request(context: TestContext, path: string, options: RequestOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  let body: BodyInit | null = null;
  if (options.body !== undefined) {
    if (options.body instanceof Uint8Array || typeof options.body === "string") {
      body = options.body as BodyInit;
    } else {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(options.body);
    }
  }
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  return fetch(`${context.base}${path}`, { method: options.method || (options.body === undefined ? "GET" : "POST"), headers, body });
}

export async function json<T = unknown>(context: TestContext, path: string, options: RequestOptions = {}): Promise<{ response: Response; body: T }> {
  const response = await request(context, path, options);
  const body = await response.json() as T;
  return { response, body };
}

export async function createOwner(context: TestContext, document = "12345678909", name = "FULANO DE TAL"): Promise<{ owner: Owner; token: string }> {
  const { response, body } = await json<{ owner: Owner; token: string }>(context, "/v1/owners", { body: { document, name }, ...(context.adminToken ? { token: context.adminToken } : {}) });
  if (response.status !== 201) throw new Error(`createOwner failed: ${response.status} ${JSON.stringify(body)}`);
  return body;
}

export async function createAccount(context: TestContext, ownerToken: string, values: Record<string, unknown> = {}): Promise<{ account: Account; ingest_token: string; webhook_url: string }> {
  const { response, body } = await json<{ account: Account; ingest_token: string; webhook_url: string }>(context, "/v1/accounts", {
    token: ownerToken,
    body: { ispb: "18236120", branch: "0001", number: "1234567-8", label: "Nubank pessoal", holder_document: "12345678909", connector: "api", ...values },
  });
  if (response.status !== 201) throw new Error(`createAccount failed: ${response.status} ${JSON.stringify(body)}`);
  return body;
}

export async function setup(context = startServer(), ownerDocument = "12345678909"): Promise<TestContext & { owner: Owner; ownerToken: string; account: Account; ingestToken: string; webhookUrl: string }> {
  const createdOwner = await createOwner(context, ownerDocument);
  const createdAccount = await createAccount(context, createdOwner.token, { holder_document: ownerDocument });
  return Object.assign(context, {
    owner: createdOwner.owner,
    ownerToken: createdOwner.token,
    account: createdAccount.account,
    ingestToken: createdAccount.ingest_token,
    webhookUrl: createdAccount.webhook_url,
  });
}

export function e2e(free = "s0a1b2c3d4e", agent = "18236120", timestamp = "202612071812", prefix: "E" | "D" = "E"): string {
  const value = `${prefix}${agent}${timestamp}${free}`;
  if (value.length !== 32) throw new Error(`Bad test E2E length ${value.length}: ${value}`);
  return value;
}

export function canonical(values: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    e2e_id: e2e(),
    direction: "out",
    amount_cents: 15000,
    occurred_at: "2026-12-07T18:12:03Z",
    ...values,
  };
}

export async function ingest(context: TestContext & { ingestToken: string }, values: Record<string, unknown> = {}): Promise<{ response: Response; body: { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number } }> {
  return json(context, "/v1/ingest/pix", { token: context.ingestToken, body: canonical(values) });
}

export function receiptText(id = e2e(), values: { amount?: string; date?: string; direction?: "in" | "out"; payerDocument?: string; receiverDocument?: string } = {}): string {
  const incoming = values.direction === "in";
  const ownerBlock = `Nome: FULANO DE TAL\nCPF: ***.456.789-**\nInstituição: NU PAGAMENTOS - IP`;
  const otherBlock = `Nome: MARIA DA SILVA\nCPF: 529.982.247-25\nInstituição: ITAÚ UNIBANCO S.A.`;
  return `Comprovante de Pix\nValor: ${values.amount || "R$ 150,00"}\nData da transação: ${values.date || "07/12/2026 15:12:03"}\n\nPagador\n${incoming ? otherBlock : ownerBlock.replace("***.456.789-**", values.payerDocument || "***.456.789-**")}\n\nRecebedor\n${incoming ? ownerBlock.replace("***.456.789-**", values.receiverDocument || "***.456.789-**") : otherBlock.replace("529.982.247-25", values.receiverDocument || "529.982.247-25")}\n\nID da transação: ${id}\n`;
}

export async function firstHttpChunk(url: string, token: string): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const request = httpGet(url, { headers: { Authorization: `Bearer ${token}` } }, (response) => {
      response.once("data", () => {
        response.pause();
        resolve(response);
      });
      response.once("error", reject);
    });
    request.once("error", reject);
    request.end();
  });
}

export async function waitUntil(check: () => boolean | Promise<boolean>, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await Bun.sleep(20);
  }
  throw new Error("Condition did not become true before timeout");
}

