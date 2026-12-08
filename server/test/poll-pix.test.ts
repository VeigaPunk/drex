import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  POLL_HEADER_SECRET,
  POLL_QUERY_SECRET,
  POLL_SECRET,
  outputLines,
  pixItem,
  runPoller,
  startBank,
  startDrex,
} from "./poll/harness.ts";
import type { PollRun } from "./poll/harness.ts";

const FROM = "2026-12-01T00:00:00Z";
const TO = "2026-12-01T01:00:00Z";
const TWO_ITEMS = [
  pixItem(1, "2026-12-01T00:10:00Z"),
  pixItem(2, "2026-12-01T00:20:00Z", {
    detalhesPagador: {
      nomePagador: "PESSOA FICTICIA",
      documentoPagador: "00000000000",
      bancoPagador: "BANCO FICTICIO",
    },
  }),
];

function statePath(drex: { directory: string }): string {
  return join(drex.directory, "poll-state.json");
}

function expectNoSecrets(run: PollRun, ingestToken: string): void {
  const output = `${run.stdout}${run.stderr}`;
  expect(output).not.toContain(POLL_SECRET);
  expect(output).not.toContain(POLL_HEADER_SECRET);
  expect(output).not.toContain(POLL_QUERY_SECRET);
  expect(output).not.toContain("stand-in-access-token");
  expect(output).not.toContain(ingestToken);
  expect(output).not.toContain("/v1/hooks/");
}

