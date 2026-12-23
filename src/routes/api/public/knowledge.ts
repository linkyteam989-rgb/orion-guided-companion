import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { chunkKnowledge } from "@/lib/knowledge-chunk";
import { embedTexts, requireAuthorized } from "@/lib/orion-brain.server";

const Doc = z.object({
  id: z.uuid(),
  title: z.string(),
  source: z.string(),
  charCount: z.number(),
  createdAt: z.iso.datetime({ offset: true }),
});

type DocRow = { id: string; title: string; source: string; char_count: number; created_at: string };
const toDoc = (row: DocRow) => ({
  id: row.id,
  title: row.title,
  source: row.source,
  charCount: row.char_count,
  createdAt: new Date(row.created_at).toISOString(),
});

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function readDocument(kind: "txt" | "pdf", base64: string): Promise<string> {
  const bytes = decodeBase64(base64);
  if (kind === "txt") return new TextDecoder("utf-8").decode(bytes);
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

export const Route = createFileRoute("/api/public/knowledge")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listKnowledge",
        output: z.object({ docs: z.array(Doc) }),
        handler: async ({ supabase }) => {
          await requireAuthorized(supabase);
          const { data, error } = await supabase
            .from("knowledge_docs")
            .select("id, title, source, char_count, created_at")
            .order("created_at", { ascending: false })
            .order("id")
            .limit(200);
          if (error) throw error;
          return { docs: data.map(toDoc) };
        },
      }),
      apiPost({
        name: "addKnowledge",
        input: z.object({
          title: z.string().trim().min(1).max(160),
          kind: z.enum(["txt", "pdf"]),
          // The file's bytes as base64, up to about 6 MB.
          fileBase64: z.string().min(4).max(8_500_000),
        }),
        output: Doc,
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          let text: string;
          try {
            text = (await readDocument(input.kind, input.fileBase64)).trim();
          } catch (error) {
            console.error("Document could not be read", error);
            throw apiError(400, "No se pudo leer el archivo");
          }
          const chunks = chunkKnowledge(text);
          if (chunks.length === 0) throw apiError(400, "El archivo no contiene texto que se pueda leer");
          if (chunks.length > 600) throw apiError(400, "El archivo es demasiado largo; divídelo en partes");
          const vectors = await embedTexts(chunks.map((chunk) => `${chunk.heading}\n${chunk.content}`));

          const { data: doc, error } = await supabase
            .from("knowledge_docs")
            .insert({ title: input.title, source: input.kind, char_count: text.length })
            .select("id, title, source, char_count, created_at")
            .single();
          if (error) throw error;
          const rows = chunks.map((chunk, position) => ({
            doc_id: doc.id,
            position,
            heading: chunk.heading,
            content: chunk.content,
            embedding: JSON.stringify(vectors[position] ?? []),
          }));
          for (let start = 0; start < rows.length; start += 50) {
            const { error: chunkError } = await supabase.from("knowledge_chunks").insert(rows.slice(start, start + 50));
            if (chunkError) {
              await supabase.from("knowledge_docs").delete().eq("id", doc.id);
              throw chunkError;
            }
          }
          return toDoc(doc);
        },
      }),
    ),
  },
});
