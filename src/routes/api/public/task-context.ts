import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { recallMemory, requireAuthorized, retrieveKnowledge } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/task-context")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "prepareTask",
        input: z.object({ task: z.string().trim().min(1).max(4000) }),
        output: z.object({ context: z.string() }),
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          const [knowledge, memory] = await Promise.all([retrieveKnowledge(supabase, input.task, 8), recallMemory(supabase, 20)]);
          const remembered = memory ? `Tu memoria (tareas que has hecho, de la más reciente a la más antigua):\n${memory}` : "";
          return { context: [remembered, knowledge].filter(Boolean).join("\n\n") };
        },
      }),
    ),
  },
});
