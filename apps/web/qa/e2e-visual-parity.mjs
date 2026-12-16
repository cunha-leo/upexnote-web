import { chromium } from "playwright-core";
import { mkdir, readFile } from "node:fs/promises";
import JSZip from "jszip";
import { randomUUID } from "node:crypto";

const browser=await chromium.launch({headless:true,
  executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args:["--no-sandbox"]});
await mkdir("qa/results",{recursive:true});
const page=await browser.newPage({viewport:{width:1478,height:960},deviceScaleFactor:1,acceptDownloads:true});
const errors=[];const checkpoints=[];
page.on("pageerror",e=>errors.push(e.message));
// In visual QA, mock paid providers at the HTTP boundary but persist the
// synthetic result through the real isolated local API (no cloud calls).
await page.route("**/processing/capabilities",async route=>{
  await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({
    openai_ready:true,media_proxy_enabled:true,cost_notice:"Simulação sintética QA: USD 0",
    transcription_models:["gpt-4o-transcribe"],summary_models:["gpt-4.1-mini"],
    max_media_bytes:12582912,max_summary_chars:65000,
    localfirst_ready:true,localfirst_engines:[{id:"assemblyai",provider:"assemblyai",model:"universal-3-5-pro",
      label:"AssemblyAI Universal-3.5 Pro",ready:true,recommended:true,info:"Teste"}],
    localfirst_format_engines:[{id:"deepseek",provider:"DeepSeek",model:"deepseek-flash",
      label:"DeepSeek",ready:true,recommended:true,info:"Teste"}],
    localfirst_credentials:[],localfirst_storage:{mode:"local-first",
      directory:"C:\\QA\\Pasta padrão",organize:false,directory_available:true}
  })});
});
await page.route("**/localfirst/pick-destination",async route=>{
  if(route.request().method()!=="POST")throw Error("Picker must use POST");
  await route.fulfill({status:200,contentType:"application/json",
    body:JSON.stringify({directory:"C:\\QA\\Pasta escolhida",cancelled:false})});
});
await page.route("**/processing/transcribe?*",async route=>{
  const request=route.request();
  if(request.headers()["x-consent-cloud"]!=="yes")throw Error("Consent missing");
  if(decodeURIComponent(request.headers()["x-local-destination"]??"")!=="C:\\QA\\Pasta escolhida")
    throw Error("One-off destination missing from request");
  const u=new URL(request.url()),match=u.pathname.match(/\/workspaces\/([^/]+)\//);
  if(!match)throw Error("Missing workspace");
  const entityUrl=u.origin+"/api/v1/workspaces/"+match[1]+"/entities";
  const headers={...request.headers(),"content-type":"application/json"};
  const rawText="## Contexto\nReunião de demonstração QA.\n\n## Decisões\nPreservar RAW e CLEAN.\n\n## Próximos passos\nConferir o destino.";
  const raw=await route.fetch({url:entityUrl,method:"POST",headers,
    postData:JSON.stringify({id:randomUUID(),operation_id:randomUUID(),kind:"transcript.raw",
      title:"Reunião de demonstração QA",body:rawText,
      attributes:{origin:"qa_synthetic",provider:"AssemblyAI",destination_selected:true}})});
  if(raw.status()!==201)throw Error("Synthetic RAW failed: "+raw.status());
  const result=await raw.json();
  const clean=await route.fetch({url:entityUrl,method:"POST",headers,
    postData:JSON.stringify({id:randomUUID(),operation_id:randomUUID(),kind:"transcript.clean",
      title:"Reunião de demonstração QA",body:rawText,source_id:result.id,
      attributes:{origin:"qa_synthetic_clean"}})});
  if(clean.status()!==201)throw Error("Synthetic CLEAN failed: "+clean.status());
  await route.fulfill({status:201,contentType:"application/json",body:JSON.stringify(result)});
});
await page.route("**/processing/preview",async route=>{
  const request=route.request(),input=request.postDataJSON();
  if(!input.confirm_cloud)throw new Error("Preview without consent");
  const u=new URL(request.url()),match=u.pathname.match(/\/workspaces\/([^/]+)\//);
  if(!match)throw new Error("Missing workspace");
  const fake="# Objetivo\nOrganizar dados sintéticos.\n# Resumo\nAmostra de QA.\n# Contexto\nDemonstração controlada.\n# Tópicos\n- Primeiro tema\n# Ações\nValidar experiência.\n# Dúvidas\nNão identificadas.";
  const result=await route.fetch({url:u.origin+"/api/v1/workspaces/"+match[1]+"/entities",method:"POST",
    headers:{...request.headers(),"content-type":"application/json"},
    postData:JSON.stringify({id:randomUUID(),operation_id:randomUUID(),kind:"document.preview",
      title:"Documento sintético QA",body:fake,source_id:input.raw_id,
      attributes:{provider:"OpenAI",engine:"gpt-4.1-mini",profile:"Detalhado"}})});
  if(result.status()!==201)throw new Error("Synthetic preview persistence: "+await result.text());
  await route.fulfill({response:result,status:201});
});
function ensure(ok,msg){if(!ok)throw new Error(msg);}
async function shot(label){
  await page.waitForTimeout(160);
  const stat=await page.evaluate(()=>{
    const root=document.querySelector(".desktop-parity-shell");
    const current=document.querySelector(".view-pane:not(.hidden)");
    const r=current?.getBoundingClientRect();
    return {size:innerWidth+"x"+innerHeight,scrollW:document.documentElement.scrollWidth,
      viewport:innerWidth,theme:document.documentElement.dataset.theme,
      shell:!!root,view:current?.className??"",rect:r?{x:Math.round(r.x),width:Math.round(r.width)}:null};
  });
  ensure(stat.scrollW<=stat.viewport+1,"Horizontal overflow in "+label+": "+JSON.stringify(stat));
  await page.screenshot({path:"qa/results/v045-"+label+".png",fullPage:true});
  checkpoints.push({label,...stat});
  console.log("PASS",label,JSON.stringify(stat));
}
try {
  await page.goto("http://127.0.0.1:5173/",{waitUntil:"networkidle",timeout:25000});
  await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor();
  await page.getByRole("button",{name:"Criar conta",exact:true}).click();
  await page.locator("#name").fill("QA Visual 045");
  await page.locator("#email").fill("replica-"+Date.now()+"@example.test");
  await page.locator("#password").fill("replica-visual-qa-passphrase-123");
  await page.getByRole("button",{name:"Criar conta",exact:true}).last().click();
  await page.locator(".desktop-transcribe").waitFor({timeout:15000});
  ensure(await page.getByText("Importar por URL").count()>0,"Missing URL section");
  ensure(await page.locator("#desktop-provider option").count()>=1,"STT select unavailable");
  ensure(await page.getByRole("button",{name:"Importar texto RAW"}).count()===0,
    "Invented RAW import button must be removed");
  ensure(await page.getByText("Guardar em (opcional — só desta vez)").count()===1,
    "One-off destination label missing");
  await shot("01-transcrever");
  await page.locator(".desktop-transcribe").getByRole("button",{name:"Escolher...",exact:true}).last().click();
  await page.waitForFunction(()=>document.querySelector("#desktop-output")?.value==="C:\\QA\\Pasta escolhida");
  await page.locator("input[type=file][accept='audio/*,video/*']").setInputFiles({
    name:"reuniao-sintetica.wav",mimeType:"audio/wav",buffer:Buffer.from("RIFF"+("0".repeat(80)))
  });
  await page.locator(".desktop-transcribe").getByRole("button",{name:"Transcrever",exact:true}).click();
  await page.getByRole("heading",{name:"SEU TRANSCRIPT ESTÁ PRONTO"}).waitFor();
  ensure((await page.locator("#desktop-output").inputValue())==="C:\\QA\\Pasta escolhida",
    "Desktop must retain one-off folder until Novo");
  ensure(await page.locator(".post-transcription-panel").count()===1,
    "Desktop post-transcription actions missing");
  ensure(await page.locator(".result-head").count()===1,
    "In-place transcript result missing");
  ensure(await page.locator("pre.transcript").innerText()!=="","CLEAN not displayed");
  await shot("02-transcricao-concluida");
  await page.getByRole("button",{name:"Ver transcript"}).click();
  await page.getByRole("button",{name:"Criar prévia"}).click();
  await page.getByRole("combobox",{name:"Provedor de formatação"}).waitFor();
  await shot("03-detalhe");
  await shot("04-compositor-previa");
  await page.getByRole("button",{name:"Gerar prévia",exact:true}).click();
  await page.locator(".desktop-document-blocks").waitFor({timeout:10000});
  ensure(await page.locator(".desktop-document-block").count()>=6,"Document blocks absent");
  await shot("05-documento-estruturado");
  await page.getByRole("button",{name:"Salvar no Caderno"}).click();
  await page.getByRole("dialog",{name:"Salvar no Caderno"}).waitFor();
  await shot("06-modal-salvar-caderno");
  await page.getByRole("button",{name:"Criar novo caderno"}).click();
  await page.getByPlaceholder("Nome do novo caderno").fill("Teste em demonstração");
  await shot("07-modal-criar-caderno");
  await page.getByRole("button",{name:"Cancelar",exact:true}).last().click();
  await page.getByRole("button",{name:"Voltar ao transcript"}).click();
  await page.getByRole("button",{name:"Editar",exact:true}).click();
  await page.getByRole("textbox",{name:"Conteúdo CLEAN"}).fill("CLEAN derivado QA, sem modificar o RAW.");
  await page.getByRole("button",{name:"Salvar CLEAN"}).click();
  await page.getByText("CLEAN atualizado.").waitFor();
  await shot("08-clean-editado");
  await page.locator(".nav").getByRole("button",{name:"Caderno"}).click();
  await page.locator(".nb-workspace").waitFor();
  await shot("09-caderno-vazio");
  await page.locator(".nb-sidebar-header button[title='Novo Caderno']").click();
  await page.locator("#new-collection").fill("Caderno de QA Visual");
  await page.getByRole("button",{name:"Criar Caderno"}).click();
  await page.getByText("Caderno de QA Visual").waitFor();
  await page.locator(".nb-node-row").first().hover();
  await page.locator(".nb-node-row button[title='Nova nota']").first().click();
  await page.getByRole("textbox",{name:"Título da nota"}).fill("Nota de reunião estruturada");
  const editor=page.getByRole("textbox",{name:"Editor visual da nota"});
  await editor.fill("Mensagem de encerramento\nResumo do conteúdo sintético de demonstração.\nConclusão da reunião\nPrimeiro ponto\nSegundo ponto\nPróximos passos\nContinuar a validação visual.");
  await page.getByRole("button",{name:"Salvar nota"}).click();
  await page.locator(".desktop-word-editor").waitFor();
  ensure(await editor.count()===1,"Visual editor not rendered");
  await editor.click();
  await editor.press("ControlOrMeta+A");
  await page.getByRole("button",{name:"Negrito"}).click();
  const richHtml=await page.locator(".desktop-word-editor").evaluate(el=>el.innerHTML);
  ensure(richHtml.includes("<b>")||richHtml.includes("<strong>"),"Visual bold markup missing");
  ensure(await page.locator(".desktop-word-editor strong, .desktop-word-editor b").count()>0,
    "Bold should format rendered text, not add Markdown symbols");
  await page.getByRole("button",{name:"Salvar nota"}).click();
  await page.getByRole("button",{name:"Salvar versão"}).click();
  await page.locator(".nb-side-tabs").getByRole("button",{name:"Versões"}).click();
  await page.waitForTimeout(700);
  ensure((await page.locator(".nb-editor [role=alert]").count())===0,"Version save failed");
  await page.locator(".nb-version-item").first().waitFor({timeout:6000});
  await page.getByRole("button",{name:"Recolher árvore do Caderno"}).click();
  ensure(await page.locator(".nb-sidebar").count()===0,"Notebook tree collapse failed");
  await page.getByRole("button",{name:"Mostrar árvore do Caderno"}).click();
  ensure(await page.locator(".nb-sidebar").count()===1,"Notebook tree expansion failed");
  await shot("10-caderno-editor-rico");
  await page.reload();
  await page.locator(".nb-note-row").filter({hasText:"Nota de reunião estruturada"}).first().click();
  const reopened=page.getByRole("textbox",{name:"Editor visual da nota"});
  await reopened.waitFor();
  ensure(await page.locator(".desktop-word-editor strong, .desktop-word-editor b").count()>0,
    "Formatted note should persist through full page reload");
  ensure(!(await reopened.innerText()).includes("**"),
    "Raw Markdown syntax must not appear in the editable document");
  for(const [name,key] of [["Anotações","11-anotacoes"],["Referências","12-referencias"],["Ligações","13-ligacoes"],["Glossário","14-glossario"],["Exportar","15-exportar"],["Versões","16-versoes"]]){
    await page.locator(".nb-side-tabs").getByRole("button",{name}).click();
    await shot(key);
  }
  await page.locator(".nb-side-tabs").getByRole("button",{name:"Exportar"}).click();
  await page.getByRole("checkbox",{name:"Referências",exact:true}).uncheck();
  const downloadPromise=page.waitForEvent("download",{timeout:25000});
  await page.getByRole("button",{name:"Exportar .zip"}).click();
  const download=await downloadPromise;
  ensure(download.suggestedFilename().endsWith(".zip"),"ZIP export did not download");
  const bytes=await readFile(await download.path());
  const archive=await JSZip.loadAsync(bytes);
  ensure(Object.keys(archive.files).some(x=>x.endsWith(".docx")),"ZIP missing DOCX");
  ensure(Object.keys(archive.files).some(x=>x.endsWith(".md")),"ZIP missing Markdown");
  ensure(!archive.file("referencias.md"),"Disabled layer must not appear in exported ZIP");
  const docxEntry=Object.keys(archive.files).find(x=>x.endsWith(".docx"));
  const docxArchive=await JSZip.loadAsync(await archive.file(docxEntry).async("nodebuffer"));
  ensure(!!docxArchive.file("word/document.xml"),"Embedded DOCX is not a valid Word document");
  await page.locator(".nav").getByRole("button",{name:"Suporte"}).click();
  await page.getByRole("heading",{name:"Novo chamado"}).waitFor();
  await shot("17-suporte");
  await page.locator(".nav").getByRole("button",{name:"Definições"}).click();
  await page.locator(".theme-grid").waitFor();
  ensure(await page.locator(".theme-card").count()===12,"Theme cards mismatch");
  const themeCards=await page.locator(".theme-card").evaluateAll(nodes=>nodes.map(n=>{
    const r=n.getBoundingClientRect();return {top:Math.round(r.top),width:Math.round(r.width)};
  }));
  const firstThemeRow=themeCards.filter(c=>c.top===themeCards[0].top).length;
  ensure(firstThemeRow===8,"Desktop expects 8 theme cards per row, found "+firstThemeRow);
  ensure(Math.max(...themeCards.map(c=>c.width))<190,"Theme cards are stretched");
  ensure(await page.locator(".desktop-settings > section.card").count()===4,
    "Desktop Personal has exactly four Settings sections");
  ensure(await page.getByText("CONTA WEB",{exact:true}).count()===0,"Invented account section");
  ensure(await page.getByText("Groq API Key",{exact:true}).count()===1,"Original Groq credential missing");
  ensure(await page.locator(".desktop-storage-panel .desktop-storage-toggle").count()===2,
    "Storage switches mismatch");
  console.log("SETTINGS_PARITY",JSON.stringify({firstThemeRow,cardWidth:themeCards[0].width,sections:4}));
  await shot("18-definicoes-temas");
  await page.locator(".desktop-storage-panel").screenshot({
    path:"qa/results/v045-18-armazenamento.png"
  });
  await page.locator(".desktop-credential-panel").screenshot({
    path:"qa/results/v045-18-credenciais.png"
  });
  await page.locator("#typ-font").selectOption("inter");
  await page.getByRole("button",{name:"Nord",exact:true}).click();
  await shot("19-definicoes-tipografia");
  await page.setViewportSize({width:390,height:844});
  await shot("20-mobile");
  await page.locator(".desktop-profile-signout").click();
  await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor();
  console.log("VISUAL_E2E_OK",checkpoints.length,"screens","PAGE_ERRORS",errors.length);
  if(errors.length)throw Error(errors.join(" | "));
}catch(e){
  console.error("VISUAL_E2E_FAILED",e.stack||String(e));
  await page.screenshot({path:"qa/results/v045-failure.png",fullPage:true});
  process.exitCode=1;
}finally{await browser.close()}
