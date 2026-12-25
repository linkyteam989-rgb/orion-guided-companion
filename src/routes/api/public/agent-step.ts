import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AgentStepInput, AgentStepOutput } from "@/lib/api-schemas/orion";
import { callerEmail, decideStep, loadKnowledge, requireAuthorized } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/agent-step")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "agentStep",
        input: AgentStepInput,
        output: AgentStepOutput,
        handler: async ({ input, supabase, request }) => {
          await requireAuthorized(supabase);
          const knowledge = await loadKnowledge(supabase, input.task);
          return AgentStepOutput.parse(await decideStep(input, callerEmail(request), knowledge));
        },
      }),
    ),
  },
});
