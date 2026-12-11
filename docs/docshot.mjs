import pw from '/opt/node-tools/node_modules/playwright/index.js';
import http from 'node:http'; import fs from 'node:fs';
const { chromium, devices } = pw;
const html = fs.readFileSync('/home/user/todolist/index.html');
const srv = http.createServer((q,r)=>{ r.writeHead(200,{'content-type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
const U = `http://127.0.0.1:${srv.address().port}/`;
const OUT = '/home/user/todolist/docs/shots';
fs.mkdirSync(OUT, {recursive:true});

const SEED = (ui)=>`(()=>{
  const p=(d)=>{const x=new Date();x.setDate(x.getDate()+d);
    return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");};
  localStorage.setItem("ttw.tasks.v1",JSON.stringify({
    r1:{id:"r1",title:"아침 성경 읽기",lane:"routine",repeat:"daily",done:false,order:1,
        recent:[p(-1),p(-2),p(-3),p(-4),p(-5),p(-6)],log:[]},
    r2:{id:"r2",title:"위시켓 공고 훑기",lane:"routine",repeat:"weekdays",repeatDays:[1,2,3,4,5],done:false,order:2,
        recent:[p(-1),p(-2),p(-3)],log:[]},
    m1:{id:"m1",title:"착용컷 샘플 뽑기",lane:"must",done:false,due:p(0),pri:2,order:1,
        target:50,count:32,unit:"장",log:[{n:12,at:p(-2)+"T10:20"},{n:20,at:p(-1)+"T18:05"}],recent:[]},
    m2:{id:"m2",title:"결제 프로그램 붙이기",lane:"must",done:false,due:p(4),order:2,count:0,target:0,log:[],recent:[],
        steps:[
          {t:"포트원 결제",done:false,steps:[
             {t:"가맹점 신청",done:true},
             {t:"카드 연동",done:false},
             {t:"정기결제 붙이기",done:false,res:"심사 결과 기다림",until:p(-1)}]},
          {t:"인앱결제",done:false,steps:[
             {t:"애플 심사 넣기",done:false,steps:[{t:"스크린샷 5장",done:true},{t:"설명 번역",done:false}]},
             {t:"구글 심사 넣기",done:false}]},
          {t:"환불 정책 문서",done:false}]},
    m3:{id:"m3",title:"기관 보고서 초안",lane:"must",done:false,due:p(-2),pri:3,order:3,log:[],recent:[]},
    m4:{id:"m4",title:"견적서 회신",lane:"must",done:false,due:p(-3),order:4,log:[],recent:[],
        wait:true,who:"박대리",wkind:"reply",until:p(-3),ping:1,pingAt:p(-3)},
    m5:{id:"m5",title:"3월 용역비",lane:"must",done:false,due:p(0),order:5,log:[],recent:[],
        wait:true,who:"이사무장",amt:"2,400,000원",wkind:"pay",until:p(0),ping:2,pingAt:p(-4)},
    m6:{id:"m6",title:"촬영 일정 확정",lane:"must",done:false,due:p(2),order:6,log:[],recent:[],
        wait:true,who:"스튜디오",wkind:"reply",until:p(2)},
    m7:{id:"m7",title:"행사 현수막 문구 넘기기",lane:"must",done:false,due:p(1),order:7,log:[],recent:[]},
    m8:{id:"m8",title:"서버 요금제 바꾸기",lane:"must",done:true,doneAt:p(-1),due:p(-1),order:8,log:[],recent:[]},
    w1:{id:"w1",title:"착용컷 생성기 랜딩 다시 쓰기",lane:"want",done:false,order:1,log:[],recent:[]},
    w2:{id:"w2",title:"프롬프트 모음 정리",lane:"want",done:false,order:2,log:[],recent:[]},
    g1:{id:"g1",title:"착용컷 생성기 베타 열기",lane:"goal",done:false,due:p(18),order:1,log:[],recent:[],
        steps:[{t:"요금표 정하기",done:true},{t:"결제 붙이기",done:false},{t:"안내 페이지",done:false},{t:"초대 20명",done:false}]}
  }));
  localStorage.setItem("ttw.ui.v1",JSON.stringify(Object.assign(
    {lane:"must",collapsed:{},showDone:false,week:false,briefDay:p(0),ping:{on:false,hour:9}},
    ${JSON.stringify(ui||{})})));
  localStorage.setItem("ttw.opensteps.v1",JSON.stringify(["m2","g1"]));
})()`;

async function shot(name, {w, h, ui, dsf=2, phone=false, before}={}){
  const b = await chromium.launch();
  const ctx = await b.newContext(phone
    ? {...devices['Pixel 7']}
    : {viewport:{width:w, height:h}, deviceScaleFactor:dsf});
  const pg = await ctx.newPage();
  pg.on('pageerror', e=>console.log('ERR:', name, String(e).slice(0,160)));
  await pg.addInitScript(SEED(ui));
  await pg.goto(U + '?test=1');
  await pg.waitForTimeout(1100);
  await pg.evaluate(()=>{ try{ for(const k of ["perm","reopen","sync","install"]) window.__ttw.setBanner(k, null); }catch(_){} });
  await pg.evaluate(()=>{ try{ document.querySelector('.toast')?.remove(); }catch(_){} });
  await pg.waitForTimeout(220);
  if(before) await before(pg);
  await pg.screenshot({path:`${OUT}/${name}.png`});
  console.log('찍음', name);
  await b.close();
}

/* 1. 위젯 — 해야 하는 일 칸 + 기다리는 칸 */
await shot('widget', {w:404, h:700});
/* 2. 넓은 창 — 왼쪽 갈래 + 오른쪽 날짜 판 */
await shot('wide', {w:1120, h:720, ui:{week:true}, dsf:2});
/* 3. 오늘 브리핑 */
await shot('brief', {w:420, h:760, ui:{briefDay:"2000-01-01"}});
/* 4. 받아내기 판 */
await shot('chase', {w:420, h:760, before: async(pg)=>{
  await pg.locator('.wlane .wrow').first().locator('.wchase').click();
  await pg.waitForTimeout(500);
}});
/* 5. 세부 안의 세부 */
await shot('nest', {w:400, h:600, before: async(pg)=>{
  await pg.evaluate(()=>{ const r=[...document.querySelectorAll('.row')].find(x=>x.textContent.includes('결제 프로그램')); if(r) r.scrollIntoView({block:'center'}); });
  await pg.waitForTimeout(250);
}});
/* 5b. 설정 — 다시 볼 날 알림 */
await shot('setting', {w:420, h:700, ui:{ping:{on:true,hour:9}}, before: async(pg)=>{
  await pg.locator('#btn-gear').click(); await pg.waitForTimeout(450);
  await pg.evaluate(()=>{ const b=[...document.querySelectorAll('.sheet b,.sheet h3,.sheet .bkrow')].find(x=>x.textContent.includes('알림')); if(b) b.scrollIntoView({block:'center'}); });
  await pg.waitForTimeout(250);
}});
/* 6. 휴대폰 */
await shot('phone', {phone:true});
/* 8. 찾기 */
await shot('find', {w:420, h:620, before: async(pg)=>{
  await pg.keyboard.press('Meta+f'); await pg.waitForTimeout(200);
  await pg.locator('.findbar input').fill('ㄱㅈ');
  await pg.waitForTimeout(450);
}});
srv.close();
