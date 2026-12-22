import { expect, test } from "bun:test";
import { textStream } from "../src/export.ts";

test("a stream reads its source one chunk at a time, yields to the event loop and releases the source on cancel", async () => {
  let read = 0;
  let released = false;
  function* source(): Generator<string> {
    try {
      while (read < 100_000) {
        read++;
        yield "x".repeat(1024);
      }
    } finally {
      released = true;
    }
  }
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response(textStream(source())) });
  try {
    const controller = new AbortController();
    const response = await fetch(server.url, { signal: controller.signal });
    await response.body!.getReader().read();
    expect(read).toBeLessThan(50_000);
    controller.abort();
    const deadline = Date.now() + 3000;
    while (!released && Date.now() < deadline) await Bun.sleep(5);
    expect(released).toBe(true);
    expect(read).toBeLessThan(100_000);
  } finally {
    await server.stop(true);
  }
});

test("a stream sends every part, across chunk boundaries and when there is none", async () => {
  const parts = Array.from({ length: 5000 }, (_, index) => `linha ${index} ção\n`);
  expect(await new Response(textStream(parts.values())).text()).toBe(parts.join(""));
  expect(await new Response(textStream([].values())).text()).toBe("");
});
