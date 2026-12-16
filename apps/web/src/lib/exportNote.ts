import JSZip from "jszip";
import {Document, HeadingLevel, Packer, Paragraph, TextRun} from "docx";
import type {Entity} from "./api";

export type ExportSections = {
  body:boolean; annotations:boolean; references:boolean; glossary:boolean;
  links:boolean; provenance:boolean;
};
function safe(value:string){return value.replace(/[\\/:*?"<>|]/g,"-").slice(0,110)||"Caderno";}
function runs(text:string):TextRun[]{
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|==[^=]+==|<u>[^<]+<\/u>)/g)
    .filter(Boolean).map(piece=>{
      if(piece.startsWith("**")&&piece.endsWith("**"))
        return new TextRun({text:piece.slice(2,-2),bold:true});
      if(piece.startsWith("*")&&piece.endsWith("*"))
        return new TextRun({text:piece.slice(1,-1),italics:true});
      if(piece.startsWith("<u>")&&piece.endsWith("</u>"))
        return new TextRun({text:piece.slice(3,-4),underline:{}});
      if(piece.startsWith("==")&&piece.endsWith("=="))
        return new TextRun({text:piece.slice(2,-2),highlight:"yellow"});
      return new TextRun({text:piece});
    });
}
function paragraphs(markdown:string):Paragraph[]{
  return markdown.split(/\r?\n/).map(line=>{
    const heading=/^(#{1,3})\s+(.+)$/.exec(line);
    if(heading)return new Paragraph({heading:heading[1].length===1
      ?HeadingLevel.HEADING_1:heading[1].length===2
        ?HeadingLevel.HEADING_2:HeadingLevel.HEADING_3,
      children:runs(heading[2])});
    const bullet=/^[-*]\s+(.+)$/.exec(line);
    if(bullet)return new Paragraph({bullet:{level:0},children:runs(bullet[1])});
    const ordered=/^\d+\.\s+(.+)$/.exec(line);
    if(ordered)return new Paragraph({numbering:{reference:"ordered-notes",level:0},children:runs(ordered[1])});
    return new Paragraph({children:runs(line||" ")});
  });
}
function lines(items:Entity[],format:(item:Entity)=>string){
  return items.length?items.map(format).join("\n\n"):"Nenhum registro nesta camada.";
}
export async function exportNoteZip(args:{
  note:Entity;title:string;markdown:string;
  sections:ExportSections;annotations:Entity[];references:Entity[];
  glossary:Entity[];keywords:Entity[];links:Entity[];
}):Promise<void>{
  const {note,title,markdown,sections,annotations,references,glossary,keywords,links}=args;
  if(!Object.values(sections).some(Boolean))throw new Error("Selecione ao menos uma camada para exportar.");
  const zip=new JSZip();
  const base=safe(title);
  const chosenBody=sections.body?markdown:"";
  if(sections.body){
    zip.file(base+".md","# "+title+"\n\n"+chosenBody+"\n");
    const document=new Document({
      numbering:{config:[{reference:"ordered-notes",levels:[{
        level:0,format:"decimal",text:"%1.",alignment:"start",
      }]}]},
      sections:[{properties:{},children:[
        new Paragraph({text:title,heading:HeadingLevel.TITLE}),
        ...paragraphs(chosenBody),
      ]}],
    });
    zip.file(base+".docx",await Packer.toBlob(document));
    zip.file("prompt-para-IA.md","# Material de estudo\n\nFonte: "+title+
      "\n\nOrganize o conteúdo abaixo preservando os fatos e assinalando informações não presentes no original.\n\n"+
      chosenBody+"\n");
  }
  if(sections.annotations)zip.file("anotacoes.md","# Anotações\n\n"+
    lines(annotations,x=>"- "+x.body)+"\n");
  if(sections.references)zip.file("referencias.md","# Referências\n\n"+
    lines(references,x=>"- ["+x.title+"]("+x.body+")")+"\n");
  if(sections.glossary){
    zip.file("glossario.md","# Glossário\n\n"+
      lines(glossary,x=>"- **"+x.title+"**: "+x.body)+"\n");
    zip.file("palavras-chave.md","# Palavras-chave\n\n"+
      lines(keywords,x=>"- "+x.title)+"\n");
  }
  if(sections.links)zip.file("ligacoes.md","# Ligações entre notas\n\n"+
    lines(links,x=>"- "+x.title)+"\n");
  if(sections.provenance)zip.file("proveniencia.json",
    JSON.stringify({note_id:note.id,source_id:note.source_id,
      source_attributes:note.attributes,revision:note.revision,
      exported_at:new Date().toISOString()},null,2));
  const data=await zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:6}});
  const url=URL.createObjectURL(data);
  try{
    const a=document.createElement("a");
    a.href=url;a.download=base+".zip";
    document.body.appendChild(a);a.click();a.remove();
  }finally{window.setTimeout(()=>URL.revokeObjectURL(url),2000)}
}
