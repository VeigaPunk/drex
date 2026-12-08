import { formatBrl } from "./money.ts";
import { logDate } from "./time.ts";
import type { Account, PixEntry } from "./types.ts";

function printed(value: string): string {
  return value.replace(/[\x00-\x1F\x7F-\x9F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "?");
}

export function renderLog(entries: PixEntry[], accounts: Account[], format: "medium" | "oneline"): string {
  const accountMap = new Map(accounts.map((account) => [account.id, account]));
  if (format === "oneline") {
    const lines = entries.map((entry) => {
      const account = accountMap.get(entry.account_id);
      const accountName = printed(account?.label || account?.bank_name || account?.ispb || entry.account_id);
      const party = printed(entry.counterparty.name || entry.counterparty.document || "-");
      return `${printed(entry.short_id)} ${logDate(Date.parse(entry.occurred_at), false)} ${entry.direction === "in" ? "+" : "-"} ${formatBrl(entry.amount_cents)} ${party} [${accountName}]`;
    });
    return lines.length ? `${lines.join("\n")}\n` : "";
  }
  const blocks = entries.map((entry) => {
    const account = accountMap.get(entry.account_id);
    const accountPrefix = account?.label ? `${printed(account.label)} · ` : "";
    const bank = printed(account?.bank_name || account?.ispb || entry.account_id);
    const coordinates = account?.branch || account?.number ? printed(` ${account?.branch || ""}/${account?.number || ""}`) : "";
    const party = entry.counterparty;
    const identity = `${printed(party.name || "-")}${party.document ? ` <${printed(party.document)}>` : ""}`;
    const partyBank = party.bank_name ? ` · ${printed(party.bank_name)}` : "";
    const lines = [
      `${entry.kind === "refund" ? "refund" : "pix"} ${printed(entry.e2e_id)} (${entry.direction})`,
      `Account: ${accountPrefix}${bank}${coordinates}`,
    ];
    if (entry.kind === "refund") lines.push(`Refund-of: ${printed(entry.refund_of || "-")}`);
    lines.push(
      `${entry.direction === "in" ? "From:    " : "To:      "}${identity}${partyBank}`,
      `Date:    ${logDate(Date.parse(entry.occurred_at), true)}`,
      "",
      `    ${formatBrl(entry.amount_cents)}${entry.description ? `  ${printed(entry.description)}` : ""}`,
    );
    return lines.join("\n");
  });
  return blocks.length ? `${blocks.join("\n\n")}\n` : "";
}
