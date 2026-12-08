import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import type { IngestResult, PixEntry } from "../src/types.ts";
import { createAccount, e2e, json, request, setup } from "./helpers.ts";

const FIXTURES = new URL("./fixtures/webhook/", import.meta.url);

type IngestBody = { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number };
type ExpectedResult = Omit<IngestResult, "message">;
type ExpectedResponse = { status: number; body?: { results: ExpectedResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number }; error?: string };
type ExpectedRow = {
  e2e_id: string;
  direction: "in" | "out";
  kind: "pix" | "refund";
  amount_cents: number;
  occurred_at: string;
  txid: string | null;
  refund_of: string | null;
  description?: string | null;
  counterparty: { name?: string | null; document?: string | null; ispb?: string | null; bank_name?: string | null; key?: string | null };
};
type Fixture = {
  post: { steps: { body: string; suffix: string; content_type: string; headers: Record<string, string> }[] };
  expect: { responses: ExpectedResponse[]; items: ExpectedRow[] };
  notes: string;
};

function comparableRow(row: ExpectedRow) {
  return {
    e2e_id: row.e2e_id,
    direction: row.direction,
    kind: row.kind,
    amount_cents: row.amount_cents,
    occurred_at: row.occurred_at,
    txid: row.txid,
    refund_of: row.refund_of,
    counterparty: { name: null, document: null, ispb: null, bank_name: null, key: null, ...row.counterparty },
  };
}

function storedRow(row: PixEntry) {
  return comparableRow({
    e2e_id: row.e2e_id,
    direction: row.direction,
    kind: row.kind,
    amount_cents: row.amount_cents,
    occurred_at: row.occurred_at,
    txid: row.txid,
    refund_of: row.refund_of,
    description: row.description,
    counterparty: row.counterparty,
  });
}

function callback(id: string, values: Record<string, unknown> = {}) {
  return { pix: [{ endToEndId: id, valor: "150.00", horario: "2026-12-07T18:12:03Z", ...values }] };
}

