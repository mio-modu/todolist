/* docs/app/ 이 정말 설치되고, 정말 오프라인에서 도는지 본다.
   서비스 워커는 보안 맥락에서만 돌므로 127.0.0.1 로 띄운다(localhost 는 안전으로 친다). */
import pw from '/opt/node-tools/node_modules/playwright/index.js';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium, devices } = pw;
const ROOT = path.join(REPO, 'docs/app');
const T = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
           '.webmanifest':'application/manifest+json; charset=utf-8', '.png':'image/png', '.json':'application/json'};
let hits = 0;
const srv = http.createServer((q,r)=>{
  hits++;
  let f = decodeURIComponent(q.url.split('?')[0]); if(f === '/') f = '/index.html';
  const p = path.join(ROOT, f);
  if(!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end('no'); }
  r.writeHead(200, {'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control':'no-cache'});
  r.end(fs.readFileSync(p));
});
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
const U = `http://127.0.0.1:${srv.address().port}/`;

let ok = 0, bad = 0;
const is = (c, m, got)=>{ if(c){ ok++; console.log('✅', m); } else { bad++; console.log('❌', m, got===undefined?'':'— '+JSON.stringify(got)); } };

const b = await chromium.launch();

/* ── 1. 머리말과 매니페스트 ── */
{
  const ctx = await b.newContext();
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e=>errs.push(String(e).slice(0,140)));
  await pg.goto(U); await pg.waitForTimeout(1500);

  is(errs.length === 0, '페이지 오류 없음', errs);
  const href = await pg.getAttribute('link[rel=manifest]', 'href');
  is(href === 'app.webmanifest', '매니페스트가 걸려 있다', href);
  is(await pg.getAttribute('link[rel=apple-touch-icon]','href') === 'icons/icon-180.png', '아이폰 아이콘이 걸려 있다');
  const src = await pg.content();
  /* 글자로 세면 안 된다 — 앱이 "Claude 안인가" 를 바로 이 id 로 판별한다
     (getElementById). 빠져야 하는 것은 그 글자가 아니라 <script> 태그 자체다. */
  is(!/<script[^>]*claude-artifacts-manifest/.test(src), '아티팩트 전용 머리말은 빠졌다');
  is(await pg.evaluate(()=>!document.getElementById('claude-artifacts-manifest')),
     'Claude 안이 아니라고 스스로 안다');
  is(src.indexOf('설치는 Claude 데스크톱 앱에서') < 0, '여기선 안 통하는 설치 안내가 빠졌다');
  is(src.indexOf('로그인하면 Claude와 동기화') < 0, '지킬 수 없는 동기화 안내가 빠졌다');

  const man = await (await fetch(U + 'app.webmanifest')).json();
  is(man.display === 'standalone', 'display: standalone');
  is(man.start_url === './' && man.scope === './', 'start_url·scope 가 상대 경로 — 어디에 올려도 돈다');
  is(man.icons.some(i=>i.purpose === 'maskable'), 'maskable 아이콘이 있다');
  is(man.icons.some(i=>i.sizes === '512x512' && i.purpose === 'any'), '512 아이콘이 있다');
  is(man.shortcuts.length === 2, '바로가기 2개', man.shortcuts.length);
  for(const i of man.icons){
    const r = await fetch(U + i.src);
    is(r.ok && r.headers.get('content-type') === 'image/png', '아이콘이 실제로 있다 — ' + i.src);
  }

  /* 앱 본체가 멀쩡히 떴나 */
  is(await pg.locator('#new').isVisible(), '적는 칸이 보인다');
  is((await pg.locator('.chip, .lanechip').count()) > 0 || (await pg.textContent('body')).includes('루틴'), '네 갈래가 그려졌다');
  await ctx.close();
}

/* ── 2. 서비스 워커 + 오프라인 ── */
{
  const ctx = await b.newContext();
  const pg = await ctx.newPage();
  await pg.goto(U);
  const state = await pg.evaluate(async ()=>{
    const r = await navigator.serviceWorker.ready;
    return {scope: r.scope, active: !!r.active};
  });
  is(state.active, '서비스 워커가 살아 있다');
  is(state.scope.endsWith('/'), '워커 범위가 앱 폴더 전체', state.scope);

  await pg.waitForTimeout(1200);
  const cached = await pg.evaluate(async ()=>{
    const ks = await caches.keys();
    const c = await caches.open(ks.find(k=>k.startsWith('ttw-shell-')));
    return (await c.keys()).map(r=>r.url.split('/').pop() || 'index');
  });
  is(cached.length >= 8, '껍데기 파일을 다 담았다 (' + cached.length + '장)', cached);

  /* 할 일 하나 적고 → 선을 끊고 → 다시 열기 */
  await pg.evaluate(()=>{
    localStorage.setItem('ttw.ui.v1', JSON.stringify({lane:'must', briefDay:new Date().toISOString().slice(0,10)}));
  });
  const inp = pg.locator('#new');
  await inp.click(); await inp.fill('오프라인에서 적은 일'); await inp.press('Enter');
  await pg.waitForTimeout(700);
  is((await pg.textContent('body')).includes('오프라인에서 적은 일'), '적은 것이 목록에 들어갔다');

  const before = hits;
  await ctx.setOffline(true);
  await pg.reload({waitUntil:'load'});
  await pg.waitForTimeout(1600);
  const body = await pg.textContent('body');
  is(body.includes('떠 있는 투두') || body.includes('적으면 추가'), '선을 끊고 다시 열어도 앱이 뜬다');
  is(body.includes('오프라인에서 적은 일'), '끊긴 채로도 적어 둔 것이 그대로 있다');
  is(hits === before, '다시 여는 동안 서버를 한 번도 안 불렀다 (' + (hits-before) + '회)');
  await ctx.setOffline(false);
  await ctx.close();
}

