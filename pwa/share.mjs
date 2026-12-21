import pw from '/opt/node-tools/node_modules/playwright/index.js'; const {chromium, devices}=pw;
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MT={'.html':'text/html','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
function serve(root, port){
  const s=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));
    if(f.endsWith('/'))f+='index.html';
    try{r.writeHead(200,{'content-type':MT[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f));}
    catch{r.writeHead(404);r.end();}});
  return new Promise(ok=>s.listen(port,'127.0.0.1',()=>ok(s)));
}
const a = await serve(path.join(REPO,'docs/app'), 8091);   // 남에게 주는 판
const b2 = await serve(REPO, 8092);           // Claude 판
let pass=0,fail=0; const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'✅':'❌')+' '+n+(x?'  '+x:''));};
const br=await chromium.launch();

async function open(url){
  const ctx=await br.newContext({viewport:{width:430,height:820}});
  const pg=await ctx.newPage(); const errs=[];
  pg.on('pageerror',e=>errs.push(String(e)));
  pg.on('console',m=>{if(m.type()==='error'&&!/favicon|sw\.js|ServiceWorker/i.test(m.text()))errs.push(m.text());});
  await pg.goto(url,{waitUntil:'networkidle'}); await pg.waitForTimeout(700);
  return {pg, errs};
}

// ── 남에게 주는 판 ──
console.log('\n── 남에게 주는 판 (docs/app) ──');
{
  const {pg, errs} = await open('http://127.0.0.1:8091/index.html?test=1');
  ok('① 오류 없이 뜬다', errs.length===0, errs.join('|'));
  ok('② Claude 안이 아니라고 안다', (await pg.evaluate(()=>!document.getElementById('claude-artifacts-manifest')))===true);
  ok('③ 비어 있을 때 환영 칸이 뜬다', (await pg.locator('.welcome').count())===1);
  const ex = await pg.evaluate(()=>[...document.querySelectorAll('.wex .copy')].map(b=>b.textContent));
  ok('④ 예시 4개', ex.length===4, ex.join(' / '));
  await pg.click('.wex .copy');
  ok('⑤ 예시를 누르면 입력칸에 들어간다(등록은 안 된다)',
     (await pg.inputValue('#new'))===ex[0] && (await pg.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('ttw.tasks.v1')||'{}')).length))===0,
     await pg.inputValue('#new'));
  const wq = await pg.textContent('.welcome .wq');
  ok('⑥ 저장되는 곳을 솔직히 적는다', /이 기기 안에만/.test(wq), wq.slice(0,40));
  // 도움말
  await pg.fill('#new',''); await pg.click('#btn-help'); await pg.waitForTimeout(350);
  const h = await pg.textContent('.sheet');
  ok('⑦ 도움말에 아티팩트 주소가 없다', !/claude\.ai\/artifact/.test(h));
  ok('⑧ "Claude에서 보내기" 절이 없다', !/Claude에서 보내기/.test(h));
  ok('⑨ "보내는 문구 복사" 단추가 없다', !/보내는 문구 복사/.test(h));
  ok('⑩ 말로 입력 절이 없다', !/말로 입력/.test(h));
  ok('⑪ Alt\\+Shift 단축키가 없다', !/Alt\+Shift/.test(h));
  ok('⑫ 대신 "내 것은 어디에 있나" 가 있다', /내 것은 어디에 있나/.test(h));
  ok('⑬ 파일 전체에 아티팩트 주소가 없다',
     !/Vycv5sM2wbFkrY98gYbWD8|eaa7aaca-87f5/.test(fs.readFileSync(path.join(REPO,'docs/app/index.html'),'utf8')));
  // 적고 나면 환영 칸이 사라진다
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  await pg.fill('#new','내일 오후 3시 팀 미팅 자료'); await pg.press('#new','Enter'); await pg.waitForTimeout(300);
  ok('⑭ 한 건 적으면 환영 칸이 사라진다', (await pg.locator('.welcome').count())===0);
  /* 시각은 t.time 이 아니라 remindAt 에 들어간다 (`${due}T${time}`). 앞서 t.time 을
     봤다가 "파싱이 깨졌다" 고 잘못 읽었다 — 읽는 자리를 틀리면 멀쩡한 코드도 버그가 된다. */
  const got = await pg.evaluate(()=>{const t=Object.values(JSON.parse(localStorage.getItem('ttw.tasks.v1')))[0];
    return {title:t.title, due:t.due, remindAt:t.remindAt, lane:t.lane};});
  const tmr = await pg.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+1);
    const z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;});
  ok('⑮ 날짜·시각·제목을 제대로 잡는다',
     got.due===tmr && got.remindAt===tmr+'T15:00' && got.title==='팀 미팅 자료',
     JSON.stringify(got)+' / 내일='+tmr);
  await pg.context().close();
}

