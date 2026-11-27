import { useState } from "react";
import { LogOut, Eye, EyeOff } from "lucide-react";
import { THEMES, type Density, type Theme } from "../lib/appearance";
import { type AuthSession } from "../lib/api";

type Appearance={
  theme:Theme;setTheme:(next:Theme)=>void;
  density:Density;setDensity:(next:Density)=>void;
  scale:number;setScale:(next:number)=>void;
  font:"segoe"|"inter";setFont:(next:"segoe"|"inter")=>void;
  weight:number;setWeight:(next:number)=>void;
};
const providers=[
  ["AssemblyAI API Key","Motor principal. Obtém em console.assemblyai.com"],
  ["OpenAI API Key","whisper-1 / gpt-4o. Obtém em platform.openai.com"],
  ["Deepgram API Key","Obtém em console.deepgram.com"],
  ["DeepSeek API Key","Formatação e prévias · platform.deepseek.com"],
  ["Grok / xAI API Key","Formatação e prévias · console.x.ai"],
  ["Anthropic / Claude API Key","Formatação e prévias Claude · console.anthropic.com"],
  ["Google Gemini API Key","Formatação e prévias · aistudio.google.com"],
  ["ElevenLabs API Key","Preparado para novos motores de transcrição e voz."],
  ["OrcaRouter API Key","Preparado para garimpo de modelos · orcarouter.ai"],
] as const;
export function SettingsView({session,appearance,onLogout}:{
  session:AuthSession;appearance:Appearance;onLogout:()=>void
}){
  const [shadow,setShadow]=useState(false);
  const [showKey,setShowKey]=useState<string|null>(null);
  return <div className="desktop-settings">
    <section className="card">
      <h2>APARÊNCIA</h2>
      <div className="field">
        <label>Tema</label>
        <div className="theme-grid">
          {THEMES.map(([id,label])=><button key={id} data-theme={id}
            className={"theme-card"+(appearance.theme===id?" selected":"")}
            aria-label={label} aria-pressed={appearance.theme===id}
            onClick={()=>appearance.setTheme(id)}>
            <span className="tc-preview"><span className="tc-side"/>
              <span className="tc-body"><span className="tc-line accent"/>
                <span className="tc-line"/><span className="tc-line dim"/></span>
            </span>
            <span className="tc-name">{appearance.theme===id&&<span className="tc-check">✓</span>}{label}</span>
          </button>)}
        </div>
      </div>
      <div className="field">
        <label>Densidade</label>
        <div className="seg">
          <button className={appearance.density==="comfortable"?"on":""}
            onClick={()=>appearance.setDensity("comfortable")}>Confortável</button>
          <button className={appearance.density==="compact"?"on":""}
            onClick={()=>appearance.setDensity("compact")}>Compacto</button>
        </div>
        <p className="engine-info">Compacto reduz tamanhos de letra e espaçamentos — mais conteúdo no ecrã. O zoom (Ctrl + scroll) continua disponível por cima de qualquer densidade.</p>
      </div>
      <div className="field">
        <label>Idioma da interface</label>
        <div className="seg">
          <button className="on" type="button">Português</button>
          <button type="button" disabled title="Localização ainda não portada">English</button>
          <button type="button" disabled title="Localização ainda não portada">Español</button>
        </div>
        <p className="engine-info">Só os textos da aplicação — os transcripts ficam sempre na língua do áudio.</p>
      </div>
    </section>

    <section className="card">
      <h2>TIPOGRAFIA</h2>
      <div className="field">
        <label htmlFor="typ-font">Fonte</label>
        <select id="typ-font" value={appearance.font} onChange={e=>appearance.setFont(e.currentTarget.value as "segoe"|"inter")}>
          <optgroup label="Recomendadas (disponíveis)">
            <option value="segoe">Segoe UI Variable (sistema) — Fluent / Windows 11</option>
            <option value="inter">Inter — Notion, Linear, Figma</option>
          </optgroup>
          <optgroup label="Referências do Desktop — fonte ainda não incorporada no Web">
            {["Geist — Vercel","Roboto Flex — Google / Android","Open Sans — humanista workhorse",
              "Lato — Slack","Source Sans 3 — Adobe","IBM Plex Sans — IBM Carbon",
              "Manrope — SaaS moderno","DM Sans — geométrica limpa","Figtree — geométrica amigável",
              "Nunito Sans — arredondada-humanista","Public Sans — USWDS, sóbria",
              "Lexend — acessibilidade","Atkinson Hyperlegible — acessibilidade"].map(f=>
              <option key={f} disabled>{f}</option>)}
          </optgroup>
        </select>
        <div className={"type-preview"+(shadow?" desktop-type-shadow":"")} style={{
          fontFamily:appearance.font==="inter"?"'Inter Variable','Segoe UI',sans-serif":"'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif",
          fontWeight:appearance.weight}}>
          A raposa ágil salta sobre o cão preguiçoso. 0123456789 — AaBbCc áéõç
        </div>
      </div>
      <div className="row wrap desktop-type-sliders">
        <div className="field">
          <label htmlFor="typ-size">Tamanho — {Math.round(appearance.scale*100)}%</label>
          <input id="typ-size" type="range" min={.9} max={1.15} step={.01}
            value={appearance.scale} onChange={e=>appearance.setScale(Number(e.currentTarget.value))}/>
        </div>
        <div className="field">
          <label htmlFor="typ-weight">Peso do texto — {appearance.weight}</label>
          <input id="typ-weight" type="range" min={300} max={600} step={25}
            value={appearance.weight} onChange={e=>appearance.setWeight(Number(e.currentTarget.value))}/>
        </div>
      </div>
      <label className="desktop-text-shadow-check">
        <input type="checkbox" checked={shadow} onChange={e=>setShadow(e.currentTarget.checked)}/>
        Sombra no texto (profundidade subtil)
      </label>
      <div className="row wrap">
        <button className="secondary" onClick={()=>{
          appearance.setFont("segoe");appearance.setWeight(400);appearance.setScale(1);setShadow(false);
        }}>Repor tipografia</button>
        <button className="secondary" onClick={()=>{
          appearance.setFont("inter");appearance.setWeight(375);appearance.setScale(.98);setShadow(false);
        }}>Aplicar tipografia do Desktop (Inter · 98% · 375)</button>
      </div>
    </section>

    <section className="card desktop-credential-panel">
      <h2>DEFINIÇÕES — CHAVES E CREDENCIAIS</h2>
      <p className="muted">No Desktop, as chaves são guardadas no Windows Credential Manager. O Web Premium utilizará um cofre seguro no servidor; a gestão BYOK ainda não está ligada. Nenhuma chave será recebida nesta página.</p>
      {providers.map(([name,hint])=><div className="desktop-key-row" key={name}>
        <label>{name} <span className="desktop-key-state">Não configurada</span></label>
        <div className="row">
          <input aria-label={name} disabled type={showKey===name?"text":"password"}
            placeholder="Cola aqui o valor..." value="" readOnly/>
          <button className="secondary desktop-key-eye" disabled title="Credenciais Web ainda indisponíveis"
            onClick={()=>setShowKey(x=>x===name?null:name)}>
            {showKey===name?<EyeOff size={16}/>:<Eye size={16}/>}</button>
          <button disabled title="BYOK Web em desenvolvimento">Guardar</button>
        </div>
        <p className="engine-info">{hint}</p>
      </div>)}
    </section>

    <section className="card desktop-storage-panel">
      <h2>TRANSCRIÇÕES — ONDE GUARDAR</h2>
      <p className="muted">Os insumos textuais sincronizados ficam no workspace Web. Áudios e vídeos continuam na máquina do utilizador, sem upload automático para o servidor.</p>
      <div className="field">
        <label>Armazenamento ativo</label><span className="badge">Workspace Web (insumos)</span>
      </div>
      <div className="field"><label>Pasta padrão</label>
        <div className="row">
          <input readOnly value="Definida no Desktop — não sincronizada"/>
          <button className="secondary" disabled>Escolher...</button>
          <button className="secondary" disabled>Repor padrão</button>
        </div>
        <p className="engine-info">Dica: uma pasta no OneDrive ou Google Drive dá backup automático na nuvem.</p>
      </div>
      <label className="desktop-text-shadow-check"><input type="checkbox" checked disabled/>
        Organizar em subpastas por dia e motor (definição local do Desktop)</label>
      <label className="desktop-text-shadow-check"><input type="checkbox" disabled/>
        Partilhar eventos técnicos anónimos (ainda não disponível no Web)</label>
    </section>

    <section className="card desktop-account-panel">
      <h2>CONTA WEB</h2>
      <div className="field"><label>Nome</label><input readOnly value={session.user.display_name}/></div>
      <div className="field"><label>E-mail</label><input readOnly value={session.user.email}/></div>
      <div className="field"><label>Workspace</label><input readOnly value={session.workspaces[0]?.name??"—"}/></div>
      <button className="secondary" onClick={onLogout}><LogOut size={15}/> Sair da conta</button>
    </section>
  </div>;
}
