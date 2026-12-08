import { describe, expect, test } from "bun:test";
import type { IngestResult, UnconfirmedEntry } from "../src/types.ts";
import { canonical, createAccount, e2e, ingest, json, setup } from "./helpers.ts";

type IngestBody = { results: IngestResult[] };

function ofRow(values: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    transactionId: "MATCH-1",
    completedAuthorisedPaymentType: "TRANSACAO_EFETIVADA",
    creditDebitType: "DEBITO",
    transactionName: "PIX",
    type: "PIX",
    transactionAmount: { amount: "150.00", currency: "BRL" },
    transactionDateTime: "2026-12-07T18:12:00.000Z",
    ...values,
  };
}

describe("round three automatic matching boundaries", () => {
  test("closest non-tied candidate wins when unconfirmed arrives second", async () => {
    const context = await setup();
    await ingest(context, { e2e_id: e2e("a1b2c3d4e5f", "18236120", "202612071800"), occurred_at: "2026-12-07T18:00:00Z" });
    await ingest(context, { e2e_id: e2e("b1b2c3d4e5f", "18236120", "202612071810"), occurred_at: "2026-12-07T18:10:00Z" });
    const result = await json<IngestBody>(context, `/v1/ingest/open-finance?account_id=${context.account.id}`, { token: context.ownerToken, body: { data: [ofRow()] } });
    expect(result.body.results[0]).toMatchObject({ status: "unconfirmed", confirmed_by: e2e("b1b2c3d4e5f", "18236120", "202612071810") });
  });

  test("no link crosses accounts, direction, amount or civil day; linked history is skipped", async () => {
    const context = await setup();
    const other = await createAccount(context, context.ownerToken, { ispb: "60701190", number: "999999-9" });
    await ingest(context, { amount_cents: 999 });
    await ingest(context, { e2e_id: e2e("a1b2c3d4e5f"), direction: "in" });
    await ingest(context, { e2e_id: e2e("b1b2c3d4e5f", "18236120", "202612081812"), occurred_at: "2026-12-08T18:12:00Z" });
    await json(context, "/v1/ingest/pix", { token: other.ingest_token, body: canonical() });
    const noMatch = await json<IngestBody>(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [ofRow()] } });
    expect(noMatch.body.results[0]!.status).toBe("unconfirmed");
    expect((await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items).toHaveLength(1);
    await json(context, "/v1/ingest/pix", { token: other.ingest_token, body: canonical({ e2e_id: e2e("c1b2c3d4e5f") }) });
    await json(context, `/v1/ingest/pix?account_id=${context.account.id}`, { token: context.ownerToken, body: canonical({ e2e_id: e2e("d1b2c3d4e5f", "18236120", "202612071810"), occurred_at: "2026-12-07T18:10:00Z" }) });
    const skipped = await json<IngestBody>(context, `/v1/ingest/open-finance?account_id=${context.account.id}`, { token: context.ownerToken, body: { data: [ofRow({ transactionId: "MATCH-2" })] } });
    expect(skipped.body.results[0]!.confirmed_by).toBeUndefined();
    const open = await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken });
    expect(open.body.items.map((entry) => entry.external_id)).toEqual(["MATCH-2"]);
    const confirmed = await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed?state=confirmed", { token: context.ownerToken });
    expect(confirmed.body.items.map((entry) => entry.external_id)).toEqual(["MATCH-1"]);
  });
});
