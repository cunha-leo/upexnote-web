import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronLeft, ChevronRight, FileAudio2, LibraryBig, LogOut, RefreshCcw, Settings, ShieldCheck, Wifi, WifiOff } from "lucide-react";
import { AuthGate } from "./components/AuthGate";
import { BrandMark, Wordmark } from "./components/Brand";
import { ErrorNotice, Loading } from "./components/Feedback";
import { useAppearance } from "./lib/appearance";
import { setCsrf, webApi, type AuthSession } from "./lib/api";
import { TranscribeView } from "./views/TranscribeView";
import { LibraryView } from "./views/LibraryView";
import { NotebooksView } from "./views/NotebooksView";
import { SettingsView } from "./views/SettingsView";

type View = "transcribe" | "library" | "notebooks" | "settings";
const NAV: { id: View; label: string; icon: typeof BookOpen }[] = [
  { id:"transcribe", label:"Transcrever", icon:FileAudio2 },
  { id:"library", label:"Biblioteca", icon:LibraryBig },
  { id:"notebooks", label:"Cadernos", icon:BookOpen },
  { id:"settings", label:"Definições", icon:Settings },
];
const LABELS: Record<View,string> = {
  transcribe:"Nova transcrição",library:"Biblioteca",notebooks:"Cadernos",settings:"Definições"
};
const validHash = (): View => {
  const key = window.location.hash.replace(/^#\/?/, "").split("/")[0];
  return NAV.find(x=>x.id===key)?.id ?? "transcribe";
};

export default function App() {
  const appearance = useAppearance();
  const queryClient = useQueryClient();
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [view, setView] = useState<View>(validHash);
  const [collapsed, setCollapsed] = useState(false);
  const [logoutError, setLogoutError] = useState<unknown>(null);
  const [syncCount, setSyncCount] = useState<number | null>(null);
  const workspace = session?.workspaces[0];

  useEffect(() => {
    let active = true;
    webApi.me().then(s=>{
      if (!active) return;
      setCsrf(s.csrf); setSession(s);
    }).catch(()=>{
      if (active) { setCsrf(""); setSession(null); }
    }).finally(()=>{if(active) setBooting(false)});
    return ()=>{active=false};
  }, []);
  useEffect(() => {
    const hashchange=()=>setView(validHash());
    const online=()=>setOffline(!navigator.onLine);
    window.addEventListener("hashchange", hashchange);
    window.addEventListener("online",online);
    window.addEventListener("offline",online);
    return ()=>{
      window.removeEventListener("hashchange",hashchange);
      window.removeEventListener("online",online);
      window.removeEventListener("offline",online);
    };
  }, []);

  // Polling económico: apenas mudanças incrementais, nunca biblioteca inteira.
  // Não persiste texto sensível no localStorage; cache em memória pertence à sessão.
  useEffect(() => {
    if (!session || !workspace) return;
    let active=true;
    let cursor=0;
    async function poll() {
      if (!navigator.onLine) return;
      try {
        const delta=await webApi.changes(workspace!.id,cursor,100);
        if (!active) return;
        if (delta.changes.length>0 && cursor>0) {
          void queryClient.invalidateQueries({queryKey:["entities",session!.user.id,workspace!.id]});
        }
        cursor=delta.next_cursor;
        setSyncCount(cursor);
      } catch { /* estado offline não deve apagar dados ainda visíveis */ }
    }
    void poll();
    const id=window.setInterval(()=>{void poll()},30_000);
    return ()=>{active=false;window.clearInterval(id)};
  },[queryClient,session,workspace?.id]);

  function onAuthenticated(next: AuthSession) {
    queryClient.clear();
    setCsrf(next.csrf);
    setSession(next);
    window.location.hash="transcribe";
    setView("transcribe");
  }
  async function logout() {
    setLogoutError(null);
    try {
      await webApi.logout();
      queryClient.clear(); setCsrf(""); setSession(null);
      window.location.hash="transcribe";
    } catch(e) {setLogoutError(e)}
  }
  function navTo(next:View) {
    setView(next);
    window.location.hash=next;
  }

  if (booting) return <div className="shell"><Loading label="A verificar sessão do UpexNote Web…"/></div>;
  if (!session) return <AuthGate onAuthenticated={onAuthenticated}/>;
  if (!workspace) return <div className="shell"><ErrorNotice error="A sua conta não possui workspace autorizado."/></div>;

  return <div className="shell">
    <header className="titlebar web-titlebar">
      <span className="web-top-product"><BrandMark size={17}/> UpexNote Web</span>
      <span className="tb-title">{LABELS[view]}</span>
      <span className="web-connection" aria-label={offline?"Sem ligação à rede":"Ligação ativa"}>
        {offline?<WifiOff size={13}/>:<Wifi size={13}/>} {offline?"Offline":"API Web"}
      </span>
      <span className="tb-version">Premium · desenvolvimento</span>
    </header>
    <div className="layout">
      <aside className={"sidebar"+(collapsed?" collapsed":"")} aria-label="Navegação principal">
        <div className="sidebar-brand">
          <div className="brand-row">
            <span className="brand-mark"><BrandMark size={23}/></span>
            {!collapsed && <div><Wordmark/><div className="tagline">O conhecimento fica</div></div>}
          </div>
        </div>
        <nav className="nav">
          {!collapsed && <div className="web-nav-group">WORKSPACE</div>}
          {NAV.map(({id,label,icon:Icon})=><button className={"nav-item"+(view===id?" active":"")}
            key={id} title={collapsed?label:undefined} aria-current={view===id?"page":undefined}
            onClick={()=>navTo(id)}><span className="nav-ico"><Icon size={17} strokeWidth={1.75}/></span>
            {!collapsed&&<span>{label}</span>}</button>)}
        </nav>
        <div className="sidebar-foot">
          <button className="nav-item" title={collapsed?"Expandir menu":"Recolher menu"}
            onClick={()=>setCollapsed(v=>!v)}>
            <span className="nav-ico">{collapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</span>
            {!collapsed&&<span className="web-nav-label">Recolher menu</span>}
          </button>
          <div className="web-profile" title={session.user.email}>
            <div className="web-avatar">{session.user.display_name[0]?.toUpperCase()||"U"}</div>
            {!collapsed && <div className="web-profile-meta">
              <strong>{session.user.display_name}</strong>
              <small>{workspace.name}</small>
            </div>}
          </div>
          <button className="nav-item" title="Terminar sessão" aria-label="Sair da conta" onClick={()=>void logout()}>
            <span className="nav-ico"><LogOut size={17}/></span>{!collapsed&&<span className="web-nav-label">Sair da conta</span>}
          </button>
        </div>
      </aside>
      <main className="main" id="main">
        <div className="body web-body">
          {logoutError != null && <ErrorNotice error={logoutError}/>}
          <div className="web-context-strip">
            <span><ShieldCheck size={14}/> Workspace protegido · {workspace.role==="owner"?"Proprietário":workspace.role}</span>
            <span><RefreshCcw size={13}/> {syncCount!==null?"Alterações verificadas":"A preparar cache"}</span>
          </div>
          {view==="transcribe"&&<TranscribeView ws={workspace.id} accountId={session.user.id} onLibrary={()=>navTo("library")}/>}
          {view==="library"&&<LibraryView ws={workspace.id} accountId={session.user.id} onNotebook={()=>navTo("notebooks")}/>}
          {view==="notebooks"&&<NotebooksView ws={workspace.id} accountId={session.user.id}/>}
          {view==="settings"&&<SettingsView session={session} appearance={appearance} onLogout={()=>void logout()}/>}
        </div>
      </main>
    </div>
  </div>;
}
