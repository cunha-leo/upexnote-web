import { type FormEvent, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Book, BookOpen, ChevronRight, FilePlus2, Folder, Plus, Save, Trash2 } from "lucide-react";
import { Empty, ErrorNotice, Loading } from "../components/Feedback";
import { formatDate, isConflict, webApi } from "../lib/api";

export function NotebooksView({ws,accountId}:{ws:string;accountId:string}) {
  const qc=useQueryClient();
  const coll=useQuery({queryKey:["entities",accountId,ws,"notebook.collection"],
    queryFn:()=>webApi.list(ws,{kind:"notebook.collection",limit:50})});
  const notes=useQuery({queryKey:["entities",accountId,ws,"notebook.note"],
    queryFn:()=>webApi.list(ws,{kind:"notebook.note",limit:50})});
  const [collectionId,setCollectionId]=useState<string|null>(null);
  const [noteId,setNoteId]=useState<string|null>(null);
  const [collectionDraft,setCollectionDraft]=useState("");
  const [noteTitle,setNoteTitle]=useState("");
  const [draftRevision,setDraftRevision]=useState<number | null>(null);
  const [body,setBody]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);
  const selected=(notes.data?.items||[]).find(n=>n.id===noteId);
  const collections=coll.data?.items||[];
  const filteredNotes=(notes.data?.items||[]).filter(n=>!collectionId || n.parent_id===collectionId);
  useEffect(()=>{setNoteTitle(selected?.title||"");setBody(selected?.body||"");setDraftRevision(selected?.revision??null);setSaved(false);setError(null)},
    // Recarregar ao trocar de nota, nunca rebasear silenciosamente o texto que o usuário edita.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected?.id]);

  async function createCollection(event:FormEvent) {
    event.preventDefault();
    if(!collectionDraft.trim())return;
    setBusy(true);setError(null);
    try {
      const created=await webApi.create(ws,{kind:"notebook.collection",title:collectionDraft.trim(),body:"",
        attributes:{kind:"notebook"}});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setCollectionId(created.id);setCollectionDraft("");
    } catch(e){setError(e)}finally{setBusy(false)}
  }
  async function createNote(){
    if(!collectionId){setError("Escolha ou crie um Caderno antes de adicionar uma nota.");return}
    setBusy(true);setError(null);
    try{
      const created=await webApi.create(ws,{kind:"notebook.note",title:"Nova nota",body:"",parent_id:collectionId});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setNoteId(created.id);
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  async function save(event:FormEvent) {
    event.preventDefault();
    if(!selected)return;
    setBusy(true);setError(null);setSaved(false);
    try {
      const updated=await webApi.update(ws,{...selected, revision:draftRevision??selected.revision},{title:noteTitle.trim()||"Nota sem título",body});
      setDraftRevision(updated.revision);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);
    }catch(e){
      if(isConflict(e))setError("Conflito: existe outra versão desta nota no servidor. Seu texto permanece no editor; copie o que precisar antes de recarregar.");
      else setError(e);
    }finally{setBusy(false)}
  }
  async function remove() {
    if(!selected || !window.confirm("Excluir esta nota? Será feito um soft-delete sincronizável, sem apagar sua fonte original."))return;
    setBusy(true);setError(null);
    try {
      await webApi.remove(ws,selected);
      setNoteId(null);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
    }catch(e){setError(e)}finally{setBusy(false)}
  }
  return <div className="view-pane">
    <div className="web-page-head"><div><span className="web-eyebrow">WORKSPACE DE CONHECIMENTO</span><h1>Cadernos</h1>
      <p className="muted">Organize, estude e edite sem modificar as transcrições de origem.</p></div>
      <div className="web-head-icon"><BookOpen size={24}/></div></div>
    <div className="web-notebook-layout">
      <aside className="card web-notebook-tree">
        <h2>OS MEUS CADERNOS</h2>
        {coll.isLoading?<Loading/>:coll.error?<ErrorNotice error={coll.error}/>:collections.length?
          collections.map(row=><button key={row.id} onClick={()=>{setCollectionId(row.id);setNoteId(null)}}
            className={"web-tree-entry"+(collectionId===row.id?" active":"")}>
            <Folder size={16}/><span>{row.title}</span><ChevronRight size={13}/>
          </button>):<p className="muted">Crie o primeiro Caderno para começar.</p>}
        <form className="web-add-collection" onSubmit={e=>void createCollection(e)}>
          <label htmlFor="new-collection">Novo Caderno</label>
          <div className="web-row"><input id="new-collection" value={collectionDraft} maxLength={260}
            placeholder="Nome do Caderno…" onChange={e=>setCollectionDraft(e.target.value)}/>
            <button type="submit" title="Criar Caderno" className="web-icon-button" disabled={busy||!collectionDraft.trim()}><Plus size={18}/></button></div>
        </form>
        <div className="web-notebook-count">A árvore hierárquica conserva IDs e relações; a navegação profunda será ampliada nas próximas fatias.</div>
      </aside>
      <section className="card web-notebook-items">
        <div className="web-detail-header"><h2>NOTAS</h2><button className="web-secondary" onClick={()=>void createNote()} disabled={busy||!collectionId}><FilePlus2 size={16}/> Nova nota</button></div>
        {notes.isLoading?<Loading/>:notes.error?<ErrorNotice error={notes.error}/>:filteredNotes.length?filteredNotes.map(row=>
          <button key={row.id} className={"web-note-entry"+(noteId===row.id?" active":"")}
            onClick={()=>setNoteId(row.id)}><Book size={16}/>
            <span><strong>{row.title}</strong><small>{formatDate(row.updated_ms)}</small></span></button>
        ):<Empty title="Sem notas" detail={collectionId?"Crie uma nota neste Caderno.":"Selecione um Caderno à esquerda."}/>}
        {(notes.data?.next_cursor || coll.data?.next_cursor)&&<p className="muted web-small">Há mais registos no servidor. Paginação da árvore será expandida na próxima etapa.</p>}
      </section>
      <section className="card web-notebook-editor">
        {!selected?<div className="web-editor-placeholder"><BookOpen size={38}/><h3>Editor de Caderno</h3>
          <p className="muted">Selecione ou crie uma nota para começar a organizar o conhecimento.</p></div>
        :<form className="web-note-form" onSubmit={e=>void save(e)}>
          <div className="web-detail-header"><span className="web-eyebrow">NOTA · EDIÇÃO</span>
            <button type="button" className="web-icon-button danger" title="Excluir nota" onClick={()=>void remove()} disabled={busy}><Trash2 size={17}/></button></div>
          <input aria-label="Título da nota" className="web-note-title" value={noteTitle} maxLength={260}
            onChange={e=>{setNoteTitle(e.target.value);setSaved(false)}} />
          <div className="web-editor-toolbar">Conteúdo editável <span>Texto · revisão {selected.revision}</span></div>
          <textarea aria-label="Editor da nota" className="web-note-editor-input" value={body}
            onChange={e=>{setBody(e.target.value);setSaved(false)}} maxLength={500000}/>
          <div className="web-note-foot">{selected.source_id&&<span>Com linhagem para a origem · {selected.source_id.slice(0,8)}</span>}
            <span>{body.length.toLocaleString("pt-BR")} caracteres</span></div>
          {error != null&&<ErrorNotice error={error}/>}
          <div className="web-row"><button type="submit" className="web-primary" disabled={busy}><Save size={15}/>{busy?"A guardar…":"Guardar alterações"}</button>
            {saved&&<span className="web-ok">Nota guardada.</span>}</div>
        </form>}
      </section>
    </div>
  </div>;
}
