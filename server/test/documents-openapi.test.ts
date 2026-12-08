import { describe, expect, test } from "bun:test";
import { holderMatches, validCnpj, validCpf } from "../src/documents.ts";
import { openApiDocument } from "../src/openapi.ts";
import { agentManifest } from "../src/agent.ts";

describe("documents and API discovery", () => {
  test("CPF and Receita alphanumeric CNPJ check digits", () => {
    expect(validCpf("12345678909")).toBe(true);
    expect(validCpf("12345678900")).toBe(false);
    expect(validCnpj("12ABC34501DE35")).toBe(true);
    expect(validCnpj("12ABC34501DE34")).toBe(false);
    expect(validCnpj("12345678000195")).toBe(true);
    expect(holderMatches("12345678909", "•••.456.789-••")).toBe(true);
    expect(holderMatches("12345678909", "***.111.111-**")).toBe(false);
  });

  test("OpenAPI describes every route and agent manifest explains OCR and unconfirmed", () => {
    const expected = [
      "/healthz", "/openapi.json", "/v1/agent", "/v1/banks", "/v1/owners", "/v1/owner",
      "/v1/tokens", "/v1/tokens/{id}", "/v1/accounts", "/v1/accounts/{id}/rotate-token",
      "/v1/accounts/{id}", "/v1/ingest/pix", "/v1/hooks/{ingest_token}", "/v1/hooks/{ingest_token}/pix",
      "/v1/ingest/open-finance", "/v1/ingest/receipt", "/v1/pix", "/v1/pix/{id}",
      "/v1/log", "/v1/summary", "/v1/unconfirmed", "/v1/unconfirmed/{id}/confirm", "/v1/export",
    ];
    expect(Object.keys(openApiDocument.paths).sort()).toEqual(expected.sort());
    expect(openApiDocument.openapi).toBe("3.1.0");
    expect(openApiDocument.paths["/v1/pix/{id}"].delete).toBeDefined();
    expect(openApiDocument.paths["/v1/unconfirmed/{id}/confirm"].delete).toBeDefined();
    expect(JSON.stringify(openApiDocument.paths)).toContain('"500"');
    expect(JSON.stringify(openApiDocument.paths)).toContain('"422"');
    expect(JSON.stringify(openApiDocument.paths)).toContain('"415"');
    expect(JSON.stringify(openApiDocument.paths)).not.toContain('"503"');
    const agent = JSON.stringify(agentManifest);
    expect(agent).toContain("receipt_ocr");
    expect(agent).toContain("misread character");
    expect(agent).toContain("never mints an E2E-shaped id");
    expect(agent).toContain("dry_run=1");
    expect(agent).toContain("parses no PDF");
  });
});
