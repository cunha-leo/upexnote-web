import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronLeft, ChevronRight, LibraryBig, LogOut, MessageCircle, Mic, Palette, PanelLeftClose, PanelLeftOpen, Settings, Wifi, WifiOff } from "lucide-react";
import { AuthGate } from "./components/AuthGate";
import { BrandMark, Wordmark } from "./components/Brand";
import { ErrorNotice, Loading } from "./components/Feedback";
import { useAppearance } from "./lib/appearance";
import { setCsrf, webApi, type AuthSession } from "./lib/api";
import { TranscribeView } from "./views/TranscribeView";
import { LibraryView } from "./views/LibraryView";
import { NotebooksView } from "./views/NotebooksView";
import { SettingsView } from "./views/SettingsView";
import { SupportView } from "./views/SupportView";

type View = "transcribe" | "library" | "notebooks" | "support" | "settings";
const NAV: {id:View; label:string; icon:typeof BookOpen}[] = [
  {id:"transcribe",label:"Transcrever",icon:Mic},
  {id:"library",label:"Biblioteca",icon:LibraryBig},
  {id:"notebooks",label:"Caderno",icon:BookOpen},
  {id:"support",label:"Suporte",icon:MessageCircle},
  {id:"settings",label:"Definições",icon:Settings},
];
const validHash = ():View => {
  const id = location.hash.replace(/^#\/?/,"").split("/")[0];
  return NAV.find(x=>x.id===id)?.id ?? "transcribe";
};

export default function App(){
  const appearance=useAppearance();
  const queryClient=useQueryClient();
  const [booting,setBooting]=useState(true);
  const [session,setSession]=useState<AuthSession|null>(null);
  const [offline,setOffline]=useState(!navigator.onLine);
  const [view,setView]=useState<View>(validHash);
  const [collapsed,setCollapsed]=useState(()=>localStorage.getItem("upexnote-web:sidebar")==="collapsed");
  const [back,setBack]=useState<View[]>([]);
  const [forward,setForward]=useState<View[]>([]);
  const [logoutError,setLogoutError]=useState<unknown>(null);
  const [libraryRequest,setLibraryRequest]=useState<{id:string;preview:boolean;nonce:number}|null>(null);
  const workspace=session?.workspaces[0];

  useEffect(()=>{
    let alive=true;
    webApi.me().then(s=>{if(alive){setCsrf(s.csrf);setSession(s)}})
      .catch(()=>{if(alive){setCsrf("");setSession(null)}})
      .finally(()=>{if(alive)setBooting(false)});
    return()=>{alive=false};
  },[]);
  useEffect(()=>{
    const onHash=()=>setView(validHash());
    const online=()=>setOffline(!navigator.onLine);
    window.addEventListener("hashchange",onHash);
    window.addEventListener("online",online);
    window.addEventListener("offline",online);
    return()=>{
      window.removeEventListener("hashchange",onHash);
      window.removeEventListener("online",online);
      window.removeEventListener("offline",online);
    };
  },[]);
  useEffect(()=>{
    localStorage.setItem("upexnote-web:sidebar",collapsed?"collapsed":"open");
  },[collapsed]);
  // O original Desktop recolhe a sidebar ao abrir Cadernos para ampliar o editor.
  useEffect(()=>{if(view==="notebooks")setCollapsed(true)},[view]);

  // Invalidação incremental das consultas por conta e workspace, não HTML de estado.
  useEffect(()=>{
    if(!session||!workspace)return;
    let alive=true;let cursor=0;
    async function poll(){
      if(!navigator.onLine)return;
      try{
        const change=await webApi.changes(workspace!.id,cursor,100);
        if(!alive)return;
        if(cursor>0&&change.changes.length)
          void queryClient.invalidateQueries({queryKey:["entities",session!.user.id,workspace!.id]});
        cursor=change.next_cursor;
      }catch{/* a rede não deve apagar a interface visível */}
    }
    void poll();
    const timer=setInterval(()=>{void poll()},30000);
    return()=>{alive=false;clearInterval(timer)};
  },[session,workspace?.id,queryClient]);

  function navTo(next:View){
    if(view===next)return;
    setBack(x=>[...x,view]);setForward([]);setView(next);
    location.hash=next;
  }
  function openTranscript(id:string,preview:boolean){
    setLibraryRequest({id,preview,nonce:Date.now()});
    navTo("library");
  }
  function goBack(){
    if(!back.length)return;
    const next=back[back.length-1];
    setBack(x=>x.slice(0,-1));setForward(x=>[view,...x]);setView(next);location.hash=next;
  }
  function goForward(){
    if(!forward.length)return;
    const next=forward[0];
    setForward(x=>x.slice(1));setBack(x=>[...x,view]);setView(next);location.hash=next;
  }
  function onAuthenticated(auth:AuthSession){
    queryClient.clear();setCsrf(auth.csrf);setSession(auth);
    setBack([]);setForward([]);setView("transcribe");location.hash="transcribe";
  }
  async function logout(){
    setLogoutError(null);
    try{
      await webApi.logout();
      queryClient.clear();setCsrf("");setSession(null);
      setBack([]);setForward([]);setView("transcribe");location.hash="transcribe";
    }catch(e){setLogoutError(e)}
  }

  if(booting)return <div className="shell"><Loading label="A verificar sessão…"/></div>;
  if(!session)return <AuthGate onAuthenticated={onAuthenticated}/>;
  if(!workspace)return <div className="shell"><ErrorNotice error="A conta não possui workspace autorizado."/></div>;

  return <div className="shell desktop-parity-shell">
    <header className="titlebar desktop-parity-titlebar">
      <div className="desktop-title-nav">
        <button className="web-title-arrow" onClick={goBack} disabled={!back.length} aria-label="Voltar" title="Voltar"><ChevronLeft size={17}/></button>
        <button className="web-title-arrow" onClick={goForward} disabled={!forward.length} aria-label="Avançar" title="Avançar"><ChevronRight size={17}/></button>
      </div>
      <span className="tb-title">UpexNote</span>
      <span className="desktop-title-spacer"/>
      <span className="desktop-connection" title={offline?"Sem conexão":"Conectado à API Web"}>{offline?<WifiOff size={13}/>:<Wifi size={13}/>}</span>
      <span className="tb-version">Web · homologação</span>
    </header>
    <div className="layout">
      <aside className={"sidebar"+(collapsed?" collapsed":"")} aria-label="Navegação principal">
        <div className="sidebar-brand">
          {collapsed?<span className="brand-mark"><BrandMark size={22}/></span>
          :<div className="brand-row">
            <span className="brand-mark"><BrandMark size={22}/></span>
            <div><Wordmark/><div className="tagline">Transcreva, organize e explore.</div></div>
          </div>}
        </div>
        <nav className="nav">
          {NAV.filter(x=>x.id!=="settings").map(({id,label,icon:Icon})=>
            <button key={id} className={"nav-item"+(view===id?" active":"")} title={label}
              aria-current={view===id?"page":undefined} onClick={()=>navTo(id)}>
              <span className="nav-ico"><Icon size={16} strokeWidth={1.75}/></span>
              {!collapsed&&<span>{label}</span>}
            </button>)}
          <button className={"nav-item"+(view==="settings"?" active":"")} title="Definições"
            aria-current={view==="settings"?"page":undefined} onClick={()=>navTo("settings")}>
            <span className="nav-ico"><Settings size={16} strokeWidth={1.75}/></span>
            {!collapsed&&<span>Definições</span>}
          </button>
        </nav>
        <div className="sidebar-foot">
          <button className="nav-item" title="Aparência" onClick={()=>navTo("settings")}>
            <span className="nav-ico"><Palette size={16} strokeWidth={1.75}/></span>{!collapsed&&<span>Aparência</span>}
          </button>
          <button className="nav-item" title={collapsed?"Expandir menu":"Recolher menu"} onClick={()=>setCollapsed(v=>!v)}>
            <span className="nav-ico">{collapsed?<PanelLeftOpen size={16} strokeWidth={1.75}/>:<PanelLeftClose size={16} strokeWidth={1.75}/>}</span>
            {!collapsed&&<span>Recolher</span>}
          </button>
          <div className="desktop-profile-wrap">
            <div className="web-profile" title={session.user.email}>
              <div className="web-avatar">{session.user.display_name[0]?.toUpperCase()??"U"}</div>
              {!collapsed&&<div className="web-profile-meta">
                <strong>{session.user.display_name}</strong><small>{session.user.email}</small>
                <span className="desktop-account-role">{workspace.role==="owner"?"Proprietário":workspace.role}</span>
              </div>}
              <button className="desktop-profile-signout" title="Sair da conta" aria-label="Sair da conta" onClick={()=>void logout()}>
                <LogOut size={14}/>
              </button>
            </div>
          </div>
          {!collapsed&&<div className="sidebar-meta">© {new Date().getFullYear()} UpexFlow · upexflow.com</div>}
        </div>
      </aside>
      <main className="main" id="main">
        <div className="body desktop-parity-body">
          {logoutError!=null&&<ErrorNotice error={logoutError}/>}
          <div className={"view-pane"+(view==="transcribe"?"":" hidden")}>
            <TranscribeView ws={workspace.id} accountId={session.user.id}
              onOpenTranscript={openTranscript}/>
          </div>
          <div className={"view-pane"+(view==="library"?"":" hidden")}>
            <LibraryView ws={workspace.id} accountId={session.user.id}
              onNotebook={()=>navTo("notebooks")} openRequest={libraryRequest}
              onOpenRequestHandled={()=>setLibraryRequest(null)}/>
          </div>
          <div className={"view-pane"+(view==="notebooks"?"":" hidden")}>
            <NotebooksView ws={workspace.id} accountId={session.user.id}/>
          </div>
          <div className={"view-pane"+(view==="support"?"":" hidden")}>
            <SupportView/>
          </div>
          <div className={"view-pane"+(view==="settings"?"":" hidden")}>
            <SettingsView appearance={appearance} ws={workspace.id} accountId={session.user.id}/>
          </div>
        </div>
      </main>
    </div>
  </div>;
}
