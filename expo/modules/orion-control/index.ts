/**
 * Orión's Android control service: screen reading, gestures, typing, waiting and voice.
 * `OrionControl` is null where the native side is missing (Quick view, iOS, a build made before this module).
 */
import { requireOptionalNativeModule } from "expo";

import type { OrionControlModule } from "./types";

export type { ActionResult, OrionControlModule, ScreenNode, ScreenState, Subscription } from "./types";

export const OrionControl = requireOptionalNativeModule<OrionControlModule>("OrionControl");
