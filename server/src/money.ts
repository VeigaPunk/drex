export function decimalToCents(input: string): number | null {
  let value = input.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!value) return null;
  if (value.includes(",")) {
    if (!/^-?\d{1,3}(?:\.\d{3})*,\d{1,2}$/.test(value) && !/^-?\d+,\d{1,2}$/.test(value)) return null;
    value = value.replaceAll(".", "").replace(",", ".");
  } else if (!/^-?\d+(?:\.\d{1,4})?$/.test(value)) {
    return null;
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return null;
  const fraction = (match[3] || "").padEnd(2, "0");
  if (fraction.length > 2 && /[1-9]/.test(fraction.slice(2))) return null;
  const cents = BigInt(match[2]!) * 100n + BigInt(fraction.slice(0, 2) || "0");
  if (match[1] || cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}

export function webhookDecimalToCents(input: unknown): number | null {
  if (typeof input !== "string") return null;
  const match = /^(\d{1,10})[.,](\d{2})$/.exec(input);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number(match[2]);
  return cents > 0 ? cents : null;
}

export function formatBrl(cents: number): string {
  const integer = Math.floor(cents / 100);
  const grouped = String(integer).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${grouped},${String(cents % 100).padStart(2, "0")}`;
}

export function decimalReais(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}
