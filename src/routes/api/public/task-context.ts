import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { requireAuthorized, retrieveKnowledge } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/task-context")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "prepareTask",
        input: z.object({ task: z.string().trim().min(1).max(4000) }),
        output: z.object({ context: z.string() }),
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          return { context: await retrieveKnowledge(supabase, input.task, 8) };
        },
      }),
    ),
  },
});
