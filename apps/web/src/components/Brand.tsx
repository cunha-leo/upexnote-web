/** Marca vetorial diretamente derivada da BrandMark Desktop v0.45.0. */
export function BrandMark({ size = 24 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    <line x1="9" y1="10" x2="9" y2="13" />
    <line x1="12" y1="8.5" x2="12" y2="14.5" />
    <line x1="15" y1="10" x2="15" y2="13" />
  </svg>;
}
export function Wordmark() { return <span className="wordmark"><span className="up">Upex</span><span className="ex">Note</span></span>; }
