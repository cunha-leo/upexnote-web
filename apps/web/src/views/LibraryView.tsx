import { type FormEvent, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { ErrorNotice, Loading } from "../components/Feedback";
import { DocumentReader, PreviewExperience, type VisualDocument } from "./PreviewExperience";
import { type Entity, formatDate, isConflict, webApi } from "../lib/api";

function formatMoney(value:number|null){return value===null?"—": "$"+value.toFixed(4)}
function formatDuration(value:number|null){
  if(value===null)return "—";
  if(value<60)return Math.round(value)+" s";
  return Math.floor(value/60)+" min "+Math.round(value%60)+" s";
}

function TranscriptDetail({ws,accountId,raw,onBack,onNotebook,openPreview}:{
  ws:string;accountId:string;raw:Entity;onBack:()=>void;onNotebook:()=>void;openPreview:boolean
}){
  const qc=useQueryClient();
  const cleanQuery=useQuery({queryKey:["entities",accountId,ws,"clean",raw.id],
    queryFn:()=>webApi.list(ws,{kind:"transcript.clean",source_id:raw.id,limit:20})});
  const previewQuery=useQuery({queryKey:["entities",accountId,ws,"preview",raw.id],
    queryFn:()=>webApi.list(ws,{kind:"document.preview",source_id:raw.id,limit:20})});
  const clean=cleanQuery.data?.items[0];
  const [activeDocument,setActiveDocument]=useState<VisualDocument|null>(null);
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState("");
  const [saved,setSaved]=useState(false);
  const [busy,setBusy]=useState(false);
  const [removeConfirm,setRemoveConfirm]=useState(false);
  const [error,setError]=useState<unknown>(null);
  // Mudança de revisão vinda da API não pode apagar a confirmação de salvamento
  // nem rebasear silenciosamente o texto que o usuário está editando.
  useEffect(()=>{setDraft(raw.body);setEditing(false);setSaved(false);setError(null)},[raw.id]);
  async function save(e:FormEvent){
    e.preventDefault();
    if(busy)return;
    setBusy(true);setError(null);
    try{
      if(clean)await webApi.update(ws,clean,{title:clean.title,body:draft});
      else await webApi.create(ws,{kind:"transcript.clean",title:raw.title,body:draft,source_id:raw.id,
        attributes:{origin:"web_manual_clean"}});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);setEditing(false);
    }catch(e){
      setError(isConflict(e)?"Conflito: há uma edição mais recente do CLEAN. O texto original não foi sobrescrito.":e)
    }finally{setBusy(false)}
  }
  async function remove(){
    if(busy)return;
    setBusy(true);setError(null);
    try{
      await webApi.remove(ws,raw);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setRemoveConfirm(false);onBack();
    }catch(e){setError(e)}
    finally{setBusy(false)}
  }
  if(activeDocument)return <DocumentReader doc={activeDocument} ws={ws} accountId={accountId}
    onBack={()=>setActiveDocument(null)} onNotebook={onNotebook}/>;
  return <div className="desktop-library-detail">
    <section className="card">
      <div className="detail-head">
        <button className="secondary" onClick={onBack} disabled={busy}>Voltar</button>
        <h2 className="detail-title" title={raw.title}>{raw.title}</h2>
        {!editing?<><button className="secondary" onClick={()=>{setEditing(true);setDraft(clean?.body??raw.body);setSaved(false)}}>
          Editar</button>
          <button className="secondary" onClick={()=>void navigator.clipboard.writeText(clean?.body??raw.body)}>Copiar</button></>:
          <><button type="submit" form="clean-form" aria-label="Salvar CLEAN" disabled={busy}>{busy?"Guardando...":"Guardar"}</button>
            <button className="secondary" onClick={()=>setEditing(false)} disabled={busy}>Cancelar</button></>}
        {!editing&&(!removeConfirm?<button className="secondary btn-danger" onClick={()=>setRemoveConfirm(true)}>Apagar</button>
        :<><span className="muted">Excluir esta transcrição?</span>
          <button className="btn-danger-solid" onClick={()=>void remove()} disabled={busy}>Confirmar</button>
          <button className="secondary" onClick={()=>setRemoveConfirm(false)}>Cancelar</button></>)}
      </div>
      <div className="result-head">
        <span className="badge badge-id" title={raw.id}>{raw.id.slice(0,8)}</span>
        <span className="badge">RAW preservado</span>
        {clean&&<span className="badge ok">CLEAN disponível</span>}
        <span className="badge">{formatDate(raw.created_ms)}</span>
      </div>
      {error!=null&&<ErrorNotice error={error}/>}
      {previewQuery.isLoading?<Loading label="A carregar prévias…"/>:
        previewQuery.error?<ErrorNotice error={previewQuery.error}/>:
        <PreviewExperience raw={raw} cleanId={clean?.id??null} ws={ws} accountId={accountId}
          documents={previewQuery.data?.items??[]} autoCompose={openPreview} onRead={setActiveDocument}/>}
      <div className="desktop-lib-text-title">
        <h3>{clean?"Transcrição CLEAN":"Transcrição RAW"}</h3>
        <span className="badge">{clean?"Camada editável":"Original imutável"}</span>
      </div>
      {cleanQuery.isLoading?<Loading/>:cleanQuery.error?<ErrorNotice error={cleanQuery.error}/>:
      editing?<form id="clean-form" className="desktop-clean-form" onSubmit={e=>void save(e)}>
        <textarea aria-label="Conteúdo CLEAN" className="transcript edit-area" value={draft} maxLength={500000}
          onChange={e=>setDraft(e.currentTarget.value)}/>
      </form>
      :<pre className="transcript">{clean?.body??raw.body}</pre>}
      {saved&&<div className="engine-info">CLEAN atualizado. O RAW original permanece intacto.</div>}
      {clean&&<details className="desktop-raw-disclosure">
        <summary>Ver RAW original imutável</summary><pre className="transcript">{raw.body}</pre>
      </details>}
    </section>
  </div>;
}

