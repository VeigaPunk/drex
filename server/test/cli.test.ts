import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonical, e2e, ingest, request, setup } from "./helpers.ts";
import { tempDirectory } from "./temp.ts";

const SERVER = resolve(import.meta.dir, "..");

function run(script: string, args: string[], dbPath: string): { code: number; stdout: string; stderr: string } {
  const result = Bun.spawnSync({ cmd: [process.execPath, script, ...args], cwd: SERVER, env: { ...process.env, DREX_DB: dbPath }, stdout: "pipe", stderr: "pipe" });
  return { code: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

describe("command line", () => {
  test.each([
    [[], "a command is required"],
    [["bogus"], "Unknown command: bogus"],
    [["serve", "extra"], "Unexpected argument: extra"],
    [["serve", "--json"], "Unknown option: --json"],
    [["log", "--bogus"], "Unknown option: --bogus"],
    [["log", "extra"], "Unexpected argument: extra"],
    [["log", "--oneline", "--oneline"], "--oneline was given more than once"],
    [["log", "--limit", "2", "--limit=1"], "--limit was given more than once"],
    [["log", "--limit"], "--limit requires a value"],
    [["log", "--owner", "--oneline"], "--owner requires a value"],
    [["log", "--oneline=yes"], "--oneline takes no value"],
    [["log", "--json", "--oneline"], "cannot be combined"],
    [["log", "--limit", "501"], "--limit must be between 1 and 500"],
    [["log", "--min-cents", "ten"], "--min-cents: value must be an integer"],
    [["log", "--min-cents", "2", "--max-cents", "1"], "--min-cents cannot exceed --max-cents"],
    [["log", "--from", "yesterday"], "--from: "],
    [["log", "--direction", "sideways"], "--direction must be in or out"],
    [["log", "--kind", "ted"], "--kind must be pix or refund"],
  ])("drex %j is refused with exit 2", (args, message) => {
    const directory = tempDirectory("cli-");
    const result = run("src/cli.ts", args, join(directory, "drex.db"));
    expect(result.stderr).toContain(message);
    expect(result.stdout).toBe("");
    expect(result.code).toBe(2);
  });

  test.each([
    [["extra"], "Unexpected argument: extra"],
    [["--bogus"], "Unknown option: --bogus"],
    [["--url"], "--url requires a value"],
    [["--url", "http://127.0.0.1:1", "--url", "http://127.0.0.1:2"], "--url was given more than once"],
    [["--url", "ftp://127.0.0.1"], "--url must be an http:// or https:// URL"],
  ])("demo %j is refused with exit 2", (args, message) => {
    const result = run("scripts/demo.ts", args, "unused.db");
    expect(result.stderr).toContain(message);
    expect(result.code).toBe(2);
  });

  test("--help prints usage on stdout and exits 0", () => {
    for (const [script, args] of [["src/cli.ts", ["--help"]], ["src/cli.ts", ["log", "--help"]], ["src/cli.ts", ["serve", "-h"]], ["scripts/demo.ts", ["--help"]]] as const) {
      const result = run(script, [...args], "unused.db");
      expect(result.stdout).toStartWith("Usage: ");
      expect(result.stderr).toBe("");
      expect(result.code).toBe(0);
    }
  });

  test("log on a missing database fails without creating one", () => {
    const path = join(tempDirectory("cli-"), "absent.db");
    const result = run("src/cli.ts", ["log"], path);
    expect(result.stderr).toContain(`No database at ${path}`);
    expect(result.code).toBe(1);
    expect(existsSync(path)).toBe(false);
  });

  test("log --json is the GET /v1/pix document, filters included", async () => {
    const context = await setup();
    await ingest(context);
    await ingest(context, canonical({ e2e_id: e2e("zzzzzzzzzz1"), amount_cents: 99 }));
    const cli = run("src/cli.ts", ["log", "--json", "--min-cents=100", "--limit", "1"], context.dbPath);
    expect(cli.code).toBe(0);
    const http = await (await request(context, "/v1/pix?min_cents=100&limit=1", { token: context.ownerToken })).json() as { items: unknown[] };
    expect(http.items).toHaveLength(1);
    expect(JSON.parse(cli.stdout)).toEqual(http);
  });
});
