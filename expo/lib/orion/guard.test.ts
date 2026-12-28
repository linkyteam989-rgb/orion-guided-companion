import { describe as suite, expect, test } from "bun:test";

import { isWait, landed, sketch, refusal, waitMs, type AgentAction, type ScreenFacts } from "./guard";

const action = (patch: Partial<AgentAction>): AgentAction => ({
  type: "tap",
  node: null,
  x: null,
  y: null,
  x2: null,
  y2: null,
  text: null,
  target: null,
  durationMs: null,
  ...patch,
});

const screen = (patch: Partial<ScreenFacts> = {}): ScreenFacts => ({
  width: 1080,
  height: 2400,
  focusedNode: null,
  nodes: [
    { id: 0, editable: true, enabled: true },
    { id: 1, editable: false, enabled: true },
  ],
  ...patch,
});

suite("escribir", () => {
  test("no escribe si ningún campo está abierto y enfocado", () => {
    expect(refusal(action({ type: "type_text", text: "hola" }), screen())).toContain("Abre primero el campo");
    expect(refusal(action({ type: "paste" }), screen())).toContain("Abre primero el campo");
  });

  test("escribe cuando el campo ya está enfocado", () => {
    expect(refusal(action({ type: "type_text", text: "hola", node: 0 }), screen({ focusedNode: 0 }))).toBeNull();
  });

  test("abrir el campo antes de escribir sí está permitido", () => {
    expect(refusal(action({ type: "focus_field", node: 0 }), screen())).toBeNull();
  });
});

suite("esperar", () => {
  test("esperar es solo observar, nunca un toque", () => {
    expect(isWait(action({ type: "wait" }))).toBe(true);
    expect(isWait(action({ type: "wait_for_change" }))).toBe(true);
    expect(isWait(action({ type: "tap" }))).toBe(false);
  });

  test("la espera tiene un mínimo y un máximo", () => {
    expect(waitMs(action({ type: "wait", durationMs: 10 }))).toBe(500);
    expect(waitMs(action({ type: "wait", durationMs: 999999 }))).toBe(30000);
    expect(waitMs(action({ type: "wait_for_change", durationMs: 999999 }))).toBe(60000);
  });
});

suite("tocar", () => {
  test("rechaza elementos que ya no están y puntos fuera de la pantalla", () => {
    expect(refusal(action({ type: "tap", node: 9 }), screen())).not.toBeNull();
    expect(refusal(action({ type: "tap", x: 5000, y: 10 }), screen())).not.toBeNull();
    expect(refusal(action({ type: "tap", x: 500, y: 900 }), screen())).toBeNull();
  });
});

test("an action counts as real only when the next capture differs", () => {
  expect(landed(0)).toBe(false);
  expect(landed(8)).toBe(false);
  expect(landed(40)).toBe(true);
  expect(landed(0, false)).toBe(true);
  expect(landed(null, false)).toBe(true);
  expect(landed(null)).toBe(null);
});

test("a screen whose elements changed has another sketch", () => {
  const node = { role: "button", text: "Me gusta", desc: "", bounds: [0, 0, 10, 10], focused: false, checked: false, enabled: true };
  const base = { app: "builda", keyboardVisible: false, focusedNode: null, nodes: [node] };
  expect(sketch(base)).toBe(sketch({ ...base, nodes: [{ ...node }] }));
  expect(sketch(base)).not.toBe(sketch({ ...base, nodes: [{ ...node, checked: true }] }));
  expect(sketch(base)).not.toBe(sketch({ ...base, keyboardVisible: true }));
});
