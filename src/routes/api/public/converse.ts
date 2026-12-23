import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ConverseInput, ConverseOutput } from "@/lib/api-schemas/orion";
import { callerEmail, converse, recallMemory, requireAuthorized, retrieveKnowledge } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/converse")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "converse",
        input: ConverseInput,
        output: ConverseOutput,
        handler: async ({ input, supabase, request }) => {
          await requireAuthorized(supabase);
          const [knowledge, memory] = await Promise.all([retrieveKnowledge(supabase, input.message, 5), recallMemory(supabase, 20)]);
          return ConverseOutput.parse(await converse(input, callerEmail(request), knowledge, memory));
        },
      }),
    ),
  },
});
