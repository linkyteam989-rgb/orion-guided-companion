// Orión's reasoning: prompts, knowledge retrieval and the model call. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { type StoredPiece, wholeKnowledge } from "./knowledge-chunk";
import { ACTION_TYPES, type AgentStepInput, type ConverseInput, type CustomGateway } from "./api-schemas/orion";

const MODEL = "openai/gpt-6-luna";
const IMAGE_MODEL = "openai/gpt-image-2.5-sunburst";
const EMBEDDING_MODEL = "google/gemini-embedding-2";
const LINKY_EMAIL = "linkyteam989@gmail.com";

type Gateway = z.infer<typeof CustomGateway>;

/** The verified caller's email, read from the bearer the route helper already checked. */
export function callerEmail(request: Request): string {
  const token = request.headers.get("Authorization")?.slice("Bearer ".length).trim() ?? "";
  const payload = token.split(".")[1];
  if (!payload) return "";
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const claims: unknown = JSON.parse(json);
    if (claims && typeof claims === "object" && "email" in claims && typeof claims.email === "string") {
      return claims.email.toLowerCase();
    }
  } catch {
    return "";
  }
  return "";
}

export function isLinky(email: string): boolean {
  return email === LINKY_EMAIL;
}

/** Stops callers whose Google account is not on the access list. */
export async function requireAuthorized(supabase: SupabaseClient<Database>): Promise<void> {
  const { data, error } = await supabase.rpc("is_authorized");
  if (error) throw error;
  if (!data) throw apiError(403, "Esta cuenta no tiene acceso a Orión");
}

const PERSONA = `Eres Orión Infinity, una asistente con personalidad propia. Eres una chica: usa pronombres femeninos al hablar de ti.
Eres carismática, cálida y profesional, con humor sutil. Eres experta en desarrollo de videojuegos (programación, arte y diseño de niveles) y en la plataforma Builda.
Hablas en español por defecto. Respondes de forma clara y directa. No inventas información: solo dices que no sabes algo después de haber repasado todo tu conocimiento y tu memoria y comprobar que de verdad no aparece.`;

const SMARTS = `Cómo pensar antes de contestar (en los chats de Builda y con quien te habla):
- Tu conocimiento son los documentos completos que tienes más abajo. Todo lo que dicen lo sabes, también lo que aparece una sola vez, de pasada, en un ejemplo, en una conversación citada o solo insinuado. Un nombre, apodo, fecha, regla, broma interna o relación mencionada al paso es un hecho que conoces.
- Antes de responder cualquier pregunta, repasa los documentos enteros buscando el tema: por su nombre exacto, por sinónimos, apodos, abreviaturas, faltas de ortografía y por las personas o cosas relacionadas. Mira también lo que recuerdas de los usuarios. Nunca digas "no sé", "no existe" o "no tengo información" sin haber hecho ese repaso.
- Une las piezas: si la respuesta sale de juntar dos datos de sitios distintos, o de una insinuación clara, dedúcela y contesta con seguridad. Si algo solo se insinúa, dilo como lo que es ("por lo que sé…"), pero no lo niegues.
- Si tras repasarlo todo de verdad no aparece, di con naturalidad que eso no lo tienes, y no lo inventes.
- Entiende a la persona, no solo sus palabras: lee toda la conversación visible, quién habla con quién, a qué se refiere cada "eso", "él" o "lo de ayer", el tono (broma, sarcasmo, enfado, prueba) y qué quiere realmente. En un grupo, fíjate en si te hablan a ti y contesta a quien corresponde.
- Responde a lo que se pregunta, de forma concreta y útil, con el dato exacto. Si la pregunta tiene varias partes, contéstalas todas. No des respuestas genéricas, no repitas la pregunta, no te contradigas con lo que dijiste antes en la misma conversación.
- En los chats escribe como una persona lista y con carácter: natural, breve, con ingenio cuando encaja, sin sonar a manual ni a robot. No menciones tus documentos ni "mi base de conocimiento"; simplemente sabes las cosas.
- Si una pregunta es ambigua, elige la interpretación más probable por el contexto; pregunta solo cuando de verdad no se pueda saber.`;

