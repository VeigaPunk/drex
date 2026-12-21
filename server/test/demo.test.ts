import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { documentsContradict } from "../src/documents.ts";
import type { Account, PixRow, UnconfirmedRow } from "../src/types.ts";
import { startServer } from "./helpers.ts";
import { onCleanup } from "./temp.ts";

async function runDemo(base: string, ...args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const child = Bun.spawn({
    cmd: [process.execPath, "scripts/demo.ts", "--url", base, ...args],
    cwd: resolve(import.meta.dir, ".."),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
  return { exitCode, stdout, stderr };
}

describe("demo data invariants", () => {
  test("demo runs through real HTTP with admin token and every entry is internally consistent", async () => {
    const context = startServer({ adminToken: "demo-admin-secret" });
    const { exitCode, stdout, stderr } = await runDemo(context.base, "--admin-token", "demo-admin-secret");
    expect(stderr).toBe("");
    expect(exitCode).toBe(0);
    expect(stdout).toContain("Owner token:");
    const accounts = context.app.store.db.query("SELECT * FROM accounts").all() as Account[];
    const accountMap = new Map(accounts.map((account) => [account.id, account]));
    const rows = context.app.store.db.query("SELECT * FROM pix").all() as PixRow[];
    expect(rows.length).toBeGreaterThan(35);
    const now = Date.now();
    for (const row of rows) {
      const account = accountMap.get(row.account_id)!;
      expect(row.e2e_id.slice(9, 21)).toBe(row.occurred_at.slice(0, 16).replace(/[-:T]/g, ""));
      expect(Date.parse(row.occurred_at)).toBeLessThanOrEqual(now);
      if (row.direction === "out") expect(row.e2e_id.slice(1, 9)).toBe(account.ispb);
      else if (row.counterparty_ispb) expect(row.e2e_id.slice(1, 9)).toBe(row.counterparty_ispb);
    }
    const transfer = rows.filter((row) => row.description === "entre contas próprias");
    expect(transfer).toHaveLength(2);
    const outgoing = transfer.find((row) => row.direction === "out")!;
    const incoming = transfer.find((row) => row.direction === "in")!;
    expect(outgoing.counterparty_ispb).toBe(accountMap.get(incoming.account_id)!.ispb);
    expect(outgoing.counterparty_bank_name).toBe(accountMap.get(incoming.account_id)!.bank_name);
    expect(incoming.counterparty_ispb).toBe(accountMap.get(outgoing.account_id)!.ispb);
    expect(incoming.counterparty_bank_name).toBe(accountMap.get(outgoing.account_id)!.bank_name);
    for (const row of rows.filter((entry) => entry.kind === "refund")) {
      expect(row.e2e_id.slice(9, 21)).toBe(row.occurred_at.slice(0, 16).replace(/[-:T]/g, ""));
    }
    for (const row of rows.filter((entry) => entry.source === "receipt" || entry.source === "receipt_ocr")) {
      expect(row.raw).toContain(accountMap.get(row.account_id)!.bank_name);
    }
    const pending = context.app.store.db.query("SELECT * FROM unconfirmed").all() as UnconfirmedRow[];
    for (const row of pending) {
      if (row.description?.includes("RECEBIDO")) expect(row.direction).toBe("in");
      if (row.description?.includes("ENVIADO")) expect(row.direction).toBe("out");
    }
    const confirmed = pending.find((row) => row.external_id === "DEMO-OF-CONFIRM")!;
    expect(confirmed.confirmed_by).not.toBeNull();
    const confirming = rows.find((row) => row.e2e_id === confirmed.confirmed_by)!;
    expect(documentsContradict(confirmed.counterparty_document, confirming.counterparty_document)).toBe(false);
    expect(confirmed.counterparty_document).toBe("52998224725");
    console.log(`DEMO_INVARIANT_ENTRIES=${rows.length}; DEMO_UNCONFIRMED=${pending.length}`);
  }, 20000);

  test("a second run succeeds and changes nothing", async () => {
    const context = startServer();
    const snapshot = () => ["owners", "accounts", "tokens", "pix", "unconfirmed"].map((table) => context.app.store.db.query(`SELECT * FROM ${table}`).all());
    const first = await runDemo(context.base, "--json");
    expect(first.exitCode).toBe(0);
    const created = JSON.parse(first.stdout);
    expect(created).toMatchObject({ created: true, owner_document: "12345678909", accounts: 3 });
    const read = await fetch(`${context.base}/v1/owner`, { headers: { Authorization: `Bearer ${created.owner_token}` } });
    expect(read.status).toBe(200);
    const before = snapshot();
    const second = await runDemo(context.base);
    expect(second.stderr).toBe("");
    expect(second.exitCode).toBe(0);
    expect(second.stdout).toContain("already exists; nothing changed");
    expect(JSON.parse((await runDemo(context.base, "--json")).stdout)).toEqual({ created: false, owner_document: "12345678909" });
    expect(snapshot()).toEqual(before);
  }, 20000);

  test("a run that fails part way erases its owner, so the next run starts clean", async () => {
    const context = startServer();
    let refuse = true;
    const proxy = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: (request) => refuse && new URL(request.url).pathname === "/v1/ingest/open-finance"
        ? Response.json({ error: "injected" }, { status: 500 })
        : context.app.fetch(request),
    });
    onCleanup(() => proxy.stop(true));
    const base = `http://127.0.0.1:${proxy.port}`;
    const failed = await runDemo(base);
    expect(failed.exitCode).toBe(1);
    expect(failed.stderr).toContain("POST /v1/ingest/open-finance: 500");
    expect(context.app.store.owner()).toBeNull();
    refuse = false;
    expect((await runDemo(base)).stdout).toContain("Owner token:");
  }, 20000);
});
