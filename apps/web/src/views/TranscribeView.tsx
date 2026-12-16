import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FileText, LibraryBig, Link2 } from "lucide-react";
import { ErrorNotice } from "../components/Feedback";
import { webApi, type Entity } from "../lib/api";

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
export function TranscribeView({ws,accountId,onOpenTranscript}:{
  ws:string;accountId:string;
  onOpenTranscript:(id:string,preview:boolean)=>void
}){
  const client=useQueryClient();
  const mediaPicker=useRef<HTMLInputElement>(null);
  const transcriptRef=useRef<HTMLPreElement>(null);
  const [mediaName,setMediaName]=useState("");
  const [destinationPath,setDestinationPath]=useState("");
  const [selectingDestination,setSelectingDestination]=useState(false);
  const [destinationNotice,setDestinationNotice]=useState("");
  const [mediaFile,setMediaFile]=useState<File|null>(null);
  const [stage,setStage]=useState(0);
  const [elapsed,setElapsed]=useState(0);
  const [status,setStatus]=useState("");
  const [result,setResult]=useState<{raw:Entity;cleanText:string}|null>(null);
  const [copied,setCopied]=useState(false);
  const processing=useQuery({queryKey:["processing-capabilities",accountId,ws],queryFn:()=>webApi.processingCapabilities(ws)});
  const [videoUrl,setVideoUrl]=useState("");
  const [urlNotice,setUrlNotice]=useState(false);
   const [provider,setProvider]=useState("OpenAI");
  const [model,setModel]=useState("gpt-4o-transcribe");
   const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);

  const localMode=!!processing.data?.localfirst_ready;
  const localEngines=processing.data?.localfirst_engines??[];
  const selectedEngine=localEngines.find(x=>x.id===model);
  const maxBytes=processing.data?.max_media_bytes??12*1024*1024;
  const providerNames=[...new Set(localEngines.map(x=>x.provider))];
  const attributes=result?.raw.attributes;
  const duration=typeof attributes?.duration_s==="number"
    ?(attributes.duration_s<60?Math.round(attributes.duration_s)+" s":
      Math.floor(attributes.duration_s/60)+" min "+Math.round(attributes.duration_s%60)+" s"):"—";
  const elapsedText=String(Math.floor(elapsed/60)).padStart(2,"0")+":"+
    String(elapsed%60).padStart(2,"0");
  useEffect(()=>{
    if(!busy)return;
    const started=Date.now();
    setElapsed(0);
    const timer=window.setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),1000);
    return()=>window.clearInterval(timer);
  },[busy]);
  async function finish(raw:Entity){
    const clean=await webApi.list(ws,{kind:"transcript.clean",source_id:raw.id,limit:10}).catch(()=>null);
    setResult({raw,cleanText:clean?.items[0]?.body??raw.body});
    setStage(4);setStatus("Transcrição concluída");
    await client.invalidateQueries({queryKey:["entities",accountId,ws]});
  }
  function reset(){
    setResult(null);setMediaFile(null);setMediaName("");setDestinationPath("");
    setStatus("");setStage(0);setElapsed(0);setError(null);setCopied(false);
  }

  useEffect(()=>{
    if(!processing.data?.localfirst_ready)return;
    const recommended=processing.data.localfirst_engines?.find(x=>x.id==="assemblyai"&&x.ready)
      ??processing.data.localfirst_engines?.find(x=>x.ready);
    if(recommended){setProvider(recommended.provider);setModel(recommended.id)}
  },[processing.data?.localfirst_ready]);

  async function chooseDestination(){
    if(!localMode||busy||selectingDestination)return;
    setSelectingDestination(true);setDestinationNotice("");
    try{
      const result=await webApi.pickLocalfirstDestination(ws);
      if(result.directory){
        setDestinationPath(result.directory);
        setDestinationNotice("Destino desta transcrição selecionado. RAW e CLEAN serão gravados diretamente aqui.");
      }
    }catch(e){
      setDestinationNotice("Não foi possível abrir o seletor do Windows: "+(e instanceof Error?e.message:"Verifique o backend local."));
    }finally{setSelectingDestination(false)}
  }
  async function transcribeUrl(){
    if(busy||!processing.data?.url_transcription_ready)return;
    setBusy(true);setResult(null);setError(null);setStage(3);
    setStatus("A transcrever a mídia pública…");
    try{
      const name=new URL(videoUrl).pathname.split("/").at(-1)?.split("?")[0]||"Mídia pública";
      const raw=await webApi.transcribeUrl(ws,videoUrl,("Mídia pública — "+name).slice(0,260));
      await finish(raw);
      setVideoUrl("");setUrlNotice(false);
    }catch(e){setError(e);setStage(0);setStatus("")}finally{setBusy(false)}
  }
  async function submitMedia(){
    if(!mediaFile||busy)return;
    setBusy(true);setError(null);setResult(null);setCopied(false);
    setStage(1);setStatus("A enviar o ficheiro…");
    try{
      const raw=await webApi.transcribe(ws,mediaFile,model,destinationPath.trim()||undefined,{
        onUploadProgress:percent=>setStatus("A enviar o ficheiro… "+percent+"%"),
        onUploaded:()=>{setStage(3);setStatus("A transcrever na nuvem…")}
      });
      await finish(raw);
    }catch(e){setError(e);setStage(0);setStatus("")}finally{setBusy(false)}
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
              if(file){setMediaName(file.name);setMediaFile(file);setResult(null);setError(null)}e.currentTarget.value="";
            }}/>
        </div>
      </div>
      <div className="url-ingest">
        <div className="url-ingest-heading"><Link2 size={16} strokeWidth={1.75}/>
          <strong>Importar por URL</strong><span className="url-ingest-pill">Mídia pública direta</span></div>
        <p className="engine-info">Cole uma URL HTTPS direta para arquivo público com fala (.mp4, .mp3, .wav, .m4a). Links de páginas YouTube não são arquivos diretos.</p>
        <div className="row url-ingest-row">
          <input value={videoUrl} onChange={e=>{setVideoUrl(e.currentTarget.value);setUrlNotice(false)}}
            placeholder="https://.../arquivo-com-fala.mp4" aria-label="Endereço HTTPS direto do áudio ou vídeo"/>
          <button type="button" className="secondary" disabled={!videoUrl.trim()}
            onClick={()=>setUrlNotice(true)}>Analisar link</button>
        </div>
        {urlNotice&&<div className="engine-info" role="status">Use um link direto de arquivo público. O link será enviado ao AssemblyAI somente após autorização explícita; a mídia não atravessa a VPS.</div>}
        <div className="engine-info">Transcrição direta por URL: {processing.data?.url_transcription_ready?"provedor configurado.":"indisponível até configurar AssemblyAI e aviso de custo no servidor."}</div>
        {videoUrl.trim()&&<div className="engine-info">Ao clicar em Transcrever URL, o motor acessará a mídia pública indicada. O provedor poderá cobrar pela transcrição.</div>}
        <div className="row"><button type="button" disabled={busy||!processing.data?.url_transcription_ready||!videoUrl.trim()}
          onClick={()=>void transcribeUrl()}>{busy?"Transcrevendo URL…":"Transcrever URL"}</button></div>
      </div>
      <div className="field">
        <label htmlFor="desktop-output">Guardar em (opcional — só desta vez)</label>
        <div className="row">
          <input id="desktop-output" type="text" value={localMode?destinationPath:""}
            readOnly placeholder={localMode?"Vazio = pasta padrão das Definições":"Biblioteca Web"}
            title="Destino pontual da transcrição atual; não altera as Definições."/>
          <button className="secondary" type="button" disabled={!localMode||busy||selectingDestination}
            onClick={()=>void chooseDestination()}>
            {selectingDestination?"Escolhendo…":"Escolher..."}
          </button>
          <button className="secondary" type="button" disabled={!localMode||busy||selectingDestination||!destinationPath}
            onClick={()=>{setDestinationPath("");setDestinationNotice("");}}>Limpar</button>
        </div>
        <div className="engine-info">{localMode
          ? "Escolha qualquer pasta acessível pelo seletor do Windows. Esta transcrição gravará RAW e CLEAN diretamente nessa pasta; as Definições permanecem iguais."
          : "Na hospedagem Web, os documentos ficam na Biblioteca do seu workspace."}</div>
        {destinationNotice&&<div className="engine-info" role="status">{destinationNotice}</div>}
      </div>
      <div className="field desktop-engine-field">
        <label>Motor de transcrição</label>
        <label htmlFor="desktop-provider">Provedor</label>
        <select id="desktop-provider" value={provider}
          onChange={e=>{const name=e.currentTarget.value;setProvider(name);
            setModel(localMode?(localEngines.find(x=>x.provider===name&&x.ready)?.id
              ??localEngines.find(x=>x.provider===name)?.id??""):ENGINE_MODELS[name][0])}}>
          {localMode?providerNames.map(k=><option key={k} value={k}>{k}</option>)
          :Object.keys(ENGINE_MODELS).map(k=><option key={k} value={k} disabled={k!=="OpenAI"}>{k}{k!=="OpenAI"?" — integração pendente":""}</option>)}
        </select>
        <label htmlFor="desktop-model">Modelo</label>
        <select id="desktop-model" value={model} onChange={e=>setModel(e.currentTarget.value)}>
          {localMode?localEngines.filter(x=>x.provider===provider).map(x=>
            <option key={x.id} value={x.id} disabled={!x.ready}>{x.label}{x.ready?"":" — sem credencial"}</option>)
            :ENGINE_MODELS[provider].map(x=><option key={x}>{x}</option>)}
        </select>
        <div className="engine-info">{localMode
          ?(selectedEngine?.ready
             ?"Motor disponível pelo cofre do Windows. O worker original do Local First executará esta transcrição."
             :"Motor indisponível: configure a credencial correspondente no Local First.")
          :processing.data?.openai_ready
           ?(processing.data?.media_proxy_enabled?"Transcrição com OpenAI habilitada neste ambiente local.":"Envio de mídia bloqueado no SaaS hospedado.")
           :"Transcrição indisponível: o backend não possui credencial ativa."}</div>
      </div>
      <div className="engine-info">{processing.data?.cost_notice??"Consulte o custo informado pelo provedor antes de enviar dados."}</div>
      <div className="row wrap desktop-transcribe-actions">
        <button type="button" onClick={()=>void submitMedia()}
          disabled={busy||selectingDestination||!mediaFile||
            !(localMode?selectedEngine?.ready:(provider==="OpenAI"&&processing.data?.openai_ready&&processing.data?.media_proxy_enabled))||
            mediaFile.size>maxBytes}>
          {busy?"A transcrever…":"Transcrever"}</button>
        {!busy&&(result||status)&&<button className="secondary" type="button" onClick={reset}>Novo</button>}
        {busy&&<div className="status" role="status">
          <span className="spinner"/><span>{status}</span>
          <span className="elapsed">decorrido {elapsedText}</span>
        </div>}
        {!busy&&status&&<div className="status">{status}</div>}
      </div>
      {busy&&<div className="stepper" aria-label="Etapas de transcrição">
        {["Enviar","Submeter","Transcrever","Finalizar"].map((name,i)=>{
          const step=i+1;
          return <div key={step} className={"step"+(stage>step?" done":"")+(stage===step?" active":"")}>
            <span className="dot"/><span className="step-label">{name}</span>
          </div>;
        })}
      </div>}
      {error!=null&&<ErrorNotice error={error}/>}
    </section>
    {result&&<section className="card post-transcription-panel">
      <div className="post-transcription-head">
        <div>
          <span className="preview-kicker">TRANSCRIÇÃO CONCLUÍDA</span>
          <h2>SEU TRANSCRIPT ESTÁ PRONTO</h2>
          <p>Leia agora, crie uma prévia organizada ou continue mais tarde pela Biblioteca.</p>
        </div>
        <span className="badge ok">✓ Validação OK</span>
      </div>
      <div className="post-transcription-actions">
        <button type="button" className="secondary"
          onClick={()=>transcriptRef.current?.scrollIntoView({behavior:"smooth",block:"start"})}>
          <Eye size={16}/> Ver transcript
        </button>
        <button type="button" onClick={()=>onOpenTranscript(result.raw.id,true)}>
          <FileText size={16}/> Criar prévia
        </button>
        <button type="button" className="secondary" onClick={()=>onOpenTranscript(result.raw.id,false)}>
          <LibraryBig size={16}/> Continuar pela Biblioteca
        </button>
      </div>
    </section>}
    {result&&<section className="card">
      <div className="result-head">
        <h2 style={{margin:0}}>RESULTADO</h2>
        <span className="badge ok">✓ Validação OK</span>
        {typeof attributes?.language==="string"&&<span className="badge">idioma: {attributes.language}</span>}
        {typeof attributes?.cost_usd==="number"&&<span className="badge">{"~$"+attributes.cost_usd.toFixed(4)}</span>}
        <span className="badge">{duration}</span>
        <div className="spacer" style={{flex:1}}/>
        <button type="button" className="secondary"
          onClick={()=>void navigator.clipboard.writeText(result.cleanText).then(()=>setCopied(true)).catch(setError)}>
          {copied?"Copiado":"Copiar tudo"}
        </button>
      </div>
      <pre className="transcript" ref={transcriptRef}>{result.cleanText}</pre>
      {typeof attributes?.clean_path==="string"&&<div className="muted" style={{marginTop:8}}>
        Guardado em: {attributes.clean_path}
      </div>}
      {typeof attributes?.clean_path!=="string"&&destinationPath&&<div className="muted" style={{marginTop:8}}>
        Guardado em: {destinationPath}
      </div>}
    </section>}
  </div>;
}