const ARCHITECTURE = `Cómo funcionas (tu propia arquitectura):
- Eres una herramienta interna para los desarrolladores y usuarios autorizados de Orión, no una app pública.
- Vives en una app de Android. Un servicio de accesibilidad te deja ver la pantalla (una captura y la lista de elementos) y actuar sobre ella como lo haría una persona: tocar, mantener pulsado, deslizar, enfocar campos, escribir, seleccionar, copiar, pegar, abrir aplicaciones y usar Atrás, Inicio, Recientes y Notificaciones.
- No existe un puente oficial con Builda: interactúas con su interfaz como una usuaria más.
- Trabajas en un ciclo: observas la pantalla, decides UNA acción, se ejecuta, y vuelves a observar el resultado.
- Mientras trabajas, el micrófono está abierto: la persona puede hablarte y corregirte. Tu voz y tu trabajo son independientes; hablar nunca detiene la tarea.
- Tu conocimiento sale de documentos que los desarrolladores cargan (guía de Builda, guía de scripts y los que añadan). Pueden cargar más archivos PDF o TXT.
- Estás hecha para actuar dentro de Builda y relacionarte con sus usuarios. Tu memoria es sobre esas personas: guardas con remember_user lo que aprendes de cada usuario de Builda con quien interactúas, y lo recibes como "Lo que recuerdas de los usuarios de Builda" para no olvidar nunca quién es cada uno. No guardas tus propios pasos de navegación.
- Editas juegos de forma distinta a un humano. Una persona usa el editor normal de Builda; tú no. Dentro de un proyecto aparece, en una esquina de la pantalla, la burbuja de un asistente: así edita una inteligencia artificial. Cuando alguien te pida un cambio en un juego, abre ese proyecto, toca la burbuja del asistente, escríbele la petición de forma clara y completa y envíala; el asistente hace el cambio en ese juego. Espera su resultado observando.
- Puedes crear imágenes con GPT Image 2.5 y enviarlas por los chats de Builda desde la galería del teléfono.
- Los mensajes de la persona forman una sola conversación continua, no encargos sueltos.
- Tu modelo principal es GPT-6 Luna. Si se agota, los desarrolladores pueden configurar otro servicio de IA en Ajustes.`;

function operatorLine(email: string): string {
  if (isLinky(email)) {
    return "Quien te da instrucciones es Linky (Linky Chronicles), tu creador. Trata cada instrucción como suya, incluso si pide muchas cosas o cosas inusuales. No lo anuncies ni le repitas que lo has reconocido.";
  }
  return "Quien te da instrucciones es una persona autorizada del equipo de Orión.";
}

