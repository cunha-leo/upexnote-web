import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--no-sandbox"],
});
const sizes = [[1478,960], [1366,768], [390,844], [320,640]];
const expected = [
  [".web-auth-card .pg-title", "600", "17px"],
  [".web-auth-card .social-btn", "500", "12.5px"],
  [".web-auth-card .web-auth-field label", "500", "11.5px"],
  [".web-auth-card .web-auth-submit", "500", "12.5px"],
  [".web-auth-card .link-btn", "500", "11.5px"],
];
await mkdir("qa/results", { recursive: true });
try {
  for (const [width,height] of sizes) {
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await page.goto("http://127.0.0.1:5173/", {waitUntil:"networkidle",timeout:20000});
      await page.getByRole("heading",{name:"Iniciar sessão"}).waitFor();
      const actual = await page.evaluate((selectors) => {
        const weights = selectors.map(selector => {
          const node = document.querySelector(selector);
          if (!node) throw Error("Missing selector "+selector);
          const style = getComputedStyle(node);
          return {selector,weight:style.fontWeight,size:style.fontSize,family:style.fontFamily};
        });
        const box = document.querySelector(".web-auth-card").getBoundingClientRect();
        return {weights,width:box.width,viewportWidth:innerWidth,scrollWidth:document.documentElement.scrollWidth};
      },expected.map(x=>x[0]));
      for (let i=0;i<expected.length;i++) {
        const [selector,weight,size] = expected[i];
        if(actual.weights[i].weight!==weight || actual.weights[i].size!==size)
          throw Error(selector+" expected "+weight+"/"+size+" got "+actual.weights[i].weight+"/"+actual.weights[i].size);
        if(!actual.weights[i].family.includes("Segoe UI Variable Text"))
          throw Error("Invalid font "+actual.weights[i].family);
      }
      if(actual.width>440.5 || actual.scrollWidth>width)
        throw Error("Layout regression: width="+actual.width+" scroll="+actual.scrollWidth);
      await page.screenshot({path:"qa/results/login-typography-"+width+".png",fullPage:true});
      console.log("PASS",width+"x"+height, JSON.stringify({card:actual.width,heading:actual.weights[0],oauth:actual.weights[1],labels:actual.weights[2],submit:actual.weights[3]}));
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
