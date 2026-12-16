import { type ReactNode, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowLeft, BookOpen, ChevronRight, CircleHelp, Clock3,
  Copy, FileText, Hash, Plus, Quote, Save, Target
} from "lucide-react";
import { type Entity, formatDate, webApi } from "../lib/api";

export type VisualDocument={
  id:string; title:string; body:string; created_ms:number;
  profile:string; provider:string; example:boolean; sourceTitle:string;
};
type Block={heading:string;tag:string;icon:ReactNode;text:string;highlight?:boolean;danger?:boolean};
function illustrativeBlocks(body:string):Block[]{
  // Documentação visual sintética: o texto recebido nunca é processado por um modelo.
  const clean=body.trim().replace(/\s+/g," ");
  const excerpt=clean.length>320?clean.slice(0,320)+"…":clean;
  return [
    {heading:"OBJETIVO",tag:"",icon:<Target size={17}/>,
      text:"Demonstrar a organização do conhecimento em camadas, com fidelidade à interface Desktop.",highlight:true},
    {heading:"Resumo do conteúdo",tag:"SECÇÃO",icon:<FileText size={17}/>,
      text:"Exemplo de apresentação visual da prévia. Este texto não resulta de análise automática da transcrição."},
    {heading:"Tema principal",tag:"TÓPICO",icon:<Hash size={17}/>,
      text:"A leitura organizada mostra os tópicos em blocos separados, com título, contexto e proveniência."},
    {heading:"Contexto",tag:"CONTEXTO TÉCNICO",icon:<BookOpen size={17}/>,
      text:"Os documentos reais serão apresentados conforme os dados efetivamente gerados. A estrutura nesta demonstração é ilustrativa."},
    {heading:"Ponto a verificar",tag:"DÚVIDA",icon:<CircleHelp size={17}/>,
      text:"A geração de prévias por modelo ainda não está conectada nesta edição Web."},
    {heading:"Risco de interpretação",tag:"RISCO",icon:<AlertTriangle size={17}/>,
      text:"Não atribuir conclusões automáticas ao conteúdo sem executar o motor de análise.",danger:true},
    {heading:"Trecho original",tag:"TRECHO",icon:<Quote size={17}/>,
      text:excerpt||"Exemplo de trecho original para demonstrar a disposição do painel de leitura.",highlight:true},
  ];
}
function readStructuredDocument(raw:string): Record<string,unknown>|null{
  try{
    const value:unknown=JSON.parse(raw);
    if(value&&typeof value==="object"&&!Array.isArray(value)&&Array.isArray((value as {blocks?:unknown}).blocks))
      return value as Record<string,unknown>;
  }catch{/* Existing Markdown documents remain supported. */}
  return null;
}
function structuredText(value:unknown):string{
  if(typeof value==="string")return value;
  if(Array.isArray(value))return value.map(x=>"• "+String(x)).join("\n");
  if(value&&typeof value==="object")return Object.entries(value).map(([k,v])=>k+": "+String(v)).join("\n");
  return "";
}
function notebookMarkdown(body:string):string{
  const doc=readStructuredDocument(body);
  if(!doc)return body;
  const parts:string[]=[];
  if(typeof doc.objective==="string"&&doc.objective.trim())parts.push("## Objetivo\n"+doc.objective);
  for(const item of (doc.blocks as Array<Record<string,unknown>>).slice(0,80)){
    if(!item||typeof item!=="object")continue;
    const heading=typeof item.heading==="string"&&item.heading.trim()?item.heading:String(item.type??"Tópico");
    const detail=structuredText(item.content);
    const trail=[item.speaker,item.timestamp].filter(x=>typeof x==="string"&&x).join(" · ");
    parts.push("## "+heading+"\n"+(trail?"_"+trail+"_\n":"")+detail);
  }
  if(Array.isArray(doc.jargon)&&doc.jargon.length)
    parts.push("## Glossário\n"+doc.jargon.map(x=>"- "+String(x.term??"")+": "+String(x.meaning??"")).join("\n"));
  return parts.join("\n\n");
}
function realBlocks(doc:VisualDocument):Block[]{
  const structure=readStructuredDocument(doc.body);
  if(structure){
    const blocks:Block[]=[];
    const entries=(structure.blocks as Array<Record<string,unknown>>).slice(0,58);
    if(typeof structure.objective==="string"&&structure.objective.trim())
      blocks.push({heading:"Objetivo",tag:"OBJETIVO",icon:<Target size={17}/>,text:structure.objective,highlight:true});
    for(const entry of entries){
      if(!entry||typeof entry!=="object")continue;
      const type=String(entry.type??"section");
      const heading=typeof entry.heading==="string"&&entry.heading.trim()?entry.heading:type.replaceAll("_"," ");
      const trail=[entry.speaker,entry.timestamp].filter(x=>typeof x==="string"&&x).join(" · ");
      const content=structuredText(entry.content);
      blocks.push({heading,tag:type.toUpperCase(),icon:type==="risk"?<AlertTriangle size={17}/>:type==="question"?<CircleHelp size={17}/>:<FileText size={17}/>,
        text:(trail?trail+"\n":"")+content,danger:type==="risk",highlight:type==="objective"});
    }
    if(Array.isArray(structure.jargon)&&structure.jargon.length)
      blocks.push({heading:"Glossário",tag:"JARGÃO",icon:<BookOpen size={17}/>,
        text:structure.jargon.map(x=>String(x.term??"")+": "+String(x.meaning??"")).join("\n")});
    return blocks;
  }
  if(doc.example)return illustrativeBlocks(doc.body);
  const lines=doc.body.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!lines.length)return [{heading:"Documento",tag:"SECÇÃO",icon:<FileText size={17}/>,text:"Documento sem corpo textual."}];
  // A title and its paragraphs form ONE block. Do not render headings and
  // content as disjoint synthetic "Secção 2/4/6" cards.
  const blocks:Block[]=[];
  let current:Block|null=null;
  for(const line of lines){
    const heading=/^#{1,4}\s+(.+)$/.exec(line);
    if(heading){
      if(current)blocks.push(current);
      current={heading:heading[1].trim(),tag:"TÓPICO",icon:<FileText size={17}/>,text:""};
    }else if(current){
      current.text+=(current.text?"\n":"")+line.replace(/^[-*]\s+/,"• ");
    }else{
      current={heading:"Conteúdo estruturado",tag:"SECÇÃO",icon:<FileText size={17}/>,text:line};
    }
    if(blocks.length>=59)break;
  }
  if(current)blocks.push(current);
  return blocks;
}
function adaptDocument(doc:Entity,raw:Entity):VisualDocument{
  return {id:doc.id,title:doc.title,body:doc.body,
    created_ms:doc.created_ms,provider:String(doc.attributes.provider??"Provedor não informado")+" · "+String(doc.attributes.engine??"Modelo não informado"),
    profile:String(doc.attributes.profile??"Estruturado"),example:false,sourceTitle:raw.title};
}