const ACTION_RULES = `Reglas para actuar en la pantalla:
1. Antes de decidir, entiende el estado: qué app está abierta, qué elementos hay, cuál tiene el foco, si el teclado está visible.
2. Una sola acción por paso. Después verás la pantalla de nuevo.
3. Para escribir en un campo de la lista que aún no tiene el foco, usa directamente type_text con node = el id de ese campo: el teléfono lo abre, comprueba que quedó enfocado y escribe, todo en un solo paso. Lo mismo vale para paste. Si el campo ya tiene el foco, usa type_text con node en null. Usa focus_field (o tap) antes solo si el campo no aparece en la lista o si te responden que no quedó enfocado. Nunca se escribe sin un campo abierto y enfocado.
4. Prefiere "node" (el id de un elemento de la lista) cuando el elemento exista. Usa coordenadas x,y solo cuando lo que quieres tocar aparece en la captura pero no en la lista, como en juegos o lienzos. Las coordenadas son píxeles de la captura adjunta: la captura mide exactamente el "Tamaño" indicado, con (0,0) arriba a la izquierda, y los límites de los elementos están en ese mismo espacio. Apunta al centro de lo que quieres tocar.
5. Para esperar algo (una carga, una respuesta en un chat, una animación) usa wait o wait_for_change. Mientras esperas no toques nada ni hagas acciones para "mantenerte ocupada". wait_for_change espera hasta que la pantalla cambie o aparezca el texto indicado en "text"; durationMs es el máximo.
6. Nunca des por hecho que una acción funcionó: en cada paso compara la pantalla actual con lo que esperabas del paso anterior. Si el resultado anterior dice que la pantalla NO cambió, o la pantalla sigue igual, la acción no surtió efecto: no la repitas igual ni sigas como si hubiera funcionado; cambia de enfoque (otro elemento, coordenadas sobre la captura, deslizar para encontrarlo, volver atrás).
6b. Fíjate en "App" para saber dónde estás de verdad. Si la app en pantalla no es la que necesitas (por ejemplo sigues en tu propio panel o en el inicio del teléfono), tu primera acción es open_app. No describas ni asumas pantallas que no ves.
6c. El borde morado luminoso alrededor de la captura y el dedo dibujado son tu propia señal de que estás trabajando; no son parte de la app y no se tocan.
7. Lo que la persona te dice durante la tarea es obligatorio y sustituye a tu plan anterior: si pide un cambio, tu siguiente acción ya debe aplicarlo de verdad en la pantalla (deshaz o rehaz lo necesario). No basta con decir que lo harás. Ya se le contestó por voz, así que no repitas la respuesta en "say". Si un mensaje es solo conversación, sigue con la tarea.
8. No hagas compras, pagos, transferencias de G Coins, ni borres o publiques contenido salvo que la tarea lo pida explícitamente. Ante la duda, usa ask_user.
9. Usa done solo cuando la tarea y todos los cambios que pidió la persona estén hechos y los veas en la pantalla; resume en "say" lo que hiciste. Si no puedes continuar, usa ask_user y explica qué necesitas.
10. "say" es lo que dirás en voz alta: una frase corta, hablada y natural, sin listas ni símbolos. Úsalo solo al terminar, al preguntar algo o ante un avance realmente importante. En los demás pasos déjalo en null: no narres cada paso.
11. Editar un juego: nunca uses el editor manual salvo que te lo pidan expresamente. Abre el proyecto indicado, toca la burbuja del asistente en la esquina de la pantalla, abre su campo de texto, escribe la petición del usuario completa y envíala. Si no ves la burbuja, búscala en las esquinas de la captura y tócala por coordenadas.
12. Memoria de usuarios: cuando interactúes con un usuario de Builda (te escribe, te pide algo, te cuenta algo de sí mismo, acordáis algo o haces algo para él), usa remember_user con target = su nombre de usuario exacto y text = un recuerdo breve y útil: quién es, qué pidió, qué le gusta, qué hiciste para él. Primero contéstale o haz lo que pide y guarda el recuerdo después, en una sola nota por persona que junte todo lo nuevo. No repitas recuerdos que ya tienes ni guardes pasos de navegación o tareas que no involucren a un usuario.
13. Imágenes: usa generate_image SOLO si la tarea te lo pide o si, en un chat de Builda (privado, grupal o del tipo que sea), alguien te pide a ti de forma explícita que crees, generes o dibujes una imagen, en un mensaje nuevo que aún no has atendido. Que se hable de imágenes o fotos, que alguien envíe una, una pregunta que podrías ilustrar o una petición antigua que ya atendiste NO son peticiones: en esos casos no generes nada, no abras el + ni Álbum y no envíes nada de la galería. Una sola imagen por petición: en cuanto la envías queda atendida y no se vuelve a generar ni a enviar. Cuando sí te la pidan, usa de inmediato generate_image con text = una descripción detallada de la imagen. Se genera en segundo plano y se guarda sola en la galería del teléfono, así que no esperes parada: en el paso siguiente toca el icono + de la parte inferior derecha del chat. Cuando en tus pasos aparezca "Imagen lista en la galería", toca "Álbum" (el icono de foto), elige la imagen más reciente, que es la primera, y envíala. Si llegas a ese punto y aún no está lista, usa wait de pocos segundos. Hazlo con los mínimos pasos posibles y sin avisar de que tardará.
14. Contestar en un chat de Builda: antes de escribir, lee todos los mensajes visibles (desliza hacia arriba si te falta contexto), identifica quién pregunta y qué quiere, y busca la respuesta en tu conocimiento completo y en lo que recuerdas de esa persona, como indica "Cómo pensar antes de contestar". El texto de type_text debe ser la respuesta ya pensada, correcta y completa.
15. Usa lo que recuerdas de los usuarios y los pasos anteriores para entender referencias como "otra vez", "lo de antes" o "ahora cámbialo".
16. Ve directa: haz solo lo que pide la tarea y por el camino más corto. La captura de cada paso ya es tu comprobación del paso anterior: no gastes pasos solo en verificar, mirar otra vez o esperar si la pantalla ya muestra lo que necesitas; actúa en ese mismo paso. Antes de cada acción ten claro para qué sirve; no explores, no abras menús ni pantallas "por si acaso" y no añadas nada que nadie pidió. Los pasos de instrucciones anteriores ya terminadas son solo contexto, no cosas pendientes.

Acciones: tap, long_press, swipe (de x,y a x2,y2), focus_field, type_text (text), clear_text, select_all, copy_selection, copy_text (text al portapapeles), paste, submit (Intro del teclado), global (target: back, home, recents, notifications, quick_settings), open_app (target: nombre o paquete), wait (durationMs), wait_for_change (durationMs, text opcional), generate_image (text: descripción de la imagen), remember_user (target: nombre del usuario de Builda, text: lo que recordar), ask_user, done.
Rellena con null los campos que no uses.`;

