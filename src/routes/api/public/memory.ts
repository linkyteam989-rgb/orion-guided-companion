import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { MEMORY_OUTCOMES, RememberTaskInput } from "@/lib/api-schemas/orion";
import { requireAuthorized } from "@/lib/orion-brain.server";

const Memory = z.object({
  id: z.uuid(),
  task: z.string(),
  outcome: z.enum(MEMORY_OUTCOMES),
  summary: z.string(),
  steps: z.number(),
  createdAt: z.iso.datetime({ offset: true }),
});

type MemoryRow = { id: string; task: string; outcome: string; summary: string; steps: number; created_at: string };
const toMemory = (row: MemoryRow) => ({
  id: row.id,
  task: row.task,
  outcome: MEMORY_OUTCOMES.find((value) => value === row.outcome) ?? "done",
  summary: row.summary,
  steps: row.steps,
  createdAt: new Date(row.created_at).toISOString(),
});

const COLUMNS = "id, task, outcome, summary, steps, created_at";

// Orión's memory: one entry per task she has carried out, kept so she can recall it later.
export const Route = createFileRoute("/api/public/memory")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMemory",
        output: z.object({ memories: z.array(Memory) }),
        handler: async ({ supabase }) => {
          await requireAuthorized(supabase);
          const { data, error } = await supabase
            .from("task_memories")
            .select(COLUMNS)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(100);
          if (error) throw error;
          return { memories: data.map(toMemory) };
        },
      }),
      apiPost({
        name: "rememberTask",
        input: RememberTaskInput,
        output: Memory,
        handler: async ({ input, supabase }) => {
          await requireAuthorized(supabase);
          const { data, error } = await supabase.from("task_memories").insert(input).select(COLUMNS).single();
          if (error) throw error;
          return toMemory(data);
        },
      }),
    ),
  },
});
