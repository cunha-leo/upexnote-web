/** MVP browser QA: intercept paid AI calls and persist synthetic derived data through real local API. */
import {chromium} from "playwright-core";
import {randomUUID} from "node:crypto";
import {mkdir} from "node:fs/promises";

const browser=await chromium.launch({
  headless:true,executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args:["--no-sandbox"]
});
await mkdir("qa/results",{recursive:true});
const page=await browser.newPage({viewport:{width:1478,height:960}});
const failures=[];
page.on("pageerror",e=>failures.push(e.message));
const requireTrue=(value,message)=>{if(!value)throw new Error(message)};
const serverBase="http://127.0.0.1:5173";
const textFixture="Reunião fictícia. O grupo decidiu revisar a documentação na próxima semana. Responsável pela revisão: equipe de QA.";
const summaryFixture="# Objetivo\n\nRevisar a documentação.\n\n# Resumo\n\nA equipe de QA discutiu revisões.\n\n# Ações\n\nRevisar os documentos na próxima semana.";

function workspaceId(url){
  const match=new URL(url).pathname.match(/\/workspaces\/([^/]+)\//);
  if(!match)throw new Error("workspace missing in URL");
  return match[1];
}
async function fulfillThroughRealAPI(route,kind,title,body,attributes,source_id=null) {
  const request=route.request();
  const ws=workspaceId(request.url());
  const originalUrl=new URL(request.url());
  const entityUrl=originalUrl.origin+"/api/v1/workspaces/"+ws+"/entities";
  const result=await route.fetch({
    url:entityUrl,method:"POST",
    headers:{...request.headers(),"content-type":"application/json"},
    postData:JSON.stringify({id:randomUUID(),operation_id:randomUUID(),kind,
      title,body,source_id,attributes})
  });
  const data=await result.text();
  if(result.status()!==201)throw new Error("Synthetic API persist failed: "+result.status()+" "+data);
  await route.fulfill({status:201,contentType:"application/json",body:data});
}
await page.route("**/processing/capabilities",async route=>{
  await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({
    openai_ready:true,url_transcription_ready:true,media_proxy_enabled:true,transcription_models:["gpt-4o-transcribe","whisper-1"],
    summary_models:["gpt-4.1-mini"],max_media_bytes:12582912,max_summary_chars:65000
  })});
});
await page.route("**/processing/preview",async route=>{
  const payload=route.request().postDataJSON();
  if(!payload.confirm_cloud)throw new Error("Preview attempted without consent");
  await fulfillThroughRealAPI(route,"document.preview","Reunião fictícia — Resumo",
    summaryFixture,{origin:"browser_qa_synthetic",provider:"OpenAI",
    engine:"gpt-4.1-mini",profile:payload.profile},payload.raw_id);
});
await page.route("**/processing/transcribe-url",async route=>{
  const payload=route.request().postDataJSON();
  if(!payload.confirm_cloud || !payload.url.startsWith("https://"))throw new Error("Public URL request lacked consent");
  await fulfillThroughRealAPI(route,"transcript.raw","Vídeo público QA",
    textFixture,{origin:"browser_qa_synthetic_url",provider:"AssemblyAI",engine:"assemblyai-stt-3-7",media_transited_upexflow:false});
});
await page.route("**/processing/transcribe?*",async route=>{
  const request=route.request();
  if(request.headers()["x-consent-cloud"]!=="yes")throw new Error("Audio attempted without consent");
  if(!request.postDataBuffer()?.length)throw new Error("Missing media file bytes");
  await fulfillThroughRealAPI(route,"transcript.raw","Áudio sintético QA",
    textFixture,{origin:"browser_qa_synthetic",provider:"OpenAI",engine:"gpt-4o-transcribe"});
});
try{
  await page.goto(serverBase,{waitUntil:"networkidle"});
  await page.getByRole("button",{name:"Criar conta",exact:true}).first().click();
  await page.locator("#name").fill("QA MVP");
  await page.locator("#email").fill("mvp-"+Date.now()+"@example.test");
  await page.locator("#password").fill("mvp-fixture-password-1234");
  await page.getByRole("button",{name:"Criar conta",exact:true}).last().click();
  await page.locator(".desktop-transcribe").waitFor();
  await page.screenshot({path:"qa/results/mvp-01-transcribe.png",fullPage:true});
  requireTrue(await page.getByRole("button",{name:"Importar texto RAW"}).count()===0,
    "Invented RAW import button must not exist");
  await page.locator("input[type=file][accept='audio/*,video/*']").setInputFiles({
    name:"synthetic-first.wav",mimeType:"audio/wav",buffer:Buffer.from("RIFF"+("0".repeat(80)))
  });
  await page.locator(".desktop-transcribe input[type=checkbox]").check();
  await page.locator(".desktop-transcribe").getByRole("button",{name:"Transcrever",exact:true}).click();
  await page.getByRole("button",{name:"Abrir Biblioteca"}).click();
  await page.locator("button.lib-row").first().click();
  await page.getByRole("button",{name:"Criar prévia"}).click();
  const generate=page.getByRole("button",{name:"Gerar prévia",exact:true});
  requireTrue(await generate.isDisabled(),"Generate must require consent");
  await page.locator(".preview-composer input[type=checkbox]").check();
  await generate.click();
  await page.locator(".desktop-document-blocks").waitFor({timeout:16000});
  await page.screenshot({path:"qa/results/mvp-02-summary.png",fullPage:true});
  requireTrue(await page.getByText("Revisar a documentação.").count()>0,"Summary was not rendered");
  await page.getByRole("button",{name:"Salvar no Caderno"}).click();
  await page.getByRole("button",{name:"Criar novo caderno"}).click();
  await page.getByPlaceholder("Nome do novo caderno").fill("Caderno MVP QA");
  await page.getByRole("dialog",{name:"Salvar no Caderno"}).getByRole("button",{name:"Guardar"}).click();
  await page.locator(".nb-workspace").waitFor({timeout:12000});
  await page.getByText("Caderno MVP QA").waitFor();
  await page.locator("button.nb-note-row").first().click();
  await page.locator(".nb-editor").getByText("Revisar a documentação.").first().waitFor();
  await page.screenshot({path:"qa/results/mvp-03-notebook.png",fullPage:true});
  // Validate public-media URL path: provider mocked, RAW persisted through local API.
  await page.locator(".nav").getByRole("button",{name:"Transcrever"}).click();
  await page.getByRole("textbox",{name:"Endereço HTTPS direto do áudio ou vídeo"}).fill("https://cdn.example.org/interview.mp4");
  const urlButton=page.getByRole("button",{name:"Transcrever URL"});
  requireTrue(await urlButton.isDisabled(),"URL transcribe must require consent");
  await page.locator(".url-ingest input[type=checkbox]").check();
  await urlButton.click();
  await page.getByRole("button",{name:"Abrir Biblioteca"}).waitFor({timeout:15000});
  // Browser STT event + real RAW persistence via local fake-transport interception.
  await page.locator(".nav").getByRole("button",{name:"Transcrever"}).click();
  await page.locator("input[type=file][accept='audio/*,video/*']").setInputFiles({
    name:"synthetic.wav",mimeType:"audio/wav",buffer:Buffer.from("RIFF"+("0".repeat(80)))
  });
  const audioButton=page.locator(".desktop-transcribe").getByRole("button",{name:"Transcrever",exact:true});
  requireTrue(await audioButton.isDisabled(),"Transcription must require consent");
  await page.locator(".desktop-transcribe input[type=checkbox]").check();
  await audioButton.click();
  await page.getByRole("button",{name:"Abrir Biblioteca"}).waitFor({timeout:15000});
  await page.screenshot({path:"qa/results/mvp-04-audio.png",fullPage:true});
  requireTrue(failures.length===0,"Browser errors: "+failures.join("; "));
  console.log("MVP_BROWSER_QA_PASS: consent + synthetic audio + real API persistence + summary + notebook + public URL + media interaction");
}catch(error){
  console.error("MVP_BROWSER_QA_FAIL",error);
  await page.screenshot({path:"qa/results/mvp-error.png",fullPage:true}).catch(()=>{});
  process.exitCode=1;
}finally{
  await browser.close();
}
