import { type FormEvent, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, FileText, LibraryBig, Save, Search } from "lucide-react";
import { Back, Empty, ErrorNotice, Loading } from "../components/Feedback";
import { type Entity, formatDate, isConflict, webApi } from "../lib/api";

function TranscriptDetail({ws,accountId,raw,onBack,onNotebook}:{ws:string;accountId:string;raw:Entity;onBack:()=>void;onNotebook:()=>void}) {
  const qc=useQueryClient();
  const cleanQuery=useQuery({queryKey:["entities",accountId,ws,"clean",raw.id],queryFn:()=>webApi.list(ws,{kind:"transcript.clean",source_id:raw.id,limit:20})});
  const previewQuery=useQuery({queryKey:["entities",accountId,ws,"preview",raw.id],queryFn:()=>webApi.list(ws,{kind:"document.preview",source_id:raw.id,limit:20})});
  const clean=cleanQuery.data?.items[0];
  const [selectedPreview,setSelectedPreview]=useState<Entity|null>(null);
  const [draft,setDraft]=useState("");
  const [editing,setEditing]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{setDraft(clean?.body??"");setEditing(false);setSaved(false)},[clean?.id,clean?.revision,raw.id]);
  async function saveClean(e:FormEvent) {
    e.preventDefault();
    setSaving(true);setError(null);setSaved(false);
    try {
      if(clean) await webApi.update(ws,clean,{title:clean.title,body:draft});
      else await webApi.create(ws,{kind:"transcript.clean",title:raw.title,body:draft,source_id:raw.id,
        attributes:{origin:"web_manual_clean",raw_unchanged:true}});
      setEditing(false);setSaved(true);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
    } catch(e) {
      if(isConflict(e)) setError("Existe uma versão mais recente no servidor. Recarregue antes de editar; sua alteração local não foi sobrescrita.");
      else setError(e);
    } finally {setSaving(false)}
  }
  return <div className="view-pane">
    <Back onClick={onBack}>Voltar à Biblioteca</Back>
    <div className="web-page-head"><div><span className="web-eyebrow">BIBLIOTECA · DETALHE</span><h1>{raw.title}</h1>
      <p className="muted">Importado em {formatDate(raw.created_ms)} · Referência {raw.id.slice(0,8)}</p></div>
      <span className="web-tag"><FileText size={14}/> RAW preservado</span></div>
    <div className="card web-panel">
      <h2>PRÉVIA ESTRUTURADA</h2>
      {previewQuery.isLoading?<Loading/>:previewQuery.error?<ErrorNotice error={previewQuery.error}/>:previewQuery.data?.items.length
        ? <div className="web-chip-row">{previewQuery.data.items.map(p=><button key={p.id}
          className={"web-document-chip"+(selectedPreview?.id===p.id?" active":"")} onClick={()=>setSelectedPreview(p)}>
          <BookOpen size={15}/>{p.title}</button>)}</div>
        :<p className="muted">Ainda não existe uma prévia estruturada. Quando sincronizada, ela aparecerá aqui como camada separada de leitura.</p>}
      {selectedPreview&&<article className="web-preview-document">
        <div className="web-detail-header"><h3>{selectedPreview.title}</h3><button className="secondary" onClick={()=>setSelectedPreview(null)}>Fechar prévia</button></div>
        <p className="web-readable">{selectedPreview.body}</p>
        <div className="web-inline-note">Esta prévia é somente leitura. Criar ou editar notas não altera o documento de origem.</div>
        <button className="web-secondary" onClick={onNotebook}><BookOpen size={15}/> Abrir Cadernos <ArrowRight size={14}/></button>
      </article>}
    </div>
    <div className="web-detail-split">
      <section className="card web-panel">
        <div className="web-detail-header"><h2>RAW · ORIGINAL</h2><span className="web-tag muted">Imutável</span></div>
        <pre className="web-readable web-source">{raw.body}</pre>
      </section>
      <section className="card web-panel">
        <div className="web-detail-header"><h2>CLEAN · DERIVADO</h2>
          {!editing&&<button className="web-secondary" onClick={()=>{setDraft(clean?.body??raw.body);setEditing(true);setSaved(false)}}>
            {clean?"Editar CLEAN":"Criar CLEAN"}</button>}</div>
        {cleanQuery.isLoading?<Loading/>:cleanQuery.error?<ErrorNotice error={cleanQuery.error}/>:editing
          ?<form onSubmit={e=>void saveClean(e)}>
            <textarea value={draft} onChange={e=>setDraft(e.target.value)}
              className="web-clean-editor" aria-label="Conteúdo CLEAN" maxLength={500000}/>
            <p className="muted web-small">A edição cria uma revisão no CLEAN; o RAW permanece intacto.</p>
            {error != null&&<ErrorNotice error={error}/>}
            <div className="web-row"><button className="web-primary" type="submit" disabled={saving}><Save size={15}/>{saving?"A salvar…":"Guardar CLEAN"}</button>
              <button className="web-secondary" type="button" onClick={()=>{setEditing(false);setError(null)}}>Cancelar</button></div>
          </form>
          :clean?<pre className="web-readable">{clean.body}</pre>
          :<Empty title="Sem CLEAN" detail="A camada derivada pode ser criada sem modificar o original."/>}
        {saved&&<div className="web-success"><CheckCircle2 size={16}/> CLEAN salvo separadamente.</div>}
      </section>
    </div>
  </div>;
}

