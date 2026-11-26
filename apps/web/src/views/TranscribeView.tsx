import { type ChangeEvent, type FormEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, FileText, FolderOpen, Info, ShieldCheck, Upload } from "lucide-react";
import { ErrorNotice } from "../components/Feedback";
import { webApi } from "../lib/api";

export function TranscribeView({ws,accountId,onLibrary}:{ws:string; accountId:string; onLibrary:()=>void}) {
  const queryClient=useQueryClient();
  const [title,setTitle]=useState("");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);
  async function selectTextFile(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0];
    if (!file) return;
    setError(null);
    if(file.size>500_000){setError("Arquivo de texto acima do limite de 500 KB desta etapa. Não foi enviado ao servidor.");return;}
    const content=await file.text();
    setTitle(file.name.replace(/\.[^.]+$/,""));
    setText(content);
    setSaved(false);
    event.target.value="";
  }
  async function submit(event:FormEvent) {
    event.preventDefault();
    if(busy || !title.trim() || !text.trim())return;
    setBusy(true); setError(null);
    try {
      await webApi.create(ws,{kind:"transcript.raw",title:title.trim(),body:text,
        attributes:{origin:"web_text_import",media_uploaded:false}});
      await queryClient.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);
      setTitle("");setText("");
    } catch(e) {setError(e)}
    finally {setBusy(false)}
  }
  return <div className="view-pane">
    <div className="web-page-head">
      <div><span className="web-eyebrow">TRANSCRIÇÕES</span><h1>Nova transcrição</h1>
        <p className="muted">Fonte original preservada. Organize na Biblioteca e aprofunde no Caderno.</p></div>
      <div className="web-head-icon"><FileText size={24}/></div>
    </div>
    {saved&&<div className="web-success" role="status"><CheckCircle2 size={18}/> RAW guardado no workspace.
      <button className="web-link-button" onClick={onLibrary}>Abrir Biblioteca <ArrowRight size={15}/></button></div>}
    <div className="web-two-cols">
      <form className="card web-panel" onSubmit={submit}>
        <h2>IMPORTAR CONTEÚDO TEXTUAL</h2>
        <p className="muted">Esta primeira fatia permite guardar uma transcrição já existente como RAW, sem modificar o texto original.</p>
        <div className="field"><label htmlFor="trans-title">Título</label>
          <input id="trans-title" type="text" required maxLength={260} value={title}
            placeholder="Ex.: Reunião de planeamento" onChange={e=>{setTitle(e.target.value);setSaved(false)}} /></div>
        <div className="field"><label htmlFor="trans-content">Conteúdo RAW</label>
          <textarea id="trans-content" required value={text} maxLength={500000}
            placeholder="Cole a transcrição original aqui…"
            onChange={e=>{setText(e.target.value);setSaved(false)}} className="web-transcribe-textarea" /></div>
        <div className="web-form-actions">
          <label className="web-upload-button"><Upload size={16}/> Ler .txt ou .md localmente
            <input type="file" accept=".txt,.md,text/plain,text/markdown" onChange={e=>void selectTextFile(e)} hidden />
          </label>
          <span className="muted">{text.length.toLocaleString("pt-BR")} caracteres</span>
        </div>
        {error != null&&<ErrorNotice error={error}/>}
        <button className="web-primary" type="submit" disabled={busy||!title.trim()||!text.trim()}>
          {busy?"A guardar…":"Salvar RAW na Biblioteca"}<ArrowRight size={16}/></button>
      </form>
      <div className="web-stack">
        <section className="card web-panel">
          <h2>FICHEIROS DE ÁUDIO E VÍDEO</h2>
          <div className="web-pending-icon"><FolderOpen size={22}/></div>
          <h3>Transcrição multimodelo na Web</h3>
          <p className="muted">O processamento de áudio/vídeo por fornecedores STT requer um fluxo transitório de envio, consentimento e limpeza. Não está ativado nesta fundação do SaaS.</p>
          <div className="web-inline-note"><Info size={16}/> O Recorder Desktop continua a gerir os áudios locais. Nenhum arquivo é enviado automaticamente à UpexFlow.</div>
        </section>
        <section className="card web-panel">
          <h2>CAMADAS DO CONHECIMENTO</h2>
          <div className="web-lineage">
            <span>RAW <small>Referência imutável</small></span>
            <span>CLEAN <small>Derivado editável</small></span>
            <span>Prévia <small>Estrutura de leitura</small></span>
            <span>Caderno <small>Conhecimento pessoal</small></span>
          </div>
          <p className="muted web-small"><ShieldCheck size={14}/> Nenhuma camada sobrescreve silenciosamente a anterior.</p>
        </section>
      </div>
    </div>
  </div>;
}
