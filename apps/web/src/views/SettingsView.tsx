import { Eye } from "lucide-react";
import { THEMES, type Density, type Theme } from "../lib/appearance";

type Appearance = {
  theme: Theme; setTheme: (next: Theme) => void;
  density: Density; setDensity: (next: Density) => void;
  scale: number; setScale: (next: number) => void;
  font: "segoe" | "inter"; setFont: (next: "segoe" | "inter") => void;
  weight: number; setWeight: (next: number) => void;
};

const CREDENTIALS = [
  ["AssemblyAI API Key", "Motor principal. Obtém em console.assemblyai.com"],
  ["OpenAI API Key", "GPT-Transcribe e motores legados Whisper/gpt-4o · platform.openai.com"],
  ["Deepgram API Key", "Obtém em console.deepgram.com"],
  ["DeepSeek API Key", "Formatação e prévias · platform.deepseek.com"],
  ["Grok / xAI API Key", "Transcrição Grok Voice, formatação e prévias · console.x.ai"],
  ["Anthropic / Claude API Key", "Formatação e prévias Claude · console.anthropic.com"],
  ["Google Gemini API Key", "Áudio multimodal, formatação e prévias · aistudio.google.com"],
  ["ElevenLabs API Key", "Voz, narração e futuras VSLs; ainda sem síntese integrada · elevenlabs.io"],
  ["Groq API Key", "Transcrição Whisper V3/Turbo · console.groq.com; requer chave Groq"],
] as const;

/**
 * Espelho de Definições da edição Desktop Personal v0.45.
 * Estrutura canónica (App.tsx do Desktop):
 * AppearanceCard → TypographyCard → SettingsView → StorageSettingsCard.
 * Não existe "Conta Web" nem secções novas nesta vista.
 *
 * Os campos de credenciais e diretório são apenas representação visual:
 * nunca se recolhem chaves nem se afirma acesso ao filesystem local.
 */
