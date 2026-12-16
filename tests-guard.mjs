import pw from '/opt/node-tools/node_modules/playwright/index.js';
import http from 'node:http'; import fs from 'node:fs';
const { chromium } = pw;
const good = fs.readFileSync('/home/user/todolist/index.html','utf8');
/* 모듈이 시작하자마자 죽는 판 — 실제 흰 화면과 같은 상황 */
const MARK = '<script type="module">';
const at = good.lastIndexOf(MARK);          /* 진짜 본문은 마지막 것이다 */
const broken = good.slice(0, at + MARK.length) + '\nthrow new Error("일부러 터뜨림: 런타임 안 맞음");\n' + good.slice(at + MARK.length);
if(at < 0) throw new Error('모듈 시작점을 못 찾았다');
let page = good;
const srv = http.createServer((q,r)=>{ r.writeHead(200,{'content-type':'text/html; charset=utf-8'}); r.end(page); });
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
const U = `http://127.0.0.1:${srv.address().port}/`;
let ok=0,bad=0; const is=(c,m,g)=>{ c?(ok++,console.log('✅',m)):(bad++,console.log('❌',m,g===undefined?'':'— '+JSON.stringify(g))); };
const b = await chromium.launch();

/* 1. 멀쩡할 때 — 지킴이는 조용해야 한다 */
{
  const ctx=await b.newContext({viewport:{width:420,height:700}}); const pg=await ctx.newPage();
  await pg.goto(U); await pg.waitForTimeout(6000);
  is(await pg.evaluate(()=>window.__ttwUp===true), '정상일 때 "떴다" 깃발이 선다');
  is(await pg.locator('#ttw-again').count()===0, '정상일 때 안내판이 안 뜬다');
  is(await pg.locator('.lane').count()>0, '목록은 그대로 보인다');
  await ctx.close();
}
/* 2. 모듈이 죽었을 때 — 까닭이 화면에 찍혀야 한다 */
{
  page = broken;
  const ctx=await b.newContext({viewport:{width:420,height:700}}); const pg=await ctx.newPage();
  await pg.goto(U); await pg.waitForTimeout(6000);
  is(await pg.locator('#ttw-again').isVisible(), '모듈이 죽으면 안내판이 뜬다');
  const txt = await pg.locator('#ttw-again').locator('xpath=ancestor::div[last()]').textContent();
  is(txt.includes('앱이 시작하지 못했습니다'), '무슨 일인지 적혀 있다');
  is(txt.includes('일부러 터뜨림'), '안내판에 실제 오류 문구가 찍힌다', txt.slice(0,160));
  is(txt.includes('그대로입니다'), '할 일이 안 날아갔다고 알려 준다');
  const bx = await pg.locator('#ttw-again').boundingBox();
  is(bx.height>=40, '단추가 손가락 크기 ('+Math.round(bx.height)+'px)');
  await pg.screenshot({path:'guard.png'});
  await ctx.close();
}
await b.close(); srv.close();
console.log(bad?`\n❌ ${bad} 틀림`:`\n✅ 전부 통과 — ${ok}가지`);
process.exit(bad?1:0);