/* ── 3. 설치 띠 · 바로가기 · 첫 안내 ── */
{
  const ctx = await b.newContext();
  const pg = await ctx.newPage();
  await pg.goto(U); await pg.waitForTimeout(2200);
  /* 저장 위치 안내는 띠가 아니라 빈 화면의 환영 칸이 한다 (띠까지 띄우면
     같은 문장을 세 번 읽게 돼서 뺐다). 가져오는 길도 거기 단추로 있다. */
  const wel = await pg.textContent('.welcome');
  is(/이 기기 안에만/.test(wel), '처음 켜면 저장 위치를 알려 준다', wel.slice(0, 40));
  is(await pg.locator('.welcome .wimp').isVisible(), '안내가 백업에서 가져오는 길을 가리킨다');
  is(await pg.locator('#pwabar').count() === 0, '쓸데없는 띠는 안 띄운다');

  /* beforeinstallprompt 는 헤드리스가 안 띄운다. 띠가 뜨는지만 흉내로 본다 */
  await pg.evaluate(()=>{
    const e = new Event('beforeinstallprompt');
    e.prompt = ()=>{ window.__asked = true; };
    Object.defineProperty(e, 'userChoice', {value: Promise.resolve({outcome:'accepted'})});
    dispatchEvent(e);
  });
  await pg.waitForTimeout(300);
  is(await pg.locator('#pwabar .pwabar-go').isVisible(), '설치할 수 있으면 설치 단추가 뜬다');
  is((await pg.textContent('#pwabar .pwabar-go')) === '설치', '단추 이름이 설치');
  await pg.locator('#pwabar .pwabar-go').click(); await pg.waitForTimeout(300);
  is(await pg.evaluate(()=>window.__asked === true), '누르면 브라우저 설치창을 부른다');
  await pg.evaluate(()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{};
    Object.defineProperty(e,'userChoice',{value:Promise.resolve({outcome:'accepted'})});dispatchEvent(e);});
  await pg.waitForTimeout(300);
  await pg.locator('#pwabar .pwabar-x').click(); await pg.waitForTimeout(250);
  is(await pg.locator('#pwabar').count() === 0, '닫으면 사라진다');

  /* 바로가기 — ?go=brief 로 들어오면 브리핑이 열린다 */
  const pg2 = await ctx.newPage();
  await pg2.goto(U + '?go=brief'); await pg2.waitForTimeout(1900);
  is(await pg2.locator('#brief').isVisible(), '?go=brief 로 들어오면 브리핑이 열린다');
  is(!pg2.url().includes('go='), '쿼리는 주소창에서 지워진다', pg2.url());

  const pg3 = await ctx.newPage();
  await pg3.goto(U + '?go=add'); await pg3.waitForTimeout(1900);
  is(await pg3.evaluate(()=>document.activeElement && document.activeElement.tagName === 'INPUT'), '?go=add 로 들어오면 적는 칸에 커서가 간다');
  await ctx.close();
}

/* ── 4. 휴대폰에서 ── */
{
  const ctx = await b.newContext({...devices['Pixel 7']});
  const pg = await ctx.newPage();
  await pg.goto(U); await pg.waitForTimeout(2200);
  const over = await pg.evaluate(()=> document.documentElement.scrollWidth - document.documentElement.clientWidth);
  is(over <= 0, '가로로 넘치지 않는다 (' + over + 'px)');
  if(await pg.locator('#pwabar').count()){
    const bx = await pg.locator('#pwabar').boundingBox();
    is(bx.width <= 393 && bx.x >= 0, '안내 띠가 화면 안에 들어온다', bx);
    const gx = await pg.locator('#pwabar .pwabar-x').boundingBox();
    is(gx.height >= 40, '닫기 단추가 손가락 크기 (' + Math.round(gx.height) + 'px)');
  }
  await pg.screenshot({path:'/tmp/claude-0/s/801957115930/scratchpad/pwa-phone.png'});
  await ctx.close();
}

await b.close(); srv.close();
console.log(bad ? `\n❌ ${bad}개 틀림 · ✅ ${ok}개 통과` : `\n✅ 전부 통과 — ${ok}가지`);
process.exit(bad ? 1 : 0);
