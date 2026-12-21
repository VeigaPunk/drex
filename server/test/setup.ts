import { afterAll, afterEach } from "bun:test";
import { rmSync } from "node:fs";
import { RUN_DIRECTORY, runCleanups } from "./temp.ts";

// Preloaded by bunfig.toml: a hook registered from a shared helper runs only for the first file that imports it.
process.env.TMPDIR = RUN_DIRECTORY;
afterEach(runCleanups);
afterAll(() => rmSync(RUN_DIRECTORY, { recursive: true, force: true }));
