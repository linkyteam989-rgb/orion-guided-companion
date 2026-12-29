export interface ScreenNode {
  id: number;
  role: string;
  text: string;
  desc: string;
  bounds: number[];
  clickable: boolean;
  editable: boolean;
  focused: boolean;
  scrollable: boolean;
  checked: boolean;
  enabled: boolean;
}

export interface ScreenState {
  app: string;
  /** True when the screen in front is Orión's own app. */
  own?: boolean;
  width: number;
  height: number;
  keyboardVisible: boolean;
  focusedNode: number | null;
  nodes: ScreenNode[];
  screenshot: string | null;
  /** Sampled points (of 24576) that differ from the previous screenshot; null when there was none to compare. */
  moved?: number | null;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  /** Whether the screen reacted after a touch; absent for actions that are not touches. */
  changed?: boolean;
}

export interface Subscription {
  remove(): void;
}

export interface OrionControlModule {
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  /** Missing in builds installed before it existed. */
  serviceState?(): "on" | "stuck" | "off";
  openAppSettings?(): void;
  getScreen(withScreenshot: boolean): Promise<ScreenState>;
  perform(action: Record<string, unknown>): Promise<ActionResult>;
  /** Saves a base64 JPEG to the phone gallery as its newest picture. */
  saveImage(base64: string): Promise<string>;
  /** Shows or hides the glowing frame around the screen while Orión works. */
  setWorking?(on: boolean): void;
  sleep(ms: number): Promise<void>;
  waitForChange(timeoutMs: number, text: string | null): Promise<boolean>;
  settle(quietMs: number, maxMs: number): Promise<void>;
  startSession(voice: boolean): void;
  stopSession(): void;
  speak(text: string): void;
  setListening(on: boolean): void;
  addListener(event: "onSpeech", listener: (event: { text: string }) => void): Subscription;
  addListener(event: "onStopRequested", listener: () => void): Subscription;
  addListener(event: "onServiceState", listener: (event: { enabled: boolean }) => void): Subscription;
  addListener(event: "onSessionError", listener: (event: { message: string }) => void): Subscription;
}
