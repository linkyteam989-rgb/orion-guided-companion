import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { callerEmail, isLinky } from "@/lib/orion-brain.server";

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        output: z.object({ email: z.string(), authorized: z.boolean(), displayName: z.string() }),
        handler: async ({ supabase, request }) => {
          const email = callerEmail(request);
          const { data, error } = await supabase.rpc("is_authorized");
          if (error) throw error;
          return { email, authorized: Boolean(data), displayName: isLinky(email) ? "Linky" : (email.split("@")[0] ?? "") };
        },
      }),
    ),
  },
});