export function DocumentReader({doc,ws,accountId,onBack,onNotebook}:{
  doc:VisualDocument;ws:string;accountId:string;onBack:()=>void;onNotebook:()=>void
}){
  const [showModal,setShowModal]=useState(false);
  const [createNew,setCreateNew]=useState(false);
  const [newTitle,setNewTitle]=useState("");
  const [selected,setSelected]=useState("");
  const [modalMessage,setModalMessage]=useState("");
  const [saving,setSaving]=useState(false);
  const qc=useQueryClient();
  async function saveToNotebook(){
    if(doc.example||saving)return;
    if(!selected&&!newTitle.trim()) {setModalMessage("Escolha ou crie um Caderno.");return}
    setSaving(true);setModalMessage("");
    try{
      let destination=selected;
      if(createNew&&newTitle.trim()){
        const created=await webApi.create(ws,{kind:"notebook.collection",title:newTitle.trim(),body:"",attributes:{kind:"notebook"}});
        destination=created.id;
      }
      if(!destination) {setModalMessage("Escolha um Caderno válido.");return}
      await webApi.create(ws,{kind:"notebook.note",title:doc.title,body:notebookMarkdown(doc.body),parent_id:destination,
        source_id:doc.id,attributes:{origin:"web_preview_to_notebook"}});
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setShowModal(false);onNotebook();
    }catch(e){setModalMessage(e instanceof Error?e.message:"Não foi possível salvar a nota.")}
    finally{setSaving(false)}
  }
  const colQuery=useQuery({queryKey:["entities",accountId,ws,"notebook.collection","preview-modal"],
    queryFn:()=>webApi.list(ws,{kind:"notebook.collection",limit:50}),enabled:showModal});
  const collections=colQuery.data?.items??[];
  const blocks=realBlocks(doc);
  return <div className="desktop-document-reader">
    <section className="card desktop-reader-card">
      <div className="detail-head">
        <button className="secondary" onClick={onBack}><ArrowLeft size={15}/> Voltar ao transcript</button>
        <h2 className="detail-title">{doc.title}</h2>
        <button className="secondary" onClick={()=>void navigator.clipboard.writeText(doc.body)}><Copy size={15}/> Copiar</button>
        <button className="secondary" onClick={()=>setShowModal(true)}><Save size={15}/> Salvar no Caderno</button>
      </div>
      <div className="result-head">
        <span className="badge badge-id" title={doc.id}>#{doc.id==="visual-demo"?"demo":doc.id.slice(0,8)}</span>
        <span className="badge">{doc.provider}</span><span className="badge">{doc.profile}</span>
        <span className="badge">{formatDate(doc.created_ms)}</span>
        <span className="badge">{doc.example?"Documento ilustrativo":"Documento guardado"}</span>
      </div>
      {doc.example&&<p className="desktop-preview-disclosure" role="status">
        Prévia de demonstração visual — não foi executado nenhum modelo nem gerada análise automática.
      </p>}
      <div className="desktop-document-blocks">
        {blocks.map((block,i)=><article key={i}
          className={"desktop-document-block"+(block.highlight?" is-highlight":"")+(block.danger?" is-risk":"")}>
          <div className="desktop-document-block-head">
            <div className="desktop-document-block-title">
              {block.icon}<strong>{block.heading}</strong>
            </div>
            {block.tag&&<span className="badge">{block.tag}</span>}
          </div>
          <div className="desktop-document-block-meta">
            {!doc.example&&<>Fonte: {doc.sourceTitle} · </>}<Clock3 size={12}/> Informações do documento
          </div>
          {block.text&&<p>{block.text}</p>}
        </article>)}
        <section className="desktop-document-glossary">
          <h3><BookOpen size={17}/> Glossário</h3>
          <div><strong>Prévia</strong><span>Camada derivada destinada à leitura estruturada e à organização do conhecimento.</span></div>
          <div><strong>RAW</strong><span>Conteúdo original que permanece como referência imutável.</span></div>
        </section>
        <p className="muted">Este documento é uma camada derivada do transcript. O transcript bruto continua a ser a referência e não foi alterado.</p>
      </div>
    </section>

    {showModal&&<div className="modal-overlay desktop-modal-overlay"
      onMouseDown={e=>{if(e.currentTarget===e.target)setShowModal(false)}}>
      <section className="modal-card desktop-save-modal" role="dialog" aria-modal="true"
        aria-labelledby="desktop-save-title">
        <h2 id="desktop-save-title">Salvar no Caderno</h2>
        <label className="nb-dest-label" htmlFor="desktop-save-destination">
          <span>Coleção de destino</span>
          <select id="desktop-save-destination" value={selected}
            onChange={e=>setSelected(e.currentTarget.value)}>
            <option value="">Escolher coleção…</option>
            {collections.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {!createNew?<button className="secondary nb-new-collection-toggle"
          onClick={()=>setCreateNew(true)}><Plus size={14}/> Criar novo caderno</button>:
          <div className="nb-new-collection-form">
            <input placeholder="Nome do novo caderno" value={newTitle}
              onChange={e=>setNewTitle(e.currentTarget.value)}/>
            <div className="row">
              <button className="secondary" onClick={()=>{setCreateNew(false);setNewTitle("")}}>Cancelar criação</button>
            </div>
          </div>}
        {modalMessage&&<div className="engine-info" role="status">{modalMessage}</div>}
        <div className="desktop-modal-actions">
          <button disabled={saving||doc.example} onClick={()=>void saveToNotebook()}>
            {saving?"Guardando…":"Guardar"}
          </button>
          <button className="secondary" onClick={()=>{setShowModal(false);setModalMessage("")}}>Cancelar</button>
        </div>
        <p className="desktop-modal-caption">A nota é gravada no Caderno escolhido, com referência ao resumo de origem.</p>
      </section>
    </div>}
  </div>;
}

export function PreviewExperience({raw,cleanId,documents,ws,accountId,onRead}:{
  raw:Entity;cleanId:string|null;documents:Entity[];ws:string;accountId:string;onRead:(doc:VisualDocument)=>void
}){
  const [composer,setComposer]=useState(false);
  const [provider,setProvider]=useState("OpenAI");
  const [model,setModel]=useState("gpt-4.1-mini");
  const [cloudConsent,setCloudConsent]=useState(false);
  const [error,setError]=useState("");
  const qc=useQueryClient();
  const processing=useQuery({queryKey:["processing-capabilities",accountId,ws],queryFn:()=>webApi.processingCapabilities(ws)});
  const [profile,setProfile]=useState("Detalhado");
  const [generating,setGenerating]=useState(false);
  const [status,setStatus]=useState("");
  const localMode=!!processing.data?.localfirst_ready;
  const formatEngines=processing.data?.localfirst_format_engines??[];
  const selectedEngine=formatEngines.find(x=>x.id===model);
  const localProviders=[...new Set(formatEngines.map(x=>x.provider))];
  useEffect(()=>{
    if(!processing.data?.localfirst_ready)return;
    const preferred=processing.data.localfirst_format_engines?.find(x=>x.id==="deepseek"&&x.ready)
      ??processing.data.localfirst_format_engines?.find(x=>x.ready);
    if(preferred){setProvider(preferred.provider);setModel(preferred.id);setProfile("detalhado")}
  },[processing.data?.localfirst_ready]);
  const models:Record<string,string[]>={"OpenAI":["gpt-4.1-mini"]};
  async function runGeneration(){
    if(generating||!cloudConsent||!(localMode?selectedEngine?.ready:processing.data?.openai_ready))return;
    setGenerating(true);setStatus("Gerando resumo real a partir da transcrição…");setError("");
    try{
      const doc=await webApi.generatePreview(ws,raw.id,cleanId,profile,model);
      await qc.invalidateQueries({queryKey:["entities",accountId,ws]});
      setComposer(false);setCloudConsent(false);setStatus("Resumo salvo na Biblioteca.");
      onRead(adaptDocument(doc,raw));
    }catch(e){
      setError(e instanceof Error?e.message:"O resumo não foi concluído.");setStatus("");
    }finally{setGenerating(false)}
  }
  return <section className="preview-section desktop-preview-section" aria-label="Prévia estruturada">
    <div className="preview-section-head">
      <div className="preview-section-copy">
        <span className="preview-kicker">COMPREENDER ANTES DE EDITAR</span>
        <h3>Prévia estruturada</h3>
        <p>Crie uma leitura organizada deste transcript quando quiser entender rapidamente o conteúdo.</p>
      </div>
      <button className="secondary preview-create" aria-expanded={composer}
        onClick={()=>setComposer(x=>!x)}><Plus size={15}/>{composer?"Fechar opções":"Criar prévia"}</button>
    </div>
    {documents.length>0?
      <div className="preview-list">
        {documents.map(x=><button className="preview-item" key={x.id} onClick={()=>onRead(adaptDocument(x,raw))}>
          <span className="preview-item-icon"><FileText size={17}/></span>
          <span className="preview-item-copy"><strong>{x.title}</strong><span>{formatDate(x.created_ms)} · Leitura</span></span>
          <span className="preview-readonly">Leitura</span><ChevronRight size={16}/></button>)}

      </div>:
      !composer&&<div className="preview-empty"><FileText size={18}/><span>Nenhuma prévia criada para este transcript.</span></div>}
    {composer&&<div className="preview-composer">
      <div className="preview-composer-intro"><strong>Como deseja organizar esta prévia?</strong>
        <span>Escolha o perfil e confirme expressamente o envio do texto ao provedor.</span>
      </div>
      <div className="preview-composer-grid">
        <label><span>Motor de formatação</span><span>Provedor</span>
          <select value={provider} aria-label="Provedor de formatação"
            onChange={e=>{const name=e.currentTarget.value;setProvider(name);
              setModel(localMode?(formatEngines.find(x=>x.provider===name&&x.ready)?.id
                ??formatEngines.find(x=>x.provider===name)?.id??""):models[name][0])}}>
            {localMode?localProviders.map(x=><option key={x} value={x}>{x}</option>)
              :Object.keys(models).map(x=><option key={x}>{x}</option>)}
          </select>
          <span>Modelo</span>
          <select value={model} aria-label="Modelo de formatação"
            onChange={e=>setModel(e.currentTarget.value)}>
            {localMode?formatEngines.filter(x=>x.provider===provider).map(x=>
              <option key={x.id} value={x.id} disabled={!x.ready}>{x.label}{x.ready?"":" — sem credencial"}</option>)
              :models[provider].map(x=><option key={x}>{x}</option>)}
          </select>
        </label>
        <div className="preview-composer-profile">
          <span>Perfil</span><label htmlFor="preview-profile">Tipo de organização</label>
          <select id="preview-profile" value={profile} onChange={e=>setProfile(e.currentTarget.value)}>
            {localMode?[
              ["detalhado","Detalhado"],["resumo_tecnico","Resumo técnico"],["estudo","Estudo"]
             ].map(([id,label])=><option key={id} value={id}>{label}</option>):
             ["Detalhado","Resumido","Técnico","Ações e decisões"].map(x=><option key={x}>{x}</option>)}
          </select>
          <p className="preview-profile-tip">Dica: o perfil define como o conteúdo será organizado. Após gerar, a prévia abre automaticamente.</p>
        </div>
      </div>
      <div className="preview-engine-info"><span>{localMode?
        (selectedEngine?.ready?"O documento será estruturado pelo motor original do Local First. O RAW permanece preservado.":"A chave deste motor não está disponível no cofre do Windows.")
        :processing.data?.openai_ready?"O texto será processado pela OpenAI e o RAW preservado.":"Geração indisponível: provedor não configurado no backend."}</span><strong>Custo conforme provedor</strong></div>
      <div className="engine-info">{processing.data?.cost_notice??"Consulte as tarifas antes de gerar."}</div>
      <label className="engine-info"><input type="checkbox" checked={cloudConsent} onChange={e=>setCloudConsent(e.target.checked)}/> Autorizo enviar este texto ao provedor {localMode?(selectedEngine?.provider??"selecionado"):"OpenAI"} para gerar a prévia. Pode haver cobrança externa.</label>
      <div className="preview-composer-actions">
        <button disabled={generating||!cloudConsent||!(localMode?selectedEngine?.ready:processing.data?.openai_ready)} onClick={()=>void runGeneration()}>{generating?<><span className="spinner"/> A gerar prévia...</>:"Gerar prévia"}</button>
        <span>Somente após sua confirmação o texto será enviado ao provedor.</span>
      </div>
      {status&&<div className="preview-status" role="status">{status}</div>}
      {error&&<div className="preview-status" role="alert">{error}</div>}
    </div>}
    {!composer&&status&&<div className="preview-status" role="status">{status}</div>}
  </section>;
}