export function LibraryView({ws,accountId,onNotebook}:{ws:string;accountId:string;onNotebook:()=>void}) {
  const [searchDraft,setSearchDraft]=useState("");
  const [search,setSearch]=useState("");
  const [cursors,setCursors]=useState<string[]>([""]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const cursor=cursors.at(-1)||"";
  const qc=useQueryClient();
  const page=useQuery({queryKey:["entities",accountId,ws,"library","transcript.raw",search,cursor],
    queryFn:()=>webApi.list(ws,{kind:"transcript.raw",q:search,limit:15,cursor:cursor||undefined})});
  const detail=useQuery({queryKey:["entities",accountId,ws,"detail",selectedId],
    queryFn:()=>webApi.read(ws,selectedId!),enabled:!!selectedId});
  const close=()=>setSelectedId(null);
  function submit(e:FormEvent){e.preventDefault();setSearch(searchDraft.trim());setCursors([""]);}
  if(selectedId) return detail.isLoading?<Loading label="A abrir transcrição…"/>:detail.error
      ?<div><Back onClick={close}/><ErrorNotice error={detail.error}/></div>:detail.data
      ?<TranscriptDetail ws={ws} accountId={accountId} raw={detail.data} onBack={close} onNotebook={onNotebook}/>:null;
  return <div className="view-pane">
    <div className="web-page-head"><div><span className="web-eyebrow">TRANSCRIÇÕES</span><h1>Biblioteca</h1>
      <p className="muted">Explore fontes preservadas e conhecimento derivado, com filtros e paginação no servidor.</p></div>
      <div className="web-head-icon"><LibraryBig size={24}/></div></div>
    <section className="card web-panel">
      <div className="web-toolbar"><form className="web-search" onSubmit={submit}>
        <Search size={17}/><input type="search" aria-label="Procurar por título" placeholder="Pesquisar na Biblioteca…"
          value={searchDraft} onChange={e=>setSearchDraft(e.target.value)}/>
        <button className="web-secondary" type="submit">Procurar</button></form>
        <button className="web-secondary" onClick={()=>void qc.invalidateQueries({queryKey:["entities",accountId,ws]})}>Atualizar</button></div>
      {page.isLoading?<Loading label="A consultar Biblioteca…"/>:page.error?<ErrorNotice error={page.error} onRetry={()=>void page.refetch()}/>
      :page.data?.items.length?<div className="web-table-wrap"><table className="web-table">
        <thead><tr><th>Transcrição</th><th>Origem</th><th>Importada em</th><th>Detalhe</th></tr></thead>
        <tbody>{page.data.items.map(row=><tr key={row.id}>
          <td><button className="web-table-link" onClick={()=>setSelectedId(row.id)}><FileText size={17}/>{row.title}</button></td>
          <td><span className="web-tag">RAW</span></td><td>{formatDate(row.created_ms)}</td>
          <td><button className="web-icon-button" aria-label={"Abrir "+row.title} onClick={()=>setSelectedId(row.id)}><ChevronRight size={17}/></button></td>
        </tr>)}</tbody></table></div>
      :<Empty title={search?"Nenhum resultado":"Sua Biblioteca está vazia"}
        detail={search?"Experimente procurar outro título.":"Crie uma transcrição ou sincronize seu conhecimento com o Desktop."}/>}
      <div className="web-pagination"><span className="muted">Página {cursors.length} · até 15 itens por página</span>
        <div className="web-row">
          <button className="web-secondary" disabled={cursors.length===1} onClick={()=>setCursors(xs=>xs.slice(0,-1))}><ChevronLeft size={15}/>Anterior</button>
          <button className="web-secondary" disabled={!page.data?.next_cursor} onClick={()=>setCursors(xs=>[...xs,page.data!.next_cursor!])}>Seguinte<ChevronRight size={15}/></button>
        </div>
      </div>
    </section>
  </div>;
}