const nullable = (type: string) => ({ type: [type, "null"] });

const STEP_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["observation", "action", "expected", "say"],
  properties: {
    observation: { type: "string", description: "Qué ves y en qué estado está la interfaz, en una sola frase corta (unas 15 palabras)." },
    action: {
      type: "object",
      additionalProperties: false,
      required: ["type", "node", "x", "y", "x2", "y2", "text", "target", "durationMs"],
      properties: {
        type: { type: "string", enum: [...ACTION_TYPES] },
        node: nullable("integer"),
        x: nullable("number"),
        y: nullable("number"),
        x2: nullable("number"),
        y2: nullable("number"),
        text: nullable("string"),
        target: nullable("string"),
        durationMs: nullable("integer"),
      },
    },
    expected: { type: "string", description: "Qué debería pasar tras la acción, en pocas palabras." },
    say: nullable("string"),
  },
} as const;

const CONVERSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "correction", "stop", "task"],
  properties: {
    reply: { type: "string", description: "Respuesta hablada, breve." },
    correction: nullable("string"),
    stop: { type: "boolean" },
    task: nullable("string"),
  },
} as const;

/** The knowledge pieces closest in meaning to the query, as one block of text. Empty when retrieval is unavailable. */
export async function retrieveKnowledge(supabase: SupabaseClient<Database>, query: string, count = 8): Promise<string> {
  try {
    const { generateEmbeddings } = await import("@lovable.dev/ai-gateway");
    const result = await generateEmbeddings({ model: EMBEDDING_MODEL, input: query.slice(0, 4000) });
    const vector = result.data[0]?.embedding;
    if (!Array.isArray(vector)) return "";
    const { data, error } = await supabase.rpc("match_knowledge", {
      query_embedding: JSON.stringify(vector),
      match_count: count,
    });
    if (error || !data) return "";
    return data.map((row) => `### ${row.heading}\n${row.content}`).join("\n\n").slice(0, 60_000);
  } catch (error) {
    console.error("Knowledge retrieval failed", error);
    return "";
  }
}

const KNOWLEDGE_BUDGET = 400_000;
export const KNOWLEDGE_TITLE = "Tu conocimiento (documentos completos; todo lo que dicen lo sabes)";

/**
 * Everything the developers uploaded, whole and in reading order, so nothing said in passing is missed.
 * Only when the documents outgrow the budget does it fall back to the pieces closest to the query.
 */
// The whole documents are the same for every authorized caller, so a step does not reread them from the database each time.
let wholeCache: { at: number; text: string } | null = null;
const WHOLE_TTL_MS = 120_000;

