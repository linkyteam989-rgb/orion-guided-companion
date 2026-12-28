// Orión's working loop: look at the screen, decide one action, do it, look again.
// Voice runs beside it: what the person says is answered on its own and never pauses the loop.
// Everything the person says belongs to one conversation: while a task runs it changes that task, and between tasks
// Orión decides whether it is talk or a new instruction. What she learns about a Builda user is saved to her memory
// of that person; an image someone asks for is generated beside the loop and lands in the phone gallery.
import { useSyncExternalStore } from "react";
import { PermissionsAndroid, Platform } from "react-native";

import { agentStep, ApiError, converse, generateImage, prepareTask, rememberUser } from "@/lib/api.gen";
import { OrionControl, type ScreenState } from "@/modules/orion-control";

import { type AgentAction, describe, isWait, landed, refusal, sketch, waitMs } from "./guard";
import { shotScale, toReal, toShot } from "./scale";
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
let imageBusy = false;
let imageEvents = 0;
let run = 0;
let dialogue: { who: "persona" | "orion"; text: string }[] = [];

function remember(who: "persona" | "orion", text: string) {
  dialogue = [...dialogue, { who, text: text.slice(0, 2000) }].slice(-12);
}

function record(action: string, result: string) {
  history = [...history, { action: action.slice(0, 400), result: result.slice(0, 400) }].slice(-40);
}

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
  remember("orion", text);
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

/** Generates the image beside the loop, so Orión keeps opening the chat's album meanwhile, and saves it to the gallery. */
async function makeImage(control: NonNullable<typeof OrionControl>, prompt: string) {
  const mine = run;
  try {
    const { image } = await generateImage({ prompt: prompt.slice(0, 2000) });
    await control.saveImage(image);
    // An image that arrives after its task ended is not announced to the next task, which never asked for it.
    if (mine !== run) return;
    record("Imagen generada", "Imagen lista en la galería: es la más reciente. Entra en Álbum desde el + del chat, elígela y envíala.");
    log("note", "Imagen lista en la galería");
  } catch (error) {
    const why = error instanceof ApiError ? explain(error) : "No se pudo guardar la imagen en la galería.";
    if (mine !== run) return;
    record("Imagen generada", `Falló, no hay imagen que enviar. ${why}`);
    log("error", why);
  } finally {
    imageBusy = false;
    imageEvents++;
  }
}

