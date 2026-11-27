import { Fragment, type ReactNode } from "react";

/** Representação textual segura para a prévia visual de notas.
 * Não usa dangerouslySetInnerHTML: o conteúdo de terceiros é sempre escapado pelo React.
 */
function inlineText(value:string):ReactNode{
  const parts=value.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return parts.map((p,i)=>p.startsWith("**")&&p.endsWith("**")
    ?<strong key={i}>{p.slice(2,-2)}</strong>
    :p.startsWith("*")&&p.endsWith("*")
      ?<em key={i}>{p.slice(1,-1)}</em>
      :<Fragment key={i}>{p}</Fragment>);
}
export function RichNoteView({body,onEdit}:{body:string;onEdit:()=>void}){
  const lines=body.replace(/\r\n/g,"\n").split("\n");
  const out:ReactNode[]=[];
  let bullets:string[]=[];
  let ordered:string[]=[];
  const flush=()=>{
    if(bullets.length){const items=bullets;out.push(<ul key={"ul"+out.length}>{items.map((x,i)=><li key={i}>{inlineText(x)}</li>)}</ul>);bullets=[];}
    if(ordered.length){const items=ordered;out.push(<ol key={"ol"+out.length}>{items.map((x,i)=><li key={i}>{inlineText(x)}</li>)}</ol>);ordered=[];}
  };
  for(const line of lines){
    if(/^\s*[-*]\s+/.test(line)){if(ordered.length)flush();bullets.push(line.replace(/^\s*[-*]\s+/,""));continue;}
    if(/^\s*\d+\.\s+/.test(line)){if(bullets.length)flush();ordered.push(line.replace(/^\s*\d+\.\s+/,""));continue;}
    flush();
    const h=line.match(/^\s*(#{1,3})\s+(.+)$/);
    if(h){out.push(h[1].length===1?<h1 key={out.length}>{inlineText(h[2])}</h1>:
      h[1].length===2?<h2 key={out.length}>{inlineText(h[2])}</h2>:
      <h3 key={out.length}>{inlineText(h[2])}</h3>);continue;}
    if(line.trim())out.push(<p key={out.length}>{inlineText(line)}</p>);
  }
  flush();
  return <div className="nb-note-body-rich desktop-rich-note-view" role="button" tabIndex={0}
    title="Clique duas vezes para editar esta nota" aria-label="Pré-visualização formatada. Clique duas vezes para editar."
    onDoubleClick={onEdit} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onEdit()}}}>
    {out.length?out:<p className="muted">Nota vazia. Clique duas vezes para editar.</p>}
  </div>;
}
