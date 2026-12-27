import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { MEMORY_TITLE, recallMemory, requireAuthorized } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/task-context")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "prepareTask",
        input: z.object({ task: z.string().trim().min(1).max(4000) }),
        output: z.object({ context: z.string() }),
        handler: async ({ input, supabase }) => {
          // The documents themselves are added whole on the server at every step; the phone only carries the memory.
          const [, memory] = await Promise.all([requireAuthorized(supabase), recallMemory(supabase)]);
          const remembered = memory ? `${MEMORY_TITLE}:\n${memory}` : "";
          return { context: remembered };
        },
      }),
    ),
  },
});