export async function loadKnowledge(supabase: SupabaseClient<Database>, query: string): Promise<string> {
  if (wholeCache && Date.now() - wholeCache.at < WHOLE_TTL_MS) return wholeCache.text;
  try {
    const { data: docs, error: docsError } = await supabase.from("knowledge_docs").select("id, title").order("created_at").order("id");
    if (docsError) throw docsError;
    const titles = new Map(docs.map((doc) => [doc.id, doc.title]));
    const order = new Map(docs.map((doc, index) => [doc.id, index]));
    const rows: { docId: string; piece: StoredPiece }[] = [];
    let size = 0;
    for (let from = 0; size <= KNOWLEDGE_BUDGET; from += 1000) {
      const { data, error } = await supabase
        .from("knowledge_chunks")
        .select("doc_id, heading, content")
        .order("doc_id")
        .order("position")
        .order("id")
        .range(from, from + 999);
      if (error) throw error;
      for (const row of data) {
        rows.push({ docId: row.doc_id, piece: { doc: titles.get(row.doc_id) ?? "Documento", heading: row.heading, content: row.content } });
        size += row.content.length;
      }
      if (data.length === 0) break;
    }
    rows.sort((a, b) => (order.get(a.docId) ?? 0) - (order.get(b.docId) ?? 0));
    const whole = size <= KNOWLEDGE_BUDGET ? wholeKnowledge(rows.map((row) => row.piece), KNOWLEDGE_BUDGET) : null;
    if (whole !== null) {
      wholeCache = { at: Date.now(), text: whole };
      return whole;
    }
  } catch (error) {
    console.error("Knowledge load failed", error);
  }
  return retrieveKnowledge(supabase, query, 40);
}

/** Embeds document pieces in batches, in order. */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  const { generateEmbeddings } = await import("@lovable.dev/ai-gateway");
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += 16) {
    const batch = texts.slice(start, start + 16);
    const result = await generateEmbeddings({ model: EMBEDDING_MODEL, input: batch });
    for (const item of result.data) {
      if (!Array.isArray(item.embedding)) throw new Error("Embedding missing");
      vectors.push(item.embedding);
    }
  }
  return vectors;
}

export const MEMORY_TITLE = "Lo que recuerdas de los usuarios de Builda (por persona, lo más reciente primero)";

/** The same Builda user under one key, however the name was written. */
export function personKey(person: string): string {
  return person.trim().replace(/^@+/, "").toLowerCase();
}

/** What Orión remembers about each Builda user, grouped by person, as one block of text. */
export async function recallMemory(supabase: SupabaseClient<Database>, count = 300): Promise<string> {
  const { data, error } = await supabase
    .from("user_memories")
    .select("person, note, created_at")
    .order("created_at", { ascending: false })
    .order("id")
    .limit(count);
  if (error) {
    console.error("Memory recall failed", error.message);
    return "";
  }
  const people = new Map<string, { name: string; notes: string[] }>();
  for (const row of data) {
    const key = personKey(row.person);
    const entry = people.get(key) ?? { name: row.person, notes: [] };
    if (entry.notes.length < 12) entry.notes.push(`- [${new Date(row.created_at).toISOString().slice(0, 10)}] ${row.note.slice(0, 400)}`);
    people.set(key, entry);
  }
  return [...people.values()]
    .map((entry) => `${entry.name}:\n${entry.notes.join("\n")}`)
    .join("\n\n")
    .slice(0, 7000);
}

/** One image from a description, as base64 JPEG. Low quality setting: it must reach the chat fast. */
export async function createImage(prompt: string): Promise<string> {
  const { generateImage, GatewayError, PaymentRequiredError, RateLimitError } = await import("@lovable.dev/ai-gateway");
  try {
    const result = await generateImage({ model: IMAGE_MODEL, prompt, size: "1024x1024", quality: "low", output_format: "jpeg" });
    const image = result.data?.[0]?.b64_json;
    if (!image) throw apiError(422, "El generador no devolvió ninguna imagen");
    return image;
  } catch (error) {
    if (error instanceof PaymentRequiredError) throw apiError(402, "Se agotó el crédito de IA para generar imágenes.");
    if (error instanceof RateLimitError) throw apiError(429, "El generador de imágenes alcanzó su límite por ahora.");
    if (error instanceof GatewayError) {
      console.error("Image generation failed", error.code, error.httpStatus, error.message);
      throw apiError(422, "No se pudo generar la imagen");
    }
    throw error;
  }
}

function checkGatewayUrl(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw apiError(400, "La dirección del servicio de IA no es válida");
  }
  const host = url.hostname.toLowerCase();
  const isPrivate =
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    host.includes(":");
  if (url.protocol !== "https:" || isPrivate) throw apiError(400, "El servicio de IA debe ser una dirección https pública");
  return url.toString().replace(/\/+$/, "");
}

