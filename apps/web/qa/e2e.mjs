import {chromium} from "playwright-core";
import {mkdir} from "node:fs/promises";
await mkdir("qa/results",{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--no-sandbox","--disable-gpu"]});
const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on("pageerror",e=>console.log("PAGE_ERROR",e.message));
let step="start";
const email="e2e-"+Date.now()+"@example.test";
async function check(name){step=name;await page.screenshot({path:"qa/results/"+name+".png",fullPage:true});console.log("PASS",name)}
try{
 await page.goto("http://127.0.0.1:5173",{waitUntil:"networkidle",timeout:30000});
 await page.getByRole("heading",{name:"Aceder ao workspace"}).waitFor({timeout:15000});await check("01-login");
 await page.getByRole("button",{name:/criar conta/i}).click();
 await page.locator("#name").fill("QA Sintetico");await page.locator("#email").fill(email);await page.locator("#password").fill("qa-strong-password-for-local-test-123");
 await page.getByRole("button",{name:"Criar conta local",exact:true}).click();
 await page.getByRole("heading",{name:"Nova transcrição"}).waitFor({timeout:15000});await check("02-workspace");
 await page.locator("#trans-title").fill("QA SaaS Web");await page.locator("#trans-content").fill("Transcrição sintética de teste. Os dados são fictícios.");
 await page.getByRole("button",{name:/Salvar RAW na Biblioteca/i}).click();
 await page.getByText("RAW guardado no workspace.").waitFor({timeout:15000});
 await page.getByRole("button",{name:"Biblioteca",exact:true}).click();
 await page.getByRole("button",{name:"QA SaaS Web",exact:true}).waitFor({timeout:15000});await check("03-library");
 await page.getByRole("button",{name:"QA SaaS Web",exact:true}).click();
 await page.getByRole("button",{name:"Criar CLEAN"}).click();
 await page.getByRole("textbox",{name:"Conteúdo CLEAN"}).fill("Resumo sintético; RAW não alterado.");
 await page.getByRole("button",{name:"Guardar CLEAN"}).click();
 await page.getByText("CLEAN salvo separadamente.").waitFor({timeout:15000});await check("04-raw-clean");
 await page.getByRole("button",{name:"Cadernos",exact:true}).click();
 await page.locator("#new-collection").fill("QA Caderno");
 await page.getByRole("button",{name:"Criar Caderno"}).click();
 await page.getByRole("button",{name:"Nova nota"}).click();
 await page.getByRole("textbox",{name:"Título da nota"}).fill("QA Nota");
 await page.getByRole("textbox",{name:"Editor da nota"}).fill("Nota sintética para testar persistência.");
 await page.getByRole("button",{name:"Guardar alterações"}).click();
 await page.getByText("Nota guardada.").waitFor({timeout:15000});await check("05-notebooks");
 await page.getByRole("button",{name:"Definições",exact:true}).click();
 await page.getByRole("button",{name:"Nord"}).click();await check("06-settings-nord");
 await page.setViewportSize({width:390,height:800});await check("07-mobile");
 await page.getByRole("button",{name:"Sair da conta"}).click();
 await page.getByRole("heading",{name:"Aceder ao workspace"}).waitFor({timeout:15000});await check("08-logout-clear-session");
 await page.locator("#email").fill(email);
 await page.locator("#password").fill("qa-strong-password-for-local-test-123");
 await page.getByRole("button",{name:"Entrar no UpexNote"}).click();
 await page.getByRole("heading",{name:"Nova transcrição"}).waitFor({timeout:15000});await check("09-relogin");
 console.log("E2E_SUCCESS");
}catch(e){console.error("E2E_FAILED_AT",step,e?.stack||String(e));await check("e2e-failure");process.exitCode=1}
finally{await browser.close()}
