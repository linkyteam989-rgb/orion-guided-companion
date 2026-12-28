// The rules an action must pass before Orión touches the screen. Pure: no native code, so it can be tested.
import type { AgentStepOutput } from "@/lib/api.gen";

export type AgentAction = AgentStepOutput["action"];

export interface ScreenFacts {
  width: number;
  height: number;
  focusedNode: number | null;
  nodes: { id: number; editable: boolean; enabled: boolean }[];
}

const NEEDS_OPEN_FIELD = ["type_text", "clear_text", "select_all", "copy_selection", "paste", "submit"];
const WAITS = ["wait", "wait_for_change"];

/** True for actions that only observe: they must never touch the screen. */
export function isWait(action: AgentAction): boolean {
  return WAITS.includes(action.type);
}

/** How long a wait lasts, kept between half a second and one minute. */
export function waitMs(action: AgentAction): number {
  const fallback = action.type === "wait" ? 2000 : 15000;
  const max = action.type === "wait" ? 30000 : 60000;
  return Math.min(Math.max(action.durationMs ?? fallback, 500), max);
}

function inside(x: number | null, y: number | null, screen: ScreenFacts): boolean {
  return x !== null && y !== null && x >= 0 && y >= 0 && x <= screen.width && y <= screen.height;
}

/** Why the action must not run on this screen, or null when it may. */
export function refusal(action: AgentAction, screen: ScreenFacts): string | null {
  const node = action.node === null ? undefined : screen.nodes.find((item) => item.id === action.node);
  if (action.node !== null && !node) return "Ese elemento no está en la pantalla actual.";
  if (node && !node.enabled && !isWait(action)) return "Ese elemento está desactivado.";

  if (NEEDS_OPEN_FIELD.includes(action.type) && screen.focusedNode === null) {
    return "No hay ningún campo de texto abierto y enfocado. Abre primero el campo con focus_field y comprueba que quedó enfocado.";
  }
  if (action.type === "type_text") {
    if (!action.text) return "Falta el texto que escribir.";
    if (node && node.id !== screen.focusedNode) return "Ese campo no está enfocado. Ábrelo primero con focus_field.";
  }
  if (action.type === "copy_text" && !action.text) return "Falta el texto que copiar.";
  if (action.type === "tap" || action.type === "long_press" || action.type === "focus_field") {
    if (!node && !inside(action.x, action.y, screen)) return "Falta indicar un elemento o un punto dentro de la pantalla.";
  }
  if (action.type === "swipe") {
    if (!inside(action.x, action.y, screen) || !inside(action.x2, action.y2, screen)) {
      return "El deslizamiento necesita un punto de inicio y uno de fin dentro de la pantalla.";
    }
  }
  if (action.type === "generate_image" && !action.text?.trim()) return "Falta la descripción de la imagen.";
  if (action.type === "remember_user" && (!action.target?.trim() || !action.text?.trim())) {
    return "Falta el nombre del usuario de Builda o lo que hay que recordar de él.";
  }
  if ((action.type === "global" || action.type === "open_app") && !action.target) return "Falta indicar el destino.";
  return null;
}

/** The action in plain Spanish, for the log and for Orión's own memory of what she did. */
export function describe(action: AgentAction): string {
  const where = action.node !== null ? `elemento ${action.node}` : `(${Math.round(action.x ?? 0)}, ${Math.round(action.y ?? 0)})`;
  switch (action.type) {
    case "tap":
      return `Tocar ${where}`;
    case "long_press":
      return `Mantener pulsado ${where}`;
    case "swipe":
      return `Deslizar de (${Math.round(action.x ?? 0)}, ${Math.round(action.y ?? 0)}) a (${Math.round(action.x2 ?? 0)}, ${Math.round(action.y2 ?? 0)})`;
    case "focus_field":
      return `Abrir el campo de texto ${where}`;
    case "type_text":
      return `Escribir «${action.text ?? ""}»`;
    case "clear_text":
      return "Borrar el texto del campo";
    case "select_all":
      return "Seleccionar todo el texto";
    case "copy_selection":
      return "Copiar la selección";
    case "copy_text":
      return "Copiar texto al portapapeles";
    case "paste":
      return "Pegar del portapapeles";
    case "submit":
      return "Pulsar Intro";
    case "global":
      return `Sistema: ${action.target ?? ""}`;
    case "open_app":
      return `Abrir ${action.target ?? "una app"}`;
    case "wait":
      return `Esperar ${Math.round(waitMs(action) / 1000)} s`;
    case "wait_for_change":
      return action.text ? `Esperar a que aparezca «${action.text}»` : "Esperar a que cambie la pantalla";
    case "generate_image":
      return "Generar una imagen";
    case "remember_user":
      return `Recordar sobre ${action.target ?? "un usuario"}: ${action.text ?? ""}`;
    case "ask_user":
      return "Preguntar a la persona";
    case "done":
      return "Tarea terminada";
    default:
      return "Acción desconocida";
  }
}

// A blinking cursor moves a few points; anything a touch really does moves more.
const STILL_POINTS = 8;

/**
 * Whether the screen answered an action. It did when what the screen lists changed (`same` false) or the
 * screenshot moved; it did not only when both stayed as they were. Null when it cannot be told.
 */
export function landed(moved: number | null | undefined, same = true): boolean | null {
  if (!same) return true;
  if (typeof moved !== "number") return null;
  return moved > STILL_POINTS;
}

/** What a screen lists, as one string: two screens with the same sketch show the same elements in the same state. */
export function sketch(screen: {
  app: string;
  keyboardVisible: boolean;
  focusedNode: number | null;
  nodes: { role: string; text: string; desc: string; bounds: number[]; focused: boolean; checked: boolean; enabled: boolean }[];
}): string {
  const nodes = screen.nodes.map((node) => [node.role, node.text, node.desc, node.bounds.join(","), node.focused, node.checked, node.enabled].join("~"));
  return [screen.app, screen.keyboardVisible, screen.focusedNode, ...nodes].join("|");
}
