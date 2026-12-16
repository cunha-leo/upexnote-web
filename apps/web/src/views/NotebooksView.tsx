import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bold, BookOpen, ChevronDown, ChevronRight, Download, FileText, FolderOpen, Heading2,
  History, Italic, Link2, List, ListOrdered, MessageSquarePlus, PanelRight,
  PanelLeftClose, PanelLeftOpen, Plus, Tag, Trash2, Underline, Highlighter, Pilcrow, Pencil
} from "lucide-react";
import { ErrorNotice, Loading } from "../components/Feedback";
import { RichTextEditor, markdownFromEditor, hydrateEditor } from "../components/RichTextEditor";
import type { ExportSections } from "../lib/exportNote";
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
    queryFn:()=>webApi.listAll(ws,"notebook.collection")});
  const notesQuery=useQuery({queryKey:["entities",accountId,ws,"notebook.note"],
    queryFn:()=>webApi.listAll(ws,"notebook.note")});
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
  const [treeOpen,setTreeOpen]=useState(true);
  const [formatting,setFormatting]=useState<Record<string,boolean>>({});
  const [exportLayers,setExportLayers]=useState<ExportSections>({
    body:true,annotations:true,references:true,glossary:true,links:true,provenance:true,
  });
  const [exportBusy,setExportBusy]=useState(false);
  const [exportError,setExportError]=useState("");
  const [linkTarget,setLinkTarget]=useState("");
  const [keyword,setKeyword]=useState("");
  const [restoringVersion,setRestoringVersion]=useState<string|null>(null);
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
  const editor=useRef<HTMLDivElement>(null);

  const annotations=useQuery({queryKey:["entities",accountId,ws,"annotation",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.annotation",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const references=useQuery({queryKey:["entities",accountId,ws,"reference",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.reference",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const glossary=useQuery({queryKey:["entities",accountId,ws,"glossary",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.glossary",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const links=useQuery({queryKey:["entities",accountId,ws,"links",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.link",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const allLinks=useQuery({queryKey:["entities",accountId,ws,"all-links"],
    queryFn:()=>webApi.listAll(ws,"notebook.link"),enabled:!!selectedNoteId});
  const keywords=useQuery({queryKey:["entities",accountId,ws,"keywords",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.keyword",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});
  const versions=useQuery({queryKey:["entities",accountId,ws,"versions",selectedNoteId],
    queryFn:()=>webApi.list(ws,{kind:"notebook.version",source_id:selectedNoteId!,limit:50}),enabled:!!selectedNoteId});

  useEffect(()=>{
    if(collections.length&&expanded.size===0)
      setExpanded(new Set(collections.filter(x=>!x.parent_id).map(x=>x.id)));
  },[collectionsQuery.dataUpdatedAt]); // inicialização da árvore após carregar
  useEffect(()=>{
    setNoteTitle(selected?.title??"");setBody(selected?.body??"");
    setDraftRevision(selected?.revision??null);setSaved(false);setError(null);
    setRestoringVersion(null);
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
      setDraftRevision(created.revision);setNoteTitle(created.title);setBody("");setSaved(false);
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  async function saveNote(e:FormEvent){
    e.preventDefault();if(!selected||busy)return;
    setBusy(true);setError(null);
    try{
      const content=editor.current?markdownFromEditor(editor.current):body;
      const update=await webApi.update(ws,{...selected,revision:draftRevision??selected.revision},
        {title:noteTitle.trim()||"Nota sem título",body:content});
      setBody(content);setDraftRevision(update.revision);setSaved(true);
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
  function refreshFormatting(){
    const node=editor.current;
    if(!node)return;
    const selection=window.getSelection();
    if(!selection?.anchorNode||!node.contains(selection.anchorNode))return;
    const names=["bold","italic","underline","insertUnorderedList","insertOrderedList"];
    const active:Record<string,boolean>={};
    for(const name of names){
      try{active[name]=document.queryCommandState(name)}catch{active[name]=false}
    }
    try{
      active["heading"]=String(document.queryCommandValue("formatBlock")).toLowerCase().includes("h2");
      const highlight=String(document.queryCommandValue("hiliteColor")).toLowerCase();
      active["hiliteColor"]=highlight==="rgb(254, 240, 138)"||highlight==="#fef08a";
    }catch{active["heading"]=false;active["hiliteColor"]=false}
    setFormatting(active);
  }
  function exec(command:string,value?:string){
    const node=editor.current;
    if(!node)return;
    node.focus({preventScroll:true});
    const ok=document.execCommand(command,false,value);
    if(ok){
      setBody(markdownFromEditor(node));setSaved(false);
    }
    refreshFormatting();
  }
  useEffect(()=>{
    const update=()=>refreshFormatting();
    document.addEventListener("selectionchange",update);
    return()=>document.removeEventListener("selectionchange",update);
  },[]);
  async function saveVersion(){
    if(!selected||busy)return;
    setBusy(true);setError(null);
    try{
      const latest=editor.current?markdownFromEditor(editor.current):body;
      await webApi.create(ws,{kind:"notebook.version",
        title:noteTitle.trim()||selected.title,body:latest,source_id:selected.id,
        attributes:{note_revision:draftRevision??selected.revision}});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  function restoreVersion(item:Entity){
    const box=editor.current;
    if(box)hydrateEditor(box,item.body);
    setBody(item.body);setSaved(false);
    setRestoringVersion(item.id);
    setPanelTab("versions");
  }
  async function exportZip(){
    if(!selected||exportBusy)return;
    setExportBusy(true);setExportError("");
    try{
      const {exportNoteZip}=await import("../lib/exportNote");
      await exportNoteZip({
        note:selected,title:noteTitle,markdown:editor.current?markdownFromEditor(editor.current):body,
        sections:exportLayers,annotations:annotations.data?.items??[],
        references:references.data?.items??[],glossary:glossary.data?.items??[],
        keywords:keywords.data?.items??[],links:links.data?.items??[],
      });
    }catch(e){setExportError(e instanceof Error?e.message:"Não foi possível exportar ZIP.")}
    finally{setExportBusy(false)}
  }
  async function createAux(kind:"notebook.annotation"|"notebook.reference"|"notebook.glossary"|"notebook.keyword"|"notebook.link",title:string,bodyText:string,attributes:Record<string,unknown>={}){
    if(!selected||busy)return;
    setBusy(true);setError(null);
    try{
      await webApi.create(ws,{kind,title,body:bodyText,source_id:selected.id,attributes});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setNoteAction("");setRefTitle("");setRefUrl("");setGlossTerm("");setGlossBody("");
      setKeyword("");setLinkTarget("");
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
              <button className="nb-icon-btn" title="Editar nota" onClick={()=>{setSelectedNoteId(n.id);editor.current?.focus()}}>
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
    {!treeOpen&&<button className="nb-tree-reopen" type="button" title="Mostrar árvore do Caderno"
      aria-label="Mostrar árvore do Caderno" onClick={()=>setTreeOpen(true)}>
      <PanelLeftOpen size={18}/></button>}
    {treeOpen&&<div className="nb-sidebar" style={{width:sidebarWidth,flex:`0 0 ${sidebarWidth}px`}}>
      <div className="nb-sidebar-header"><h3>Caderno</h3>
        <div className="row">
          <button className="nb-icon-btn" type="button" title="Novo Caderno"
            onClick={()=>{setParentId(null);setCreateOpen(v=>!v)}}><Plus size={14}/></button>
          <button className="nb-icon-btn" type="button" title="Recolher árvore do Caderno"
            aria-label="Recolher árvore do Caderno" onClick={()=>setTreeOpen(false)}>
            <PanelLeftClose size={17}/></button>
        </div>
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
      {collectionsQuery.data?.next_cursor&&<div className="nb-side-hint">A árvore excede o limite atual de 2.000 registros. Algumas coleções não estão visíveis.</div>}
    </div>}
    {treeOpen&&<div className="nb-resizer" title="Arraste para redimensionar a árvore"
      onMouseDown={e=>beginResize("tree",e)}/>}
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
        <div className="nb-toolbar desktop-notebook-toolbar"
          onMouseDown={event=>{if((event.target as HTMLElement).closest("button"))event.preventDefault()}}>
          <button type="button" title="Negrito" aria-label="Negrito"
            aria-pressed={!!formatting.bold} onClick={()=>exec("bold")}><Bold size={16}/></button>
          <button type="button" title="Itálico" aria-label="Itálico"
            aria-pressed={!!formatting.italic} onClick={()=>exec("italic")}><Italic size={16}/></button>
          <button type="button" title="Sublinhado" aria-label="Sublinhado"
            aria-pressed={!!formatting.underline} onClick={()=>exec("underline")}><Underline size={16}/></button>
          <button type="button" title="Realce" aria-label="Realce"
            aria-pressed={!!formatting.hiliteColor} onClick={()=>exec("hiliteColor","#fef08a")}>
            <Highlighter size={16}/></button>
          <span className="nb-toolbar-sep"/>
          <button type="button" title="Título H2" aria-label="Título H2"
            aria-pressed={!!formatting.heading} onClick={()=>exec("formatBlock","H2")}><Heading2 size={16}/></button>
          <button type="button" title="Parágrafo" aria-label="Parágrafo"
            onClick={()=>exec("formatBlock","P")}><Pilcrow size={16}/></button>
          <span className="nb-toolbar-sep"/>
          <button type="button" title="Lista com marcadores" aria-label="Lista com marcadores"
            aria-pressed={!!formatting.insertUnorderedList} onClick={()=>exec("insertUnorderedList")}>
            <List size={16}/></button>
          <button type="button" title="Lista numerada" aria-label="Lista numerada"
            aria-pressed={!!formatting.insertOrderedList} onClick={()=>exec("insertOrderedList")}>
            <ListOrdered size={16}/></button>
          <span className="nb-toolbar-sep"/>
          <button type="button" className="desktop-save-version-btn" title="Salvar versão"
            disabled={busy} onClick={()=>void saveVersion()}>
            <History size={15}/> Salvar versão</button>
        </div>
        <div className="nb-editor-row">
          <RichTextEditor key={selected.id} initial={selected.body}
            editorRef={editor} onChange={text=>{setBody(text);setSaved(false)}}/>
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
                <div className="desktop-link-choice">
                  <select aria-label="Escolher uma nota para ligar" value={linkTarget}
                    onChange={e=>setLinkTarget(e.target.value)}>
                    <option value="">Escolher uma nota...</option>
                    {notes.filter(n=>n.id!==selected.id).map(n=><option key={n.id} value={n.id}>{n.title}</option>)}
                  </select>
                  <button type="button" disabled={!linkTarget||busy}
                    onClick={()=>void createAux("notebook.link",idIn(notes,linkTarget)?.title??"Nota vinculada",
                      linkTarget,{target_id:linkTarget})}>Ligar</button>
                </div>
                <h4 className="desktop-side-subheading">ESTA NOTA LIGA PARA</h4>
                {links.data?.items.length?links.data.items.map(link=>
                  <button type="button" className="secondary" key={link.id}
                    onClick={()=>setSelectedNoteId(String(link.attributes.target_id??link.body))}>
                    {link.title}</button>):<p className="nb-side-hint">Sem ligações ainda.</p>}
                <h4 className="desktop-side-subheading">NOTAS QUE LIGAM PARA ESTA (BACKLINKS)</h4>
                {allLinks.data?.items.filter(link=>link.attributes.target_id===selected.id).length
                  ?allLinks.data!.items.filter(link=>link.attributes.target_id===selected.id).map(link=>
                    <button className="secondary" type="button" key={link.id}
                      onClick={()=>setSelectedNoteId(link.source_id)}>
                      {idIn(notes,link.source_id??"")?.title??"Nota de origem"}</button>)
                  :<p className="nb-side-hint">Sem ligações ainda.</p>}
              </>}
              {panelTab==="glossary"&&<>
                <input aria-label="Nova palavra-chave" placeholder="Nova palavra-chave"
                  value={keyword} onChange={e=>setKeyword(e.target.value)} />
                <button type="button" disabled={!keyword.trim()||busy}
                  onClick={()=>void createAux("notebook.keyword",keyword.trim(),keyword.trim())}>
                  <Tag size={13}/> Adicionar</button>
                {keywords.data?.items.map(item=><span key={item.id} className="badge">{item.title}</span>)}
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
                <p className="nb-side-hint">Escolha as camadas a incluir no pacote:</p>
                {([
                  ["body","Corpo da nota"],["annotations","Anotações"],
                  ["references","Referências"],["glossary","Glossário"],
                  ["links","Ligações entre notas"],["provenance","Proveniência (transcript/prévia)"],
                ] as const).map(([key,label])=>
                  <label key={key} className="desktop-export-check">
                    <input type="checkbox" checked={exportLayers[key]}
                      onChange={e=>setExportLayers(old=>({...old,[key]:e.target.checked}))}/>
                    {label}</label>)}
                <div className="desktop-export-box">
                  <strong><FileText size={15}/> Exportar pacote (.zip)</strong>
                  <p>Inclui as camadas selecionadas. O documento principal contém um .docx formatado, um .md e um prompt para IA.</p>
                  <button type="button" disabled={exportBusy||!Object.values(exportLayers).some(Boolean)}
                    onClick={()=>void exportZip()}><Download size={14}/>
                    {exportBusy?"Preparando ZIP…":"Exportar .zip"}</button>
                  <button type="button" disabled={exportBusy||!exportLayers.body}
                    onClick={exportMarkdown}><Download size={14}/> Exportar somente .md</button>
                  <small>O navegador salvará o pacote na pasta de downloads configurada.</small>
                  {exportError&&<p role="alert" className="key-warn">{exportError}</p>}
                </div>
              </>}
              {panelTab==="versions"&&<>
                <p className="nb-side-hint">Revisão atual na API: {selected.revision}.</p>
                {restoringVersion&&<p className="nb-side-hint">Versão carregada no editor. Clique em Salvar nota para substituir o conteúdo atual; o histórico permanece preservado.</p>}
                {versions.data?.items.length?versions.data.items.map(version=>
                  <button key={version.id} type="button" className="secondary nb-version-item"
                    onClick={()=>restoreVersion(version)}>
                    {version.title} · {new Date(version.created_ms).toLocaleString("pt-BR")}
                    · revisão {String(version.attributes.note_revision??"—")}
                  </button>):
                  <p className="nb-side-hint">Nenhuma versão guardada. Use Salvar versão na barra.</p>}
              </>}
            </div>
          </div>}
        </div>
        <div className="desktop-note-bottom">
          <button type="submit" disabled={busy}>{busy?"Salvando…":"Salvar nota"}</button>
          <span className="muted">{saved?"Alterações guardadas":`Revisão ${draftRevision??selected.revision}`}</span>
        </div>
      </form>}
      {notesQuery.error&&<ErrorNotice error={notesQuery.error}/>}
    </div>
  </div>;
}
