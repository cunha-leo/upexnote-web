import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
 headless:true, executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
 args:["--no-sandbox"]
});
await mkdir("qa/results",{recursive:true});
let failures=0;
for (const [width,height] of [[1478,960],[1366,768],[768,850],[390,844],[320,640]]) {
 const page=await browser.newPage({viewport:{width,height}});
 try {
  await page.goto("http://127.0.0.1:5173/",{waitUntil:"networkidle",timeout:20000});
  await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor();
  if(width===1478){
   await page.evaluate(()=>localStorage.setItem("upexnote-web:theme","dark"));
   await page.reload({waitUntil:"networkidle"});
   const loginTheme=await page.locator(".web-auth-page").getAttribute("data-theme");
   if(loginTheme!=="nord")throw Error("A tela de login deve manter Nord mesmo com preferência antiga dark");
  }
  const layout=await page.evaluate(()=>{
   const card=document.querySelector(".web-auth-card");
   const brand=document.querySelector(".web-auth-brand");
   const foot=document.querySelector(".login-value-message");
   const box=(el)=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,top:r.top,height:r.height};};
   return {viewport:innerWidth,scroll:document.documentElement.scrollWidth,
     theme:document.querySelector(".web-auth-page").dataset.theme,
     card:box(card),brand:box(brand),foot:box(foot)};
  });
  if(layout.card.width>440.5)throw Error("Card too wide");
  if(layout.scroll>width)throw Error("Horizontal overflow");
  if(Math.abs((layout.card.left+layout.card.right)/2-width/2)>2)throw Error("Card not centered");
  if(layout.theme!=="nord")throw Error("Default palette diverged");
  await page.screenshot({path:"qa/results/login-compact-"+width+".png",fullPage:true});
  console.log("PASS layout",width+"x"+height,JSON.stringify({
    card:Math.round(layout.card.width)+"x"+Math.round(layout.card.height),
    centered:true,overflow:false,theme:layout.theme
  }));
  await page.getByRole("button",{name:"Criar conta",exact:true}).click();
  await page.getByRole("heading",{name:"Criar conta"}).waitFor();
  if(await page.evaluate(()=>document.documentElement.scrollWidth)>width)
   throw Error("Registration horizontal overflow");
  console.log("PASS signup",width);
 } catch(e){failures++;console.error("FAIL",width,e.message)}
 finally {await page.close()}
}
await browser.close();
if(failures)process.exitCode=1;
