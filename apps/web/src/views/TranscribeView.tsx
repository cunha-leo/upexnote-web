import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Link2 } from "lucide-react";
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
  const [destinationPath,setDestinationPath]=useState("");
  const [selectingDestination,setSelectingDestination]=useState(false);
  const [destinationNotice,setDestinationNotice]=useState("");
  const [mediaFile,setMediaFile]=useState<File|null>(null);
  const [cloudConsent,setCloudConsent]=useState(false);
  const processing=useQuery({queryKey:["processing-capabilities",accountId,ws],queryFn:()=>webApi.processingCapabilities(ws)});
  const [videoUrl,setVideoUrl]=useState("");
  const [urlNotice,setUrlNotice]=useState(false);
  const [urlConsent,setUrlConsent]=useState(false);
  const [provider,setProvider]=useState("OpenAI");
  const [model,setModel]=useState("gpt-4o-transcribe");
   const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);
  const [successMessage,setSuccessMessage]=useState("");
  const localMode=!!processing.data?.localfirst_ready;
  const localEngines=processing.data?.localfirst_engines??[];
  const selectedEngine=localEngines.find(x=>x.id===model);
  const maxBytes=processing.data?.max_media_bytes??12*1024*1024;
  const providerNames=[...new Set(localEngines.map(x=>x.provider))];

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
    if(busy||!urlConsent||!processing.data?.url_transcription_ready)return;
    setBusy(true);setSaved(false);setError(null);
    try{
      const name=new URL(videoUrl).pathname.split("/").at(-1)?.split("?")[0]||"Mídia pública";
      await webApi.transcribeUrl(ws,videoUrl,("Mídia pública — "+name).slice(0,260));
      await client.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);setSuccessMessage("Transcrição por URL salva na Biblioteca.");
      setVideoUrl("");setUrlConsent(false);setUrlNotice(false);
    }catch(e){setError(e)}finally{setBusy(false)}
  }
   async function submitMedia(){
    if(!mediaFile||!cloudConsent||busy)return;
    setBusy(true);setError(null);setSaved(false);
    try{
      const chosen=destinationPath.trim();
      await webApi.transcribe(ws,mediaFile,model,chosen||undefined);
      await client.invalidateQueries({queryKey:["entities",accountId,ws]});
      setSaved(true);setMediaFile(null);setMediaName("");setCloudConsent(false);
      setSuccessMessage(localMode
        ?"Transcrição concluída: RAW e CLEAN salvos na pasta e na Biblioteca."
        :"Transcrição salva na Biblioteca.");
      setDestinationNotice(localMode?(chosen
        ?"RAW e CLEAN gravados diretamente na pasta escolhida."
        :"RAW e CLEAN gravados na pasta padrão do Local First ou no destino de contingência, se necessário."):"");
      setDestinationPath("");
    }catch(e){setError(e)}finally{setBusy(false)}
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
      {mediaFile&&<label className="engine-info"><input type="checkbox" checked={cloudConsent} onChange={e=>setCloudConsent(e.target.checked)}/> Autorizo o processamento deste arquivo pelo motor {localMode?(selectedEngine?.label??"selecionado"):"OpenAI"} e sua eventual cobrança. {localMode?"O arquivo é lido apenas pelo backend local do meu computador; não passa pela VPS.":"O arquivo não será armazenado na VPS."} Limite: {Math.round(maxBytes/(1024*1024))} MB.</label>}
      <div className="row wrap desktop-transcribe-actions">
        <button type="button" onClick={()=>void submitMedia()} disabled={busy||selectingDestination||!mediaFile||!cloudConsent||!(localMode?selectedEngine?.ready:(provider==="OpenAI"&&processing.data?.openai_ready&&processing.data?.media_proxy_enabled))||mediaFile.size>maxBytes}>{busy?"Transcrevendo…":"Transcrever"}</button>
      </div>
      {saved&&<div className="web-success" role="status">
        <CheckCircle2 size={15}/> {successMessage}
        <button className="secondary" onClick={onLibrary}>Abrir Biblioteca</button>
      </div>}
       {error!=null&&<ErrorNotice error={error}/>}
    </section>
  </div>;
}
