// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AddKnowledgeInput {
  title: string;
  kind: "txt" | "pdf";
  fileBase64: string;
}
export interface AddKnowledgeOutput {
  id: string;
  title: string;
  source: string;
  charCount: number;
  createdAt: string;
}
export function addKnowledge(input: AddKnowledgeInput): Promise<AddKnowledgeOutput> {
  return api.post<AddKnowledgeOutput>(`/api/public/knowledge`, input);
}

export interface AgentStepInput {
  task: string;
  screen: {
    app: string;
    width: number;
    height: number;
    keyboardVisible: boolean;
    focusedNode: number | null;
    /**
     * @maxItems 200
     */
    nodes: {
      id: number;
      role: string;
      text: string;
      desc: string;
      /**
       * @minItems 4
       * @maxItems 4
       */
      bounds: number[];
      clickable: boolean;
      editable: boolean;
      focused: boolean;
      scrollable: boolean;
      checked: boolean;
      enabled: boolean;
    }[];
    screenshot: string | null;
  };
  /**
   * @maxItems 20
   */
  history: {
    action: string;
    result: string;
  }[];
  /**
   * @maxItems 10
   */
  corrections: string[];
  context: string;
  gateway?: {
    baseUrl: string;
    apiKey: string;
    model: string;
  };
}
export interface AgentStepOutput {
  observation: string;
  action: {
    type:
      | "tap"
      | "long_press"
      | "swipe"
      | "focus_field"
      | "type_text"
      | "clear_text"
      | "select_all"
      | "copy_selection"
      | "copy_text"
      | "paste"
      | "submit"
      | "global"
      | "open_app"
      | "wait"
      | "wait_for_change"
      | "generate_image"
      | "remember_user"
      | "ask_user"
      | "done"
      | "__unknown__";
    node: number | null;
    x: number | null;
    y: number | null;
    x2: number | null;
    y2: number | null;
    text: string | null;
    target: string | null;
    durationMs: number | null;
  };
  expected: string;
  say: string | null;
}
export function agentStep(input: AgentStepInput): Promise<AgentStepOutput> {
  return api.post<AgentStepOutput>(`/api/public/agent-step`, input).then((data) => _knownEnums(data, {"props":{"action":{"props":{"type":{"enum":["tap","long_press","swipe","focus_field","type_text","clear_text","select_all","copy_selection","copy_text","paste","submit","global","open_app","wait","wait_for_change","generate_image","remember_user","ask_user","done"]}}}}}) as AgentStepOutput);
}

export interface ConverseInput {
  message: string;
  task: string;
  working: boolean;
  /**
   * @maxItems 8
   */
  recent: {
    action: string;
    result: string;
  }[];
  /**
   * @maxItems 16
   */
  dialogue?: {
    who: "persona" | "orion";
    text: string;
  }[];
  gateway?: {
    baseUrl: string;
    apiKey: string;
    model: string;
  };
}
export interface ConverseOutput {
  reply: string;
  correction: string | null;
  stop: boolean;
  task?: string | null;
}
export function converse(input: ConverseInput): Promise<ConverseOutput> {
  return api.post<ConverseOutput>(`/api/public/converse`, input);
}

export interface DeleteKnowledgeInput {
  id: string;
}
export interface DeleteKnowledgeOutput {
  ok: boolean;
}
export function deleteKnowledge(input: DeleteKnowledgeInput): Promise<DeleteKnowledgeOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteKnowledgeOutput>(`/api/public/knowledge/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ForgetUserMemoryInput {
  id: string;
}
export interface ForgetUserMemoryOutput {
  ok: boolean;
}
export function forgetUserMemory(input: ForgetUserMemoryInput): Promise<ForgetUserMemoryOutput> {
  const { id, ...rest } = input;
  return api.delete<ForgetUserMemoryOutput>(`/api/public/people/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GenerateImageInput {
  prompt: string;
}
export interface GenerateImageOutput {
  image: string;
}
export function generateImage(input: GenerateImageInput): Promise<GenerateImageOutput> {
  return api.post<GenerateImageOutput>(`/api/public/image`, input);
}

export interface GetMeOutput {
  email: string;
  authorized: boolean;
  displayName: string;
}
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface ListKnowledgeOutput {
  docs: {
    id: string;
    title: string;
    source: string;
    charCount: number;
    createdAt: string;
  }[];
}
export function listKnowledge(): Promise<ListKnowledgeOutput> {
  return api.get<ListKnowledgeOutput>(`/api/public/knowledge`);
}

export interface ListMemoryOutput {
  memories: {
    id: string;
    task: string;
    outcome: "done" | "stopped" | "error" | "limit" | "__unknown__";
    summary: string;
    steps: number;
    createdAt: string;
  }[];
}
export function listMemory(): Promise<ListMemoryOutput> {
  return api.get<ListMemoryOutput>(`/api/public/memory`).then((data) => _knownEnums(data, {"props":{"memories":{"items":{"props":{"outcome":{"enum":["done","stopped","error","limit"]}}}}}}) as ListMemoryOutput);
}

export interface ListUserMemoriesOutput {
  people: {
    person: string;
    notes: {
      id: string;
      note: string;
      createdAt: string;
    }[];
  }[];
}
export function listUserMemories(): Promise<ListUserMemoriesOutput> {
  return api.get<ListUserMemoriesOutput>(`/api/public/people`);
}

export interface PrepareTaskInput {
  task: string;
}
export interface PrepareTaskOutput {
  context: string;
}
export function prepareTask(input: PrepareTaskInput): Promise<PrepareTaskOutput> {
  return api.post<PrepareTaskOutput>(`/api/public/task-context`, input);
}

export interface RememberTaskInput {
  task: string;
  outcome: "done" | "stopped" | "error" | "limit";
  summary: string;
  steps: number;
}
export interface RememberTaskOutput {
  id: string;
  task: string;
  outcome: "done" | "stopped" | "error" | "limit" | "__unknown__";
  summary: string;
  steps: number;
  createdAt: string;
}
export function rememberTask(input: RememberTaskInput): Promise<RememberTaskOutput> {
  return api.post<RememberTaskOutput>(`/api/public/memory`, input).then((data) => _knownEnums(data, {"props":{"outcome":{"enum":["done","stopped","error","limit"]}}}) as RememberTaskOutput);
}

export interface RememberUserInput {
  person: string;
  note: string;
}
export interface RememberUserOutput {
  id: string;
}
export function rememberUser(input: RememberUserInput): Promise<RememberUserOutput> {
  return api.post<RememberUserOutput>(`/api/public/people`, input);
}
