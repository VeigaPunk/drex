import { describe, expect, test } from "bun:test";
import type { Account, IngestResult, PixEntry } from "../src/types.ts";
import { e2e, json, request, setup } from "./helpers.ts";
import type { TestContext } from "./helpers.ts";

type Context = TestContext & { account: Account; ownerToken: string };
type IngestBody = { results: IngestResult[]; created: number; duplicate: number; merged: number; unconfirmed: number; rejected: number };

function callback(id: string, values: Record<string, unknown> = {}) {
  return { pix: [{ endToEndId: id, valor: "150.00", horario: "2026-12-07T18:12:03Z", ...values }] };
}

function refund(id: string, status = "DEVOLVIDO") {
  return {
    id: `refund-${id.slice(-8)}`,
    rtrId: id,
    valor: "1.00",
    horario: { liquidacao: "2026-12-07T18:13:03Z" },
    status,
  };
}

function numericId(prefix: "E" | "D", value: number): string {
  return e2e(String(value).padStart(11, "0"), "18236120", "202612071812", prefix);
}

async function storedRows(context: Context): Promise<PixEntry[]> {
  const response = await json<{ items: PixEntry[] }>(context, `/v1/pix?account_id=${context.account.id}&limit=500`, { token: context.ownerToken });
  return response.body.items;
}

