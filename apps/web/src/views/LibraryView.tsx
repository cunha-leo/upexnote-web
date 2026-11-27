import { type FormEvent, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, FileText, Search } from "lucide-react";
import { ErrorNotice, Loading } from "../components/Feedback";
import { type Entity, formatDate, isConflict, webApi } from "../lib/api";

function formatMoney(value:number|null){return value===null?"—": "$"+value.toFixed(4)}
function formatDuration(value:number|null){
  if(value===null)return "—";
  if(value<60)return Math.round(value)+" s";
  return Math.floor(value/60)+" min "+Math.round(value%60)+" s";
}

function TranscriptDetail({ws,accountId,raw,onBack,onNotebook}:{
  ws:string;accountId:string;raw:Entity;onBack:()=>void;onNotebook:()=>void
}){
  const qc=useQueryClient();
  const cleanQuery=useQuery({queryKey:["entities",accountId,ws,"clean",raw.id],
    queryFn:()=>webApi.list(ws,{kind:"transcript.clean",source_id:raw.id,limit:20})});
  const previewQuery=useQuery({queryKey:["entities",accountId,ws,"preview",raw.id],
    queryFn:()=>webApi.list(ws,{kind:"document.preview",source_id:raw.id,limit:20})});
  const clean=cleanQuery.data?.items[0];
  const [preview,setPreview]=useState<Entity|null>(null);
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
  return <div className="desktop-library-detail">
    <section className="card">
      <div className="detail-head">
        <button className="secondary" onClick={onBack} disabled={busy}>Voltar</button>
        <h2 className="detail-title" title={raw.title}>{raw.title}</h2>
        {!editing&&<button className="secondary" onClick={()=>{setEditing(true);setDraft(clean?.body??raw.body);setSaved(false)}}>
          {clean?"Editar CLEAN":"Criar CLEAN"}</button>}
        <button className="secondary" onClick={()=>void navigator.clipboard.writeText(clean?.body??raw.body)}>Copiar</button>
        {!removeConfirm?<button className="secondary btn-danger" onClick={()=>setRemoveConfirm(true)}>Excluir</button>
        :<><span className="muted">Excluir esta transcrição?</span>
          <button className="btn-danger-solid" onClick={()=>void remove()} disabled={busy}>Confirmar</button>
          <button className="secondary" onClick={()=>setRemoveConfirm(false)}>Cancelar</button></>}
      </div>
      <div className="result-head">
        <span className="badge badge-id" title={raw.id}>{raw.id.slice(0,8)}</span>
        <span className="badge">RAW preservado</span>
        {clean&&<span className="badge ok">CLEAN disponível</span>}
        <span className="badge">{formatDate(raw.created_ms)}</span>
      </div>
      {error!=null&&<ErrorNotice error={error}/>}
      <section className="preview-section">
        <div className="preview-section-head">
          <div className="preview-section-copy">
            <span className="preview-kicker">BIBLIOTECA</span>
            <h3>Prévia estruturada</h3>
            <p>{previewQuery.data?.items.length?"Leia documentos gerados como referência.":"Nenhuma prévia estruturada disponível para esta transcrição."}</p>
          </div>
          <button className="secondary preview-create" disabled title="Requer configurar a geração estruturada na API Web">
            + Criar prévia
          </button>
        </div>
        {previewQuery.isLoading?<Loading/>:previewQuery.error?<ErrorNotice error={previewQuery.error}/>:
        previewQuery.data?.items.length?
          <div className="preview-list">{previewQuery.data.items.map(doc=>
            <button key={doc.id} className="preview-item" onClick={()=>setPreview(doc)}>
              <span className="preview-item-icon"><FileText size={17}/></span>
              <span className="preview-item-copy"><strong>{doc.title}</strong>
                <span>{formatDate(doc.created_ms)} · Somente leitura</span></span>
              <span className="preview-readonly">Leitura</span><ChevronRight size={16}/>
            </button>)}</div>
          :<div className="preview-empty"><FileText size={18}/><span>Nenhum documento estruturado.</span></div>}
      </section>
      {preview&&<section className="preview-section">
        <div className="detail-head"><h3>{preview.title}</h3>
          <button className="secondary" onClick={()=>setPreview(null)}>Fechar leitura</button>
          <button className="secondary" onClick={onNotebook}>Abrir Cadernos</button>
        </div>
        <pre className="transcript">{preview.body}</pre>
      </section>}
      <div className="desktop-lib-text-title">
        <h3>{clean?"Transcrição CLEAN":"Transcrição RAW"}</h3>
        <span className="badge">{clean?"Camada editável":"Original imutável"}</span>
      </div>
      {cleanQuery.isLoading?<Loading/>:cleanQuery.error?<ErrorNotice error={cleanQuery.error}/>:
      editing?<form className="desktop-clean-form" onSubmit={e=>void save(e)}>
        <textarea aria-label="Conteúdo CLEAN" value={draft} maxLength={500000}
          onChange={e=>setDraft(e.currentTarget.value)}/>
        <div className="row wrap">
          <button type="submit" disabled={busy}>{busy?"Salvando…":"Salvar CLEAN"}</button>
          <button type="button" className="secondary" onClick={()=>setEditing(false)}>Cancelar</button>
        </div>
      </form>
      :<pre className="transcript">{clean?.body??raw.body}</pre>}
      {saved&&<div className="engine-info">CLEAN atualizado. O RAW original permanece intacto.</div>}
      {clean&&<details className="desktop-raw-disclosure">
        <summary>Ver RAW original imutável</summary><pre className="transcript">{raw.body}</pre>
      </details>}
    </section>
  </div>;
}

export function LibraryView({ws,accountId,onNotebook}:{
  ws:string;accountId:string;onNotebook:()=>void
}){
  const qc=useQueryClient();
  const [searchDraft,setSearchDraft]=useState("");
  const [search,setSearch]=useState("");
  const [cursors,setCursors]=useState<string[]>([""]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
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
      onBack={()=>setSelectedId(null)} onNotebook={onNotebook}/>:null;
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
      {summary.data?.cost_total===null&&<div className="engine-info">Valores de custo e duração dependem de metadados ainda não migrados do Desktop; não são estimativas.</div>}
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
          <button key={item.id} className="lib-row" onClick={()=>setSelectedId(item.id)}>
            <span className="lib-dot ok" title="RAW original preservado"/>
            <span className="lib-main"><span className="lib-name">{item.title}</span>
              <span className="lib-sub">#{item.id.slice(0,8)} · {formatDate(item.created_ms)} · {String(item.attributes.origin??"Web")}</span>
            </span>
            <span className="lib-meta"><span className="badge">RAW</span>
              <span className="badge">Rev. {item.revision}</span></span>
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
