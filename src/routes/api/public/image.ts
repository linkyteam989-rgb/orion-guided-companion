import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { GenerateImageInput } from "@/lib/api-schemas/orion";
import { createImage, requireAuthorized } from "@/lib/orion-brain.server";

// The image Orión makes when someone asks for one in a Builda chat. The phone saves it to its gallery.
export const Route = createFileRoute("/api/public/image")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "generateImage",
        input: GenerateImageInput,
        // JPEG as base64, without the data: prefix.
        output: z.object({ image: z.string() }),
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          return { image: await createImage(input.prompt) };
        },
      }),
    ),
  },
});
