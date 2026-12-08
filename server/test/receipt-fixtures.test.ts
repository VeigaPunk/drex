import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { parseReceipt } from "../src/receipt.ts";
import type { Owner } from "../src/types.ts";
import { HttpError } from "../src/util.ts";

interface Fixture {
  owner: { name: string; document: string };
  ocr: boolean;
  direction: "in" | "out" | null;
  expect: {
    outcome: "parse" | "reject";
    reject_reason: string | null;
    counterparty: Record<string, unknown> | null;
    [field: string]: unknown;
  };
  provenance: string;
  source: string;
}

const directory = "test/fixtures/receipts";
const files = readdirSync(directory).filter((file) => file.endsWith(".json")).sort();

describe("grounded bank receipt fixtures", () => {
  test("the complete probe corpus is present", () => {
    expect(files).toHaveLength(50);
  });

  for (const file of files) {
    test(file.replace(/\.json$/, ""), async () => {
      const fixture = await Bun.file(`${directory}/${file}`).json() as Fixture;
      const text = await Bun.file(`${directory}/${file.replace(/\.json$/, ".txt")}`).text();
      const owner: Owner = {
        id: "own_fixture",
        name: fixture.owner.name,
        document: fixture.owner.document,
        document_type: fixture.owner.document.length === 14 ? "cnpj" : "cpf",
        created_at: "2026-01-01T00:00:00Z",
      };
      const direction = fixture.direction ?? undefined;
      const expected = fixture.expect;

      if (expected.outcome === "parse") {
        const prepared = parseReceipt(text, owner, direction, { text }, fixture.ocr);
        expect(prepared.input, `${file}: expected a parsed item`).toBeDefined();
        const actual = prepared.input!;
        for (const [field, value] of Object.entries(expected)) {
          if (["outcome", "reject_reason", "counterparty"].includes(field)) continue;
          expect(actual[field as keyof typeof actual], `${file}: ${field}`).toEqual(value);
        }
        expect(actual.counterparty, `${file}: counterparty`).toBeDefined();
        for (const [field, value] of Object.entries(expected.counterparty || {})) {
          expect(actual.counterparty[field as keyof typeof actual.counterparty] as unknown, `${file}: counterparty.${field}`).toEqual(value);
        }
        return;
      }

      let failure: unknown;
      try {
        parseReceipt(text, owner, direction, { text }, fixture.ocr);
      } catch (error) {
        failure = error;
      }
      if (!(failure instanceof HttpError)) throw new Error(`${file}: expected unparseable_receipt, got ${String(failure)}`);
      expect(failure.status, file).toBe(422);
      expect(failure.code, file).toBe("unparseable_receipt");
      if (expected.reject_reason === "direction_unknown") {
        expect(failure.details.reason, file).toBe("direction_unknown");
      } else {
        expect(failure.code, file).toBe(expected.reject_reason!);
      }

      // On a rejection there is no item to compare. The non-null diagnostic
      // expectations still assert that parsing reached each printed field.
      const found = failure.details.found as Record<string, boolean> | undefined;
      for (const [field, key] of [["e2e_id", "e2e_id"], ["amount_cents", "amount"], ["occurred_at", "occurred_at"]] as const) {
        if (expected[field] !== null && expected[field] !== undefined) expect(found?.[key], `${file}: found.${key}`).toBe(true);
      }
      if (expected.reject_reason === "unparseable_receipt" && expected.e2e_id === null) {
        expect(found?.e2e_id, `${file}: invalid ids stay refused`).toBe(false);
      }
    });
  }
});
