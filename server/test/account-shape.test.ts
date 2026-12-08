import { describe, expect, test } from "bun:test";
import { e2e, json, setup } from "./helpers.ts";

const ACCOUNT_FIELDS = [
  "bank_name", "branch", "connector", "created_at", "disconnected_at", "holder_document", "id", "ispb",
  "label", "last_ingest_at", "number", "pix_count", "unconfirmed_count",
];

describe("contract shapes found loose by the live Android walk", () => {
  test("Account carries exactly the contract's fields wherever it is returned", async () => {
    const context = await setup();
    expect(Object.keys(context.account).sort()).toEqual(ACCOUNT_FIELDS);

    const listed = await json<{ items: Record<string, unknown>[] }>(context, "/v1/accounts", { token: context.ownerToken });
    expect(Object.keys(listed.body.items[0]!).sort()).toEqual(ACCOUNT_FIELDS);

    const exported = await json<{ accounts: Record<string, unknown>[] }>(context, "/v1/export?format=json", { token: context.ownerToken });
    expect(Object.keys(exported.body.accounts[0]!).sort()).toEqual(ACCOUNT_FIELDS);
  });

  test("a receipt naming neither side as the owner is told apart from an unreadable one", async () => {
    const context = await setup();
    const text = [
      "Comprovante Pix",
      "Valor: R$ 10,00",
      "Data: 07/12/2026 15:12:03",
      "Pagador: OUTRA PESSOA",
      "Recebedor: MAIS UMA PESSOA",
      `ID da transação: ${e2e()}`,
    ].join("\n");
    const path = `/v1/ingest/receipt?account_id=${context.account.id}`;

    const unknown = await json<{ error: { code: string; details: { reason?: string } } }>(context, path, { token: context.ownerToken, body: { text } });
    expect(unknown.response.status).toBe(422);
    expect(unknown.body.error.code).toBe("unparseable_receipt");
    expect(unknown.body.error.details.reason).toBe("direction_unknown");

    const unreadable = await json<{ error: { details: { reason?: string } } }>(context, path, { token: context.ownerToken, body: { text: "nada aqui" } });
    expect(unreadable.response.status).toBe(422);
    expect(unreadable.body.error.details.reason).toBeUndefined();

    const told = await json<{ results: { status: string }[] }>(context, path, { token: context.ownerToken, body: { text, direction: "out" } });
    expect(told.body.results[0]!.status).toBe("created");
  });
});