// ── 휴대폰에서는 PC 전용 안내가 한 줄도 남으면 안 된다 ──
console.log('\n── 휴대폰 (iPhone 14) ──');
{
  const ctx = await br.newContext({...devices['iPhone 14']});
  /* 진짜 휴대폰 브라우저에는 showSaveFilePicker 가 없다. 데스크톱 크로미엄으로
     흉내 내면 남아 있어서, 없는 셈 쳐야 실제와 같은 화면을 본다. */
  await ctx.addInitScript(()=>{ try{ delete window.showSaveFilePicker; }catch(_){} });
  const pg = await ctx.newPage(); const errs=[];
  pg.on('pageerror',e=>errs.push(String(e)));
  await pg.goto('http://127.0.0.1:8091/index.html',{waitUntil:'networkidle'});
  await pg.waitForTimeout(900);
  ok('㉑ 오류 없이 뜬다', errs.length===0, errs.join('|'));
  ok('㉒ 휴대폰으로 알아본다', await pg.evaluate(()=>document.body.classList.contains('phone')));

  await pg.click('#btn-help'); await pg.waitForTimeout(400);
  const h = await pg.textContent('.sheet');
  ok('㉓ 도움말에 ⌘ 단축키가 없다', !/⌘|Ctrl\+/.test(h), (h.match(/⌘\S*/g)||[]).join(' '));
  ok('㉔ "단축키" 절 자체가 없다', !/단축키/.test(h));
  ok('㉕ Esc 안내가 없다', !/Esc/.test(h));
  ok('㉖ PC 전용 파일 자동 저장 안내가 없다', !/PC에서는/.test(h));
  ok('㉗ 대신 휴대폰에서 되는 길을 알려 준다', /되돌리기/.test(h) && /드라이브나 메일/.test(h));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);

  await pg.click('#btn-gear'); await pg.waitForTimeout(400);
  const g = await pg.textContent('.sheet');
  ok('㉘ 설정에 데스크톱 앱 안내가 없다', !/데스크톱 앱/.test(g));
  ok('㉙ 설정에도 ⌘ 가 없다', !/⌘/.test(g), (g.match(/⌘\S*/g)||[]).join(' '));
  ok('㉚ 못 하는 자동 저장을 권하지 않는다', !/백업 파일 정하기/.test(g) && /7일마다 알려/.test(g));
  ok('㉛ 가로로 넘치지 않는다',
     (await pg.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth))===0);
  await ctx.close();
}

// ── Claude 판은 그대로여야 한다 ──
console.log('\n── Claude 판 (index.html) ──');
{
  const {pg, errs} = await open('http://127.0.0.1:8092/index.html?test=1');
  ok('⑯ 오류 없이 뜬다', errs.length===0, errs.join('|'));
  ok('⑰ Claude 안이라고 안다', (await pg.evaluate(()=>!!document.getElementById('claude-artifacts-manifest')))===true);
  await pg.click('#btn-help'); await pg.waitForTimeout(350);
  const h = await pg.textContent('.sheet');
  ok('⑱ Claude에서 보내기가 그대로 있다', /Claude에서 보내기/.test(h));
  ok('⑲ 아티팩트 주소가 그대로 있다', /claude\.ai\/artifact/.test(h));
  ok('⑳ 말로 입력·단축키가 그대로 있다', /말로 입력/.test(h) && /Alt\+Shift/.test(h));
  await pg.context().close();
}
console.log(`\n${fail?'❌ '+fail+'개 실패 · ':''}✅ ${pass}가지 통과`);
await br.close(); a.close(); b2.close(); process.exit(fail?1:0);
