import pw from '/opt/node-tools/node_modules/playwright/index.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = pw;
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(REPO, 'index.html'));
const srv = http.createServer((q,r)=>{ r.writeHead(200,{'content-type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
const U = `http://127.0.0.1:${srv.address().port}/?test=1`;
const b = await chromium.launch();
const OUT = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'bban-'));
let fail = 0;
const ok=(c,m)=>{ if(!c) fail++; console.log((c?"✅":"❌")+" "+m); };

const seed=()=>{ if(localStorage.getItem("s"))return; localStorage.setItem("s","1");
  const p=(d)=>{const x=new Date();x.setDate(x.getDate()+d);
    return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;};
  localStorage.setItem("ttw.tasks.v1",JSON.stringify({
    a:{id:"a",title:"요한복음 강의안 1장",lane:"must",due:p(0),done:false,steps:[],count:0,target:0,log:[],recent:[],order:1}}));
  localStorage.setItem("ttw.ui.v1",JSON.stringify({lane:"must",collapsed:{},showDone:false,week:false})); };

for(const [nm,opt] of [["데스크톱",{viewport:{width:420,height:780},deviceScaleFactor:2}],
                       ["휴대폰",{...devices['iPhone 14 Pro']}]]){
  console.log("── "+nm);
  const ctx=await b.newContext(opt); const pg=await ctx.newPage();
  pg.on('pageerror',e=>console.log('  ERR:',String(e).slice(0,200)));
  await pg.addInitScript(seed);
  await pg.goto(U); await pg.waitForTimeout(900);
  ok(await pg.locator('#brief').isVisible(), "브리핑이 떴다");
  // 켤 때 이미 떠 있는 띠(설치 안내 등)를 걷어 내고 한 가지만 본다
  const pre = await pg.locator('#brief .bperm').count()
    ? (await pg.locator('#brief .bperm .bpt b').innerText()) : "없음";
  console.log("   켤 때 이미 있던 띠:", pre);
  /* 종류를 손으로 적지 않는다. 앱이 아는 목록을 그대로 가져와 전부 비운다 —
     v37 에서 백업 띠가 생겼을 때 이 줄이 낡아서 세 가지가 조용히 떨어졌다. */
  await pg.evaluate(()=>window.__ttw.BORDER.forEach(k=>window.__ttw.setBanner(k,null)));
  await pg.waitForTimeout(250);

  // 위젯 전환 띠를 세운다 (desktop 권한 요청과 같은 모양)
  await pg.evaluate(()=>{ window.__pressed = 0;
    window.__ttw.setBanner("perm",{title:"플로팅 위젯으로 전환",
      body:"항상 위에 띄우고 단축키·메뉴바·알림을 쓰려면 한 번만 허용하세요.",
      action:"허용", onGo:()=>{ window.__pressed++; window.__ttw.setBanner("perm",null); }}); });
  await pg.waitForTimeout(350);

  await pg.screenshot({path:path.join(OUT, `bban-set-${nm}.png`)});
  // ① 바깥 띠는 브리핑에 가려 안 눌린다 — 그게 버그였다
  const covered = await pg.evaluate(()=>{
    const g=document.querySelector('#banner-go'); const r=g.getBoundingClientRect();
    if(!r.width) return "안보임";
    const e=document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
    return e ? (e.id||e.className||e.tagName) : "없음";
  });
  console.log("   바깥 띠 '허용' 자리의 요소:", covered);

  // ② 브리핑 안에 띠가 들어왔나
  const inside = pg.locator('#brief .bperm');
  ok(await inside.isVisible() && (await inside.innerText()).includes("플로팅 위젯으로 전환"),
     "브리핑 안에 띠가 들어왔다");
  const go = pg.locator('#brief .bpgo');
  ok((await go.innerText())==="허용", "단추 글자가 '허용'");

  // ③ 진짜로 눌리나
  await (nm==="휴대폰" ? go.tap() : go.click());
  await pg.waitForTimeout(400);
  ok(await pg.evaluate(()=>window.__pressed)===1, "눌렀더니 onGo 가 돌았다");
  ok(!(await pg.locator('#brief .bperm').count())
     || !(await pg.locator('#brief .bperm').innerText()).includes("플로팅 위젯으로 전환"),
     "그 띠가 사라지고 브리핑이 다시 그려졌다");
  ok(await pg.locator('#brief').isVisible(), "브리핑은 그대로 떠 있다");

  // ④ ✕ 로 닫기
  await pg.evaluate(()=>window.__ttw.setBanner("sync",{title:"이 기기에만 있는 2개",
    body:"Claude가 읽는 저장소로 올릴 수 있습니다.", action:"올리기", onGo:()=>{}}));
  await pg.waitForTimeout(300);
  ok(await pg.locator('#brief .bperm').isVisible(), "다른 띠도 들어온다");
  await (nm==="휴대폰" ? pg.locator('#brief .bpx').tap() : pg.locator('#brief .bpx').click());
  await pg.waitForTimeout(350);
  {
    const left = await pg.locator('#brief .bperm').count()
      ? await pg.locator('#brief .bperm').innerText() : "";
    const outside = await pg.locator('#banner').evaluate(e=>
      e.classList.contains("show") ? e.innerText : "");
    ok(!left.includes("이 기기에만 있는") && !outside.includes("이 기기에만 있는"),
       "✕ 로 닫으면 바깥 띠까지 같이 사라진다");
  }

  // ⑤ 휴대폰에선 설치 안내를 안 들인다
  if(nm==="휴대폰"){
    await pg.evaluate(()=>window.__ttw.setBanner("install",{title:"앱으로 설치",body:"x",action:"설치",onGo:()=>{}}));
    await pg.waitForTimeout(300);
    ok(!(await pg.locator('#brief .bperm').count())
       || !(await pg.locator('#brief .bperm').innerText()).includes("앱으로 설치"),
       "휴대폰엔 설치 안내를 안 들인다");
  }
  await pg.screenshot({path:path.join(OUT, `bban-${nm}.png`)});
  await ctx.close();
}
// 평소에는 틈이 닫혀 있다
const ctx=await b.newContext(); const pg=await ctx.newPage();
await pg.goto(U.replace("?test=1","")); await pg.waitForTimeout(500);
ok(await pg.evaluate(()=>typeof window.__ttw)==="undefined", "?test=1 없으면 시험 틈이 닫혀 있다");
await ctx.close(); await b.close(); srv.close();
console.log(`\n${fail?'❌ '+fail+'개 실패 · ':''}✅ 띠 시험 끝 (그림: ${OUT})`);
process.exit(fail?1:0);
