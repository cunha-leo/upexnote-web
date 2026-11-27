import { type ReactNode, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowLeft, BookOpen, ChevronRight, CircleHelp, Clock3,
  Copy, FileText, Hash, Plus, Quote, Save, Sparkles, Target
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
function realBlocks(doc:VisualDocument):Block[]{
  if(doc.example)return illustrativeBlocks(doc.body);
  const lines=doc.body.split(/\n+/).map(x=>x.trim()).filter(Boolean);
  if(!lines.length)return [{heading:"Documento",tag:"SECÇÃO",icon:<FileText size={17}/>,text:"Documento sem corpo textual."}];
  return lines.slice(0,60).map((line,i)=>{
    const isHeading=/^(#{1,3}\s|[A-ZÁÉÍÓÚÇ ]{7,}:$)/.test(line);
    return {heading:isHeading?line.replace(/^#+\s*/,""):(i===0?"Conteúdo estruturado":`Secção ${i+1}`),
      tag:isHeading?"TÓPICO":"SECÇÃO",icon:<FileText size={17}/>,text:isHeading?"":line};
  });
}
function makeDocument(raw:Entity):VisualDocument{
  return {id:"visual-demo",title:raw.title.replace(/\.[^.]+$/,""),
    body:raw.body,created_ms:Date.now(),provider:"DeepSeek",profile:"Detalhado",
    example:true,sourceTitle:raw.title};
}
function adaptDocument(doc:Entity,raw:Entity):VisualDocument{
  return {id:doc.id,title:doc.title,body:doc.body,
    created_ms:doc.created_ms,provider:String(doc.attributes.engine??"Motor não informado"),
    profile:String(doc.attributes.profile??"Estruturado"),example:false,sourceTitle:raw.title};
}

export function DocumentReader({doc,ws,accountId,onBack}:{
  doc:VisualDocument;ws:string;accountId:string;onBack:()=>void;onNotebook:()=>void
}){
  const [showModal,setShowModal]=useState(false);
  const [createNew,setCreateNew]=useState(false);
  const [newTitle,setNewTitle]=useState("");
  const [selected,setSelected]=useState("");
  const [modalMessage,setModalMessage]=useState("");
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
          <button onClick={()=>setModalMessage("Fluxo demonstrativo: salvar uma prévia no Caderno ainda não está integrado nesta versão Web.")}>
            Guardar
          </button>
          <button className="secondary" onClick={()=>{setShowModal(false);setModalMessage("")}}>Cancelar</button>
        </div>
        <p className="desktop-modal-caption">Protótipo visual. Nenhuma nota foi gravada.</p>
      </section>
    </div>}
  </div>;
}

export function PreviewExperience({raw,documents,onRead}:{
  raw:Entity;documents:Entity[];onRead:(doc:VisualDocument)=>void
}){
  const [composer,setComposer]=useState(false);
  const [provider,setProvider]=useState("DeepSeek");
  const [model,setModel]=useState("DeepSeek Flash (API verificada)");
  const [profile,setProfile]=useState("Detalhado");
  const [generating,setGenerating]=useState(false);
  const [status,setStatus]=useState("");
  const [demoDoc,setDemoDoc]=useState<VisualDocument|null>(null);
  const models:Record<string,string[]>={
    "DeepSeek":["DeepSeek Flash (API verificada)","DeepSeek Chat"],
    "OpenAI":["GPT-4o","GPT-4.1"],
    "Gemini":["Gemini Flash","Gemini Pro"],
  };
  function runDemo(){
    if(generating)return;
    setGenerating(true);setStatus("A compor prévia de demonstração visual...");
    window.setTimeout(()=>{
      const doc=makeDocument(raw);setDemoDoc(doc);
      setGenerating(false);setComposer(false);
      setStatus("Exemplo visual concluído. Nenhuma API de IA foi acionada.");
      onRead(doc);
    },700);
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
    {documents.length>0||demoDoc?
      <div className="preview-list">
        {documents.map(x=><button className="preview-item" key={x.id} onClick={()=>onRead(adaptDocument(x,raw))}>
          <span className="preview-item-icon"><FileText size={17}/></span>
          <span className="preview-item-copy"><strong>{x.title}</strong><span>{formatDate(x.created_ms)} · Leitura</span></span>
          <span className="preview-readonly">Leitura</span><ChevronRight size={16}/></button>)}
        {demoDoc&&<button className="preview-item" onClick={()=>onRead(demoDoc)}>
          <span className="preview-item-icon"><Sparkles size={17}/></span>
          <span className="preview-item-copy"><strong>Exemplo visual: {demoDoc.title}</strong>
            <span>Não persistido · Demonstração</span></span>
          <ChevronRight size={16}/></button>}
      </div>:
      !composer&&<div className="preview-empty"><FileText size={18}/><span>Nenhuma prévia criada para este transcript.</span></div>}
    {composer&&<div className="preview-composer">
      <div className="preview-composer-intro"><strong>Como deseja organizar esta prévia?</strong>
        <span>Escolha o motor e o perfil. A geração real só começa após uma confirmação em versão futura.</span>
      </div>
      <div className="preview-composer-grid">
        <label><span>Motor de formatação</span><span>Provedor</span>
          <select value={provider} aria-label="Provedor de formatação"
            onChange={e=>{setProvider(e.currentTarget.value);setModel(models[e.currentTarget.value][0])}}>
            {Object.keys(models).map((x)=><option key={x}>{x}</option>)}
          </select>
          <span>Modelo</span>
          <select value={model} aria-label="Modelo de formatação"
            onChange={e=>setModel(e.currentTarget.value)}>
            {models[provider].map(x=><option key={x}>{x}</option>)}
          </select>
        </label>
        <div className="preview-composer-profile">
          <span>Perfil</span><label htmlFor="preview-profile">Tipo de organização</label>
          <select id="preview-profile" value={profile} onChange={e=>setProfile(e.currentTarget.value)}>
            {["Detalhado","Resumido","Técnico","Ações e decisões"].map(x=><option key={x}>{x}</option>)}
          </select>
          <p className="preview-profile-tip">Dica: o perfil define como o conteúdo será organizado. Após gerar, a prévia abre automaticamente.</p>
        </div>
      </div>
      <div className="preview-engine-info"><span>{model}: perfil ilustrativo de formatação. A API e os preços ainda não foram configurados no Web.</span><strong>Custo estimado indisponível</strong></div>
      <div className="preview-composer-actions">
        <button disabled={generating} onClick={runDemo}>{generating?<><span className="spinner"/> A gerar prévia...</>:"Gerar prévia"}</button>
        <span>Demonstrativo visual. Não há transmissão a fornecedores de IA.</span>
      </div>
      {status&&<div className="preview-status" role="status">{status}</div>}
    </div>}
    {!composer&&status&&<div className="preview-status" role="status">{status}</div>}
  </section>;
}
