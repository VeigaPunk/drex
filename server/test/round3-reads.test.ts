import { describe, expect, test } from "bun:test";
import { createAccount, e2e, ingest, json, request, setup } from "./helpers.ts";
import type { IngestResult, PixEntry } from "../src/types.ts";

type IngestBody = { results: IngestResult[] };
type PixPage = { items: PixEntry[]; next_cursor: string | null };
type Summary = { groups: { key: string; in_cents: number; out_cents: number; count: number }[]; total: { count: number } };

describe("round three reads, logs and exports", () => {
  test("A5: incoming and refund medium blocks align and print missing names as dash", async () => {
    const context = await setup();
    await ingest(context, { direction: "in" });
    expect(await (await request(context, "/v1/log?format=medium", { token: context.ownerToken })).text()).toBe(`pix E18236120202612071812s0a1b2c3d4e (in)\nAccount: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8\nFrom:    -\nDate:    2026-12-07 15:12:03 -03:00\n\n    R$ 150,00\n`);
    const refundId = e2e("r1b2c3d4e5f", "18236120", "202612071812", "D");
    await ingest(context, { e2e_id: refundId, refund_of: e2e() });
    const refund = await (await request(context, `/v1/log?format=medium&kind=refund`, { token: context.ownerToken })).text();
    expect(refund).toBe(`refund D18236120202612071812r1b2c3d4e5f (out)\nAccount: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8\nRefund-of: E18236120202612071812s0a1b2c3d4e\nTo:      -\nDate:    2026-12-07 15:12:03 -03:00\n\n    R$ 150,00\n`);
  });

  test("Addendum: missing account parts fall back without duplication and unknown banks use ISPB", async () => {
    const context = await setup();
    const unknown = await createAccount(context, context.ownerToken, { ispb: "99999999", label: null, branch: null, number: null });
    await json(context, "/v1/ingest/pix", { token: unknown.ingest_token, body: { e2e_id: e2e(), direction: "out", amount_cents: 15000, occurred_at: "2026-12-07T18:12:03Z" } });
    expect(await (await request(context, `/v1/log?format=medium&account_id=${unknown.account.id}`, { token: context.ownerToken })).text()).toBe(`pix E18236120202612071812s0a1b2c3d4e (out)\nAccount: 99999999\nTo:      -\nDate:    2026-12-07 15:12:03 -03:00\n\n    R$ 150,00\n`);
    expect(await (await request(context, `/v1/log?format=oneline&account_id=${unknown.account.id}`, { token: context.ownerToken })).text()).toBe("1b2c3d4e 2026-12-07 15:12 - R$ 150,00 - [99999999]\n");
  });

  test("A6/A16: malformed escapes are 400, failures are internal 500, and every response has security headers", async () => {
    const context = await setup();
    const malformed = await json(context, "/v1/pix/%ZZ", { token: context.ownerToken });
    expect(malformed.response.status).toBe(400);
    expect(malformed.body).toMatchObject({ error: { code: "invalid_request" } });
    for (const response of [
      await request(context, "/healthz"),
      await request(context, "/v1/log", { token: context.ownerToken }),
      await request(context, "/v1/export?format=jsonl", { token: context.ownerToken }),
    ]) {
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
    context.app.store.close();
    const failure = await json(context, "/v1/owners", { body: { document: "52998224725", name: "FAIL" } });
    expect(failure.response.status).toBe(500);
    expect(failure.body).toMatchObject({ error: { code: "internal" } });
  });

  test("E: raw, timestamp exclusivity, filters, limits, cursor header and all summary groups", async () => {
    const context = await setup();
    const november = e2e("a1b2c3d4e5f", "18236120", "202612010230");
    const december = e2e("b1b2c3d4e5f", "18236120", "202612010330");
    const refundId = e2e("r1b2c3d4e5f", "18236120", "202612010330", "D");
    await ingest(context, { e2e_id: november, direction: "in", amount_cents: 100, occurred_at: "2026-12-01T02:30:00Z", counterparty: { document: "AAA" } });
    await ingest(context, { e2e_id: december, amount_cents: 200, occurred_at: "2026-12-01T03:30:00Z", counterparty: { document: "BBB" } });
    await ingest(context, { e2e_id: refundId, amount_cents: 300, occurred_at: "2026-12-01T03:30:00Z", refund_of: november, counterparty: { document: "BBB" } });
    const list = await json<PixPage>(context, "/v1/pix", { token: context.ownerToken });
    expect(list.body.items.every((entry) => entry.raw === undefined)).toBe(true);
    const exclusive = await json<PixPage>(context, "/v1/pix?to=2026-12-01T02:30:00Z", { token: context.ownerToken });
    expect(exclusive.body.items).toHaveLength(0);
    expect((await json<PixPage>(context, "/v1/pix?min_cents=150&max_cents=250", { token: context.ownerToken })).body.items.map((entry) => entry.e2e_id)).toEqual([december]);
    expect((await json<PixPage>(context, "/v1/pix?counterparty_document=BBB&kind=refund&direction=out", { token: context.ownerToken })).body.items.map((entry) => entry.e2e_id)).toEqual([refundId]);
    expect((await json(context, "/v1/pix?limit=0", { token: context.ownerToken })).response.status).toBe(400);
    expect((await json(context, "/v1/pix?limit=501", { token: context.ownerToken })).response.status).toBe(400);
    expect((await json(context, "/v1/pix/abcde", { token: context.ownerToken })).response.status).toBe(400);
    const logPage = await request(context, "/v1/log?format=oneline&limit=1", { token: context.ownerToken });
    expect(logPage.headers.get("X-Next-Cursor")).toBeString();
    const raw = await request(context, "/v1/export?format=jsonl&include_raw=1&direction=in", { token: context.ownerToken });
    const rawLines = (await raw.text()).trim().split("\n").map((line) => JSON.parse(line) as PixEntry & { account: unknown });
    expect(rawLines).toHaveLength(1);
    expect(rawLines[0]!.e2e_id).toBe(november);
    expect(rawLines[0]!.raw).toBeDefined();
    expect(rawLines[0]!.account).toBeDefined();
    const csv = await (await request(context, "/v1/export?format=csv&direction=in", { token: context.ownerToken })).text();
    const csvLines = csv.trim().split("\r\n");
    expect(csvLines).toHaveLength(2);
    expect(csvLines[1]).toContain(november);
    expect(csvLines[1]).toContain("1.00");
    for (const groupBy of ["month", "day", "account", "counterparty", "direction"] as const) {
      const summary = await json<Summary>(context, `/v1/summary?group_by=${groupBy}`, { token: context.ownerToken });
      expect(summary.body.total.count).toBe(3);
      if (groupBy === "month") expect(summary.body.groups.map((group) => group.key)).toEqual(["2026-12", "2026-11"]);
      if (groupBy === "day") expect(summary.body.groups.some((group) => group.key === "2026-11-30")).toBe(true);
      if (groupBy === "account") expect(summary.body.groups.map((group) => group.key)).toEqual([context.account.id]);
      if (groupBy === "counterparty") expect(new Set(summary.body.groups.map((group) => group.key))).toEqual(new Set(["AAA", "BBB"]));
      if (groupBy === "direction") expect(new Set(summary.body.groups.map((group) => group.key))).toEqual(new Set(["in", "out"]));
    }
  });

  test("A17: CSV formulas and terminal control characters are neutralized", async () => {
    const context = await setup();
    const payload = { pix: [{ endToEndId: e2e(), valor: "100.00", horario: "2026-12-07T18:12:03Z", infoPagador: "=HYPERLINK(1+1)\u001b]52;c;ZmlsZQ==\u0007" }] };
    expect((await json<IngestBody>(context, new URL(context.webhookUrl).pathname, { body: payload })).body.results[0]!.status).toBe("created");
    const log = await (await request(context, "/v1/log?format=medium", { token: context.ownerToken })).text();
    expect(log).not.toContain("\u001b");
    expect(log).not.toContain("\u0007");
    expect(log).toContain("?]52;c;ZmlsZQ==?");
    const csv = await (await request(context, "/v1/export?format=csv", { token: context.ownerToken })).text();
    expect(csv).toContain("'=HYPERLINK(1+1)");
  });

  test("E: DREX log CLI equals the HTTP log byte for byte", async () => {
    const context = await setup();
    await ingest(context, { description: "almoço", counterparty: { name: "MARIA DA SILVA" } });
    const api = await (await request(context, "/v1/log?format=oneline", { token: context.ownerToken })).text();
    const result = Bun.spawnSync({ cmd: ["bun", "src/cli.ts", "log", "--oneline", "--owner", "12345678909"], cwd: ".", env: { ...process.env, DREX_DB: context.dbPath }, stdout: "pipe", stderr: "pipe" });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).toBe(api);
  });
});
