import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bold, BookOpen, ChevronDown, ChevronRight, Download, FileText, FolderOpen, Heading2,
  History, Italic, Link2, List, ListOrdered, MessageSquarePlus, PanelRight,
  Plus, Tag, Trash2, Underline, Highlighter, Pilcrow, Pencil
} from "lucide-react";
import { ErrorNotice, Loading } from "../components/Feedback";
import { RichNoteView } from "../components/RichNoteView";
import { type Entity, isConflict, webApi } from "../lib/api";

type PanelTab="annotations"|"references"|"links"|"glossary"|"export"|"versions";
const TABS:{id:PanelTab;title:string;icon:typeof BookOpen}[]=[
  {id:"annotations",title:"Anotações",icon:MessageSquarePlus},
  {id:"references",title:"Referências",icon:Link2},
  {id:"links",title:"Ligações",icon:Tag},
  {id:"glossary",title:"Glossário",icon:BookOpen},
  {id:"export",title:"Exportar",icon:Download},
  {id:"versions",title:"Versões",icon:History},
];
const idIn=(items:Entity[],id:string|null)=>items.find(x=>x.id===id);
const safeName=(name:string)=>name.replace(/[\\/:*?"<>|]/g,"-").slice(0,100)||"nota";

export function NotebooksView({ws,accountId}:{ws:string;accountId:string}){
  const qc=useQueryClient();
  const collectionsQuery=useQuery({queryKey:["entities",accountId,ws,"notebook.collection"],
    queryFn:()=>webApi.list(ws,{kind:"notebook.collection",limit:50})});
  const notesQuery=useQuery({queryKey:["entities",accountId,ws,"notebook.note"],
    queryFn:()=>webApi.list(ws,{kind:"notebook.note",limit:50})});
  const collections=collectionsQuery.data?.items??[];
  const notes=notesQuery.data?.items??[];
  const [expanded,setExpanded]=useState<Set<string>>(new Set());
  const [selectedNoteId,setSelectedNoteId]=useState<string|null>(null);
  const selected=idIn(notes,selectedNoteId);
  const [draftRevision,setDraftRevision]=useState<number|null>(null);
  const [noteTitle,setNoteTitle]=useState("");
  const [body,setBody]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);
  const [richMode,setRichMode]=useState(false);
  const [createOpen,setCreateOpen]=useState(false);
  const [newName,setNewName]=useState("");
  const [parentId,setParentId]=useState<string|null>(null);
  const [panelOpen,setPanelOpen]=useState(true);
  const [panelTab,setPanelTab]=useState<PanelTab>("annotations");
  const [sidebarWidth,setSidebarWidth]=useState(280);
  const [panelWidth,setPanelWidth]=useState(260);
  const [noteAction,setNoteAction]=useState("");
  const [refTitle,setRefTitle]=useState("");
  const [refUrl,setRefUrl]=useState("");
  const [glossTerm,setGlossTerm]=useState("");
  const [glossBody,setGlossBody]=useState("");
  const editor=useRef<HTMLTextAreaElement|null>(null);

  const annotations=useQuery({queryKey:["entities",accountId,ws,"annotation",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.annotation",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const references=useQuery({queryKey:["entities",accountId,ws,"reference",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.reference",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const glossary=useQuery({queryKey:["entities",accountId,ws,"glossary",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.glossary",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});

  useEffect(()=>{
    if(collections.length&&expanded.size===0)
      setExpanded(new Set(collections.filter(x=>!x.parent_id).map(x=>x.id)));
  },[collectionsQuery.dataUpdatedAt]); // inicialização da árvore após carregar
  useEffect(()=>{
    setNoteTitle(selected?.title??"");setBody(selected?.body??"");
    setDraftRevision(selected?.revision??null);setSaved(false);setError(null);
    setRichMode(Boolean(selected?.body?.trim()));
    // não rebasear silenciosamente durante edição; atualizar só ao selecionar
  },[selectedNoteId]);

  function beginResize(which:"tree"|"panel",down:MouseEvent<HTMLDivElement>){
    down.preventDefault();
    const x=down.clientX;
    const start=which==="tree"?sidebarWidth:panelWidth;
    const min=which==="tree"?200:220,max=which==="tree"?480:460;
    const move=(event:globalThis.MouseEvent)=>{
      const delta=which==="tree"?event.clientX-x:x-event.clientX;
      const next=Math.max(min,Math.min(max,start+delta));
      if(which==="tree")setSidebarWidth(next);else setPanelWidth(next);
    };
    const finish=()=>{window.removeEventListener("mousemove",move);window.removeEventListener("mouseup",finish)};
    window.addEventListener("mousemove",move);window.addEventListener("mouseup",finish);
  }

  async function createCollection(e:FormEvent){
    e.preventDefault();if(busy||!newName.trim())return;
    setBusy(true);setError(null);
    try{
      const created=await webApi.create(ws,{kind:"notebook.collection",title:newName.trim(),body:"",
        parent_id:parentId,attributes:{kind:parentId?"section":"notebook"}});
      setExpanded(x=>new Set([...x,created.id,...(parentId?[parentId]:[])]));
      setCreateOpen(false);setNewName("");setParentId(null);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  async function createNote(collectionId:string){
    if(busy)return;
    setBusy(true);setError(null);
    try{
      const created=await webApi.create(ws,{kind:"notebook.note",title:"Nova nota",body:"",
        parent_id:collectionId,attributes:{}});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSelectedNoteId(created.id);
      setDraftRevision(created.revision);setNoteTitle(created.title);setBody("");setSaved(false);setRichMode(false);
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  async function saveNote(e:FormEvent){
    e.preventDefault();if(!selected||busy)return;
    setBusy(true);setError(null);
    try{
      const update=await webApi.update(ws,{...selected,revision:draftRevision??selected.revision},
        {title:noteTitle.trim()||"Nota sem título",body});
      setDraftRevision(update.revision);setSaved(true);setRichMode(Boolean(body.trim()));
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
    }catch(e){
      setError(isConflict(e)?"Conflito: existe outra revisão desta nota no servidor. Seu texto não foi sobrescrito; copie-o antes de recarregar.":e);
    }finally{setBusy(false)}
  }
  async function deleteNote(item:Entity){
    if(!window.confirm("Excluir a nota selecionada? Esta ação gera uma exclusão lógica sincronizável."))return;
    setBusy(true);setError(null);
    try{
      await webApi.remove(ws,item);setSelectedNoteId(null);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  function wrapSelected(before:string,after=before,atStart=false){
    if(richMode){setRichMode(false);window.setTimeout(()=>editor.current?.focus(),0);return}
    const input=editor.current;if(!input)return;
    const start=input.selectionStart,end=input.selectionEnd;
    const value=input.value;
    const startOfLine=atStart?value.lastIndexOf("\n",start-1)+1:start;
    const content=value.slice(startOfLine,end);
    const next=value.slice(0,startOfLine)+before+content+after+value.slice(end);
    setBody(next);setSaved(false);
    requestAnimationFrame(()=>{input.focus();input.setSelectionRange(startOfLine+before.length,end+before.length)});
  }
  async function createAux(kind:"notebook.annotation"|"notebook.reference"|"notebook.glossary",title:string,bodyText:string,attributes:Record<string,unknown>={}){
    if(!selected||busy)return;
    setBusy(true);setError(null);
    try{
      await webApi.create(ws,{kind,title,body:bodyText,source_id:selected.id,attributes});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setNoteAction("");setRefTitle("");setRefUrl("");setGlossTerm("");setGlossBody("");
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  function exportMarkdown(){
    if(!selected)return;
    const contents="# "+noteTitle+"\n\n"+body+"\n";
    const blob=new Blob([contents],{type:"text/markdown;charset=utf-8"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");
    a.href=url;a.download=safeName(noteTitle)+".md";a.click();URL.revokeObjectURL(url);
  }

  const byParent=(id:string|null)=>collections.filter(c=>c.parent_id===id);
  const node=(c:Entity,depth=0):React.ReactNode=>{
    if(depth>12)return null;
    const expandedNow=expanded.has(c.id);
    return <div className="nb-node" key={c.id} style={{marginLeft:depth*12}}>
      <div className="nb-node-row">
        <button className="nb-node-toggle" title={expandedNow?"Recolher":"Expandir"}
          onClick={()=>setExpanded(xs=>{const n=new Set(xs);if(n.has(c.id))n.delete(c.id);else n.add(c.id);return n})}>
          {expandedNow?<ChevronDown size={14}/>:<ChevronRight size={14}/>}
        </button>
        <span className="nb-node-title">{c.title}</span>
        <span className="nb-node-kind">{String(c.attributes.kind??"notebook")}</span>
        <span className="nb-node-actions">
          <button className="nb-icon-btn" title="Nova nota" onClick={()=>void createNote(c.id)}><Plus size={13}/></button>
          <button className="nb-icon-btn" title="Nova seção" onClick={()=>{setParentId(c.id);setCreateOpen(true);}}><FolderOpen size={13}/></button>
        </span>
      </div>
      {expandedNow&&<div className="nb-node-children">
        {notes.filter(n=>n.parent_id===c.id).map(n=>
          <div className="nb-note-row-wrap" key={n.id} style={{marginLeft:12}}>
            <button className={"nb-note-row"+(selectedNoteId===n.id?" active":"")}
              onClick={()=>setSelectedNoteId(n.id)}>
              <span className="desktop-sticky-icon">▤</span>
              <span>{n.title||"Nota sem título"}</span>
            </button>
            <span className="nb-note-row-actions">
              <button className="nb-icon-btn" title="Editar nota" onClick={()=>{setSelectedNoteId(n.id);setRichMode(false)}}>
                <Pencil size={13}/></button>
              <button className="nb-icon-btn nb-icon-danger" title="Excluir nota"
                onClick={()=>void deleteNote(n)}><Trash2 size={13}/></button>
            </span>
          </div>)}
        {byParent(c.id).map(c2=>node(c2,depth+1))}
      </div>}
    </div>;
  };

  return <div className="nb-workspace desktop-notebook">
    <div className="nb-sidebar" style={{width:sidebarWidth,flex:`0 0 ${sidebarWidth}px`}}>
      <div className="nb-sidebar-header"><h3>Caderno</h3>
        <button className="nb-icon-btn" title="Novo Caderno" onClick={()=>{setParentId(null);setCreateOpen(v=>!v)}}><Plus size={14}/></button>
      </div>
      {createOpen&&<form className="desktop-create-collection" onSubmit={e=>void createCollection(e)}>
        <label htmlFor="new-collection">{parentId?"Nova seção":"Novo Caderno"}</label>
        <div className="row"><input id="new-collection" autoFocus required value={newName} maxLength={260}
          placeholder="Nome..." onChange={e=>setNewName(e.currentTarget.value)}/>
          <button type="submit" disabled={busy||!newName.trim()} title="Criar Caderno"><Plus size={15}/></button>
          <button className="secondary" type="button" onClick={()=>{setCreateOpen(false);setNewName("")}}>×</button>
        </div>
      </form>}
      {collectionsQuery.isLoading?<Loading label="A carregar árvore…"/>:
        collectionsQuery.error?<ErrorNotice error={collectionsQuery.error}/>:
        collections.length?<div className="nb-tree">
          {byParent(null).map(c=>node(c))}
          {collections.filter(c=>c.parent_id&&!collections.some(p=>p.id===c.parent_id)).map(c=>node(c))}
        </div>:<div className="nb-empty">Nenhum Caderno. Clique em + para criar o primeiro.</div>}
      {collectionsQuery.data?.next_cursor&&<div className="nb-side-hint">Há mais coleções no servidor; a paginação completa está pendente.</div>}
    </div>
    <div className="nb-resizer" title="Arraste para redimensionar a árvore" onMouseDown={e=>beginResize("tree",e)}/>
    <div className="nb-editor">
      {error!=null&&<ErrorNotice error={error}/>}
      {!selected?<div className="nb-empty nb-editor-empty">Selecione uma nota na árvore à esquerda.</div>
      :<form className="nb-note-editor" onSubmit={e=>void saveNote(e)}>
        <div className="nb-note-toprow">
          <input aria-label="Título da nota" className="nb-note-title-input" value={noteTitle} maxLength={260}
            onChange={e=>{setNoteTitle(e.currentTarget.value);setSaved(false)}}/>
          <button type="button" className="nb-icon-btn" title={panelOpen?"Ocultar painel lateral":"Mostrar painel lateral"}
            onClick={()=>setPanelOpen(v=>!v)}><PanelRight size={15}/></button>
          <button type="button" className="nb-icon-btn nb-icon-danger" title="Excluir nota"
            onClick={()=>void deleteNote(selected)}><Trash2 size={14}/></button>
        </div>
        <div className="nb-toolbar desktop-notebook-toolbar">
          <button type="button" title="Negrito" onClick={()=>wrapSelected("**")}><Bold size={14}/></button>
          <button type="button" title="Itálico" onClick={()=>wrapSelected("*")}><Italic size={14}/></button>
          <button type="button" title="Sublinhado — editor rico pendente" disabled><Underline size={14}/></button>
          <button type="button" title="Realce — editor rico pendente" disabled><Highlighter size={14}/></button>
          <span className="nb-toolbar-sep"/>
          <button type="button" title="Título H2" onClick={()=>wrapSelected("## ","",true)}><Heading2 size={14}/></button>
          <button type="button" title="Parágrafo" disabled><Pilcrow size={14}/></button>
          <span className="nb-toolbar-sep"/>
          <button type="button" title="Lista com marcadores" onClick={()=>wrapSelected("- ","",true)}><List size={14}/></button>
          <button type="button" title="Lista numerada" onClick={()=>wrapSelected("1. ","",true)}><ListOrdered size={14}/></button>
          <span className="nb-toolbar-sep"/>
          <button type="button" className="desktop-save-version-btn" title="Versões persistidas ainda não disponíveis" disabled>
            <History size={14}/> Salvar versão</button>
        </div>
        <div className="nb-editor-row">
          {richMode&&body.trim()
            ?<RichNoteView body={body} onEdit={()=>{setRichMode(false);window.setTimeout(()=>editor.current?.focus(),0)}}/>
            :<textarea ref={editor} aria-label="Editor da nota" className="nb-note-body-rich desktop-note-textarea"
              value={body} maxLength={500000} onChange={e=>{setBody(e.currentTarget.value);setSaved(false)}}/>}
          {panelOpen&&<div className="nb-resizer" title="Arraste para redimensionar painel" onMouseDown={e=>beginResize("panel",e)}/>}
          {panelOpen&&<div className="nb-side-panel" style={{width:panelWidth,flex:`0 0 ${panelWidth}px`}}>
            <div className="nb-side-tabs">{TABS.map(({id,title,icon:Icon})=>
              <button type="button" key={id} title={title} aria-label={title}
                className={panelTab===id?"active":""} onClick={()=>setPanelTab(id)}>
                <Icon size={15}/></button>)}</div>
            <div className="nb-side-body">
              {panelTab==="annotations"&&<>
                <p className="nb-side-hint">Selecione um trecho da nota para comentar.</p>
                {annotations.isLoading?<Loading/>:annotations.data?.items.length?
                  annotations.data.items.map(a=><article key={a.id} className="desktop-side-item">{a.body}</article>)
                  :<p className="nb-side-hint">Ainda não há anotações nesta nota.</p>}
                <textarea aria-label="Nova anotação" value={noteAction} onChange={e=>setNoteAction(e.currentTarget.value)}
                  placeholder="Adicionar anotação…"/>
                <button type="button" disabled={!noteAction.trim()||busy}
                  onClick={()=>void createAux("notebook.annotation","Anotação",noteAction)}>Adicionar anotação</button>
              </>}
              {panelTab==="references"&&<>
                <h4>Referências</h4>
                <input aria-label="Título de referência" placeholder="Título" value={refTitle}
                  onChange={e=>setRefTitle(e.currentTarget.value)}/>
                <input aria-label="URL de referência" placeholder="URL (https://...)" type="url" value={refUrl}
                  onChange={e=>setRefUrl(e.currentTarget.value)}/>
                <button type="button" disabled={busy||!refTitle.trim()||!refUrl.startsWith("https://")}
                  onClick={()=>void createAux("notebook.reference",refTitle,refUrl,{url:refUrl})}>Adicionar referência</button>
                {references.data?.items.map(a=><article key={a.id} className="desktop-side-item">
                  <strong>{a.title}</strong><span>{a.body}</span></article>)}
              </>}
              {panelTab==="links"&&<>
                <div className="desktop-link-choice"><select aria-label="Escolher uma nota para ligar" disabled>
                  <option>Escolher uma nota...</option>
                  {notes.filter(n=>n.id!==selected.id).map(n=><option key={n.id} value={n.id}>{n.title}</option>)}
                </select><button type="button" disabled>Ligar</button></div>
                <h4 className="desktop-side-subheading">ESTA NOTA LIGA PARA</h4>
                <p className="nb-side-hint">Sem ligações ainda.</p>
                <h4 className="desktop-side-subheading">NOTAS QUE LIGAM PARA ESTA (BACKLINKS)</h4>
                <p className="nb-side-hint">Sem ligações ainda.</p>
              </>}
              {panelTab==="glossary"&&<>
                <input aria-label="Nova palavra-chave" placeholder="Nova palavra-chave" disabled/>
                <button type="button" disabled><Tag size={13}/> Adicionar</button>
                <div className="desktop-glossary-header"><input aria-label="Termo" value={glossTerm}
                  placeholder="Termo" onChange={e=>setGlossTerm(e.currentTarget.value)}/>
                  <button type="button" className="secondary" disabled title="Consulta de dicionário ainda não disponível">
                    <BookOpen size={15}/></button></div>
                <textarea aria-label="Definição" value={glossBody} placeholder="Definição"
                  onChange={e=>setGlossBody(e.currentTarget.value)}/>
                <input aria-label="Idioma opcional" placeholder="Idioma (opcional)" disabled/>
                <button type="button" disabled={busy||!glossTerm.trim()||!glossBody.trim()}
                  onClick={()=>void createAux("notebook.glossary",glossTerm,glossBody)}>Adicionar ao glossário</button>
                {glossary.data?.items.length?glossary.data.items.map(a=><article key={a.id} className="desktop-side-item">
                  <strong>{a.title}</strong><span>{a.body}</span></article>):
                  <p className="nb-side-hint">Ainda não há entradas de glossário nesta nota.</p>}
              </>}
              {panelTab==="export"&&<>
                <p className="nb-side-hint">Escolha as camadas a incluir:</p>
                {["Corpo da nota","Anotações","Referências","Glossário e palavras-chave","Ligações entre notas","Proveniência (transcript/prévia)"].map((x,i)=>
                  <label key={x} className="desktop-export-check">
                    <input type="checkbox" defaultChecked={i===0} disabled={i!==0}/>{x}</label>)}
                <div className="desktop-export-box"><strong><FileText size={15}/> Exportar (.zip)</strong>
                  <p>Gera um pacote com as camadas escolhidas e pergunta onde guardar:</p>
                  <ul><li>Um .md com o conteúdo exato da nota</li>
                      <li>Um .docx formatado</li>
                      <li>Um prompt em .md pronto para outra ferramenta de IA</li></ul>
                  <button type="button" onClick={exportMarkdown}><Download size={14}/> Exportar .md</button>
                  <small>O pacote ZIP/DOCX ainda não está implementado no Web.</small>
                </div>
              </>}
              {panelTab==="versions"&&<>
                <p className="nb-side-hint">Ainda não há versões guardadas desta nota.</p>
                <p className="nb-side-hint">Revisão atual na API: {selected.revision}.</p>
              </>}
            </div>
          </div>}
        </div>
        {!richMode&&<div className="desktop-note-bottom">
          <button type="submit" disabled={busy}>{busy?"Salvando…":"Salvar nota"}</button>
          <span className="muted">{saved?"Alterações guardadas":`Revisão ${draftRevision??selected.revision}`}</span>
        </div>}
      </form>}
      {notesQuery.error&&<ErrorNotice error={notesQuery.error}/>}
    </div>
  </div>;
}