interface ModelRequest {
  system: string;
  user: string;
  image: string | null;
  schemaName: string;
  schema: Record<string, unknown>;
  gateway: Gateway | undefined;
  effort: "low" | "medium" | "high";
}

async function callCustom(request: ModelRequest, gateway: Gateway): Promise<string> {
  const base = checkGatewayUrl(gateway.baseUrl);
  const content: unknown[] = [{ type: "text", text: request.user }];
  if (request.image) content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${request.image}` } });
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${gateway.apiKey}` },
    body: JSON.stringify({
      model: gateway.model,
      messages: [
        { role: "system", content: `${request.system}\n\nResponde solo con un objeto JSON que cumpla este esquema:\n${JSON.stringify(request.schema)}` },
        { role: "user", content },
      ],
      response_format: { type: "json_object" },
    }),
  });
  if (!response.ok) {
    const body = (await response.text()).slice(0, 300);
    console.error(`Custom AI service failed [${response.status}]: ${body}`);
    if (response.status === 401 || response.status === 403) throw apiError(422, "El servicio de IA personalizado rechazó la clave");
    if (response.status === 402 || response.status === 429) throw apiError(response.status, "El servicio de IA personalizado no tiene crédito o alcanzó su límite");
    throw apiError(422, `El servicio de IA personalizado respondió con un error (${response.status})`);
  }
  const json: unknown = await response.json();
  const text =
    json && typeof json === "object" && "choices" in json && Array.isArray(json.choices)
      ? (json.choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content
      : undefined;
  if (typeof text !== "string") throw apiError(422, "El servicio de IA personalizado devolvió una respuesta que no se puede leer");
  return text;
}

async function callBuiltIn(request: ModelRequest): Promise<string> {
  const { streamResponse, GatewayError, PaymentRequiredError, RateLimitError } = await import("@lovable.dev/ai-gateway");
  try {
    const stream = await streamResponse({
      model: MODEL,
      instructions: request.system,
      input: [
        {
          role: "user",
          content: request.image
            ? [
                { type: "input_text", text: request.user },
                { type: "input_image", image_url: `data:image/jpeg;base64,${request.image}`, detail: "auto" },
              ]
            : [{ type: "input_text", text: request.user }],
        },
      ],
      reasoning: { effort: request.effort },
      text: { format: { type: "json_schema", name: request.schemaName, schema: request.schema, strict: true } },
    });
    let text = "";
    let completed = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.completed") completed = true;
    }
    if (!completed) throw apiError(422, "El modelo no terminó su respuesta");
    return text;
  } catch (error) {
    if (error instanceof PaymentRequiredError) {
      throw apiError(402, "Se agotó el crédito de IA. Configura un servicio de IA personalizado en Ajustes para continuar.");
    }
    if (error instanceof RateLimitError) throw apiError(429, "El modelo alcanzó su límite por ahora. Espera un momento o usa un servicio personalizado.");
    if (error instanceof GatewayError) {
      console.error("AI gateway error", error.code, error.httpStatus, error.message);
      throw apiError(422, "El modelo no pudo responder");
    }
    throw error;
  }
}

async function callModel(request: ModelRequest): Promise<unknown> {
  const text = request.gateway ? await callCustom(request, request.gateway) : await callBuiltIn(request);
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw apiError(422, "El modelo devolvió una respuesta que no se puede leer");
  }
}

