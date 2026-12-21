import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const REPOSITORY = resolve(import.meta.dir, "../..");
const SITE = join(REPOSITORY, "site");
const EXTERNAL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

function markdownFiles(): string[] {
  return [join(REPOSITORY, "README.md"), ...readdirSync(join(REPOSITORY, "docs"), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".md")).map((name) => join(REPOSITORY, "docs", name))];
}

function withoutFences(path: string): string {
  return readFileSync(path, "utf8").replace(/^( {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\2[^\n]*$/gm, "");
}

/** Heading anchors the way GitHub derives them. */
function anchors(path: string): Set<string> {
  const found = new Set<string>();
  for (const [, heading] of withoutFences(path).matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const slug = heading!.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "").replace(/ /g, "-");
    let unique = slug;
    for (let count = 1; found.has(unique); count++) unique = `${slug}-${count}`;
    found.add(unique);
  }
  return found;
}

describe("repository links", () => {
  test("every relative Markdown link reaches a file and heading in the repository", () => {
    const broken: string[] = [];
    let checked = 0;
    for (const file of markdownFiles()) {
      const text = withoutFences(file).replace(/(`+)[^`][\s\S]*?\1/g, "");
      for (const [, target] of text.matchAll(/\]\(\s*<?([^)\s>]+)/g)) {
        if (EXTERNAL.test(target!)) continue;
        checked++;
        const [path, fragment] = target!.split("#", 2) as [string, string?];
        const destination = path ? resolve(dirname(file), decodeURIComponent(path)) : file;
        const inside = !relative(REPOSITORY, destination).startsWith("..");
        if (path.startsWith("/") || !inside || !existsSync(destination)
          || (fragment && destination.endsWith(".md") && !anchors(destination).has(decodeURIComponent(fragment)))) {
          broken.push(`${relative(REPOSITORY, file)} -> ${target}`);
        }
      }
    }
    expect(broken).toEqual([]);
    expect(checked).toBeGreaterThan(0);
  });

  test("every local reference of the site resolves", () => {
    const broken: string[] = [];
    for (const name of ["index.html", "404.html", "assets/site.css"]) {
      const file = join(SITE, name);
      const text = readFileSync(file, "utf8");
      const ids = new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
      const pattern = name.endsWith(".css") ? /url\("?([^")]+)"?\)/g : /\s(?:href|src)="([^"]+)"/g;
      for (const [, target] of text.matchAll(pattern)) {
        if (EXTERNAL.test(target!)) continue;
        const [path, fragment] = target!.split("#", 2) as [string, string?];
        if (path ? !existsSync(resolve(dirname(file), path)) : fragment && !ids.has(fragment)) broken.push(`${name} -> ${target}`);
      }
    }
    expect(broken).toEqual([]);
  });

  test("fonts served as immutable are named after their content", () => {
    const fonts = readdirSync(join(SITE, "assets/fonts")).filter((name) => name.endsWith(".woff2"));
    expect(fonts.length).toBeGreaterThan(0);
    for (const name of fonts) {
      const hash = createHash("sha256").update(readFileSync(join(SITE, "assets/fonts", name))).digest("hex").slice(0, 8);
      expect(name).toEndWith(`.${hash}.woff2`);
    }
  });

  test("canonical, og:url, sitemap and robots.txt name one origin", () => {
    const html = readFileSync(join(SITE, "index.html"), "utf8");
    const canonical = /rel="canonical" href="([^"]+)"/.exec(html)![1]!;
    expect(/property="og:url" content="([^"]+)"/.exec(html)![1]).toBe(canonical);
    expect(/<loc>([^<]+)<\/loc>/.exec(readFileSync(join(SITE, "sitemap.xml"), "utf8"))![1]).toBe(canonical);
    expect(/^Sitemap: (.+)$/m.exec(readFileSync(join(SITE, "robots.txt"), "utf8"))![1]).toBe(`${canonical}sitemap.xml`);
  });
});