describe("Banco Central webhook compatibility", () => {
  test("all public webhook fixtures have money-safe responses and stored rows", async () => {
    const context = await setup();
    const names = readdirSync(FIXTURES).filter((name) => name.endsWith(".expect.json")).sort();
    for (const [index, filename] of names.entries()) {
      const name = filename.slice(0, -".expect.json".length);
      try {
        const fixture = await Bun.file(new URL(filename, FIXTURES)).json() as Fixture;
        const account = await createAccount(context, context.ownerToken, { number: `webhook-${index}`, connector: "bcb_pix_webhook" });
        const basePath = new URL(account.webhook_url).pathname;
        expect(fixture.post.steps).toHaveLength(fixture.expect.responses.length);
        for (const [stepIndex, step] of fixture.post.steps.entries()) {
          const expected = fixture.expect.responses[stepIndex]!;
          const headers = { ...step.headers };
          if (step.content_type) headers["Content-Type"] = step.content_type;
          const bytes = new Uint8Array(await Bun.file(new URL(step.body, FIXTURES)).arrayBuffer());
          const response = await request(context, `${basePath}${step.suffix}`, { body: bytes, headers });
          expect(response.status, `${name} step ${stepIndex + 1} status`).toBe(expected.status);
          const body = await response.json() as IngestBody & { error?: { code: string } };
          if (expected.error) {
            if (body !== null) expect(body.error?.code, `${name} step ${stepIndex + 1} error`).toBe(expected.error);
          } else {
            const results = body.results.map(({ message: _message, ...result }) => result);
            expect({ ...body, results }, `${name} step ${stepIndex + 1} ingest`).toEqual(expected.body!);
          }
        }
        const history = await json<{ items: PixEntry[] }>(context, `/v1/pix?account_id=${encodeURIComponent(account.account.id)}&limit=500`, { token: context.ownerToken });
        const actual = history.body.items.map(storedRow).sort((left, right) => left.e2e_id.localeCompare(right.e2e_id));
        const expected = fixture.expect.items.map(comparableRow).sort((left, right) => left.e2e_id.localeCompare(right.e2e_id));
        expect(actual, `${name} stored rows`).toEqual(expected);
      } catch (error) {
        throw new Error(`Webhook fixture ${name} failed`, { cause: error });
      }
    }
  });

  test("webhook_url is the base URL, both callback paths store, and /pix/pix is 404", async () => {
    const context = await setup();
    const basePath = new URL(context.webhookUrl).pathname;
    expect(basePath).toBe(`/v1/hooks/${context.ingestToken}`);
    expect(context.webhookUrl.endsWith("/pix")).toBe(false);

    const firstId = e2e("route000001");
    const first = await json<IngestBody>(context, `${basePath}/pix`, { body: callback(firstId) });
    expect(first.body.results).toEqual([{ e2e_id: firstId, status: "created" }]);
    const resent = await json<IngestBody>(context, `${basePath}/pix`, { body: callback(firstId) });
    expect(resent.body.results).toEqual([{ e2e_id: firstId, status: "duplicate" }]);

    const secondId = e2e("route000002");
    const second = await json<IngestBody>(context, basePath, { body: callback(secondId) });
    expect(second.body.results).toEqual([{ e2e_id: secondId, status: "created" }]);

    const thirdId = e2e("route000003");
    expect((await request(context, `${basePath}/pix/pix`, { body: callback(thirdId) })).status).toBe(404);
    const rotated = await json<{ ingest_token: string; webhook_url: string }>(context, `/v1/accounts/${context.account.id}/rotate-token`, { token: context.ownerToken, method: "POST", body: {} });
    expect(rotated.body.webhook_url.endsWith("/pix")).toBe(false);
    expect(new URL(rotated.body.webhook_url).pathname).toBe(`/v1/hooks/${rotated.body.ingest_token}`);
    const third = await json<IngestBody>(context, new URL(rotated.body.webhook_url).pathname, { body: callback(thirdId) });
    expect(third.body.results).toEqual([{ e2e_id: thirdId, status: "created" }]);

    const history = await json<{ items: PixEntry[] }>(context, `/v1/pix?account_id=${context.account.id}`, { token: context.ownerToken });
    expect(history.body.items.map((item) => item.e2e_id).sort()).toEqual([firstId, secondId, thirdId].sort());
  });

  test("refund-only callbacks reject direction-unknown items and store nothing", async () => {
    const context = await setup();
    const payload = await Bun.file(new URL("efi-devolucoes-only.json", FIXTURES)).json() as { devolucoes: { rtrId: string }[] };
    const id = payload.devolucoes[0]!.rtrId;
    const response = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, { body: payload });
    expect(response.response.status).toBe(200);
    expect(response.body.results).toEqual([{
      e2e_id: id,
      status: "rejected",
      reason: "invalid_item",
      message: "refund notification without its original Pix; direction unknown",
    }]);
    expect(response.body.rejected).toBe(1);
    const history = await json<{ items: PixEntry[] }>(context, `/v1/pix?account_id=${context.account.id}`, { token: context.ownerToken });
    expect(history.body.items).toEqual([]);
  });

  test("unsupported webhook envelopes return HTTP 400 rather than item rejections", async () => {
    const context = await setup();
    const bodies = [
      {},
      { pix: "x" },
      { unknown: [] },
      { information: JSON.stringify({ information: JSON.stringify({ pix: [] }) }) },
    ];
    for (const body of bodies) {
      const response = await json<{ error: { code: string }; results?: unknown }>(context, new URL(context.webhookUrl).pathname, { body });
      expect(response.response.status).toBe(400);
      expect(response.body.error.code).toBe("invalid_request");
      expect(response.body.results).toBeUndefined();
    }
    const history = await json<{ items: PixEntry[] }>(context, `/v1/pix?account_id=${context.account.id}`, { token: context.ownerToken });
    expect(history.body.items).toEqual([]);
  });

  test("a rejected sent Pix is skipped and stores nothing", async () => {
    const context = await setup();
    const id = e2e("sent0000001");
    const response = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: callback(id, { tipo: "SOLICITACAO", status: "NAO_REALIZADO", horario: null, valor: "0.01" }),
    });
    expect(response.response.status).toBe(200);
    expect(response.body).toEqual({ results: [], created: 0, duplicate: 0, merged: 0, unconfirmed: 0, rejected: 0 });
    const history = await json<{ items: PixEntry[] }>(context, `/v1/pix?account_id=${context.account.id}`, { token: context.ownerToken });
    expect(history.body.items).toEqual([]);
  });
});
