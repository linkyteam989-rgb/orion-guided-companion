import { describe, expect, it } from "vitest";

import { chunkKnowledge } from "@/lib/knowledge-chunk";

describe("chunkKnowledge", () => {
  it("keeps each piece under its heading", () => {
    const chunks = chunkKnowledge("ENTRADA 2: ¿Quien es Linky?\nLinky Chronicles es un creador.\n\n## Scripts\nBloques visuales.");
    expect(chunks).toEqual([
      { heading: "ENTRADA 2: ¿Quien es Linky?", content: "Linky Chronicles es un creador." },
      { heading: "Scripts", content: "Bloques visuales." },
    ]);
  });

  it("never returns a piece longer than 1,400 characters", () => {
    const chunks = chunkKnowledge(`Guía\n${"palabra ".repeat(900)}\n${"otra línea\n".repeat(400)}`);
    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) expect(chunk.content.length).toBeLessThanOrEqual(1400);
  });

  it("returns nothing for an empty document", () => {
    expect(chunkKnowledge("  \n====\n")).toEqual([]);
  });
});