export function SettingsView({appearance}:{appearance:Appearance}){
  return <div className="desktop-settings">
    <section className="card">
      <h2>APARÊNCIA</h2>
      <div className="field">
        <label>Tema</label>
        <div className="theme-grid">
          {THEMES.map(([id, name])=><button key={id} data-theme={id}
            type="button" className={"theme-card"+(appearance.theme===id?" selected":"")}
            aria-pressed={appearance.theme===id} aria-label={name}
            onClick={()=>appearance.setTheme(id)}>
            <span className="tc-preview"><span className="tc-side"/>
              <span className="tc-body">
                <span className="tc-line accent"/><span className="tc-line"/><span className="tc-line dim"/>
              </span>
            </span>
            <span className="tc-name">{appearance.theme===id&&<span className="tc-check">✓</span>}{name}</span>
          </button>)}
        </div>
      </div>
      <div className="field">
        <label>Densidade</label>
        <div className="seg">
          <button type="button" className={appearance.density==="comfortable"?"on":""}
            onClick={()=>appearance.setDensity("comfortable")}>Confortável</button>
          <button type="button" className={appearance.density==="compact"?"on":""}
            onClick={()=>appearance.setDensity("compact")}>Compacto</button>
        </div>
        <div className="engine-info">Compacto reduz tamanhos de letra e espaçamentos — mais conteúdo no ecrã. O zoom (Ctrl + scroll) continua disponível por cima de qualquer densidade.</div>
      </div>
      <div className="field">
        <label>Idioma da interface</label>
        <div className="seg">
          <button type="button" className="on">Português</button>
          <button type="button" disabled title="Idiomas ainda não portados">English</button>
          <button type="button" disabled title="Idiomas ainda não portados">Español</button>
        </div>
        <div className="engine-info">Só os textos da aplicação — os transcripts ficam sempre na língua do áudio.</div>
      </div>
    </section>

    <section className="card">
      <h2>TIPOGRAFIA</h2>
      <div className="field">
        <label htmlFor="typ-font">Fonte</label>
        <select id="typ-font" value={appearance.font}
          onChange={e=>appearance.setFont(e.currentTarget.value as "segoe" | "inter")}>
          <optgroup label="Recomendadas (empacotadas)">
            <option value="segoe">Segoe UI Variable (sistema) — Fluent / Windows 11</option>
            <option value="inter">Inter — Notion, Linear, Figma</option>
            {[
              "Geist — Vercel","Roboto Flex — Google / Android","Open Sans — humanista workhorse",
              "Lato — Slack","Source Sans 3 — Adobe","IBM Plex Sans — IBM Carbon",
              "Manrope — SaaS moderno","DM Sans — geométrica limpa","Figtree — geométrica amigável",
              "Nunito Sans — arredondada-humanista","Public Sans — USWDS, sóbria",
              "Lexend — acessibilidade: fluência de leitura","Atkinson Hyperlegible — acessibilidade: máxima distinção"
            ].map(name=><option key={name} disabled>{name}</option>)}
          </optgroup>
        </select>
        <div className="type-preview" style={{
          fontFamily:appearance.font==="inter"?"'Inter Variable', 'Segoe UI', sans-serif":"'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
          fontWeight:appearance.weight}}>
          A raposa ágil salta sobre o cão preguiçoso. 0123456789 — AaBbCc àéõç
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
      <div className="field desktop-shadow-option">
        <label><input type="checkbox" checked={false} disabled
          title="Sombra de texto ainda não sincronizada com o Desktop"/>
          <span>Sombra no texto (profundidade subtil)</span></label>
      </div>
      <button className="secondary" type="button" onClick={()=>{
        appearance.setFont("segoe");appearance.setScale(1);appearance.setWeight(400);
      }}>Repor tipografia</button>
    </section>

    <section className="card desktop-credential-panel">
      <h2>DEFINIÇÕES — CHAVES E CREDENCIAIS</h2>
      <p className="muted desktop-settings-intro">
        No Desktop, as chaves são guardadas no cofre do Windows. Nesta edição Web, os motores serão ligados com credenciais protegidas no servidor; nenhuma chave local é importada automaticamente ou apresentada aqui.
      </p>
      {CREDENTIALS.map(([name,hint])=><div className="field cred desktop-cred" key={name}>
        <div className="cred-head">
          <label>{name}</label><span className="badge warn">Configuração Web pendente</span>
        </div>
        <div className="row">
          <div className="secret-input desktop-visual-secret">
            <input type="text" readOnly disabled placeholder="Cola aqui o valor…" aria-label={name}
              title="Representação visual: nenhuma chave é recolhida nesta versão Web"/>
            <span className="desktop-visual-eye" aria-hidden="true"><Eye size={17}/></span>
          </div>
          <button type="button" disabled title="BYOK Web indisponível">Guardar</button>
        </div>
        <div className="engine-info">{hint}</div>
      </div>)}
    </section>

    <section className="card desktop-storage-panel">
      <h2>TRANSCRIÇÕES — ONDE GUARDAR</h2>
      <p className="muted desktop-settings-intro">
        Na edição Web, as transcrições e notas ficam na Biblioteca do teu workspace. Os originais de áudio e vídeo não são guardados na VPS. A escolha de pastas locais continua exclusiva do Desktop.
      </p>
      <div className="field">
        <label>Armazenamento ativo</label>
        <span className="badge">Biblioteca Web · workspace</span>
      </div>
      <div className="field">
        <label>Pasta padrão</label>
        <div className="row desktop-storage-picker">
          <input type="text" readOnly value="Biblioteca Web / Transcrições"
            title="Armazenamento no workspace da aplicação; sem acesso a pastas deste computador"/>
          <button type="button" className="secondary" disabled>Escolher…</button>
          <button type="button" className="secondary" disabled>Repor padrão</button>
        </div>
        <div className="engine-info">Pastas e sincronização com OneDrive/Google Drive continuam disponíveis no Desktop, não nesta edição Web.</div>
      </div>
      <div className="field">
        <label className="desktop-storage-toggle">
          <input type="checkbox" checked={false} disabled aria-disabled="true"/>
          <span>Organizar em subpastas por dia e motor (disponível no Desktop)</span>
        </label>
        <div className="engine-info">
          Na edição Web, a organização é feita por workspace e pelos metadados do conteúdo. A criação de pastas locais não está disponível no navegador.
        </div>
      </div>
      <div className="field">
        <label className="desktop-storage-toggle">
          <input type="checkbox" checked={false} disabled aria-disabled="true"/>
          <span>Partilhar eventos técnicos anónimos (não ativado no Web)</span>
        </label>
        <div className="engine-info">
          Esta opção pertence ao Desktop. A edição Web não declara telemetria anónima ativada sem uma configuração de privacidade própria.
        </div>
      </div>
    </section>
  </div>;
}