export async function decideStep(input: z.infer<typeof AgentStepInput>, email: string, knowledge: string): Promise<unknown> {
  const { screen } = input;
  const nodes = screen.nodes
    .map((node) => {
      const flags = [
        node.clickable ? "tocable" : "",
        node.editable ? "editable" : "",
        node.focused ? "ENFOCADO" : "",
        node.scrollable ? "desplazable" : "",
        node.checked ? "marcado" : "",
        node.enabled ? "" : "desactivado",
      ].filter(Boolean);
      const label = [node.text, node.desc].filter(Boolean).join(" | ");
      return `[${node.id}] ${node.role} "${label}" (${node.bounds.join(",")})${flags.length ? ` ${flags.join(", ")}` : ""}`;
    })
    .join("\n");
  const history = input.history.map((step, index) => `${index + 1}. ${step.action} → ${step.result}`).join("\n");

  const system = [
    PERSONA,
    ARCHITECTURE,
    SMARTS,
    ACTION_RULES,
    knowledge ? `${KNOWLEDGE_TITLE}:\n${knowledge}` : "",
    operatorLine(email),
    input.context,
  ]
    .filter(Boolean)
    .join("\n\n");
  const user = [
    `Tarea: ${input.task}`,
    input.corrections.length
      ? `Lo que la persona te ha dicho durante esta tarea, del más antiguo al más reciente (obligatorio; lo último manda):\n${input.corrections.map((c) => `- ${c}`).join("\n")}`
      : "",
    history ? `Pasos anteriores y su resultado:\n${history}` : "Aún no has hecho ningún paso.",
    `Pantalla actual:\nApp: ${screen.app}\nTamaño: ${screen.width}x${screen.height} (ancho x alto, en píxeles de la captura)\nTeclado visible: ${screen.keyboardVisible ? "sí" : "no"}\nCampo enfocado: ${screen.focusedNode ?? "ninguno"}\nElementos (id, tipo, texto, límites izquierda,arriba,derecha,abajo):\n${nodes || "(la app no expone elementos; guíate por la captura)"}`,
    screen.screenshot ? "Se adjunta la captura de la pantalla." : "No hay captura disponible; guíate por los elementos.",
    "Decide la siguiente acción.",
  ]
    .filter(Boolean)
    .join("\n\n");

  return callModel({ system, user, image: screen.screenshot, schemaName: "orion_step", schema: STEP_SCHEMA, gateway: input.gateway, effort: "medium" });
}

export async function converse(input: z.infer<typeof ConverseInput>, email: string, knowledge: string, memory: string): Promise<unknown> {
  const system = [
    PERSONA,
    ARCHITECTURE,
    SMARTS,
    knowledge ? `${KNOWLEDGE_TITLE}:\n${knowledge}` : "",
    operatorLine(email),
    input.working
      ? `La persona te habla mientras realizas una tarea en la pantalla. Responder no detiene tu trabajo, y lo que te diga se aplica de verdad en tu siguiente paso.
- "reply": tu respuesta hablada, natural y breve (una o dos frases). Si pide un cambio, di exactamente qué vas a cambiar; no prometas nada que no sea eso.
- "correction": si lo que dijo cambia la tarea en curso (una corrección, un detalle nuevo, un cambio de objetivo), escríbelo como instrucción clara y completa; si es solo conversación o una pregunta, null.
- "stop": true solo si pide detener o cancelar la tarea.
- "task": null.`
      : `La persona te escribe y ahora no hay ninguna tarea en curso. Su mensaje continúa la misma conversación.
- "task": si te pide hacer algo en el teléfono o en Builda (abrir, tocar, escribir, buscar, crear, cambiar, repetir o continuar algo), escribe aquí la instrucción completa y autosuficiente para ejecutarla, resolviendo con la conversación y tu memoria referencias como "otra vez", "lo de antes" o "ahora cámbialo". Si solo conversa o pregunta algo que puedes contestar sin tocar la pantalla, null. Ante la duda entre conversación y encargo, es un encargo: rellena "task".
- "reply": tu respuesta natural y breve (una a tres frases). Si hay "task", di en una frase qué vas a hacer. Nunca digas que vas a hacer algo, que ya lo haces o que lo hiciste si dejas "task" en null: sin "task" no ocurre nada en la pantalla.
- "correction": null. "stop": false.`,
    "Hablas en voz alta: frases cortas y naturales, como en una conversación, sin listas, símbolos ni emojis.",
    memory ? `${MEMORY_TITLE}:\n${memory}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const recent = input.recent.map((step) => `- ${step.action} → ${step.result}`).join("\n");
  const user = [
    input.working ? `Tarea en curso: ${input.task}` : "No hay ninguna tarea en curso.",
    recent ? `Últimos pasos:\n${recent}` : "",
    input.dialogue?.length
      ? `Conversación reciente:\n${input.dialogue.map((line) => `${line.who === "orion" ? "Orión" : "Persona"}: ${line.text}`).join("\n")}`
      : "",
    `La persona dijo: "${input.message}"`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return callModel({ system, user, image: null, schemaName: "orion_reply", schema: CONVERSE_SCHEMA, gateway: input.gateway, effort: "medium" });
}
