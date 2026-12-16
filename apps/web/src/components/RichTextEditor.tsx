import {useEffect, useRef, type ClipboardEvent, type RefObject} from "react";

const token=/(\*\*[^*]+\*\*|\*[^*]+\*|==[^=]+==|<u>[^<]+<\/u>)/g;
function inline(container:HTMLElement, source:string){
  const parts=source.split(token);
  for(const part of parts){
    if(!part)continue;
    let item:Node;
    if(part.startsWith("**")&&part.endsWith("**")){
      const bold=document.createElement("strong");
      bold.textContent=part.slice(2,-2);item=bold;
    }else if(part.startsWith("*")&&part.endsWith("*")){
      const em=document.createElement("em");
      em.textContent=part.slice(1,-1);item=em;
    }else if(part.startsWith("<u>")&&part.endsWith("</u>")){
      const u=document.createElement("u");
      u.textContent=part.slice(3,-4);item=u;
    }else if(part.startsWith("==")&&part.endsWith("==")){
      const mark=document.createElement("mark");
      mark.textContent=part.slice(2,-2);item=mark;
    }else item=document.createTextNode(part);
    container.appendChild(item);
  }
}
/** Builds editor nodes, never inserts unsanitized HTML from a stored note. */
export function hydrateEditor(editor:HTMLElement, markdown:string){
  editor.replaceChildren();
  const lines=markdown.replace(/\r\n/g,"\n").split("\n");
  let list:HTMLUListElement|HTMLOListElement|null=null;
  for(const original of lines){
    const line=original.trimEnd();
    const boldHeading=/^\*\*(#{1,3})\s+(.+)\*\*$/.exec(line.trim());
    const heading=/^(#{1,3})\s+(.+)$/.exec(line.trim());
    const header=boldHeading||heading;
    if(header){
      list=null;
      const h=document.createElement("h"+header[1].length);
      inline(h,header[2]);editor.appendChild(h);continue;
    }
    const bullet=/^\s*[-*]\s+(.+)$/.exec(line);
    const ordered=/^\s*\d+\.\s+(.+)$/.exec(line);
    if(bullet||ordered){
      const tag=bullet?"UL":"OL";
      if(!list||list.tagName!==tag){
        list=document.createElement(tag.toLowerCase()) as HTMLUListElement|HTMLOListElement;
        editor.appendChild(list);
      }
      const li=document.createElement("li");
      inline(li,(bullet||ordered)![1]);list.appendChild(li);continue;
    }
    list=null;
    const p=document.createElement("p");
    if(line)inline(p,line);
    else p.appendChild(document.createElement("br"));
    editor.appendChild(p);
  }
}
function inlineMarkdown(root:Node):string{
  if(root.nodeType===Node.TEXT_NODE)return root.textContent??"";
  if(root.nodeType!==Node.ELEMENT_NODE)return "";
  const node=root as HTMLElement;
  if(node.tagName==="BR")return "\n";
  const content=Array.from(node.childNodes).map(inlineMarkdown).join("");
  if(["B","STRONG"].includes(node.tagName))return "**"+content+"**";
  if(["I","EM"].includes(node.tagName))return "*"+content+"*";
  if(node.tagName==="U")return "<u>"+content+"</u>";
  if(node.tagName==="MARK"||(node.tagName==="SPAN"&&node.style.backgroundColor))
    return "=="+content+"==";
  return content;
}
export function markdownFromEditor(editor:HTMLElement):string{
  const lines:string[]=[];
  for(const node of Array.from(editor.childNodes)){
    if(node.nodeType===Node.TEXT_NODE){
      const t=node.textContent?.trim();
      if(t)lines.push(t);
      continue;
    }
    if(node.nodeType!==Node.ELEMENT_NODE)continue;
    const el=node as HTMLElement;
    if(["UL","OL"].includes(el.tagName)){
      const prefix=el.tagName==="UL"?"- ":null;
      Array.from(el.children).forEach((li,i)=>{
        lines.push((prefix??String(i+1)+". ")+inlineMarkdown(li).trim());
      });continue;
    }
    const text=inlineMarkdown(el).replace(/\n+$/,"");
    if(/^H[123]$/.test(el.tagName)){
      lines.push("#".repeat(Number(el.tagName[1]))+" "+text);
    }else if(text.trim()){
      lines.push(text);
    }else lines.push("");
  }
  return lines.join("\n").replace(/\n{3,}/g,"\n\n").trim();
}

export function RichTextEditor({initial,onChange,editorRef}:{
  initial:string;
  onChange:(value:string)=>void;
  editorRef:RefObject<HTMLDivElement|null>;
}){
  const initialized=useRef(false);
  useEffect(()=>{
    if(editorRef.current&&!initialized.current){
      hydrateEditor(editorRef.current,initial);
      initialized.current=true;
    }
  },[editorRef,initial]);
  function pastePlain(event:ClipboardEvent<HTMLDivElement>){
    event.preventDefault();
    const text=event.clipboardData.getData("text/plain");
    document.execCommand("insertText",false,text);
  }
  return <div className="nb-note-body-rich desktop-word-editor" role="textbox"
    aria-label="Editor visual da nota" aria-multiline="true" contentEditable
    suppressContentEditableWarning ref={editorRef}
    data-placeholder="Escreva sua nota aqui…"
    onPaste={pastePlain}
    onInput={event=>onChange(markdownFromEditor(event.currentTarget))}/>;
}