/** Blanks Orión's own control panel so she never taps her own Stop button. */
function forModel(full: ScreenState, ownPanel: boolean, scale: number): Omit<ScreenState, "own"> {
  const { own: _own, ...screen } = full;
  if (!ownPanel) return toShot(screen, scale);
  return { ...toShot(screen, scale), app: "Orión Infinity (tu propio panel de control; abre la app que necesites con open_app)", nodes: [], screenshot: null, focusedNode: null };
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

/** What the person says or types while a task runs: it joins that task at once, and Orión answers beside it. */
async function hear(text: string) {
  log("heard", text);
  const before = dialogue;
  remember("persona", text);
  // Added before the reply is thought out, so the very next step already follows it.
  corrections = [...corrections, text.slice(0, 1000)].slice(-10);
  try {
    const answer = await converse({
      message: text.slice(0, 2000),
      task: state.task,
      working: true,
      recent: history.slice(-6),
      dialogue: before,
      ...(gateway ? { gateway } : {}),
    });
    if (answer.reply && state.status !== "idle") say(answer.reply);
    if (answer.stop) stopTask();
  } catch (error) {
    log("error", explain(error));
  }
}

OrionControl?.addListener("onSpeech", (event) => {
  if (state.status !== "idle") void hear(event.text);
});
OrionControl?.addListener("onStopRequested", () => stopTask());
OrionControl?.addListener("onSessionError", (event) => log("error", event.message));

export function stopTask() {
  if (state.status === "idle" || stopRequested) return;
  stopRequested = true;
  log("note", "Deteniendo…");
}

/**
 * Every typed message enters here. While a task runs it changes that task. Otherwise it continues the conversation:
 * Orión answers, and starts working only when the message asks her to do something.
 */
export async function send(message: string): Promise<void> {
  const text = message.trim();
  if (!text) return;
  if (state.status !== "idle") {
    await hear(text);
    return;
  }
  stopRequested = false;
  corrections = [];
  set({ status: "working", task: text, step: 0 });
  log("heard", text);
  const before = dialogue;
  remember("persona", text);
  let task: string | null = null;
  let reply = "";
  try {
    gateway = await activeGateway();
    const answer = await converse({
      message: text.slice(0, 2000),
      task: "",
      working: false,
      recent: history.slice(-6),
      dialogue: before,
      ...(gateway ? { gateway } : {}),
    });
    task = answer.task?.trim() || null;
    reply = answer.reply;
  } catch (error) {
    log("error", explain(error));
    set({ status: "idle", step: 0 });
    return;
  }
  const control = OrionControl;
  if (!task || stopRequested) {
    if (reply) say(reply);
    set({ status: "idle", step: 0 });
    return;
  }
  if (!control || !control.isServiceEnabled()) {
    log("error", "Activa primero el control de pantalla de Orión para que pueda hacerlo.");
    set({ status: "idle", step: 0 });
    return;
  }
  await runTask(control, task.slice(0, 4000), reply);
}

const ENDED = "Fin de una instrucción anterior";

type Outcome = "done" | "stopped" | "error" | "limit";

/** Waits by observing only. Ends early when the person says something or asks to stop. */
async function quietWait(control: NonNullable<typeof OrionControl>, total: number, text: string | null, untilChange: boolean): Promise<string> {
  const said = corrections.length;
  const images = imageEvents;
  let left = total;
  while (left > 0) {
    if (imageEvents !== images) return "Interrumpí la espera: hay novedades de la imagen";
    if (stopRequested || corrections.length !== said) return "Interrumpí la espera porque la persona habló";
    const part = Math.min(left, 1000);
    if (untilChange) {
      if (await control.waitForChange(part, text)) return "La pantalla cambió";
    } else {
      await control.sleep(part);
    }
    left -= part;
  }
  return untilChange ? "Sin cambios al agotar el tiempo" : "Tiempo cumplido";
}

async function runTask(control: NonNullable<typeof OrionControl>, task: string, opening: string): Promise<void> {
  set({ status: "working", task, step: 0 });
  run++;
  // A new task starts clean: of earlier tasks only what was asked and how it ended is kept, never their steps,
  // so an old image or an old plan is not carried into this one.
  history = history.filter((entry) => entry.action.startsWith(ENDED)).slice(-6);
  record(`Nueva instrucción de la persona: ${task}`, "Empiezo a trabajar en ella");

  const settings = await loadSettings();
  if (settings.useCustom && !gateway) log("note", "El servicio personalizado está incompleto; uso el modelo principal.");

  // The voice session opens once here and closes once when the task ends.
  const voice = settings.voice && (await askMicrophone());
  if (voice) {
    control.startSession(true);
    set({ listening: true });
  } else if (settings.voice) {
    log("note", "Sin permiso de micrófono: trabajo sin voz.");
  }
  if (opening) say(opening);
  control.setWorking?.(true);

  let ownPackage = "";
  try {
    ownPackage = (await control.getScreen(false)).app;
  } catch {
    ownPackage = "";
  }

  let outcome: Outcome = "limit";
  let closing = "";
  try {
    const { context } = await prepareTask({ task });
    let pending: { label: string; still: boolean; action: AgentAction; before: string } | null = null;
    for (let step = 1; step <= settings.maxSteps && !stopRequested; step++) {
      set({ status: "working", step });
      // Just long enough for the screen to stop moving and the drawn finger to fade; real waits are the model's own.
      await control.settle(100, 400);
      let screen = await control.getScreen(true);
      // The log only keeps what the screen confirms: the new capture is compared with the one the action was decided on.
      if (pending) {
        let seen = landed(screen.moved, sketch(screen) === pending.before);
        const last = history[history.length - 1];
        let retried = false;
        if (seen === false) {
          // Some screens answer late: one more look before calling the action lost.
          await control.waitForChange(700, null);
          await control.settle(100, 400);
          screen = await control.getScreen(true);
          const later = landed(screen.moved, sketch(screen) === pending.before);
          if (later !== false) seen = later;
        }
        if (seen === false && pending.action.type === "tap") {
          // The screen is exactly as it was, so the same touch is given once more, firmer and by another route.
          const second = await control.perform({ ...pending.action, firm: true });
          if (second.ok) {
            await control.settle(100, 600);
            screen = await control.getScreen(true);
            if (landed(screen.moved, sketch(screen) === pending.before) === true) {
              seen = true;
              retried = true;
            }
          }
        }
        if (retried) {
          log("step", `Reintento: ${pending.label}`, "El primer toque no tuvo efecto; lo repetí y la pantalla reaccionó.");
          if (last) history = [...history.slice(0, -1), { action: last.action, result: "El primer toque no hizo nada; se repitió de otra forma y la pantalla sí cambió. Comprueba en la captura si es lo que esperabas." }];
        } else if (seen === false) {
          log("error", `Sin efecto: ${pending.label}`, "Comprobado en la captura: la pantalla quedó igual que antes de la acción.");
          if (last) history = [...history.slice(0, -1), { action: last.action, result: "COMPROBADO EN LA CAPTURA: la pantalla quedó idéntica, esta acción NO tuvo ningún efecto. No la des por hecha ni la repitas igual: usa otro elemento, otro punto u otro camino." }];
        } else if (seen === true && pending.still && last) {
          history = [...history.slice(0, -1), { action: last.action, result: "La pantalla sí cambió después de la acción. Comprueba en la captura si es lo que esperabas." }];
        }
        pending = null;
      }
      const said = corrections.length;
      const scale = shotScale(screen);
      const decision = await agentStep({
        task,
        screen: forModel(screen, screen.own ?? (ownPackage !== "" && screen.app === ownPackage), scale),
        history: history.slice(-12),
        corrections,
        context,
        ...(gateway ? { gateway } : {}),
      });
      if (stopRequested) break;
      if (corrections.length !== said) {
        // The person spoke while this step was being decided: it is thrown away and decided again with their words.
        log("note", "Aplico lo que acabas de decirme.");
        step--;
        continue;
      }
      if (decision.say) say(decision.say);

      // The model answers in screenshot pixels; from here on the action is in real screen pixels.
      const action = toReal(decision.action, scale);
      const label = describe(action);
      if (action.type === "done") {
        outcome = "done";
        closing = decision.say ?? decision.observation;
        log("done", "Tarea terminada", decision.observation);
        break;
      }
      if (action.type === "ask_user") {
        if (!decision.say) say(decision.observation);
        set({ status: "asking" });
        while (!stopRequested && corrections.length === said) await control.sleep(500);
        record("Pregunté a la persona", stopRequested ? "Sin respuesta" : `Respondió: ${corrections[corrections.length - 1] ?? ""}`);
        continue;
      }
      // Opening a listed field and writing in it are one step: the field is opened, the screen is read again, and
      // the usual checks then run on that fresh screen, so nothing is typed unless the field really took focus.
      let typing = action;
      let facts = screen;
      if ((action.type === "type_text" || action.type === "paste") && action.node !== null && screen.focusedNode !== action.node && !refusal({ ...action, type: "focus_field" }, screen)) {
        const opened = await control.perform({ ...action, type: "focus_field", text: null });
        if (opened.ok) {
          await control.settle(100, 600);
          facts = await control.getScreen(false);
          typing = { ...action, node: null, x: null, y: null };
        }
      }
      const refused = refusal(typing, facts);
      if (refused) {
        log("error", label, refused);
        record(label, `No ejecutada. ${refused}`);
        continue;
      }
      if (action.type === "remember_user") {
        try {
          await rememberUser({ person: (action.target ?? "").trim().slice(0, 80), note: (action.text ?? "").trim().slice(0, 2000) });
          log("note", label);
          record(label, "Guardado en tu memoria de ese usuario");
        } catch {
          log("error", label, "No se pudo guardar el recuerdo.");
          record(label, "No se pudo guardar el recuerdo");
        }
        continue;
      }
      if (action.type === "generate_image") {
        if (imageBusy) {
          record(label, "Ya hay una imagen generándose; espera a que esté lista");
          continue;
        }
        imageBusy = true;
        log("note", "Generando imagen…", action.text ?? "");
        record(label, "La imagen se está generando en segundo plano. Mientras tanto abre el + del chat; no elijas nada en Álbum hasta ver «Imagen lista en la galería» en tus pasos.");
        void makeImage(control, action.text ?? "");
        continue;
      }
      if (isWait(action)) {
        // Waiting only observes: nothing is touched until the screen changes, the time runs out or the person speaks.
        set({ status: "waiting" });
        log("wait", label, decision.observation);
        record(label, await quietWait(control, waitMs(action), action.text, action.type !== "wait"));
        continue;
      }
      const result = await control.perform({ ...typing });
      const still = result.ok && result.changed === false;
      if (result.ok && action.type !== "copy_text" && action.type !== "copy_selection") pending = { label, still, action: typing, before: sketch(screen) };
      log(result.ok ? "step" : "error", label, still ? "La pantalla no reaccionó a esta acción." : result.ok ? decision.observation : result.message);
      record(
        label,
        !result.ok
          ? `Falló. ${result.message}`
          : still
            ? `${result.message}, pero la pantalla NO cambió: seguramente no surtió efecto. Compruébalo en la captura y, si todo sigue igual, no la repitas: usa otro elemento, otro punto u otro camino. Esperabas: ${decision.expected}`
            : `${result.message}. Esperaba: ${decision.expected}`,
      );
    }
    if (stopRequested) outcome = "stopped";
    else if (outcome === "limit") log("note", `Llegué al límite de ${settings.maxSteps} pasos y me detuve.`);
  } catch (error) {
    outcome = "error";
    closing = explain(error);
    log("error", closing);
    control.speak(closing);
  } finally {
    if (stopRequested) log("note", "Tarea detenida.");
    control.setWorking?.(false);
    record(`${ENDED}: ${task}`, outcome === "done" ? "Completada" : outcome === "stopped" ? "Detenida por la persona" : outcome === "error" ? "Interrumpida por un error" : "Límite de pasos");
    // Lets the last spoken line finish before the session closes.
    if (voice) {
      await control.sleep(4000);
      control.stopSession();
    }
    set({ status: "idle", listening: false, step: 0 });
  }
}