export function LibraryView({ws,accountId,onNotebook,openRequest,onOpenRequestHandled}:{
  ws:string;accountId:string;onNotebook:()=>void;
  openRequest?:{id:string;preview:boolean;nonce:number}|null;
  onOpenRequestHandled?:()=>void;
}){
  const qc=useQueryClient();
  const [searchDraft,setSearchDraft]=useState("");
  const [search,setSearch]=useState("");
  const [cursors,setCursors]=useState<string[]>([""]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [previewRequested,setPreviewRequested]=useState(false);
  useEffect(()=>{
    if(!openRequest)return;
    setSelectedId(openRequest.id);setPreviewRequested(openRequest.preview);
    onOpenRequestHandled?.();
  },[openRequest?.nonce]);
  const cursor=cursors.at(-1)??"";
  const summary=useQuery({queryKey:["entities",accountId,ws,"summary"],
    queryFn:()=>webApi.summary(ws)});
  const page=useQuery({queryKey:["entities",accountId,ws,"library",search,cursor],
    queryFn:()=>webApi.list(ws,{kind:"transcript.raw",q:search,cursor:cursor||undefined,limit:15})});
  const detail=useQuery({queryKey:["entities",accountId,ws,"detail",selectedId],
    queryFn:()=>webApi.read(ws,selectedId!),enabled:!!selectedId});
  function submit(e:FormEvent){e.preventDefault();setSearch(searchDraft.trim());setCursors([""])}
  if(selectedId)return detail.isLoading?<Loading label="A carregar transcrição…"/>:
    detail.error?<div className="card"><button className="secondary" onClick={()=>setSelectedId(null)}>Voltar</button><ErrorNotice error={detail.error}/></div>:
    detail.data?<TranscriptDetail ws={ws} accountId={accountId} raw={detail.data}
      onBack={()=>{setSelectedId(null);setPreviewRequested(false)}}
      openPreview={previewRequested} onNotebook={onNotebook}/>:null;
  return <div className="lib-pane desktop-library">
    <section className="card">
      <div className="desktop-card-heading">
        <h2>BIBLIOTECA</h2>
        <button className="secondary" onClick={()=>void qc.invalidateQueries({queryKey:["entities",accountId,ws]})}>Atualizar</button>
      </div>
      {summary.isLoading?<Loading label="A carregar indicadores…"/>:
      summary.error?<ErrorNotice error={summary.error}/>:
      <div className="stat-grid">
        <div className="stat"><div className="stat-val">{summary.data?.transcriptions_total??0}</div><div className="stat-lbl">TRANSCRIÇÕES</div></div>
        <div className="stat"><div className="stat-val">{formatMoney(summary.data?.cost_total??null)}</div><div className="stat-lbl">CUSTO TOTAL</div></div>
        <div className="stat"><div className="stat-val">{formatDuration(summary.data?.audio_processed_seconds??null)}</div><div className="stat-lbl">ÁUDIO PROCESSADO</div></div>
        <div className="stat"><div className="stat-val">{formatDuration(summary.data?.avg_processing_seconds??null)}</div><div className="stat-lbl">TEMPO MÉDIO</div></div>
      </div>}
      <div className="desktop-engine-summary-table">
        <div className="desktop-engine-table-header">
          <span>MOTOR</span><span>TRANSCRIÇÕES</span><span>CUSTO</span><span>ÁUDIO</span><span>TEMPO MÉDIO</span>
        </div>
        {summary.data?.by_engine.length?
          summary.data.by_engine.map(x=><div className="desktop-engine-table-header desktop-engine-row" key={x.engine}>
            <span>{x.engine}</span>
            <span>{x.transcriptions}</span>
            <span>{formatMoney(x.cost_total)}</span>
            <span>{formatDuration(x.audio_processed_seconds)}</span>
            <span>{formatDuration(x.avg_processing_seconds)}</span>
          </div>)
          :<div className="desktop-engine-table-empty">Nenhuma transcrição registrada neste workspace.</div>}
      </div>
      <div className="engine-info">Os valores acima usam apenas metadados efetivamente registrados; campos sem medição exibem —.</div>
    </section>
    <section className="card">
      <form className="lib-toolbar" onSubmit={submit}>
        <div className="input-icon">
          <Search size={14} strokeWidth={2}/>
          <input type="search" aria-label="Pesquisar na Biblioteca" placeholder="Pesquisar pelo nome do arquivo…"
            value={searchDraft} onChange={e=>setSearchDraft(e.currentTarget.value)}/>
        </div>
        <button className="secondary" type="submit">Pesquisar</button>
        {search&&<button className="secondary" type="button" onClick={()=>{setSearch("");setSearchDraft("");setCursors([""])}}>Limpar</button>}
      </form>
      {page.isLoading?<Loading label="A carregar Biblioteca…"/>:
        page.error?<ErrorNotice error={page.error} onRetry={()=>void page.refetch()}/>:
        page.data?.items.length?
        <div className="lib-list">{page.data.items.map(item=>
          <button key={item.id} className="lib-row" onClick={()=>{setSelectedId(item.id);setPreviewRequested(false)}}>
            <span className="lib-dot ok" title="RAW original preservado"/>
            <span className="lib-main"><span className="lib-name">{item.title}</span>
              <span className="lib-sub">#{item.id.slice(0,8)} · {String(item.attributes.engine??item.attributes.origin??"Web")} · {formatDate(item.created_ms)} · {String(item.attributes.language??"—")}</span>
            </span>
            <span className="lib-meta">
              <span className="badge">{typeof item.attributes.duration_s==="number"?formatDuration(item.attributes.duration_s):"—"}</span>
              <span className="badge">{typeof item.attributes.cost_usd==="number"?formatMoney(item.attributes.cost_usd):"—"}</span>
            </span>
          </button>)}</div>:
        <div className="lib-empty">{search?"Nenhuma transcrição corresponde à pesquisa.":"Nenhuma transcrição guardada no workspace."}</div>}
      <div className="desktop-library-pagination">
        <span className="muted">Página {cursors.length}</span>
        <div className="row">
          <button className="secondary" disabled={cursors.length===1} onClick={()=>setCursors(xs=>xs.slice(0,-1))}>Anterior</button>
          <button className="secondary" disabled={!page.data?.next_cursor} onClick={()=>setCursors(xs=>[...xs,page.data!.next_cursor!])}>Seguinte</button>
        </div>
      </div>
    </section>
  </div>;
}
