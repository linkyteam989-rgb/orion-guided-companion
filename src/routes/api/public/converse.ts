import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ConverseInput, ConverseOutput } from "@/lib/api-schemas/orion";
import { callerEmail, converse, loadKnowledge, recallMemory, requireAuthorized } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/converse")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "converse",
        input: ConverseInput,
        output: ConverseOutput,
        handler: async ({ input, supabase, request }) => {
          // Checked together to save a round trip; nothing is answered until access has been confirmed.
          const [, knowledge, memory] = await Promise.all([requireAuthorized(supabase), loadKnowledge(supabase, input.message), recallMemory(supabase)]);
          return ConverseOutput.parse(await converse(input, callerEmail(request), knowledge, memory));
        },
      }),
    ),
  },
});
