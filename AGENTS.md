<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Orión Infinity

- The Android app (`expo/`) owns the agent loop (`expo/lib/orion/agent.ts`); the server only decides one step per call. Why: the phone holds the screen and the gateway key, and the server stays stateless.
- Screen control, waiting, speech recognition and speech output live in the local Expo module `expo/modules/orion-control` (Kotlin, Android only), loaded through `requireOptionalNativeModule`. Why: Quick view and builds without it must still open.
- Voice runs in `OrionSessionService`, apart from the step loop; speech is queued and never awaited by the loop. Why: talking must not pause the task.
- Every action passes `refusal()` in `expo/lib/orion/guard.ts` before it runs, and the Kotlin service re-checks focus before typing. Keep both.
- Waits are native (`sleep`, `waitForChange`, `settle`), never JS timers. Why: JS timers stop while another app is in front.
- Model calls go through `src/lib/orion-brain.server.ts`: the built-in model, or a per-request OpenAI-compatible service whose key is stored only on the phone and never in the database.
- Every typed message enters through `send()` in `expo/lib/orion/agent.ts`: during a task it joins `corrections` at once (a step decided before it is discarded), otherwise `converse` decides between talk and a new task. Why: messages are one conversation, and a change the person asks for must reach the next step.
- Memory is per Builda user: the `remember_user` action saves a note to `user_memories` through `rememberUser`, and `recallMemory` adds them, grouped by person, to the task context and to `converse`. Tasks themselves are not saved. Why: Orión exists to interact with Builda users and must never forget who one is.
- `generate_image` runs beside the step loop (`makeImage` in `agent.ts`): the server makes the image, the native `saveImage` puts it in the gallery, and the model sends it through the chat's album picker. Why: the person asking in chat must not wait on a blocked loop.
- Access is the `allowed_emails` table checked by `is_authorized()`; every phone operation calls `requireAuthorized`.
- Touches are real gestures (`dispatchGesture`) first, with the accessibility click only as fallback, and native `perform` reports `changed`. Why: many apps answer "clicked" without reacting, and the model must learn a touch did not land.
- After each action `landed()` in `guard.ts` compares the next screenshot and element list (`sketch`) once; a still screen becomes a quiet note and a hint in the step history, with no second look and no repeated touch. Why: the second look and retry added seconds to every step and repeated touches that had worked.
- The model works in screenshot pixels: `expo/lib/orion/scale.ts` converts the screen before `agentStep` and the action after it. Why: one coordinate space for the picture and the element list.
- `OrionOverlay` (accessibility overlay, never touchable or focusable) draws the working frame and the finger; the finger fades before the next screenshot.
- `type_text` with a `node` that is not focused opens the field first in `agent.ts` (focus, re-read the screen, then `refusal()` on the fresh screen). Why: one model call per written message instead of two.
