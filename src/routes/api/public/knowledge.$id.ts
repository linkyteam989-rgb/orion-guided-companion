import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers } from "@/lib/api-route";
import { requireAuthorized } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/knowledge/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteKnowledge",
        input: z.object({ id: z.uuid() }),
        output: z.object({ ok: z.boolean() }),
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          const { error } = await supabase.from("knowledge_docs").delete().eq("id", input.id);
          if (error) throw error;
          return { ok: true };
        },
      }),
    ),
  },
});
