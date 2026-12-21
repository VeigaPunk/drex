/** A command line the program refuses before doing anything: exit code 2. */
export class UsageError extends Error {}

export interface ParsedArgs {
  values: Map<string, string>;
  switches: Set<string>;
}

/** Strict: unknown options, repeated options, missing values and positionals are all errors. */
export function parseArgs(argv: readonly string[], valueFlags: readonly string[], switchFlags: readonly string[]): ParsedArgs {
  const values = new Map<string, string>();
  const switches = new Set<string>();
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]!;
    if (!argument.startsWith("-")) throw new UsageError(`Unexpected argument: ${argument}`);
    const equals = argument.indexOf("=");
    const flag = equals < 0 ? argument : argument.slice(0, equals);
    const takesValue = valueFlags.includes(flag);
    if (!takesValue && !switchFlags.includes(flag)) throw new UsageError(`Unknown option: ${flag}`);
    if (values.has(flag) || switches.has(flag)) throw new UsageError(`${flag} was given more than once`);
    if (!takesValue) {
      if (equals >= 0) throw new UsageError(`${flag} takes no value`);
      switches.add(flag);
      continue;
    }
    const value = equals < 0 ? argv[++index] : argument.slice(equals + 1);
    if (!value || (equals < 0 && value.startsWith("--"))) throw new UsageError(`${flag} requires a value`);
    values.set(flag, value);
  }
  return { values, switches };
}
