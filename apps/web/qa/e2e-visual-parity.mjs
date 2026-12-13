import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const browser=await chromium.launch({headless:true,
  executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args:["--no-sandbox"]});
await mkdir("qa/results",{recursive:true});
const page=await browser.newPage({viewport:{width:1478,height:960},deviceScaleFactor:1});
const errors=[];const checkpoints=[];
page.on("pageerror",e=>errors.push(e.message));
// In visual QA, mock paid providers at the HTTP boundary but persist the
// synthetic result through the real isolated local API (no cloud calls).
await page.route("**/processing/capabilities",async route=>{
  await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({
    openai_ready:true,media_proxy_enabled:true,cost_notice:"Simulação sintética QA: USD 0",
    transcription_models:["gpt-4o-transcribe"],summary_models:["gpt-4.1-mini"],
    max_media_bytes:12582912,max_summary_chars:65000})});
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
  ensure(await page.locator("#desktop-provider option").count()>=3,"STT select unavailable");
  await shot("01-transcrever");
  await page.getByRole("button",{name:"Importar texto RAW"}).click();
  await page.locator("#trans-title").fill("Reunião de demonstração QA");
  await page.locator("#trans-content").fill("## Contexto\nEsta é uma transcrição sintética para validar a interface.\n\n## Decisões\n- Manter a interface original\n- Preservar as camadas RAW e CLEAN\n\n## Próximos passos\nTestar a apresentação visual.");
  await page.getByRole("button",{name:"Salvar RAW"}).click();
  await page.getByText("Transcrição RAW salva na Biblioteca.").waitFor();
  await page.getByRole("button",{name:"Abrir Biblioteca"}).click();
  await page.getByText("Reunião de demonstração QA").waitFor();
  await shot("02-biblioteca");
  await page.locator("button.lib-row").first().click();
  await page.getByRole("button",{name:"Criar prévia"}).waitFor();
  await shot("03-detalhe");
  await page.getByRole("button",{name:"Criar prévia"}).click();
  await page.getByRole("combobox",{name:"Provedor de formatação"}).waitFor();
  await shot("04-compositor-previa");
  await page.locator(".preview-composer input[type=checkbox]").check();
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
  await page.getByRole("textbox",{name:"Editor da nota"}).fill("## Mensagem de encerramento\nResumo do conteúdo sintético de demonstração.\n\n## Conclusão da reunião\n- Primeiro ponto\n- Segundo ponto\n\n## Próximos passos\nContinuar a validação visual.");
  await page.getByRole("button",{name:"Salvar nota"}).click();
  await page.locator(".desktop-rich-note-view").waitFor();
  await shot("10-caderno-editor-rico");
  for(const [name,key] of [["Anotações","11-anotacoes"],["Referências","12-referencias"],["Ligações","13-ligacoes"],["Glossário","14-glossario"],["Exportar","15-exportar"],["Versões","16-versoes"]]){
    await page.locator(".nb-side-tabs").getByRole("button",{name}).click();
    await shot(key);
  }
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
