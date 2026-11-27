import {chromium} from "playwright-core";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({headless:true,executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--no-sandbox"]});
await mkdir("qa/results",{recursive:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
let step="startup";let checks=0;
page.on("pageerror",err=>console.log("PAGE_ERROR",err.message));
async function shot(label) {
 step=label;
 await page.waitForTimeout(200);
 const dims=await page.evaluate(()=>({
  viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,
  view:document.querySelector(".view-pane:not(.hidden)")?.className,
  cards:document.querySelectorAll(".view-pane:not(.hidden) > .card").length,
  theme:document.documentElement.dataset.theme,
  bg:getComputedStyle(document.querySelector(".shell")).backgroundColor,
  font:getComputedStyle(document.querySelector(".shell")).fontFamily,
 }));
 if(dims.scrollWidth>dims.viewport)throw Error("HORIZONTAL_OVERFLOW "+JSON.stringify(dims));
 await page.screenshot({path:"qa/results/parity-"+label+".png",fullPage:true});
 console.log("PASS",label,JSON.stringify(dims));checks++;
}
try{
 await page.goto("http://127.0.0.1:5173/",{waitUntil:"networkidle",timeout:25000});
 await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor();
 await page.getByRole("button",{name:"Criar conta",exact:true}).click();
 await page.locator("#name").fill("QA Paridade");
 const email="parity-"+Date.now()+"@example.test";
 await page.locator("#email").fill(email);
 await page.locator("#password").fill("qa-parity-strong-passphrase-123");
 await page.getByRole("button",{name:"Criar conta",exact:true}).last().click();
 await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor({state:"hidden",timeout:20000});
 await page.locator(".desktop-transcribe > .card h2").waitFor({timeout:10000});
 await shot("01-transcribe");
 await page.getByRole("button",{name:"Importar texto RAW"}).click();
 await page.locator("#trans-title").fill("Registro original do teste");
 await page.locator("#trans-content").fill("RAW sintético de reunião.\nNão modificar a origem.\nPontos de ação: A e B.");
 await shot("02-transcribe-import");
 await page.getByRole("button",{name:"Salvar RAW"}).click();
 await page.getByText("Texto RAW salvo sem alterações.").waitFor({timeout:12000});
 await page.getByRole("button",{name:"Abrir Biblioteca"}).click();
 await page.locator(".stat-grid").waitFor();
 await page.getByText("Registro original do teste").waitFor();
 await shot("03-library");
 await page.locator("button.lib-row").first().click();
 await page.getByRole("button",{name:"Editar",exact:true}).waitFor();
 await shot("04-library-detail");
 await page.getByRole("button",{name:"Editar",exact:true}).click();
 await page.getByRole("textbox",{name:"Conteúdo CLEAN"}).fill("CLEAN derivado sintético, separado do RAW.");
 await page.getByRole("button",{name:"Salvar CLEAN"}).click();
 await page.getByText("CLEAN atualizado.").waitFor({timeout:12000});
 await shot("05-library-clean");
 await page.locator(".nav").getByRole("button",{name:"Caderno"}).click();
 await page.locator(".nb-workspace").waitFor();
 await shot("06-notebooks-empty");
 await page.locator(".nb-sidebar-header button[title='Novo Caderno']").click();
 await page.locator("#new-collection").fill("Caderno de QA");
 await page.getByRole("button",{name:"Criar Caderno"}).click();
 await page.getByText("Caderno de QA").waitFor();
 await page.locator(".nb-node-row").first().hover();
 await page.locator(".nb-node-row button[title='Nova nota']").first().click();
 await page.locator(".nb-note-title-input").waitFor({timeout:15000});
 await page.getByRole("textbox",{name:"Título da nota"}).fill("Nota integrada");
 await page.getByRole("textbox",{name:"Editor da nota"}).fill("Conteúdo teste da nota.\nOutra linha.");
 await page.getByRole("button",{name:"Salvar nota"}).click();
 await page.locator(".desktop-rich-note-view").waitFor({timeout:12000});
 await shot("07-notebook-editor");
 await page.getByRole("button",{name:"Anotações"}).click();
 await page.getByRole("textbox",{name:"Nova anotação"}).fill("Comentário da nota.");
 await page.getByRole("button",{name:"Adicionar anotação"}).click();
 await page.getByText("Comentário da nota.").waitFor({timeout:12000});
 await shot("08-notebook-panel");
 await page.locator(".nav").getByRole("button",{name:"Definições"}).click();
 await page.locator(".theme-grid").waitFor();
 await shot("09-settings");
 await page.getByRole("button",{name:"Nord",exact:true}).click();
 await shot("10-settings-nord");
 await page.setViewportSize({width:390,height:844});
 await shot("11-settings-mobile");
 await page.locator(".desktop-profile-signout").click();
 await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor({timeout:15000});
 console.log("E2E_PASS",checks,"screens");
}catch(e){console.error("E2E_FAIL_AT",step,e.stack??String(e));
 await page.screenshot({path:"qa/results/parity-failure.png",fullPage:true});
 process.exitCode=1;
}finally{await browser.close();}
