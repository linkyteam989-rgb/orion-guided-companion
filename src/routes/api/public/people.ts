import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { RememberUserInput } from "@/lib/api-schemas/orion";
import { personKey, requireAuthorized } from "@/lib/orion-brain.server";

const Note = z.object({ id: z.uuid(), note: z.string(), createdAt: z.iso.datetime({ offset: true }) });
const Person = z.object({ person: z.string(), notes: z.array(Note) });

// Orión's memory of the Builda users she interacts with: one group of notes per person.
export const Route = createFileRoute("/api/public/people")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listUserMemories",
        output: z.object({ people: z.array(Person) }),
        handler: async ({ supabase }) => {
          await requireAuthorized(supabase);
          const { data, error } = await supabase
            .from("user_memories")
            .select("id, person, note, created_at")
            .order("created_at", { ascending: false })
            .order("id")
            .limit(1000);
          if (error) throw error;
          const people = new Map<string, z.infer<typeof Person>>();
          for (const row of data) {
            const key = personKey(row.person);
            const entry = people.get(key) ?? { person: row.person, notes: [] };
            entry.notes.push({ id: row.id, note: row.note, createdAt: new Date(row.created_at).toISOString() });
            people.set(key, entry);
          }
          return { people: [...people.values()] };
        },
      }),
      apiPost({
        name: "rememberUser",
        input: RememberUserInput,
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          const { data, error } = await supabase.from("user_memories").insert(input).select("id").single();
          if (error) throw error;
          return { id: data.id };
        },
      }),
    ),
  },
});
