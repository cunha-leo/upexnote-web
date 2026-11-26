import { AlertCircle, ArrowLeft, LoaderCircle, SearchX } from "lucide-react";

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : String(error);
  return <div className="web-error" role="alert"><AlertCircle size={18} /><span>{message}</span>
    {onRetry && <button className="secondary" onClick={onRetry}>Tentar novamente</button>}
  </div>;
}
export function Loading({ label = "A carregar…" }: { label?: string }) {
  return <div className="web-loading" role="status"><LoaderCircle size={18} className="spin"/> {label}</div>;
}
export function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="web-empty"><SearchX size={27}/><h3>{title}</h3><p>{detail}</p></div>;
}
export function Back({ onClick, children = "Voltar" }: { onClick: () => void; children?: React.ReactNode }) {
  return <button className="web-text-button" onClick={onClick}><ArrowLeft size={15}/>{children}</button>;
}
