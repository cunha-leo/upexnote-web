/** Browser QA with real Local First AssemblyAI and DeepSeek.
 * Uses an existing synthetic QA account, never the user's personal login.
 * No provider response or secret is logged.
 */
import {chromium} from "playwright-core";
import {unlink, readdir, mkdir} from "node:fs/promises";
import {join} from "node:path";
import os from "node:os";

const WAV=join(os.tmpdir(),"upexnote-browser-qa-live.wav");
const base="http://127.0.0.1:5173";
const qaEmail=process.env.UPEXNOTE_QA_EMAIL;
const qaPassword=process.env.UPEXNOTE_QA_PASSWORD;
if(!qaEmail||!qaPassword)throw new Error("Provide isolated QA credentials via UPEXNOTE_QA_EMAIL and UPEXNOTE_QA_PASSWORD.");
const notesName="QA Real Local First " + Date.now();
const failed=[];
const browser=await chromium.launch({
  headless:true,
  executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args:["--no-sandbox"]
});
const page=await browser.newPage({viewport:{width:1478,height:960}});
page.on("pageerror",err=>failed.push(err.message));

async function screenshot(name){
  await mkdir("qa/results",{recursive:true});
  await page.screenshot({path:"qa/results/"+name+".png",fullPage:true});
}
function verify(value,message){if(!value)throw new Error(message);}
try{
  await page.goto(base,{waitUntil:"domcontentloaded",timeout:20000});
  if(await page.getByRole("button",{name:"Já tenho uma conta"}).count())
    await page.getByRole("button",{name:"Já tenho uma conta"}).click();
  await page.locator("#email").fill(qaEmail);
  await page.locator("#password").fill(qaPassword);
  await page.getByRole("button",{name:"Entrar",exact:true}).click();
  await page.locator(".desktop-transcribe").waitFor({timeout:20000});
  await page.waitForFunction(()=>{
    const select=document.querySelector("#desktop-model");
    return !!select&&[...select.options].some(x=>x.value==="assemblyai");
  },{timeout:20000});
  await page.locator("#desktop-provider").selectOption("assemblyai");
  await page.locator("#desktop-model").selectOption("assemblyai");
  console.log("BROWSER_LOCALFIRST_ENGINES=READY");
  await screenshot("localfirst-real-01-login-engines");

  await page.locator("input[type=file][accept='audio/*,video/*']").setInputFiles(WAV);
  const audioButton=page.locator(".desktop-transcribe").getByRole("button",{name:"Transcrever",exact:true});
  verify(await audioButton.isDisabled(),"Audio button must require consent");
  await page.locator(".desktop-transcribe").locator('input[type="checkbox"]').first().check();
  verify(await audioButton.isEnabled(),"Audio button should be enabled with Local First");
  await audioButton.click();
  await page.locator(".web-success").waitFor({timeout:180000});
  console.log("BROWSER_REAL_ASSEMBLYAI=PASS");
  await screenshot("localfirst-real-02-stt");

  await page.locator(".web-success").getByRole("button",{name:"Abrir Biblioteca"}).click();
  await page.locator("button.lib-row").filter({hasText:"upexnote-browser-qa-live"}).first().click();
  await page.getByRole("button",{name:"Criar prévia"}).click();
  await page.getByLabel("Provedor de formatação").selectOption("deepseek");
  await page.getByLabel("Modelo de formatação").selectOption("deepseek");
  await page.locator("#preview-profile").selectOption("detalhado");
  const gen=page.getByRole("button",{name:"Gerar prévia",exact:true});
  verify(await gen.isDisabled(),"Summary button must require consent");
  await page.locator(".preview-composer input[type=checkbox]").check();
  verify(await gen.isEnabled(),"DeepSeek must be enabled via Local First vault");
  await gen.click();
  await page.locator(".desktop-document-blocks").waitFor({timeout:180000});
  const numBlocks=await page.locator(".desktop-document-block").count();
  verify(numBlocks>=2,"DeepSeek did not render structured blocks");
  console.log("BROWSER_REAL_DEEPSEEK_BLOCKS="+numBlocks);
  await screenshot("localfirst-real-03-preview");

  await page.getByRole("button",{name:"Salvar no Caderno"}).click();
  await page.getByRole("button",{name:"Criar novo caderno"}).click();
  await page.getByPlaceholder("Nome do novo caderno").fill(notesName);
  await page.getByRole("dialog",{name:"Salvar no Caderno"}).getByRole("button",{name:"Guardar"}).click();
  await page.locator(".nb-workspace").waitFor({timeout:20000});
  await page.getByText(notesName).first().waitFor({timeout:20000});
  await page.locator("button.nb-note-row").first().click();
  await page.locator(".nb-editor").waitFor({timeout:20000});
  console.log("BROWSER_REAL_NOTEBOOK_SAVE=PASS");
  await screenshot("localfirst-real-04-notebook");
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator(".nb-workspace").waitFor({timeout:20000});
  await page.getByText(notesName).first().waitFor({timeout:20000});
  console.log("BROWSER_REAL_NOTEBOOK_REOPEN=PASS");
  verify(failed.length===0,"Browser errors: "+failed.join("; "));
  console.log("BROWSER_REAL_FLOW=PASS");
}catch(err){
  console.error("BROWSER_REAL_FLOW=FAIL");
  console.error("BROWSER_FAIL_CLASS="+(err?.constructor?.name??"Error"));
  console.error("BROWSER_FAIL_DETAIL="+String(err?.message??err).slice(0,500));
  await screenshot("localfirst-real-error").catch(()=>{});
  process.exitCode=1;
}finally{
  await browser.close();
  await unlink(WAV).catch(()=>{});
  // Remove only synthetic audio outputs produced by this QA run.
  const date = new Date().toLocaleDateString("en-CA");
  const resultDir="C:/Dev/upexnote/storage/transcripts/"+date+"/assemblyai";
  let count=0;
  for(const name of await readdir(resultDir).catch(()=>[])){
    if(name.startsWith("upexnote-browser-qa-live_")&&name.endsWith(".txt")){
      await unlink(join(resultDir,name)).then(()=>count++).catch(()=>{});
    }
  }
  console.log("BROWSER_SYNTHETIC_AUDIO_OUTPUTS_CLEANED="+count);
}
