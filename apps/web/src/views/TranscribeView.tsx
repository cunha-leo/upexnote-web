import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, FolderOpen, Link2 } from "lucide-react";
import { ErrorNotice } from "../components/Feedback";
import { webApi } from "../lib/api";

const ENGINE_MODELS:Record<string,string[]>={
  AssemblyAI:["AssemblyAI Universal-3.5 Pro (recomendado)","AssemblyAI STT-3.7 (benchmark pendente)"],
  OpenAI:["gpt-4o-transcribe","whisper-1"],
  Deepgram:["Nova-3","Nova-2"],
};
/** Painel derivado da UI Desktop v0.45. A transcrição de mídia é permitida
 * apenas em desenvolvimento com consentimento e provedor configurado; em
 * produção fica bloqueada enquanto a política de transporte não for atendida.
 * RAW importado ou transcrito permanece na Biblioteca, sem arquivo original.
 */
export function TranscribeView({ws,accountId,onLibrary}:{ws:string;accountId:string;onLibrary:()=>void}){
  const client=useQueryClient();
  const mediaPicker=useRef<HTMLInputElement>(null);
  const [mediaName,setMediaName]=useState("");
  const [mediaFile,setMediaFile]=useState<File|null>(null);
  const [cloudConsent,setCloudConsent]=useState(false);
  const processing=useQuery({queryKey:["processing-capabilities",accountId,ws],queryFn:()=>webApi.processingCapabilities(ws)});
  const [videoUrl,setVideoUrl]=useState("");
  const [urlNotice,setUrlNotice]=useState(false);
  const [urlConsent,setUrlConsent]=useState(false);
  const [provider,setProvider]=useState("OpenAI");
  const [model,setModel]=useState("gpt-4o-transcribe");
  const [importOpen,setImportOpen]=useState(false);
  const [fileName,setFileName]=useState("");
  const [title,setTitle]=useState("");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);

  async function transcribeUrl(){
    if(busy||!urlConsent||!processing.data?.url_transcription_ready)return;
    setBusy(true);setSaved(false);setError(null);
    try{
      const name=new URL(videoUrl).pathname.split("/").at(-1)?.split("?")[0]||"Mídia pública";
      await webApi.transcribeUrl(ws,videoUrl,("Mídia pública — "+name).slice(0,260));
      await client.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);setVideoUrl("");setUrlConsent(false);setUrlNotice(false);
    }catch(e){setError(e)}finally{setBusy(false)}
  }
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
  async function submitMedia(){
    if(!mediaFile||!cloudConsent||busy)return;
    setBusy(true);setError(null);setSaved(false);
    try{
      await webApi.transcribe(ws,mediaFile,model);
      await client.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);setMediaFile(null);setMediaName("");setCloudConsent(false);
    }catch(e){setError(e)}finally{setBusy(false)}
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
          <input id="desktop-media-file" readOnly value={mediaName}
            placeholder="Escolhe um ficheiro ou cola aqui o caminho..." aria-label="Vídeo ou áudio"/>
          <button type="button" className="secondary" onClick={()=>mediaPicker.current?.click()}>Escolher...</button>
          <input ref={mediaPicker} type="file" accept="audio/*,video/*" hidden
            onChange={e=>{
              const file=e.currentTarget.files?.[0];
              if(file){setMediaName(file.name);setMediaFile(file);setSaved(false);setCloudConsent(false)}e.currentTarget.value="";
            }}/>
        </div>
      </div>
      <div className="url-ingest">
        <div className="url-ingest-heading"><Link2 size={16} strokeWidth={1.75}/>
          <strong>Importar por URL</strong><span className="url-ingest-pill">Mídia pública direta</span></div>
        <p className="engine-info">Cole uma URL HTTPS direta para arquivo público com fala (.mp4, .mp3, .wav, .m4a). Links de páginas YouTube não são arquivos diretos.</p>
        <div className="row url-ingest-row">
          <input value={videoUrl} onChange={e=>{setVideoUrl(e.currentTarget.value);setUrlNotice(false);setUrlConsent(false)}}
            placeholder="https://.../arquivo-com-fala.mp4" aria-label="Endereço HTTPS direto do áudio ou vídeo"/>
          <button type="button" className="secondary" disabled={!videoUrl.trim()}
            onClick={()=>setUrlNotice(true)}>Analisar link</button>
        </div>
        {urlNotice&&<div className="engine-info" role="status">Use um link direto de arquivo público. O link será enviado ao AssemblyAI somente após autorização explícita; a mídia não atravessa a VPS.</div>}
        <div className="engine-info">Transcrição direta por URL: {processing.data?.url_transcription_ready?"provedor configurado.":"indisponível até configurar AssemblyAI e aviso de custo no servidor."}</div>
        {videoUrl.trim()&&<label className="engine-info"><input type="checkbox" checked={urlConsent} onChange={e=>setUrlConsent(e.target.checked)}/> Autorizo que AssemblyAI acesse esta mídia pública para transcrever, sujeito a custo externo. Confirmo que posso utilizar este conteúdo.</label>}
        <div className="row"><button type="button" disabled={busy||!urlConsent||!processing.data?.url_transcription_ready||!videoUrl.trim()}
          onClick={()=>void transcribeUrl()}>{busy?"Transcrevendo URL…":"Transcrever URL"}</button></div>
      </div>
      <div className="field">
        <label htmlFor="desktop-output">Guardar em (opcional — só desta vez)</label>
        <div className="row">
          <input id="desktop-output" type="text" readOnly placeholder="Vazio = pasta padrão das Definições"/>
          <button className="secondary" type="button" disabled title="O navegador não seleciona diretórios da máquina para armazenamento no servidor">Escolher...</button>
        </div>
        <div className="engine-info">No Web, a escolha de pasta local é exclusiva do Desktop. O SaaS preserva apenas os textos e notas autorizados.</div>
      </div>
      <div className="field desktop-engine-field">
        <label>Motor de transcrição</label>
        <label htmlFor="desktop-provider">Provedor</label>
        <select id="desktop-provider" value={provider}
          onChange={e=>{setProvider(e.currentTarget.value);setModel(ENGINE_MODELS[e.currentTarget.value][0])}}>
          {Object.keys(ENGINE_MODELS).map(k=><option key={k} value={k} disabled={k!=="OpenAI"}>{k}{k!=="OpenAI"?" — integração pendente":""}</option>)}
        </select>
        <label htmlFor="desktop-model">Modelo</label>
        <select id="desktop-model" value={model} onChange={e=>setModel(e.currentTarget.value)}>
          {ENGINE_MODELS[provider].map(x=><option key={x}>{x}</option>)}
        </select>
        <div className="engine-info">{processing.data?.openai_ready
          ?(processing.data?.media_proxy_enabled?"Transcrição habilitada apenas neste ambiente local de desenvolvimento e mediante consentimento.":"Transcrição de mídia bloqueada no SaaS de produção até aprovação de transporte que não transite a VPS.")
          :"Transcrição indisponível: configure OPENAI_API_KEY no backend; nenhum arquivo será enviado."}</div>
      </div>
      <div className="engine-info">{processing.data?.cost_notice??"Consulte o custo informado pelo provedor antes de enviar dados."}</div>
      {mediaFile&&<label className="engine-info"><input type="checkbox" checked={cloudConsent} onChange={e=>setCloudConsent(e.target.checked)}/> Autorizo o envio deste arquivo ao OpenAI para transcrição (operação externa sujeita a cobrança e à política do provedor). A mídia não será armazenada no servidor UpexFlow. Limite: 12 MB.</label>}
      <div className="row wrap desktop-transcribe-actions">
        <button type="button" onClick={()=>void submitMedia()} disabled={busy||!mediaFile||!cloudConsent||provider!=="OpenAI"||!processing.data?.openai_ready||!processing.data?.media_proxy_enabled||mediaFile.size>12*1024*1024}>{busy?"Transcrevendo…":"Transcrever"}</button>
        <button type="button" className="secondary desktop-raw-toggle"
          onClick={()=>{setImportOpen(v=>!v);setSaved(false)}} aria-expanded={importOpen}>
          <FileText size={14}/> Importar texto RAW
        </button>
      </div>
      {saved&&<div className="web-success" role="status">
        <CheckCircle2 size={15}/> Transcrição RAW salva na Biblioteca.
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
