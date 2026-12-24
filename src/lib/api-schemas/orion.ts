import { z } from "zod/v4";

// The custom AI service the phone may send instead of the built-in one. The key travels per request and is never stored.
export const CustomGateway = z.object({
  baseUrl: z.string().trim().min(8).max(300),
  apiKey: z.string().trim().min(1).max(500),
  model: z.string().trim().min(1).max(120),
});

export const ScreenNode = z.object({
  id: z.number().int(),
  role: z.string().max(80),
  text: z.string().max(300),
  desc: z.string().max(300),
  bounds: z.array(z.number()).length(4),
  clickable: z.boolean(),
  editable: z.boolean(),
  focused: z.boolean(),
  scrollable: z.boolean(),
  checked: z.boolean(),
  enabled: z.boolean(),
});

export const ScreenState = z.object({
  app: z.string().max(200),
  width: z.number(),
  height: z.number(),
  keyboardVisible: z.boolean(),
  focusedNode: z.number().int().nullable(),
  nodes: z.array(ScreenNode).max(200),
  // JPEG as base64, without the data: prefix.
  screenshot: z.string().max(900_000).nullable(),
});

export const ACTION_TYPES = [
  "tap",
  "long_press",
  "swipe",
  "focus_field",
  "type_text",
  "clear_text",
  "select_all",
  "copy_selection",
  "copy_text",
  "paste",
  "submit",
  "global",
  "open_app",
  "wait",
  "wait_for_change",
  "generate_image",
  "remember_user",
  "ask_user",
  "done",
] as const;

export const AgentAction = z.object({
  type: z.enum(ACTION_TYPES),
  node: z.number().int().nullable(),
  x: z.number().nullable(),
  y: z.number().nullable(),
  x2: z.number().nullable(),
  y2: z.number().nullable(),
  text: z.string().max(4000).nullable(),
  target: z.string().max(200).nullable(),
  durationMs: z.number().int().nullable(),
});

export const StepRecord = z.object({
  action: z.string().max(400),
  result: z.string().max(400),
});

export const AgentStepInput = z.object({
  task: z.string().trim().min(1).max(4000),
  screen: ScreenState,
  history: z.array(StepRecord).max(20),
  corrections: z.array(z.string().max(1000)).max(10),
  context: z.string().max(20_000),
  gateway: CustomGateway.optional(),
});

export const AgentStepOutput = z.object({
  observation: z.string(),
  action: AgentAction,
  expected: z.string(),
  say: z.string().nullable(),
});

export const DialogueLine = z.object({
  who: z.enum(["persona", "orion"]),
  text: z.string().max(2000),
});

export const ConverseInput = z.object({
  message: z.string().trim().min(1).max(2000),
  task: z.string().max(4000),
  working: z.boolean(),
  recent: z.array(StepRecord).max(8),
  // What was said just before, oldest first, so a new message is read as part of the same conversation.
  dialogue: z.array(DialogueLine).max(16).optional(),
  gateway: CustomGateway.optional(),
});

export const ConverseOutput = z.object({
  reply: z.string(),
  correction: z.string().nullable(),
  stop: z.boolean(),
  // Set when no task is running and the message asks Orión to do something on the phone: the full instruction to carry out.
  task: z.string().nullable().optional(),
});

// What Orión keeps about one Builda user she interacted with.
export const RememberUserInput = z.object({
  person: z.string().trim().min(1).max(80),
  note: z.string().trim().min(1).max(2000),
});

export const GenerateImageInput = z.object({
  prompt: z.string().trim().min(1).max(2000),
});

export const MEMORY_OUTCOMES = ["done", "stopped", "error", "limit"] as const;

export const RememberTaskInput = z.object({
  task: z.string().trim().min(1).max(4000),
  outcome: z.enum(MEMORY_OUTCOMES),
  summary: z.string().max(3000),
  steps: z.number().int().min(0).max(1000),
});
