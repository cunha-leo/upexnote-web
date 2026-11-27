import { useState } from "react";

/**
 * Espelho visual da Central de Suporte do Desktop 0.45.
 * NÃO envia tickets: o backend comercial de suporte ainda não foi integrado.
 */
export function SupportView(){
  const [subject,setSubject]=useState("");
  const [category,setCategory]=useState("general");
  const [description,setDescription]=useState("");
  const [showNotice,setShowNotice]=useState(false);
  return <section className="card support-view desktop-support">
    <h2>CENTRAL DE SUPORTE</h2>
    <p className="engine-info">Crie e acompanhe chamados. Inclua contexto e evidências para uma análise mais rápida.</p>
    <div className="support-layout">
      <div>
        <h3>Novo chamado</h3>
        <div className="field"><label htmlFor="support-subject">Título do chamado</label>
          <input id="support-subject" value={subject} onChange={e=>setSubject(e.currentTarget.value)}/></div>
        <div className="field"><label htmlFor="support-kind">Tipo de solicitação</label>
          <select id="support-kind" value={category} onChange={e=>setCategory(e.currentTarget.value)}>
            <option value="general">General</option><option value="account">Account</option>
            <option value="transcription">Transcription</option><option value="billing">Billing</option><option value="bug">Bug</option>
          </select></div>
        <div className="field"><label htmlFor="support-description">Descrição</label>
          <textarea id="support-description" rows={7} value={description}
            onChange={e=>setDescription(e.currentTarget.value)}/></div>
        <p className="muted">Evidências e anexos poderão ser adicionados ao chamado. Nunca envie senhas, áudios, vídeos ou transcrições.</p>
        <button disabled={subject.trim().length<4||description.trim().length<8}
          onClick={()=>setShowNotice(true)}>Criar chamado</button>
        {showNotice&&<div className="engine-info" role="status">
          Protótipo visual: o envio de chamados ainda não está conectado. Nenhuma informação foi enviada.
        </div>}
      </div>
      <div><div className="row desktop-support-head">
        <h3>Meus chamados</h3><button className="secondary" onClick={()=>setShowNotice(true)}>Atualizar</button>
      </div><p className="muted">Nenhum chamado carregado.</p></div>
    </div>
  </section>;
}
