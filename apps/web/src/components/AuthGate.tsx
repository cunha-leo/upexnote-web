import { type FormEvent, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { BrandMark, Wordmark } from "./Brand";
import { ErrorNotice } from "./Feedback";
import { webApi, type AuthSession } from "../lib/api";

/** SVGs reusados do login Desktop Personal v0.45.0 (App.tsx). */
function GoogleG() {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M21.6 12.2c0-.7-.06-1.4-.18-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z"/>
    <path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" opacity=".8"/>
    <path d="M6.4 14a6 6 0 0 1 0-3.8V7.6H3.1a10 10 0 0 0 0 8.9L6.4 14z" opacity=".6"/>
    <path d="M12 6c1.5 0 2.8.5 3.8 1.5L18.7 5A10 10 0 0 0 3.1 7.6L6.4 10c.8-2.3 3-4 5.6-4z" opacity=".9"/>
  </svg>;
}
function GithubMark() {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
  </svg>;
}
export function AuthGate({ onAuthenticated }: { onAuthenticated: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null); setBusy(true);
    try {
      const response = mode === "login"
        ? await webApi.login(email, password)
        : await webApi.register(email, password, displayName);
      setPassword("");
      onAuthenticated(response);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  function changeMode() {
    setMode(mode === "login" ? "register" : "login");
    setPassword("");
    setPasswordVisible(false);
    setError(null);
  }

  // Login com identidade Nord canônica do Desktop v0.45, independentemente de
  // preferências antigas salvas neste navegador durante a fundação Web.
  // Depois de autenticar, os 12 temas do workspace continuam disponíveis.
  return <div className="profile-gate web-auth-page" data-theme="nord">
    <header className="pg-head web-auth-brand" aria-label="UpexNote">
      <span className="brand-mark"><BrandMark size={29}/></span>
      <Wordmark/>
    </header>
    <main className="login-card web-auth-card">
      <h1 className="pg-title">{mode === "login" ? "Iniciar sessão" : "Criar conta"}</h1>
      <div className="web-auth-socials">
        <button className="secondary social-btn" type="button" disabled
          title="OAuth Google Web ainda não configurado" aria-label="Continuar com Google (em preparação)">
          <GoogleG/> Continuar com Google
        </button>
        <button className="secondary social-btn" type="button" disabled
          title="OAuth GitHub Web ainda não configurado" aria-label="Continuar com GitHub (em preparação)">
          <GithubMark/> Continuar com GitHub
        </button>
      </div>
      <div className="login-divider"><span>ou</span></div>
      <form className="web-auth-form" onSubmit={submit}>
        {mode === "register" && <div className="field web-auth-field">
          <label htmlFor="name">Nome de exibição</label>
          <input id="name" type="text" autoComplete="name" required minLength={1} maxLength={120}
            value={displayName} onChange={e => setDisplayName(e.target.value)} />
        </div>}
        <div className="field web-auth-field">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="email" spellCheck={false} required
            maxLength={254} value={email} onChange={e => setEmail(e.target.value)}/>
        </div>
        <div className="field web-auth-field">
          <label htmlFor="password">Senha</label>
          <div className="secret-input web-auth-secret">
            <input id="password" type={passwordVisible ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required minLength={mode === "register" ? 12 : 1} maxLength={128}
              value={password} onChange={e => setPassword(e.target.value)} />
            <button className="secret-toggle" type="button"
              title={passwordVisible ? "Ocultar senha" : "Mostrar senha"}
              aria-label={passwordVisible ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={passwordVisible}
              onClick={() => setPasswordVisible(v => !v)}>
              {passwordVisible ? <EyeOff size={19}/> : <Eye size={19}/>}
            </button>
          </div>
        </div>
        {error != null && <ErrorNotice error={error}/>}
        <button className="login-primary web-auth-submit" type="submit" disabled={busy}>
          {busy ? "A validar…" : mode === "login" ? "Entrar" : "Criar conta"}
        </button>
      </form>
      <div className="login-links">
        <button className="link-btn" type="button" disabled={busy} onClick={changeMode}>
          {mode === "login" ? "Criar conta" : "Já tenho uma conta"}
        </button>
      </div>
    </main>
    <p className="login-value-message">
      {"Não deixe o conhecimento terminar quando uma reunião, aula ou vídeo acaba.\nCapture, transforme, organize e reutilize."}
    </p>
  </div>;
}
