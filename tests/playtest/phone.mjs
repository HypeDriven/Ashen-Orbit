import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
const MIME={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".ogg":"audio/ogg",".wav":"audio/wav",".ts":"text/plain"};
const srv=createServer(async(q,r)=>{try{let p=decodeURIComponent(new URL(q.url,"http://x").pathname);if(p==="/")p="/index.html";const n=normalize(p).replace(/^[/\\]+/,"");if(n.startsWith("tests/")||n.startsWith("out/")){r.writeHead(404);return r.end();}const d=await readFile(n);r.writeHead(200,{"content-type":MIME[extname(n)]||"application/octet-stream"});r.end(d);}catch{r.writeHead(404);r.end();}});
await new Promise(r=>srv.listen(8151,"127.0.0.1",r));
const out="out/playtest/phone"; await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/chromium",args:["--no-sandbox","--enable-unsafe-swiftshader","--autoplay-policy=no-user-gesture-required"]});const close=()=>b.close();
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
const page=await ctx.newPage();
page.on("console",m=>{if(m.type()==="error")console.log("console.error",m.text().slice(0,200))});
page.on("pageerror",e=>console.log("pageerror",e.message));
let n=0; const shot=async(l="")=>{n++;const f=`${out}/${String(n).padStart(2,"0")}.png`;await page.screenshot({path:f});console.log("shot",f,l);};
const tap=async(x,y,l="")=>{console.log("tap",x,y,l);await page.touchscreen.tap(x,y);};
await page.goto("http://127.0.0.1:8151/?webgl2=1",{waitUntil:"load",timeout:90000});
await page.waitForTimeout(15000);await shot("menu");
await tap(157,364,"START SOLO");await page.waitForTimeout(4000);await shot("after-solo");
await tap(195,300,"dismiss?");await page.waitForTimeout(2000);await shot("flight0");
const hold=async(x,y,dx,dy,ms)=>{const c=await page.context().newCDPSession(page);await c.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:1}]});await c.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+dx,y:y+dy,id:1}]});await page.waitForTimeout(ms);await c.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});};
for(let r=0;r<14;r++){
 await hold(60,692,0,-35,1500);await shot("thrust");
 await hold(60,692,r%2?30:-30,-20,900);
 for(let k=0;k<6;k++)await tap(336,689,"fire");
 await shot("fire");
 await tap(262,690,"boost");await tap(269,612,"mine");
 await page.waitForTimeout(800);await shot("r"+r);
}
await close();srv.close();
