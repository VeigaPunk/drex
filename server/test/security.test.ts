import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { Account, PixEntry, UnconfirmedEntry } from "../src/types.ts";
import { canonical, createAccount, e2e, ingest, json, request, setup, waitUntil } from "./helpers.ts";

describe("security baseline", () => {
  test("unknown, revoked and wrong-kind webhook tokens have identical 401 envelopes", async () => {
    const context = await setup();
    const path = new URL(context.webhookUrl).pathname;
    const unknownPath = path.replace(context.ingestToken, "drx_ingest_definitely_unknown");
    const unknown = await json(context, unknownPath, { body: { pix: [] } });
    expect(unknown.response.status).toBe(401);
    expect((await request(context, `/v1/accounts/${context.account.id}`, { token: context.ownerToken, method: "DELETE" })).status).toBe(204);
    const revoked = await json(context, path, { body: { pix: [] } });
    expect(revoked.response.status).toBe(401);
    expect(revoked.body).toEqual(unknown.body);
    const wrongKind = await json(context, path.replace(context.ingestToken, context.ownerToken), { body: { pix: [] } });
    expect(wrongKind.response.status).toBe(401);
    expect(wrongKind.body).toEqual(unknown.body);
  });

  test("owner erasure removes sensitive bytes from db, wal and shm", async () => {
    const context = await setup();
    await ingest(context, { counterparty: { name: "MARIA DA SILVA" } });
    const erased = await request(context, "/v1/owner", { token: context.ownerToken, method: "DELETE" });
    expect(erased.status).toBe(204);
    await waitUntil(() => ["", "-wal", "-shm"].every((suffix) => {
      const path = `${context.dbPath}${suffix}`;
      if (!existsSync(path)) return true;
      const bytes = readFileSync(path);
      return !bytes.includes("12345678909") && !bytes.includes("MARIA DA SILVA") && !bytes.includes(e2e());
    }));
  });

  test("account purge physically removes only that account and revokes its token", async () => {
    const context = await setup();
    const other = await createAccount(context, context.ownerToken, { ispb: "60701190", number: "999999-9" });
    const purgedId = e2e("p1b2c3d4e5f");
    const otherId = e2e("o1b2c3d4e5f");
    await ingest(context, { e2e_id: purgedId, counterparty: { name: "PURGE COUNTERPARTY" } });
    await json(context, "/v1/ingest/open-finance", { token: context.ingestToken, body: { data: [{ transactionId: "PURGE-EXTERNAL", completedAuthorisedPaymentType: "TRANSACAO_EFETIVADA", creditDebitType: "DEBITO", transactionName: "PIX", type: "PIX", transactionAmount: { amount: "150.00", currency: "BRL" }, transactionDateTime: "2026-12-07T18:12:03.000Z" }] } });
    await json(context, "/v1/ingest/pix", { token: other.ingest_token, body: canonical({ e2e_id: otherId }) });
    const purged = await request(context, `/v1/accounts/${context.account.id}?purge=1`, { token: context.ownerToken, method: "DELETE" });
    expect(purged.status).toBe(204);
    const accounts = await json<{ items: Account[] }>(context, "/v1/accounts", { token: context.ownerToken });
    expect(accounts.body.items.map((account) => account.id)).toEqual([other.account.id]);
    const history = await json<{ items: PixEntry[] }>(context, "/v1/pix", { token: context.ownerToken });
    expect(history.body.items.map((entry) => entry.e2e_id)).toEqual([otherId]);
    expect((await json<{ items: UnconfirmedEntry[] }>(context, "/v1/unconfirmed", { token: context.ownerToken })).body.items).toHaveLength(0);
    expect((await ingest(context)).response.status).toBe(401);
    await waitUntil(() => {
      for (const suffix of ["", "-wal", "-shm"]) {
        const path = `${context.dbPath}${suffix}`;
        if (!existsSync(path)) continue;
        const bytes = readFileSync(path);
        if (bytes.includes(purgedId) || bytes.includes("PURGE COUNTERPARTY") || bytes.includes("PURGE-EXTERNAL")) return false;
      }
      return readFileSync(context.dbPath).includes(otherId);
    });
  });

  test("bank search ranks exact ISPB and short names first and caps at 50", async () => {
    const context = await setup();
    const exact = await json<{ items: { ispb: string; short_name: string | null }[] }>(context, "/v1/banks?q=00416968");
    expect(exact.body.items[0]).toMatchObject({ ispb: "00416968", short_name: "Inter" });
    const brand = await json<{ items: { ispb: string; short_name: string | null }[] }>(context, "/v1/banks?q=Ita%C3%BA");
    expect(brand.body.items[0]!.short_name).toBe("Itaú");
    const shared = await json<{ items: unknown[] }>(context, "/v1/banks?q=Sicoob");
    expect(shared.body.items).toHaveLength(50);
  });
});
