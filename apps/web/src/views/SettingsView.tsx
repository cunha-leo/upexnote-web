import { LogOut, Monitor, ShieldCheck, Type } from "lucide-react";
import { THEMES, type Density, type Theme } from "../lib/appearance";
import { type AuthSession } from "../lib/api";

type Appearance = {
  theme:Theme;setTheme:(v:Theme)=>void;
  density:Density;setDensity:(v:Density)=>void;
  scale:number;setScale:(v:number)=>void;
};
export function SettingsView({session,appearance,onLogout}:{session:AuthSession;appearance:Appearance;onLogout:()=>void}) {
  return <div className="view-pane">
    <div className="web-page-head"><div><span className="web-eyebrow">PREFERÊNCIAS</span><h1>Definições</h1>
      <p className="muted">Aparência e navegação alinhadas à experiência Desktop Personal.</p></div>
      <div className="web-head-icon"><Monitor size={24}/></div></div>
    <div className="web-settings-grid">
      <section className="card web-panel">
        <h2>APARÊNCIA · 12 TEMAS DO DESKTOP</h2>
        <div className="web-theme-grid">{THEMES.map(([id,label])=>
          <button key={id} className={"web-theme-choice"+(appearance.theme===id?" selected":"")}
            data-theme={id} aria-pressed={appearance.theme===id} onClick={()=>appearance.setTheme(id)}>
            <span className="web-theme-swatch"><i/><i/><i/></span><strong>{label}</strong></button>)}
        </div>
      </section>
      <section className="web-stack">
        <div className="card web-panel"><h2><Type size={16}/> TIPOGRAFIA E LAYOUT</h2>
          <label className="web-inline-label" htmlFor="density">Densidade</label>
          <select id="density" value={appearance.density} onChange={e=>appearance.setDensity(e.target.value as Density)}>
            <option value="compact">Compacto (padrão)</option><option value="comfortable">Confortável</option></select>
          <label className="web-inline-label" htmlFor="font-scale">Tamanho de fonte: {Math.round(appearance.scale*100)}%</label>
          <input id="font-scale" type="range" min={0.9} max={1.15} step={0.05} value={appearance.scale}
            onChange={e=>appearance.setScale(Number(e.target.value))} />
          <p className="muted web-small">Preferências visuais ficam neste navegador. Nenhum conteúdo sensível é persistido no cache local.</p>
        </div>
        <div className="card web-panel"><h2><ShieldCheck size={16}/> CONTA E PRIVACIDADE</h2>
          <dl className="web-account"><div><dt>Conta</dt><dd>{session.user.display_name}</dd></div>
            <div><dt>Email</dt><dd>{session.user.email}</dd></div>
            <div><dt>Workspace</dt><dd>{session.workspaces[0]?.name||"—"}</dd></div>
            <div><dt>Permissão</dt><dd>{session.workspaces[0]?.role||"—"}</dd></div></dl>
          <button className="web-secondary" onClick={onLogout}><LogOut size={16}/> Sair e invalidar cache</button>
          <p className="muted web-small">Credenciais e arquivos originais do Recorder nunca são transferidos automaticamente.</p>
        </div>
      </section>
    </div>
  </div>;
}
