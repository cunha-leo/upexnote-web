import { LogOut } from "lucide-react";
import { THEMES, type Density, type Theme } from "../lib/appearance";
import { type AuthSession } from "../lib/api";

type Appearance = {
  theme:Theme;setTheme:(next:Theme)=>void;
  density:Density;setDensity:(next:Density)=>void;
  scale:number;setScale:(next:number)=>void;
  font:"segoe"|"inter";setFont:(next:"segoe"|"inter")=>void;
  weight:number;setWeight:(next:number)=>void;
};
export function SettingsView({session,appearance,onLogout}:{
  session:AuthSession;appearance:Appearance;onLogout:()=>void
}){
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
              <span className="tc-body">
                <span className="tc-line accent"/><span className="tc-line"/><span className="tc-line dim"/>
              </span></span>
            <span className="tc-name">
              {appearance.theme===id&&<span className="tc-check">✓</span>}{label}
            </span>
          </button>)}
        </div>
      </div>
      <div className="field">
        <label>Densidade</label>
        <div className="seg">
          <button className={appearance.density==="comfortable"?"on":""}
            onClick={()=>appearance.setDensity("comfortable")}>Confortável</button>
          <button className={appearance.density==="compact"?"on":""}
            onClick={()=>appearance.setDensity("compact")}>Compacta</button>
        </div>
        <div className="engine-info">Modifica fontes e espaçamentos, sem reduzir o conteúdo.</div>
      </div>
      <div className="field">
        <label>Idioma da interface</label>
        <div className="seg">
          <button className="on" type="button">Português</button>
          <button disabled title="Tradução Web ainda não portada" type="button">English</button>
          <button disabled title="Tradução Web ainda não portada" type="button">Español</button>
        </div>
      </div>
    </section>
    <section className="card">
      <h2>TIPOGRAFIA</h2>
      <div className="field">
        <label htmlFor="typ-font">Fonte</label>
        <select id="typ-font" value={appearance.font} onChange={e=>appearance.setFont(e.currentTarget.value as "segoe"|"inter")}>
          <option value="segoe">Segoe UI Variable — padrão Windows 11</option>
          <option value="inter">Inter Variable — pacote Web</option>
        </select>
        <div className="type-preview" style={{
          fontFamily:appearance.font==="inter"?"'Inter Variable','Segoe UI',sans-serif":"Segoe UI Variable Text,Segoe UI,system-ui,sans-serif",
          fontWeight:appearance.weight}}>
          The quick brown fox jumps over the lazy dog. 0123456789 — AaBbCc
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
      <button className="secondary" onClick={()=>{
        appearance.setFont("segoe");appearance.setWeight(400);appearance.setScale(1);
      }}>Restaurar tipografia</button>
      <div className="engine-info">Famílias adicionais da edição Desktop serão incorporadas quando os arquivos forem licenciados e disponibilizados ao Web.</div>
    </section>
    <section className="card">
      <h2>CONTA E CREDENCIAIS</h2>
      <p className="muted">A integração de chaves BYOK do Desktop ao backend Web ainda não está disponível. Nenhuma chave é recebida nesta tela.</p>
      <div className="field"><label>Nome</label><input readOnly value={session.user.display_name}/></div>
      <div className="field"><label>E-mail</label><input readOnly value={session.user.email}/></div>
      <div className="field"><label>Workspace</label><input readOnly value={session.workspaces[0]?.name??"—"}/></div>
      <button className="secondary" onClick={onLogout}><LogOut size={15}/> Sair da conta</button>
    </section>
  </div>;
}
