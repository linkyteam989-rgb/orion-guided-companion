import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers } from "@/lib/api-route";
import { requireAuthorized } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/people/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "forgetUserMemory",
        input: z.object({ id: z.uuid() }),
        output: z.object({ ok: z.boolean() }),
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          const { error } = await supabase.from("user_memories").delete().eq("id", input.id);
          if (error) throw error;
          return { ok: true };
        },
      }),
    ),
  },
});
