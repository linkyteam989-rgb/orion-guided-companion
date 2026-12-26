// The model sees a reduced screenshot. Everything it reads and answers uses that picture's pixels, so a point it
// picks on the picture is the same point in the element list; the phone converts back before touching. Pure.
export const SHOT_SIDE = 1440;

interface Sized {
  width: number;
  height: number;
  screenshot: string | null;
}

interface Points {
  x: number | null;
  y: number | null;
  x2: number | null;
  y2: number | null;
}

/** How much smaller the screenshot is than the real screen (1 when there is no screenshot or it was not reduced). */
export function shotScale(screen: Sized): number {
  const side = Math.max(screen.width, screen.height);
  return screen.screenshot && side > SHOT_SIDE ? SHOT_SIDE / side : 1;
}

/** The screen as the model sees it: sizes and element bounds in screenshot pixels. */
export function toShot<T extends Sized & { nodes: { bounds: number[] }[] }>(screen: T, scale: number): T {
  if (scale === 1) return screen;
  return {
    ...screen,
    width: Math.round(screen.width * scale),
    height: Math.round(screen.height * scale),
    nodes: screen.nodes.map((node) => ({ ...node, bounds: node.bounds.map((value) => Math.round(value * scale)) })),
  };
}

/** The model's points turned back into real screen pixels. */
export function toReal<T extends Points>(action: T, scale: number): T {
  if (scale === 1) return action;
  const real = (value: number | null) => (value === null ? null : Math.round(value / scale));
  return { ...action, x: real(action.x), y: real(action.y), x2: real(action.x2), y2: real(action.y2) };
}
