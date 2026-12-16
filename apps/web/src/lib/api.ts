/** API do UpexNote Web: cookie HttpOnly, CSRF em memória, sem conteúdo em storage. */
export type Kind =
  | "transcript.raw" | "transcript.clean" | "document.preview"
  | "notebook.collection" | "notebook.note" | "notebook.annotation"
  | "notebook.reference" | "notebook.keyword" | "notebook.glossary"
  | "notebook.link" | "notebook.version";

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
  avg_processing_seconds:number|null;
  by_engine:Array<{engine:string;transcriptions:number;cost_total:number|null;
    audio_processed_seconds:number|null;avg_processing_seconds:number|null}>;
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

let csrfRefresh:Promise<string>|null=null;
async function refreshCsrf():Promise<string>{
  // Vite HMR can reload this module while App keeps the authenticated
  // React session. Always recover CSRF from the actual HttpOnly session.
  if(!csrfRefresh){
    csrfRefresh=fetch("/api/v1/auth/me",{
      credentials:"include",cache:"no-store",redirect:"error",
    }).then(async response=>{
      if(!response.ok)throw new ApiError(response.status,await response.json().catch(()=>({})));
      const data=await response.json() as AuthSession;
      if(!data.csrf)throw new ApiError(401,{detail:"Sessão sem proteção CSRF."});
      csrf=data.csrf;
      return csrf;
    }).finally(()=>{csrfRefresh=null});
  }
  return csrfRefresh;
}
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method=(init.method??"GET").toUpperCase();
  const modifying=method!=="GET"&&method!=="HEAD"&&
    path!=="/auth/login"&&path!=="/auth/register";
  if(modifying&&!csrf)await refreshCsrf();
  for(let attempt=0;attempt<2;attempt++){
    const headers=new Headers(init.headers);
    if(init.body&&!headers.has("Content-Type"))
      headers.set("Content-Type",init.body instanceof Blob
        ?(init.body.type||"application/octet-stream"):"application/json");
    if(modifying&&csrf)headers.set("X-CSRF-Token",csrf);
    let response:Response;
    try{
      response=await fetch("/api/v1"+path,{
        ...init,headers,credentials:"include",cache:"no-store",redirect:"error",
      });
    }catch{
      throw new ApiError(0,{detail:"Não foi possível conectar à API. Verifique o servidor e sua conexão."});
    }
    const data:unknown=await response.json().catch(()=>({}));
    if(response.ok)return data as T;
    const detail=typeof data==="object"&&data!==null&&"detail" in data
      ?String((data as {detail:unknown}).detail):"";
    if(modifying&&response.status===403&&detail==="Token anti-CSRF ausente ou inválido"&&attempt===0){
      await refreshCsrf();
      continue; // Server rejected the first attempt before any mutation.
    }
    throw new ApiError(response.status,data);
  }
  throw new ApiError(403,{detail:"Não foi possível validar sua sessão."});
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
  listAll: async (ws: string, kind: Kind, maxPages=40):Promise<Page> => {
    const items:Entity[]=[];
    let cursor:string|null=null;
    const seen=new Set<string>();
    for(let n=0;n<maxPages;n++){
      const qs=new URLSearchParams({kind,limit:"50"});
      if(cursor)qs.set("cursor",cursor);
      const page=await request<Page>(`/workspaces/${encodeURIComponent(ws)}/entities?${qs}`);
      items.push(...page.items);
      if(!page.next_cursor)return {items,next_cursor:null};
      if(seen.has(page.next_cursor))
        throw new ApiError(500,{detail:"Paginação repetida; não foi possível carregar a árvore."});
      seen.add(page.next_cursor);
      cursor=page.next_cursor;
    }
    return {items,next_cursor:cursor};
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
  transcribe: (ws: string, file: File, model: string, destination?: string,
      progress?: {onUploadProgress?: (percent:number)=>void;onUploaded?: ()=>void}) =>
    new Promise<Entity>((resolve,reject)=>{
      // Native upload progress events enable the original Desktop's stage UI.
      // The backend owns submission/transcription; percentages are upload-only.
      const xhr=new XMLHttpRequest();
      xhr.open("POST","/api/v1/workspaces/"+encodeURIComponent(ws)+
        "/processing/transcribe?model="+encodeURIComponent(model));
      xhr.withCredentials=true;
      xhr.responseType="json";
      xhr.setRequestHeader("X-File-Name",encodeURIComponent(file.name));
      if(destination)xhr.setRequestHeader("X-Local-Destination",encodeURIComponent(destination));
      xhr.setRequestHeader("X-Consent-Cloud","yes");
      xhr.setRequestHeader("X-Operation-Id",crypto.randomUUID());
      if(csrf)xhr.setRequestHeader("X-CSRF-Token",csrf);
      xhr.setRequestHeader("Content-Type",file.type||"application/octet-stream");
      xhr.upload.onprogress=event=>{
        if(event.lengthComputable&&event.total)
          progress?.onUploadProgress?.(Math.round(100*event.loaded/event.total));
      };
      xhr.upload.onload=()=>progress?.onUploaded?.();
      xhr.onerror=()=>reject(new ApiError(0,{detail:"Falha ao enviar o arquivo para a API local."}));
      xhr.onabort=()=>reject(new ApiError(0,{detail:"Envio cancelado."}));
      xhr.onload=()=>{
        let body:unknown=xhr.response;
        if(!body||typeof body!=="object"){
          try{body=JSON.parse(xhr.responseText)}catch{body={}}
        }
        if(xhr.status>=200&&xhr.status<300)resolve(body as Entity);
        else reject(new ApiError(xhr.status,body));
      };
      xhr.send(file);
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