describe("webhook refund safety invariants", () => {
  test("a refund conflicting with its parent's direction is rejected by Store.ingest", async () => {
    const context = await setup();
    const path = new URL(context.webhookUrl).pathname;
    const parentId = numericId("E", 10000000001);
    const refundId = numericId("D", 10000000002);
    const sent = await json<IngestBody>(context, path, {
      body: callback(parentId, { tipo: "SOLICITACAO", status: "REALIZADO", gnExtras: { favorecido: { nome: "PESSOA DE TESTE XX" } } }),
    });
    expect(sent.body.results).toEqual([{ e2e_id: parentId, status: "created" }]);

    const response = await json<IngestBody>(context, path, { body: callback(parentId, { devolucoes: [refund(refundId)] }) });
    expect(response.body.results).toEqual([
      { e2e_id: parentId, status: "rejected", reason: "conflict" },
      { e2e_id: refundId, status: "rejected", reason: "conflict" },
    ]);
    const rows = await storedRows(context);
    expect(rows.map((row) => ({ e2e_id: row.e2e_id, direction: row.direction }))).toEqual([{ e2e_id: parentId, direction: "out" }]);
  });

  test("refunds follow their parent's adapter rejection for type, amount, timestamp and id failures", async () => {
    const context = await setup();
    const path = new URL(context.webhookUrl).pathname;
    const failures = [
      { horario: 1765131120 },
      { valor: "1200" },
      { horario: "2026-12-07T18:12:00" },
      { endToEndId: `${numericId("E", 20000000004)}x` },
    ];
    for (const [index, failure] of failures.entries()) {
      const parentId = numericId("E", 20000000000 + index);
      const refundId = numericId("D", 20000000000 + index);
      const response = await json<IngestBody>(context, path, { body: callback(parentId, { ...failure, devolucoes: [refund(refundId)] }) });
      expect(response.body.results).toHaveLength(2);
      expect(response.body.results[0]!.status).toBe("rejected");
      expect(response.body.results[1]).toEqual({ e2e_id: refundId, status: "rejected", reason: "invalid_item", message: "parent Pix was rejected" });
    }
    expect(await storedRows(context)).toEqual([]);
  });

  test("refunds of a REALIZADO sent Pix are incoming and unsettled refunds are skipped", async () => {
    const context = await setup();
    const parentId = numericId("E", 30000000001);
    const settledId = numericId("D", 30000000002);
    const pendingId = numericId("D", 30000000003);
    const response = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, {
      body: callback(parentId, {
        tipo: "SOLICITACAO",
        status: "REALIZADO",
        devolucoes: [refund(settledId), refund(pendingId, "EM_PROCESSAMENTO")],
      }),
    });
    expect(response.body.results).toEqual([
      { e2e_id: parentId, status: "created" },
      { e2e_id: settledId, status: "created" },
    ]);
    const rows = await storedRows(context);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.e2e_id === parentId)).toMatchObject({ direction: "out", kind: "pix", refund_of: null });
    expect(rows.find((row) => row.e2e_id === settledId)).toMatchObject({ direction: "in", kind: "refund", refund_of: parentId });
  });

  test("sent-Pix markers without tipo reject the parent and every refund", async () => {
    const context = await setup();
    const path = new URL(context.webhookUrl).pathname;
    const markers = [{ idEnvio: "send-1" }, { favorecido: { nome: "PESSOA DE TESTE XX" } }];
    for (const [index, marker] of markers.entries()) {
      const parentId = numericId("E", 40000000000 + index);
      const refundId = numericId("D", 40000000000 + index);
      const response = await json<IngestBody>(context, path, {
        body: callback(parentId, { gnExtras: marker, devolucoes: [refund(refundId)] }),
      });
      expect(response.body.results).toEqual([
        { e2e_id: parentId, status: "rejected", reason: "invalid_item", message: "sent-Pix fields without tipo; direction unknown" },
        { e2e_id: refundId, status: "rejected", reason: "invalid_item", message: "parent Pix was rejected" },
      ]);
    }
    expect(await storedRows(context)).toEqual([]);
  });

  test("the 1000-item cap counts Pix and all nested refunds before ingestion", async () => {
    const context = await setup();
    const parentId = numericId("E", 50000000001);
    const refunds = Array.from({ length: 1500 }, (_, index) => refund(numericId("D", 50000000000 + index)));
    const response = await json<{ error: { code: string }; results?: unknown }>(context, new URL(context.webhookUrl).pathname, {
      body: callback(parentId, { devolucoes: refunds }),
    });
    expect(response.response.status).toBe(400);
    expect(response.body.error.code).toBe("invalid_request");
    expect(response.body.results).toBeUndefined();
    expect(await storedRows(context)).toEqual([]);
  });

  test("refund raw rows exclude sibling refunds and grow linearly for 500 refunds", async () => {
    const context = await setup();
    const parentId = numericId("E", 60000000001);
    const refunds = Array.from({ length: 500 }, (_, index) => refund(numericId("D", 60000000000 + index)));
    const body = JSON.stringify(callback(parentId, { devolucoes: refunds }));
    const requestBytes = Buffer.byteLength(body);
    const response = await request(context, new URL(context.webhookUrl).pathname, { body, headers: { "Content-Type": "application/json" } });
    expect(response.status).toBe(200);
    const ingested = await response.json() as IngestBody;
    expect(ingested.created).toBe(501);

    const rows = context.app.store.db.query("SELECT e2e_id,raw FROM pix WHERE account_id=? AND kind='refund'").all(context.account.id) as { e2e_id: string; raw: string }[];
    expect(rows).toHaveLength(500);
    const rawBytes = rows.reduce((total, row) => total + Buffer.byteLength(row.raw), 0);
    expect(rawBytes).toBeLessThanOrEqual(requestBytes * 4);
    const first = context.app.store.db.query("SELECT raw FROM pix WHERE e2e_id=? AND account_id=?").get(refunds[0]!.rtrId, context.account.id) as { raw: string };
    const raw = JSON.parse(first.raw) as { pix: Record<string, unknown>; devolucao: { rtrId: string } };
    expect("devolucoes" in raw.pix).toBe(false);
    expect(raw.devolucao.rtrId).toBe(refunds[0]!.rtrId);
  });

  test("counterparty ISPB is stored only when direct and account bank codes agree", async () => {
    const context = await setup();
    const cases = [
      { party: { codigoBanco: "09089356", contaBanco: { codigoBanco: "09089356" } }, expected: "09089356" },
      { party: { codigoBanco: "09089356", contaBanco: { codigoBanco: "60746948" } }, expected: null },
      { party: { codigoBanco: "09089356" }, expected: "09089356" },
      { party: { contaBanco: { codigoBanco: "60746948" } }, expected: "60746948" },
      { party: { codigoBanco: "123", contaBanco: { codigoBanco: "60746948" } }, expected: "60746948" },
    ];
    const pix = cases.map((entry, index) => ({
      endToEndId: numericId("E", 70000000000 + index),
      valor: "150.00",
      horario: "2026-12-07T18:12:03Z",
      pagador: { nome: "CLIENTE FICTICIO X", ...entry.party },
    }));
    const response = await json<IngestBody>(context, new URL(context.webhookUrl).pathname, { body: { pix } });
    expect(response.body.created).toBe(5);
    const rows = await storedRows(context);
    const actual = new Map(rows.map((row) => [row.e2e_id, row.counterparty.ispb]));
    for (const [index, entry] of cases.entries()) expect(actual.get(numericId("E", 70000000000 + index))).toBe(entry.expected);
  });
});
