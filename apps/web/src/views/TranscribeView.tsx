import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, FolderOpen, Link2 } from "lucide-react";
import { ErrorNotice } from "../components/Feedback";
import { webApi } from "../lib/api";

const ENGINE_MODELS:Record<string,string[]>={
  AssemblyAI:["AssemblyAI Universal-3.5 Pro (recomendado)","AssemblyAI STT-3.7 (benchmark pendente)"],
  OpenAI:["gpt-4o-transcribe","whisper-1"],
  Deepgram:["Nova-3","Nova-2"],
};
/** Espelho visual do painel Transcrever da v0.45.
 * Sem upload de áudio/vídeo e sem execução de STT no Web.
 * Importar texto RAW é a única ação que persiste conteúdo na API.
 */
export function TranscribeView({ws,accountId,onLibrary}:{ws:string;accountId:string;onLibrary:()=>void}){
  const client=useQueryClient();
  const mediaPicker=useRef<HTMLInputElement>(null);
  const [mediaName,setMediaName]=useState("");
  const [videoUrl,setVideoUrl]=useState("");
  const [urlNotice,setUrlNotice]=useState(false);
  const [provider,setProvider]=useState("AssemblyAI");
  const [model,setModel]=useState(ENGINE_MODELS.AssemblyAI[0]);
  const [importOpen,setImportOpen]=useState(false);
  const [fileName,setFileName]=useState("");
  const [title,setTitle]=useState("");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);

  async function chooseTextFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.currentTarget.files?.[0];
    if(!file)return;
    setError(null);
    if(file.size>500000){
      setError("Arquivo de texto acima do limite de 500 KB. Nenhum dado foi enviado.");
      return;
    }
    const rawText=await file.text();
    setTitle(file.name.replace(/\.[^.]+$/,""));
    setFileName(file.name);setText(rawText);setImportOpen(true);setSaved(false);
    event.currentTarget.value="";
  }
  async function save(event:FormEvent){
    event.preventDefault();
    if(busy||!title.trim()||!text.trim())return;
    setBusy(true);setError(null);
    try{
      await webApi.create(ws,{kind:"transcript.raw",title:title.trim(),body:text,
        attributes:{origin:"web_text_import",media_uploaded:false}});
      await client.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);setFileName("");setText("");setTitle("");setImportOpen(false);
    }catch(e){setError(e)}
    finally{setBusy(false)}
  }
  return <div className="desktop-transcribe">
    <section className="card">
      <h2>TRANSCREVER</h2>
      <div className="field">
        <label htmlFor="desktop-media-file">Vídeo ou áudio</label>
        <div className="row">
          <input id="desktop-media-file" value={mediaName} onChange={e=>setMediaName(e.currentTarget.value)}
            placeholder="Escolhe um ficheiro ou cola aqui o caminho..." aria-label="Vídeo ou áudio"/>
          <button type="button" className="secondary" onClick={()=>mediaPicker.current?.click()}>Escolher...</button>
          <input ref={mediaPicker} type="file" accept="audio/*,video/*" hidden
            onChange={e=>{
              const file=e.currentTarget.files?.[0];
              if(file)setMediaName(file.name);e.currentTarget.value="";
            }}/>
        </div>
      </div>
      <div className="url-ingest">
        <div className="url-ingest-heading"><Link2 size={16} strokeWidth={1.75}/>
          <strong>Importar por URL</strong><span className="url-ingest-pill">YouTube</span></div>
        <p className="engine-info">YouTube: vídeos, lives e links não listados acessíveis.</p>
        <div className="row url-ingest-row">
          <input value={videoUrl} onChange={e=>{setVideoUrl(e.currentTarget.value);setUrlNotice(false)}}
            placeholder="Cole o endereço do vídeo YouTube..." aria-label="Endereço do vídeo YouTube"/>
          <button type="button" className="secondary" disabled={!videoUrl.trim()}
            onClick={()=>setUrlNotice(true)}>Analisar link</button>
        </div>
        {urlNotice&&<div className="engine-info" role="status">Análise de URL ainda não conectada na edição Web. Nenhum vídeo foi transferido.</div>}
      </div>
      <div className="field">
        <label htmlFor="desktop-output">Guardar em (opcional — só desta vez)</label>
        <div className="row">
          <input id="desktop-output" type="text" readOnly placeholder="Vazio = pasta padrão das Definições"/>
          <button className="secondary" type="button" disabled title="O navegador não seleciona diretórios da máquina para armazenamento no servidor">Escolher...</button>
        </div>
        <div className="engine-info">Dica: uma pasta no OneDrive ou Google Drive dá backup automático na nuvem.</div>
      </div>
      <div className="field desktop-engine-field">
        <label>Motor de transcrição</label>
        <label htmlFor="desktop-provider">Provedor</label>
        <select id="desktop-provider" value={provider}
          onChange={e=>{setProvider(e.currentTarget.value);setModel(ENGINE_MODELS[e.currentTarget.value][0])}}>
          {Object.keys(ENGINE_MODELS).map(k=><option key={k} value={k}>{k}</option>)}
        </select>
        <label htmlFor="desktop-model">Modelo</label>
        <select id="desktop-model" value={model} onChange={e=>setModel(e.currentTarget.value)}>
          {ENGINE_MODELS[provider].map(x=><option key={x}>{x}</option>)}
        </select>
        <div className="engine-info">{provider==="AssemblyAI"
          ?"Melhor fidelidade geral, multilingue (PT/EN), diarização e melhor custo observado. Motor principal."
          :"Modelo selecionado para visualização. Credenciais e execução Web ainda indisponíveis."}</div>
      </div>
      <div className="row wrap desktop-transcribe-actions">
        <button type="button" disabled title="STT Web ainda não implementado">Transcrever</button>
        <button type="button" className="secondary desktop-raw-toggle"
          onClick={()=>{setImportOpen(v=>!v);setSaved(false)}} aria-expanded={importOpen}>
          <FileText size={14}/> Importar texto RAW
        </button>
      </div>
      {saved&&<div className="web-success" role="status">
        <CheckCircle2 size={15}/> Texto RAW salvo sem alterações.
        <button className="secondary" onClick={onLibrary}>Abrir Biblioteca</button>
      </div>}
      {importOpen&&<form className="desktop-text-import" onSubmit={e=>void save(e)}>
        <div className="field">
          <label htmlFor="trans-title">Título da transcrição</label>
          <input id="trans-title" required value={title} maxLength={260} placeholder="Título original"
            onChange={e=>setTitle(e.currentTarget.value)}/>
        </div>
        <div className="field">
          <label htmlFor="trans-content">Conteúdo RAW</label>
          <textarea id="trans-content" required value={text} maxLength={500000}
            placeholder="Cole o texto original ou selecione um arquivo .txt/.md"
            onChange={e=>setText(e.currentTarget.value)}/>
        </div>
        <div className="row wrap">
          <label className="secondary desktop-file-picker">
            <FolderOpen size={14}/> {fileName||"Escolher .txt / .md"}
            <input type="file" hidden accept=".txt,.md,text/plain,text/markdown" onChange={e=>void chooseTextFile(e)}/>
          </label>
          <button type="submit" disabled={busy||!title.trim()||!text.trim()}>{busy?"Salvando…":"Salvar RAW"}</button>
          <button type="button" className="secondary" onClick={()=>setImportOpen(false)} disabled={busy}>Cancelar</button>
          <span className="muted">{text.length.toLocaleString("pt-BR")} caracteres</span>
        </div>
      </form>}
      {error!=null&&<ErrorNotice error={error}/>}
    </section>
  </div>;
}
