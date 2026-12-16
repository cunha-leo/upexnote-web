/** API do UpexNote Web: cookie HttpOnly, CSRF em memória, sem conteúdo em storage. */
export type Kind =
  | "transcript.raw" | "transcript.clean" | "document.preview"
  | "notebook.collection" | "notebook.note" | "notebook.annotation"
  | "notebook.reference" | "notebook.keyword" | "notebook.glossary";

export type Entity = {
  id: string; workspace_id: string; kind: Kind; title: string; body: string;
  source_id: string | null; parent_id: string | null;
  attributes: Record<string, unknown>; revision: number;
  created_ms: number; updated_ms: number; deleted_ms: number | null;
};
export type Identity = { id: string; email: string; display_name: string };
export type Workspace = { id: string; name: string; role: string };
export type AuthSession = { user: Identity; csrf: string; workspaces: Workspace[] };
export type WorkspaceSummary = {
  transcriptions_total:number; clean_total:number; notebooks_total:number; notes_total:number;
  cost_total:number|null; audio_processed_seconds:number|null;
  avg_processing_seconds:number|null; by_engine:unknown[];
};
export type Page = { items: Entity[]; next_cursor: string | null };
export type Delta = { changes: Array<{ seq: number; operation: string; entity: Entity; revision: number }>; next_cursor: number; has_more: boolean };
export type LocalFirstEngine = {
  id: string; provider: string; model: string; label: string; info: string;
  recommended: boolean; ready: boolean;
};
export type ProcessingCapabilities = {
  openai_ready: boolean; url_transcription_ready: boolean; media_proxy_enabled: boolean;
  cost_notice: string; transcription_models: string[]; summary_models: string[];
  max_media_bytes: number; max_summary_chars: number;
  localfirst_ready?: boolean; localfirst_engines?: LocalFirstEngine[];
  localfirst_format_engines?: LocalFirstEngine[];
  localfirst_credentials?: {name: string; ready: boolean}[];
  localfirst_storage?: {mode:string; directory:string; default_directory?:string; fallback_directory?:string; directory_available?:boolean; organize:boolean; telemetry?:boolean}|null;
};

let csrf = "";
export function setCsrf(value: string) { csrf = value; }
export class ApiError extends Error {
  constructor(public status: number, public payload: unknown) {
    super(typeof payload === "object" && payload !== null && "detail" in payload
      ? typeof (payload as { detail: unknown }).detail === "string"
        ? String((payload as {detail:string}).detail)
        : "Não foi possível concluir a operação."
      : "Falha de comunicação com o servidor.");
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", init.body instanceof Blob ? (init.body.type || "application/octet-stream") : "application/json");
  if (init.method && init.method !== "GET" && csrf && path !== "/auth/login" && path !== "/auth/register") {
    headers.set("X-CSRF-Token", csrf);
  }
  let response: Response;
  try {
    response = await fetch("/api/v1" + path, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    throw new ApiError(0, { detail: "Não foi possível conectar à API. Verifique o servidor e sua conexão." });
  }
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

export const webApi = {
  me: () => request<AuthSession>("/auth/me"),
  register: (email: string, password: string, display_name: string) =>
    request<AuthSession>("/auth/register", { method: "POST", body: JSON.stringify({ email, password, display_name }) }),
  login: (email: string, password: string) =>
    request<AuthSession>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  summary: (ws: string) => request<WorkspaceSummary>(`/workspaces/${encodeURIComponent(ws)}/summary`),
  list: (ws: string, options: { kind?: Kind; q?: string; cursor?: string; source_id?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(options).forEach(([k, v]) => { if (v !== undefined && v !== "") qs.set(k, String(v)); });
    return request<Page>(`/workspaces/${encodeURIComponent(ws)}/entities?${qs.toString()}`);
  },
  read: (ws: string, id: string) => request<Entity>(`/workspaces/${encodeURIComponent(ws)}/entities/${encodeURIComponent(id)}`),
  create: (ws: string, payload: { kind: Kind; title: string; body: string; source_id?: string | null;
                                     parent_id?: string | null; attributes?: Record<string,unknown> }) =>
    request<Entity>(`/workspaces/${ws}/entities`, { method: "POST",
      body: JSON.stringify({ ...payload, id: crypto.randomUUID(), operation_id: crypto.randomUUID() }) }),
  update: (ws: string, current: Entity, updates: { title: string; body: string; attributes?: Record<string,unknown> }) =>
    request<Entity>(`/workspaces/${ws}/entities/${current.id}`, { method: "PATCH",
      body: JSON.stringify({ ...updates, attributes: updates.attributes ?? current.attributes,
                             base_revision: current.revision, operation_id: crypto.randomUUID() }) }),
  remove: (ws: string, entity: Entity) =>
    request<Entity>(`/workspaces/${ws}/entities/${entity.id}`, { method: "DELETE",
      body: JSON.stringify({ base_revision: entity.revision, operation_id: crypto.randomUUID() }) }),
  processingCapabilities: (ws: string) => request<ProcessingCapabilities>(`/workspaces/${encodeURIComponent(ws)}/processing/capabilities`),
  pickLocalfirstDestination: (ws:string) =>
    request<{directory:string|null;cancelled:boolean}>(`/workspaces/${encodeURIComponent(ws)}/localfirst/pick-destination`,{
      method:"POST"
    }),
  updateLocalfirstSettings: (ws:string, directory:string, organize:boolean) =>
    request<{directory:string;organize:boolean}>(`/workspaces/${encodeURIComponent(ws)}/localfirst/settings`,{
      method:"POST",body:JSON.stringify({directory,organize})
    }),
  updateLocalfirstCredential: (ws:string, name:string, secret:string) =>
    request<{name:string;ready:boolean}>(`/workspaces/${encodeURIComponent(ws)}/localfirst/credential`,{
      method:"POST",body:JSON.stringify({name,secret})
    }),
  transcribe: (ws: string, file: File, model: string, destination?: string) =>
    request<Entity>(`/workspaces/${encodeURIComponent(ws)}/processing/transcribe?model=${encodeURIComponent(model)}`, {
      method:"POST",body:file,headers:{
        "X-File-Name":encodeURIComponent(file.name),
        ...(destination?{"X-Local-Destination":encodeURIComponent(destination)}:{}),
        "X-Consent-Cloud":"yes","X-Operation-Id":crypto.randomUUID()
      }
    }),
  transcribeUrl: (ws: string, url: string, title: string) => request<Entity>(`/workspaces/${encodeURIComponent(ws)}/processing/transcribe-url`,{
    method:'POST',body:JSON.stringify({url,title,operation_id:crypto.randomUUID(),confirm_cloud:true})
  }),
  generatePreview: (ws: string, rawId: string, cleanId: string | null, profile: string, model: string) => request<Entity>(`/workspaces/${encodeURIComponent(ws)}/processing/preview`,{
    method:"POST",body:JSON.stringify({raw_id:rawId,clean_id:cleanId,profile,model,operation_id:crypto.randomUUID(),confirm_cloud:true})
  }),
  changes: (ws: string, after: number, limit = 100) =>
    request<Delta>(`/workspaces/${ws}/changes?after=${after}&limit=${limit}`),
};

export function formatDate(ms: number) {
  return new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
export function isConflict(e: unknown): e is ApiError { return e instanceof ApiError && e.status === 409; }
