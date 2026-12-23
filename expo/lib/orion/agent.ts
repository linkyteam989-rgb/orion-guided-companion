// Orión's working loop: look at the screen, decide one action, do it, look again.
// Voice runs beside it: what the person says is answered on its own and never pauses the loop.
import { useSyncExternalStore } from "react";
import { PermissionsAndroid, Platform } from "react-native";

import { agentStep, ApiError, converse, prepareTask } from "@/lib/api.gen";
import { OrionControl, type ScreenState } from "@/modules/orion-control";

import { describe, isWait, refusal, waitMs } from "./guard";
import { activeGateway, loadSettings, type GatewayChoice } from "./settings";

export type LogKind = "step" | "wait" | "say" | "heard" | "note" | "error" | "done";

export interface LogEntry {
  id: number;
  kind: LogKind;
  text: string;
  detail?: string;
  at: number;
}

export type AgentStatus = "idle" | "working" | "waiting" | "asking";

export interface AgentState {
  status: AgentStatus;
  task: string;
  step: number;
  listening: boolean;
  log: LogEntry[];
}

interface StepRecord {
  action: string;
  result: string;
}

let state: AgentState = { status: "idle", task: "", step: 0, listening: false, log: [] };
const listeners = new Set<() => void>();
let nextId = 1;
let stopRequested = false;
let corrections: string[] = [];
let history: StepRecord[] = [];
let gateway: GatewayChoice | undefined;

function set(patch: Partial<AgentState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function log(kind: LogKind, text: string, detail?: string) {
  const entry: LogEntry = detail === undefined ? { id: nextId++, kind, text, at: Date.now() } : { id: nextId++, kind, text, detail, at: Date.now() };
  set({ log: [entry, ...state.log].slice(0, 200) });
}

export function useAgent(): AgentState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export function clearLog() {
  if (state.status === "idle") set({ log: [] });
}

function say(text: string) {
  log("say", text);
  OrionControl?.speak(text);
}

function explain(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 402) return "Se agotó el crédito del modelo. Configura un servicio de IA personalizado en Ajustes para continuar.";
    if (error.status === 429) return "El modelo alcanzó su límite por ahora. Espera un momento o usa un servicio personalizado.";
    if (error.status === 403) return "Esta cuenta no tiene acceso a Orión.";
    if (error.status === 401) return "La sesión caducó. Vuelve a iniciar sesión.";
    const data: unknown = error.body;
    if (data && typeof data === "object" && "error" in data && typeof data.error === "string") return data.error;
    return "Orión no pudo pensar el siguiente paso.";
  }
  return "No se pudo conectar con el servidor de Orión.";
}

/** Blanks Orión's own control panel so she never taps her own Stop button. */
function forModel(screen: ScreenState, ownPanel: boolean): ScreenState {
  if (!ownPanel) return screen;
  return { ...screen, app: "Orión Infinity (tu propio panel de control; abre la app que necesites con open_app)", nodes: [], screenshot: null, focusedNode: null };
}

async function askMicrophone(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  try {
    const microphone = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (Number(Platform.Version) >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return microphone === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

async function onHeard(text: string) {
  log("heard", text);
  try {
    const working = state.status !== "idle";
    const answer = await converse({
      message: text,
      task: state.task,
      working,
      recent: history.slice(-6),
      ...(gateway ? { gateway } : {}),
    });
    if (answer.correction && working) corrections = [...corrections, answer.correction].slice(-10);
    if (answer.reply) say(answer.reply);
    if (answer.stop) stopTask();
  } catch (error) {
    log("error", explain(error));
  }
}

OrionControl?.addListener("onSpeech", (event) => {
  void onHeard(event.text);
});
OrionControl?.addListener("onStopRequested", () => stopTask());
OrionControl?.addListener("onSessionError", (event) => log("error", event.message));

export function stopTask() {
  if (state.status === "idle") return;
  stopRequested = true;
  log("note", "Deteniendo…");
}

/** Sends a typed correction while a task runs; the next step takes it into account. */
export function correct(text: string) {
  corrections = [...corrections, text].slice(-10);
  log("heard", text);
}

export async function startTask(task: string): Promise<void> {
  const control = OrionControl;
  if (!control || state.status !== "idle") return;
  if (!control.isServiceEnabled()) {
    log("error", "Activa primero el control de pantalla de Orión.");
    return;
  }
  stopRequested = false;
  corrections = [];
  history = [];
  set({ status: "working", task, step: 0 });
  log("note", task);

  const settings = await loadSettings();
  gateway = await activeGateway();
  if (settings.useCustom && !gateway) log("note", "El servicio personalizado está incompleto; uso el modelo principal.");

  const voice = settings.voice && (await askMicrophone());
  if (voice) {
    control.startSession(true);
    set({ listening: true });
  } else if (settings.voice) {
    log("note", "Sin permiso de micrófono: trabajo sin voz.");
  }

  let ownPackage = "";
  try {
    ownPackage = (await control.getScreen(false)).app;
  } catch {
    ownPackage = "";
  }

  try {
    const { context } = await prepareTask({ task });
    for (let step = 1; step <= settings.maxSteps && !stopRequested; step++) {
      set({ status: "working", step });
      await control.settle(400, 2500);
      const screen = await control.getScreen(true);
      const decision = await agentStep({
        task,
        screen: forModel(screen, screen.app === ownPackage),
        history: history.slice(-12),
        corrections,
        context,
        ...(gateway ? { gateway } : {}),
      });
      if (stopRequested) break;
      if (decision.say) say(decision.say);

      const { action } = decision;
      const label = describe(action);
      if (action.type === "done") {
        log("done", "Tarea terminada", decision.observation);
        break;
      }
      if (action.type === "ask_user") {
        if (!decision.say) say(decision.observation);
        set({ status: "asking" });
        const before = corrections.length;
        while (!stopRequested && corrections.length === before) await control.sleep(500);
        history.push({ action: "Pregunté a la persona", result: stopRequested ? "Sin respuesta" : `Respondió: ${corrections[corrections.length - 1] ?? ""}` });
        continue;
      }
      const refused = refusal(action, screen);
      if (refused) {
        log("error", label, refused);
        history.push({ action: label, result: `No ejecutada. ${refused}` });
        continue;
      }
      if (isWait(action)) {
        // Waiting only observes: nothing is touched until the screen changes or the time runs out.
        set({ status: "waiting" });
        log("wait", label, decision.observation);
        const duration = waitMs(action);
        if (action.type === "wait") {
          await control.sleep(duration);
          history.push({ action: label, result: "Tiempo cumplido" });
        } else {
          const changed = await control.waitForChange(duration, action.text);
          history.push({ action: label, result: changed ? "La pantalla cambió" : "Sin cambios al agotar el tiempo" });
        }
        continue;
      }
      const result = await control.perform({ ...action });
      log(result.ok ? "step" : "error", label, result.ok ? decision.observation : result.message);
      history.push({ action: label, result: result.ok ? `${result.message}. Esperaba: ${decision.expected}` : `Falló. ${result.message}` });
      if (step === settings.maxSteps) log("note", `Llegué al límite de ${settings.maxSteps} pasos y me detuve.`);
    }
  } catch (error) {
    const message = explain(error);
    log("error", message);
    control.speak(message);
  } finally {
    if (stopRequested) log("note", "Tarea detenida.");
    // Lets the last spoken line finish before the session closes.
    if (voice) {
      await control.sleep(4000);
      control.stopSession();
    }
    set({ status: "idle", listening: false, step: 0 });
  }
}
