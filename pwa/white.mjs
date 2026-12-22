/* 흰 화면 회귀 시험.
   2026-12-22. 머리의 글꼴 <link> 가 보통 stylesheet 였던 동안, 그 호스트가
   느리거나 막히면 HTML 파서가 거기서 멈췄다. <body> 가 아예 안 생기고
   readyState 는 영원히 "loading", 화면은 하얗고, 지킴이는 붙일 데가 없어
   한 마디도 못 했다. 닫았다 열어도 같은 조건이면 또 하얗다 — 사용자가
   "지웠다 다시 깔아야 한다" 던 그 증상이다.

   그래서 이 시험은 **글꼴 요청을 영원히 매달아 놓고** 앱이 그래도 뜨는지 본다.
   렌더를 막는 외부 자원을 머리에 다시 들이면 여기서 걸린다. */
import pw from '/opt/node-tools/node_modules/playwright/index.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = pw;
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
           '.webmanifest':'application/manifest+json', '.png':'image/png'};
function serve(root, port){
  const s = http.createServer((q,r)=>{
    let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if(f.endsWith('/')) f += 'index.html';
    try{ r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'}); r.end(fs.readFileSync(f)); }
    catch{ r.writeHead(404); r.end(); }
  });
  return new Promise(ok=>s.listen(port,'127.0.0.1',()=>ok(s)));
}
let pass=0, fail=0;
const ok=(n,c,x='')=>{ c?pass++:fail++; console.log((c?'✅':'❌')+' '+n+(x?'  '+x:'')); };

const sv = [await serve(REPO, 8101), await serve(path.join(REPO,'docs/app'), 8102)];
const br = await chromium.launch();

for(const [label, url] of [['Claude 판','http://127.0.0.1:8101/index.html?test=1'],
                           ['웹앱 판',  'http://127.0.0.1:8102/index.html']]){
  console.log(`\n── ${label} · 글꼴 호스트를 매달아 둔 채로 ──`);
  const c = await br.newContext({viewport:{width:420,height:700}});
  const pg = await c.newPage();
  /* 응답하지 않는다. 끊지도 않는다 — 느린 망·캡티브 포털·막힌 호스트와 같은 꼴 */
  await pg.route('**://fonts.googleapis.com/**', ()=>{});
  await pg.route('**://fonts.gstatic.com/**',   ()=>{});
  pg.goto(url).catch(()=>{});
  await pg.waitForTimeout(3000);

  const st = await pg.evaluate(()=>({
    body:   !!document.body,
    lanes:  document.querySelectorAll('.lane').length,
    up:     !!window.__ttwUp,
    htmlBg: getComputedStyle(document.documentElement).backgroundColor,
    ready:  document.readyState,
  }));
  ok('① <body> 가 생긴다 (파서가 안 멈춘다)', st.body);
  ok('② 앱이 끝까지 뜬다', st.up && st.lanes >= 4, `칸 ${st.lanes}개 · ${st.ready}`);
  ok('③ 빈 화면이라도 흰색이 아니다', st.htmlBg === 'rgb(13, 17, 24)', st.htmlBg);
  ok('④ 글꼴 없이도 글자가 읽힌다',
     /Gothic|system-ui|sans-serif/.test(await pg.evaluate(()=>getComputedStyle(document.body).fontFamily)));
  await c.close();
}

/* 머리에 렌더를 막는 외부 자원이 다시 들어왔는지 글자로도 본다 */
console.log('\n── 머리 점검 ──');
for(const [label, f] of [['Claude 판', 'index.html'], ['웹앱 판', 'docs/app/index.html']]){
  const head = fs.readFileSync(path.join(REPO,f),'utf8').split('</head>')[0];
  const blocking = (head.match(/<link[^>]+rel=["']stylesheet["'][^>]*>/g)||[])
    .filter(t => /https?:\/\//.test(t) && !/media=["']print["']/.test(t));
  ok(`⑤ ${label} — 렌더를 막는 외부 stylesheet 없음`, blocking.length===0, blocking.join(' '));
}

console.log(`\n${fail?'❌ '+fail+'개 실패 · ':''}✅ ${pass}가지 통과`);
await br.close(); sv.forEach(s=>s.close()); process.exit(fail?1:0);
