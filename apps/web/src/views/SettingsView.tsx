import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { webApi } from "../lib/api";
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

const CREDENTIAL_IDS=[
  "ASSEMBLYAI_API_KEY","OPENAI_API_KEY","DEEPGRAM_API_KEY",
  "DEEPSEEK_API_KEY","GROK_API_KEY","ANTHROPIC_API_KEY",
  "GEMINI_API_KEY","ELEVENLABS_API_KEY","GROQ_API_KEY",
] as const;

/**
 * Espelho de Definições da edição Desktop Personal v0.45.
 * Estrutura canónica (App.tsx do Desktop):
 * AppearanceCard → TypographyCard → SettingsView → StorageSettingsCard.
 * Não existe "Conta Web" nem secções novas nesta vista.
 *
 * No modo Local First, consulta status e pasta sem devolver chaves ao browser.
 * Novas chaves digitadas são enviadas exclusivamente à API loopback 127.0.0.1
 * e guardadas pelo worker no cofre nativo do Windows, nunca na VPS.
 */
export function SettingsView({appearance,ws,accountId}:{
  appearance:Appearance;ws:string;accountId:string;
}){
  const capabilities=useQuery({
    queryKey:["processing-capabilities",accountId,ws],
    queryFn:()=>webApi.processingCapabilities(ws),
  });
  const local=!!capabilities.data?.localfirst_ready;
  const storage=capabilities.data?.localfirst_storage;
  const [folder,setFolder]=useState("");
  const [organize,setOrganize]=useState(true);
  const [saving,setSaving]=useState(false);
  const [status,setStatus]=useState("");
  const [credentialDrafts,setCredentialDrafts]=useState<Record<string,string>>({});
  const [credentialVisible,setCredentialVisible]=useState<Record<string,boolean>>({});
  const [savingCredential,setSavingCredential]=useState("");
  const [credentialStatus,setCredentialStatus]=useState("");
  useEffect(()=>{
    if(!storage)return;
    setFolder(storage.directory);setOrganize(storage.organize);
  },[storage?.directory,storage?.organize]);
  async function saveStorage(directory=folder,sort=organize){
    if(!local||saving)return;
    setSaving(true);setStatus("");
    try{
      await webApi.updateLocalfirstSettings(ws,directory,sort);
      await capabilities.refetch();
      setStatus("Pasta padrão atualizada no Local First. As próximas transcrições usarão esta configuração.");
    }catch(e){setStatus(e instanceof Error?e.message:"Não foi possível atualizar a pasta.");}
    finally{setSaving(false)}
  }
  async function saveCredential(name:string){
    const secret=credentialDrafts[name]??"";
    if(!local||savingCredential||!secret.trim())return;
    setSavingCredential(name);setCredentialStatus("");
    try{
      await webApi.updateLocalfirstCredential(ws,name,secret);
      setCredentialDrafts(current=>({...current,[name]:""}));
      await capabilities.refetch();
      setCredentialStatus("Credencial guardada no cofre do Windows. Nenhum valor foi exibido ou copiado para a VPS.");
    }catch(e){setCredentialStatus(e instanceof Error?e.message:"Não foi possível guardar a credencial.");}
    finally{setSavingCredential("")}
  }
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
        {local
          ?"O Local First consulta as credenciais do Windows sem mostrar os valores. Para substituir uma chave, digite-a abaixo e clique Guardar; ela será enviada somente ao backend local e guardada no mesmo cofre do Desktop."
          :"No SaaS hospedado, as credenciais dependem do cofre do servidor. As chaves do Windows não são copiadas para a VPS."}
      </p>
      {CREDENTIALS.map(([name,hint],index)=><div className="field cred desktop-cred" key={name}>
        <div className="cred-head">
          <label>{name}</label><span className={"badge"+(local&&capabilities.data?.localfirst_credentials?.find(x=>x.name===CREDENTIAL_IDS[index])?.ready?" ok":" warn")}>
            {local?(capabilities.data?.localfirst_credentials?.find(x=>x.name===CREDENTIAL_IDS[index])?.ready?"Configurada no Windows":"Sem credencial"):"Configuração Web pendente"}
          </span>
        </div>
        <div className="row">
          <div className="secret-input desktop-visual-secret">
            <input type={credentialVisible[CREDENTIAL_IDS[index]]?"text":"password"}
              disabled={!local} value={credentialDrafts[CREDENTIAL_IDS[index]]??""}
              onChange={e=>{const value=e.currentTarget.value;setCredentialDrafts(current=>({...current,[CREDENTIAL_IDS[index]]:value}))}}
              placeholder={local?"Cole a nova chave para substituir ou configurar":"Credencial Web indisponível"} aria-label={name}
              autoComplete="off" spellCheck={false}
              title="A chave só é enviada ao backend deste computador quando clicar Guardar"/>
            <button type="button" className="desktop-visual-eye" disabled={!local}
              title={credentialVisible[CREDENTIAL_IDS[index]]?"Ocultar chave digitada":"Mostrar chave digitada"}
              aria-label={credentialVisible[CREDENTIAL_IDS[index]]?"Ocultar chave digitada":"Mostrar chave digitada"}
              onClick={()=>setCredentialVisible(current=>({...current,[CREDENTIAL_IDS[index]]:!current[CREDENTIAL_IDS[index]]}))}>
              {credentialVisible[CREDENTIAL_IDS[index]]?<EyeOff size={17}/>:<Eye size={17}/>}
            </button>
          </div>
          <button type="button" disabled={!local||!!savingCredential||!(credentialDrafts[CREDENTIAL_IDS[index]]??"").trim()}
            onClick={()=>void saveCredential(CREDENTIAL_IDS[index])}>
            {savingCredential===CREDENTIAL_IDS[index]?"Guardando…":"Guardar"}
          </button>
        </div>
        <div className="engine-info">{hint}</div>
      </div>)}
      {credentialStatus&&<div className="engine-info" role="status">{credentialStatus}</div>}
    </section>

    <section className="card desktop-storage-panel">
      <h2>TRANSCRIÇÕES — ONDE GUARDAR</h2>
      <p className="muted desktop-settings-intro">
        {local
          ?"A pasta padrão é a mesma configurada no Local First. O worker salva RAW e CLEAN nessa estrutura, e a Biblioteca Web mantém os textos autorizados."
          :"Na hospedagem Web, a Biblioteca guarda transcrições e notas. As pastas locais só podem ser configuradas no computador do usuário."}
      </p>
      <div className="field">
        <label>Armazenamento ativo</label>
        <span className="badge">{local?"Local First + Biblioteca Web":"Biblioteca Web · workspace"}</span>
        {local&&storage?.directory_available===false&&
          <div className="engine-info" role="status">
            A pasta padrão do Desktop não está acessível neste momento. Enquanto isso,
            as transcrições feitas pelo Web serão guardadas em {storage.fallback_directory}.
            A configuração original do Desktop foi preservada.
          </div>}
      </div>
      <div className="field">
        <label>Pasta padrão</label>
        <div className="row desktop-storage-picker">
          <input type="text" readOnly={!local} value={local?folder:"Biblioteca Web / Transcrições"}
            onChange={e=>setFolder(e.currentTarget.value)} aria-label="Pasta padrão"
            title={local?"Caminho absoluto da pasta existente no computador Local First":"Biblioteca persistida no servidor"}/>
          <button type="button" className="secondary" disabled={!local||saving||!folder.trim()}
            onClick={()=>void saveStorage()}>{saving?"Guardando…":"Guardar padrão"}</button>
          <button type="button" className="secondary" disabled={!local||saving||!storage?.default_directory}
            onClick={()=>void saveStorage(storage?.default_directory??"")}>Repor padrão</button>
        </div>
        <div className="engine-info">{local
          ?"Use um caminho absoluto de uma pasta existente neste computador. O RAW e CLEAN continuam sob controle do Local First; a pasta não é enviada à VPS."
          :"Esta página não tem permissão para acessar pastas locais de visitantes."}</div>
        {status&&<div className="engine-info" role="status">{status}</div>}
      </div>
      <div className="field">
        <label className="desktop-storage-toggle">
          <input type="checkbox" checked={local?organize:false} disabled={!local||saving}
            onChange={e=>setOrganize(e.currentTarget.checked)}/>
          <span>Organizar em subpastas por dia e motor</span>
        </label>
        <div className="engine-info">
          {local
            ?"A opção será aplicada quando clicar em Guardar padrão, usando as mesmas definições do Desktop."
            :"A organização do armazenamento do visitante não pode ser controlada pelo SaaS hospedado."}
        </div>
      </div>
      <div className="field">
        <label className="desktop-storage-toggle">
          <input type="checkbox" checked={local?!!storage?.telemetry:false} disabled aria-disabled="true"/>
          <span>Partilhar eventos técnicos anónimos (controlado pelo Desktop)</span>
        </label>
        <div className="engine-info">
          O estado mostrado corresponde às Definições do Local First quando disponível; esta página Web não ativa telemetria.
        </div>
      </div>
    </section>
  </div>;
}
