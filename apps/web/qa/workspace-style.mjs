import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";

const browser=await chromium.launch({headless:true,executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--no-sandbox"]});
await mkdir("qa/results",{recursive:true});
let checks=0;
const page=await browser.newPage({viewport:{width:1440,height:900}});
function assert(cond,message){if(!cond)throw new Error(message);checks++;}
async function inspect(view) {
 const props=await page.evaluate(()=>{
   const s=(selector)=>{const e=document.querySelector(selector);if(!e)return null;const c=getComputedStyle(e);return {family:c.fontFamily,weight:c.fontWeight,font:c.fontSize,bg:c.backgroundColor,color:c.color};};
   return {viewport:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,theme:document.documentElement.dataset.theme,
     shell:s(".shell"),heading:s(".web-page-head h1"),card:s(".view-pane .card"),
     cardHeading:s(".view-pane .card h2"),nav:s(".sidebar .nav-item.active"),
     primary:s(".view-pane .web-primary"),field:s("#new-collection"),
     input:s(".view-pane input"),bodyBg:s(".shell")?.bg};
 });
 assert(props.shell.family.includes("Segoe UI Variable Text"),view+":wrong font");
 assert(props.shell.weight==="400",view+":wrong base weight");
 assert(props.heading.weight==="600",view+":wrong heading weight");
 if(props.cardHeading) assert(props.cardHeading.weight==="600",view+":wrong card heading weight");
 assert(props.card.bg==="rgb(59, 66, 82)",view+":Nord panel mismatch "+props.card.bg);
 assert(props.shell.bg==="rgb(46, 52, 64)",view+":Nord background mismatch "+props.shell.bg);
 assert(props.nav.bg==="rgba(136, 192, 208, 0.15)",view+":active nav color mismatch "+props.nav.bg);
 assert(!props.overflow,view+":horizontal overflow");
 if(props.primary) assert(props.primary.weight==="500",view+":CTA too heavy");
 if(view==="notebooks") {
  assert(props.field.bg==="rgb(67, 76, 94)","Notebook input wasn't themed: "+props.field.bg);
  assert(props.field.color==="rgb(236, 239, 244)","Notebook input text mismatch");
 }
 await page.screenshot({path:"qa/results/refined-"+view+"-nord.png",fullPage:true});
 console.log("PASS",view,JSON.stringify({font:props.shell.family,heading:props.heading.font+"/"+props.heading.weight,nav:props.nav.bg,panel:props.card.bg,input:props.field?.bg}));
}
try {
 await page.goto("http://127.0.0.1:5173",{waitUntil:"networkidle"});
 await page.getByRole("button",{name:"Criar conta",exact:true}).click();
 await page.locator("#name").fill("QA Design UpexNote");
 await page.locator("#email").fill("typography-"+Date.now()+"@example.test");
 await page.locator("#password").fill("synthetic-test-password-1234");
 await page.getByRole("button",{name:"Criar conta",exact:true}).last().click();
 await page.getByRole("heading",{name:"Nova transcrição"}).waitFor();
 await inspect("transcribe");
 for(const [label,view] of [["Biblioteca","library"],["Cadernos","notebooks"],["Definições","settings"]]){
  await page.getByRole("button",{name:label,exact:true}).click();
  await page.getByRole("heading",{name:label,exact:true}).waitFor();
  await page.waitForTimeout(200); // transição de 120ms do Desktop antes de comparar cores finais
  await inspect(view);
 }
 await page.getByRole("button",{name:"Upex Claro"}).click();
 const light=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,bg:getComputedStyle(document.querySelector(".shell")).backgroundColor}));
 assert(light.theme==="light"&&light.bg==="rgb(246, 247, 249)","Light theme tokens mismatch "+JSON.stringify(light));
 console.log("PASS theme light",light.bg);
 await page.getByRole("button",{name:"Nord",exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 const mobile=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,font:getComputedStyle(document.querySelector(".shell")).fontFamily}));
 assert(mobile.scroll<=mobile.width,"Mobile overflow "+JSON.stringify(mobile));
 await page.screenshot({path:"qa/results/refined-settings-mobile.png",fullPage:true});
 console.log("PASS mobile",JSON.stringify(mobile));
 console.log("WORKSPACE_STYLE_CHECKS="+checks);
}catch(e){console.error("STYLE_CHECK_FAILED",e.stack);process.exitCode=1;}
finally{await browser.close();}
