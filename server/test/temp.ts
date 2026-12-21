import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

// Inside the checkout and ignored by git; one directory per `bun test` process.
const PARENT = resolve(import.meta.dir, "../.tmp");
mkdirSync(PARENT, { recursive: true });
export const RUN_DIRECTORY = mkdtempSync(join(PARENT, "run-"));

const cleanups: (() => Promise<void> | void)[] = [];

export function onCleanup(cleanup: () => Promise<void> | void): void {
  cleanups.push(cleanup);
}

export function tempDirectory(prefix: string): string {
  const directory = mkdtempSync(join(RUN_DIRECTORY, prefix));
  onCleanup(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

export async function runCleanups(): Promise<void> {
  while (cleanups.length) await cleanups.pop()!();
}
