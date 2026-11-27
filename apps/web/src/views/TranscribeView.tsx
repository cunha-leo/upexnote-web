import { type ChangeEvent, type FormEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, FolderOpen } from "lucide-react";
import { ErrorNotice } from "../components/Feedback";
import { webApi } from "../lib/api";

/** Transcrição segue a ordem de campos do Desktop Personal v0.45.
 * Mídia/STT ainda não ativados na Web. Só o percurso RAW textual é real.
 */
export function TranscribeView({ws,accountId,onLibrary}:{ws:string;accountId:string;onLibrary:()=>void}) {
  const client=useQueryClient();
  const [importOpen,setImportOpen]=useState(false);
  const [fileName,setFileName]=useState("");
  const [title,setTitle]=useState("");
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);

  async function chooseTextFile(event:ChangeEvent<HTMLInputElement>) {
    const file=event.currentTarget.files?.[0];
    if(!file)return;
    setError(null);
    if(file.size>500000){
      setError("Arquivo de texto acima do limite de 500 KB. Não foi enviado ao servidor.");
      return;
    }
    const content=await file.text();
    setTitle(file.name.replace(/\.[^.]+$/,""));
    setFileName(file.name);setText(content);setImportOpen(true);setSaved(false);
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
      <h2>TRANSCRIÇÃO</h2>
      <div className="field">
        <label htmlFor="desktop-media-file">Vídeo ou áudio</label>
        <div className="row">
          <input id="desktop-media-file" type="text" readOnly disabled
            placeholder="Captura de áudio/vídeo ainda indisponível na versão Web"/>
          <button type="button" className="secondary" disabled title="A captura de mídia Web ainda não está habilitada">Procurar…</button>
        </div>
      </div>
      <div className="field">
        <label htmlFor="desktop-output">Destino</label>
        <div className="row">
          <input id="desktop-output" type="text" value="Workspace Web (somente insumos derivados)" disabled readOnly />
          <button className="secondary" disabled title="Destino Web definido pela conta autenticada">Procurar…</button>
        </div>
        <div className="engine-info">O áudio permanece no equipamento do usuário. A VPS recebe somente o conhecimento autorizado.</div>
      </div>
      <div className="field">
        <label htmlFor="desktop-provider">Mecanismo de transcrição</label>
        <label htmlFor="desktop-provider">Provedor</label>
        <select id="desktop-provider" disabled value="disabled"><option value="disabled">STT Web não configurado</option></select>
        <label htmlFor="desktop-model">Modelo</label>
        <select id="desktop-model" disabled value="disabled"><option value="disabled">Aguardando integração segura BYOK</option></select>
        <div className="engine-info">A seleção de modelos só será habilitada com credenciais e processamento transitório autorizados.</div>
      </div>
      <div className="row wrap desktop-transcribe-actions">
        <button type="button" disabled title="STT Web ainda não implementado">Transcrever</button>
        <button type="button" className="secondary" onClick={()=>{setImportOpen(v=>!v);setSaved(false)}} aria-expanded={importOpen}>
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