describe("poll-pix", () => {
  test("delivers two pages unchanged, caches the token, normalizes /pix and is idempotent on re-run", async () => {
    const bank = startBank(TWO_ITEMS);
    const drex = await startDrex();
    const state = statePath(drex);
    const args = ["--from", FROM, "--to", TO, "--state", state, "--page-size", "1", "--retries", "0"];

    const first = await runPoller(bank, drex, args);
    expect(first.code).toBe(0);
    expect(first.stderr).toBe("");
    expect(outputLines(first)).toEqual([
      "window from=2026-12-01T00:00:00.000Z to=2026-12-01T01:00:00.000Z created=2 duplicate=0 rejected=0",
    ]);
    expect(bank.requests.map((request) => request.page)).toEqual([0, 1]);
    expect(bank.tokenCalls).toBe(1);
    expect(drex.deliveries).toBe(2);
    expect(drex.rows()).toHaveLength(2);
    const raw = JSON.parse(drex.rows()[1]!.raw!) as Record<string, unknown>;
    expect(raw.detalhesPagador).toEqual(TWO_ITEMS[1]!.detalhesPagador);
    expect(JSON.parse(readFileSync(state, "utf8"))).toEqual({ end: "2026-12-01T01:00:00.000Z" });
    expectNoSecrets(first, drex.ingestToken);

    const second = await runPoller(bank, drex, args, {}, true);
    expect(second.code).toBe(0);
    expect(second.stderr).toBe("");
    expect(outputLines(second)[0]).toContain("created=0 duplicate=2 rejected=0");
    expect(drex.rows()).toHaveLength(2);
    expect(drex.deliveries).toBe(4);
    expect(bank.tokenCalls).toBe(2);
    expectNoSecrets(second, drex.ingestToken);
  }, 20_000);

  for (const mode of ["basic", "body", "none"] as const) {
    test(`--token-auth ${mode} sends exactly one client authentication method`, async () => {
      const bank = startBank(TWO_ITEMS.slice(0, 1), { tokenAuth: mode });
      const drex = await startDrex();
      const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO, "--token-auth", mode, "--retries", "0"], {
        DREX_POLL_CLIENT_SECRET: mode === "none" ? "" : POLL_SECRET,
      });
      expect(run.code).toBe(0);
      expect(run.stderr).toBe("");
      const form = mode === "basic"
        ? { grant_type: "client_credentials", scope: "pix.read" }
        : mode === "body"
          ? { grant_type: "client_credentials", client_id: "poll-client", client_secret: POLL_SECRET, scope: "pix.read" }
          : { grant_type: "client_credentials", client_id: "poll-client", scope: "pix.read" };
      const authorization = mode === "basic"
        ? `Basic ${Buffer.from(`poll-client:${POLL_SECRET}`).toString("base64")}`
        : null;
      expect(bank.tokenRequests).toEqual([{ authorization, form }]);
      expectNoSecrets(run, drex.ingestToken);
    }, 20_000);
  }

  test("rejected items warn per window, advance state and produce exit code 2 after all windows", async () => {
    const bank = startBank([
      pixItem(30, "2026-12-01T00:10:00Z"),
      { ...pixItem(31, "2026-12-01T00:20:00Z"), valor: "0.00" },
      pixItem(32, "2026-12-01T01:10:00Z"),
    ]);
    const drex = await startDrex();
    const state = statePath(drex);
    const run = await runPoller(bank, drex, [
      "--from", FROM,
      "--to", "2026-12-01T02:00:00Z",
      "--state", state,
      "--window-hours", "1",
      "--retries", "0",
    ]);
    expect(run.code).toBe(2);
    expect(outputLines(run)).toEqual([
      "window from=2026-12-01T00:00:00.000Z to=2026-12-01T01:00:00.000Z created=1 duplicate=0 rejected=1",
      "window from=2026-12-01T01:00:00.000Z to=2026-12-01T02:00:00.000Z created=1 duplicate=0 rejected=0",
    ]);
    expect(run.stderr).toBe("poll-pix: 1 item(s) rejected by DREX in window 2026-12-01T00:00:00.000Z..2026-12-01T01:00:00.000Z\n");
    expect(JSON.parse(readFileSync(state, "utf8"))).toEqual({ end: "2026-12-01T02:00:00.000Z" });
    expect(drex.rows()).toHaveLength(2);
    expectNoSecrets(run, drex.ingestToken);
  }, 20_000);

  test("chunks windows at the configured maximum", async () => {
    const bank = startBank([
      pixItem(10, "2026-12-01T00:30:00Z"),
      pixItem(11, "2026-12-01T01:30:00Z"),
      pixItem(12, "2026-12-01T02:30:00Z"),
    ], { maxWindowMs: 3_600_000 });
    const drex = await startDrex();
    const state = statePath(drex);
    const run = await runPoller(bank, drex, [
      "--from", FROM,
      "--to", "2026-12-01T03:00:00Z",
      "--state", state,
      "--window-hours", "1",
      "--retries", "0",
    ]);
    expect(run.code).toBe(0);
    expect(run.stderr).toBe("");
    expect(outputLines(run)).toHaveLength(3);
    expect(outputLines(run).map((line) => line.match(/created=\d+/)?.[0])).toEqual(["created=1", "created=1", "created=1"]);
    expect(bank.requests.map((request) => [request.from, request.to])).toEqual([
      ["2026-12-01T00:00:00.000Z", "2026-12-01T01:00:00.000Z"],
      ["2026-12-01T01:00:00.000Z", "2026-12-01T02:00:00.000Z"],
      ["2026-12-01T02:00:00.000Z", "2026-12-01T03:00:00.000Z"],
    ]);
    expect(JSON.parse(readFileSync(state, "utf8"))).toEqual({ end: "2026-12-01T03:00:00.000Z" });
  }, 20_000);

  test("re-authenticates exactly once after a bank 401", async () => {
    const bank = startBank(TWO_ITEMS.slice(0, 1), { rejectFirstToken: true });
    const drex = await startDrex();
    const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO, "--retries", "0"]);
    expect(run.code).toBe(0);
    expect(run.stderr).toBe("");
    expect(bank.tokenCalls).toBe(2);
    expect(bank.unauthorizedResponses).toBe(1);
    expect(outputLines(run)[0]).toContain("created=1 duplicate=0 rejected=0");
    expectNoSecrets(run, drex.ingestToken);
  }, 20_000);

  test("a failing page exits non-zero and leaves existing state byte-for-byte untouched", async () => {
    const bank = startBank(TWO_ITEMS);
    const drex = await startDrex({ failDeliveries: new Set([2]) });
    const state = statePath(drex);
    const previous = '{"end":"2026-11-30T00:00:00.000Z"}\n';
    writeFileSync(state, previous);
    const run = await runPoller(bank, drex, [
      "--from", FROM, "--to", TO, "--state", state, "--page-size", "1", "--retries", "0",
    ]);
    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toBe("poll-pix: DREX delivery failed (HTTP 500)\n");
    expect(readFileSync(state, "utf8")).toBe(previous);
    expect(drex.deliveries).toBe(2);
    expect(drex.rows()).toHaveLength(1);
    expectNoSecrets(run, drex.ingestToken);
  }, 20_000);

  test("--dry-run fetches every page but posts nothing and does not create state", async () => {
    const bank = startBank(TWO_ITEMS);
    const drex = await startDrex();
    const state = statePath(drex);
    const run = await runPoller(bank, drex, [
      "--from", FROM, "--to", TO, "--state", state, "--page-size", "1", "--dry-run", "--retries", "0",
    ]);
    expect(run.code).toBe(0);
    expect(run.stderr).toBe("");
    expect(outputLines(run)).toEqual([
      "window from=2026-12-01T00:00:00.000Z to=2026-12-01T01:00:00.000Z dry-run pages=2 pix=2",
    ]);
    expect(bank.requests).toHaveLength(2);
    expect(drex.deliveries).toBe(0);
    expect(drex.rows()).toHaveLength(0);
    expect(existsSync(state)).toBe(false);
    expectNoSecrets(run, drex.ingestToken);
  }, 20_000);

  test("resumes with the configured overlap before the stored end", async () => {
    const bank = startBank(TWO_ITEMS);
    const drex = await startDrex();
    const state = statePath(drex);
    writeFileSync(state, '{"end":"2026-12-01T01:00:00.000Z"}\n');
    const run = await runPoller(bank, drex, ["--to", TO, "--state", state, "--overlap-minutes", "10", "--retries", "0"]);
    expect(run.code).toBe(0);
    expect(bank.requests[0]?.from).toBe("2026-12-01T00:50:00.000Z");
    expect(bank.requests[0]?.to).toBe("2026-12-01T01:00:00.000Z");
    expect(outputLines(run)[0]).toContain("created=0 duplicate=0 rejected=0");
  }, 20_000);

  test("stops on the first empty page when the bank omits all pagination totals", async () => {
    const bank = startBank(TWO_ITEMS, { omitPageCount: true, omitTotalItems: true });
    const drex = await startDrex();
    const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO, "--page-size", "1", "--retries", "0"]);
    expect(run.code).toBe(0);
    expect(bank.requests.map((request) => request.page)).toEqual([0, 1, 2]);
    expect(drex.rows()).toHaveLength(2);
    expect(outputLines(run)[0]).toContain("created=2 duplicate=0 rejected=0");
  }, 20_000);

  test("continues bank-capped short pages until quantidadeTotalDeItens items were seen", async () => {
    const items = Array.from({ length: 120 }, (_, index) => pixItem(100 + index, "2026-12-01T00:20:00Z"));
    const bank = startBank(items, { omitPageCount: true, pageCap: 50 });
    const drex = await startDrex();
    const state = statePath(drex);
    const run = await runPoller(bank, drex, [
      "--from", FROM, "--to", TO, "--state", state, "--page-size", "100", "--retries", "0",
    ]);
    expect(run.code).toBe(0);
    expect(run.stderr).toBe("");
    expect(bank.requests.map((request) => request.page)).toEqual([0, 1, 2]);
    expect(bank.requests.every((request) => request.pageSize === 100)).toBe(true);
    expect(drex.rows()).toHaveLength(120);
    expect(outputLines(run)[0]).toContain("created=120 duplicate=0 rejected=0");
    expect(JSON.parse(readFileSync(state, "utf8"))).toEqual({ end: "2026-12-01T01:00:00.000Z" });
  }, 20_000);

  test("caps a future --to at the sampled current time and records only the capped end", async () => {
    const bank = startBank();
    const drex = await startDrex();
    const state = statePath(drex);
    const before = Date.now();
    const future = new Date(before + 3_600_000).toISOString();
    const from = new Date(before - 60_000).toISOString();
    const run = await runPoller(bank, drex, ["--from", from, "--to", future, "--state", state, "--retries", "0"]);
    const after = Date.now();
    expect(run.code).toBe(0);
    const stored = JSON.parse(readFileSync(state, "utf8")) as { end: string };
    expect(Date.parse(stored.end)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(stored.end)).toBeLessThanOrEqual(after);
    expect(Date.parse(stored.end)).toBeLessThan(Date.parse(future));
    expect(run.stderr).toBe(`poll-pix: --to ${future} is in the future; capped at ${stored.end}\n`);
    expect(bank.requests).toHaveLength(1);
    expect(bank.requests[0]?.to).toBe(stored.end);
  }, 20_000);

  test("refuses an excessive Retry-After immediately without advancing state", async () => {
    const bank = startBank(TWO_ITEMS.slice(0, 1), { firstPageStatus: 503, retryAfter: "86400" });
    const drex = await startDrex();
    const state = statePath(drex);
    const previous = '{"end":"2026-11-30T00:00:00.000Z"}\n';
    writeFileSync(state, previous);
    const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO, "--state", state, "--retries", "4"]);
    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toBe("poll-pix: bank GET /pix asked to retry after 86400 s, above the 300 s limit\n");
    expect(readFileSync(state, "utf8")).toBe(previous);
    expect(drex.deliveries).toBe(0);
  }, 20_000);

  for (const target of ["base", "token", "webhook"] as const) {
    test(`refuses a non-loopback http ${target} URL before any request`, async () => {
      const bank = startBank(TWO_ITEMS);
      const drex = await startDrex();
      const endpoints = target === "base"
        ? { baseUrl: "http://192.0.2.1/v2" }
        : target === "token"
          ? { tokenUrl: "http://192.0.2.1/oauth/token" }
          : { webhookUrl: "http://192.0.2.1/v1/hooks/secret/pix" };
      const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO], {}, false, endpoints);
      const label = target === "base" ? "--base-url" : target === "token" ? "--token-url" : "DREX_POLL_WEBHOOK_URL";
      expect(run.code).toBe(1);
      expect(run.stdout).toBe("");
      expect(run.stderr).toBe(`poll-pix: ${label} must use https:// unless the host is loopback\n`);
      expect(bank.tokenCalls).toBe(0);
      expect(bank.requests).toHaveLength(0);
      expect(drex.deliveries).toBe(0);
    }, 20_000);
  }

  test("honours Retry-After on a retryable bank response", async () => {
    const bank = startBank(TWO_ITEMS.slice(0, 1), { firstPageStatus: 429 });
    const drex = await startDrex();
    const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO, "--retries", "1", "--backoff-ms", "10000"]);
    expect(run.code).toBe(0);
    expect(bank.requests).toHaveLength(1);
    expect(drex.rows()).toHaveLength(1);
    expect(bank.tokenCalls).toBe(1);
  }, 20_000);

  test("takes extra headers and app-key query values only from the environment", async () => {
    const bank = startBank(TWO_ITEMS.slice(0, 1), {
      requiredHeader: { name: "x-poll-app-key", value: POLL_HEADER_SECRET },
      requiredQuery: { name: "gw-dev-app-key", value: POLL_QUERY_SECRET },
    });
    const drex = await startDrex();
    const run = await runPoller(bank, drex, ["--from", FROM, "--to", TO, "--retries", "0"], {
      DREX_POLL_HEADERS: JSON.stringify({ "x-poll-app-key": POLL_HEADER_SECRET }),
      DREX_POLL_QUERY: JSON.stringify({ "gw-dev-app-key": POLL_QUERY_SECRET }),
    });
    expect(run.code).toBe(0);
    expect(bank.requests[0]?.query.get("gw-dev-app-key")).toBe(POLL_QUERY_SECRET);
    expectNoSecrets(run, drex.ingestToken);
  }, 20_000);

  test("--help prints usage without configuration", async () => {
    const child = Bun.spawn({
      cmd: [process.execPath, "scripts/poll-pix.ts", "--help"],
      cwd: new URL("..", import.meta.url).pathname,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
    expect(code).toBe(0);
    expect(stderr).toBe("");
    expect(stdout).toContain("Usage: bun scripts/poll-pix.ts [options]");
    expect(stdout).toContain("--dry-run");
    expect(stdout).toContain("DREX_POLL_CLIENT_SECRET");
  }, 20_000);
});
