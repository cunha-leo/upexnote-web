import { type FormEvent, useState } from "react";
import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { BrandMark, Wordmark } from "./Brand";
import { ErrorNotice } from "./Feedback";
import { webApi, type AuthSession } from "../lib/api";

export function AuthGate({ onAuthenticated }: { onAuthenticated: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null); setBusy(true);
    try {
      const response = mode === "login"
        ? await webApi.login(email,password)
        : await webApi.register(email,password,displayName);
      setPassword("");
      onAuthenticated(response);
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }
  return <div className="web-auth-page">
    <div className="web-auth-header"><div className="brand-mark"><BrandMark size={28}/></div>
      <Wordmark/><span className="web-auth-label">Premium Web</span></div>
    <main className="web-auth-card card">
      <div className="web-auth-icon"><LockKeyhole size={26}/></div>
      <h1>{mode === "login" ? "Aceder ao workspace" : "Criar workspace de desenvolvimento"}</h1>
      <p className="muted">O seu conhecimento, Biblioteca e Cadernos em uma experiência Web alinhada ao Desktop.</p>
      <form onSubmit={submit}>
        {mode==="register" && <div className="field"><label htmlFor="name">Nome de exibição</label>
          <input id="name" type="text" autoComplete="name" required minLength={1} maxLength={120}
            value={displayName} onChange={e=>setDisplayName(e.target.value)} /></div>}
        <div className="field"><label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} maxLength={254}
            onChange={e=>setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="password">Senha</label>
          <input id="password" type="password" autoComplete={mode==="login"?"current-password":"new-password"}
            required minLength={mode==="register"?12:1} value={password} onChange={e=>setPassword(e.target.value)} /></div>
        {error != null && <ErrorNotice error={error}/>}
        <button className="web-primary full" type="submit" disabled={busy}>
          {busy?"A validar…":mode==="login"?"Entrar no UpexNote":"Criar conta local"} <ArrowRight size={16}/>
        </button>
      </form>
      <button className="web-auth-toggle" onClick={()=>{setMode(mode==="login"?"register":"login");setError(null)}}>
        {mode==="login"?"Ambiente de desenvolvimento: criar conta":"Já possui conta? Entrar"}
      </button>
      <div className="web-auth-safe"><ShieldCheck size={16}/>
        <span>Autenticação de desenvolvimento isolada. Nenhuma conta real do Desktop é migrada automaticamente.</span></div>
    </main>
    <p className="web-auth-foot">UpexNote Web · Em desenvolvimento · Sem deploy público</p>
  </div>;
}
