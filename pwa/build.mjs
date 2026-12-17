/* index.html(아티팩트용 한 장) → docs/app/ (설치되는 PWA)
   원본은 손대지 않는다. 여기서 머리말만 갈아 끼우고 껍데기 파일을 붙인다.
   앱을 고쳤으면 `node pwa/build.mjs` 를 다시 돌리면 된다. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC  = path.join(ROOT, 'index.html');
const HERE = path.join(ROOT, 'pwa');
const OUT  = path.join(ROOT, 'docs', 'app');

let html = fs.readFileSync(SRC, 'utf8');
const before = html.length;

/* 1. 아티팩트 전용 머리말은 뺀다 — 바깥에서는 아무 일도 안 하면서 오해만 부른다 */
html = html.replace(/<script type="application\/json" id="claude-artifacts-manifest">[\s\S]*?<\/script>\n?/, '');
html = html.replace(/<meta name="claude:search"[\s\S]*?>\n?/, '');

/* 2. PWA 머리말을 넣는다 */
const head = `<link rel="manifest" href="app.webmanifest">
<link rel="icon" href="icons/icon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<meta name="apple-mobile-web-app-title" content="떠 있는 투두">
<meta name="application-name" content="떠 있는 투두">
<meta name="description" content="한 줄로 적는 할 일 목록. 오늘 할 일을 먼저 보여 주고, 남이 주기로 한 것까지 같이 추적합니다.">
`;
if(!html.includes('<title>')) throw new Error('<title> 을 못 찾았다 — 원본이 바뀌었는지 보라');
html = html.replace('<title>', head + '<title>');

/* 2.5 아티팩트 세상의 말을 PWA 의 말로 바꾼다.
   못 찾으면 멈춘다 — 원본이 바뀐 걸 모르고 지나가면 틀린 안내가 그대로 나간다. */
function swap(from, to, why){
  if(!html.includes(from)) throw new Error('PWA 치환 실패(' + why + ') — 원본이 바뀌었다:\n' + from.slice(0, 80));
  html = html.replace(from, to);
}
/* 설치 안내는 pwa.js 가 맡는다. 'Claude 데스크톱 앱에서 설치하라'는 여기선 틀린 말이다 */
swap(`  else setBanner("install",{
    title:"설치는 Claude 데스크톱 앱에서",
    body:"브라우저에는 '앱으로 설치' 메뉴가 없습니다. Claude 데스크톱 앱(claude.ai/download)을 켜고 이 페이지를 열면, 설치 버튼이 바로 여기에 생깁니다.",
    action:null});`,
     `  /* PWA 에서는 설치를 pwa.js 가 맡는다 */`, '설치 띠');
/* 이 자리에는 Claude 저장소가 아예 없다. '로그인하면 동기화'는 지킬 수 없는 말이다 */
swap(`setStatus("이 기기에만 저장 중 (로그인하면 Claude와 동기화)", "local")`,
     `setStatus("이 기기에 저장합니다 · 백업은 톱니바퀴에서", "local")`, '상태줄');

/* 남에게 줄 수 있는 판이어야 한다. 이 주소는 만든 사람의 **개인 아티팩트**다.
   웹앱에서는 쓰이지도 않으면서 글자로만 남아 같이 배포된다 — 비워 둔다. */
swap(`const ARTIFACT_URL = "https://claude.ai/artifact/Vycv5sM2wbFkrY98gYbWD8";`,
     `const ARTIFACT_URL = "";   /* 웹앱 판에서는 비운다 */`, '아티팩트 주소');
swap(`const ARTIFACT_SLUG = "eaa7aaca-87f5-4c76-bb8d-956313a0ee33";`,
     `const ARTIFACT_SLUG = "";  /* 웹앱 판에서는 비운다 */`, '아티팩트 슬러그');

/* 3. 껍데기 스크립트를 맨 뒤에 */
if(!html.includes('</body>')) throw new Error('</body> 를 못 찾았다');
html = html.replace('</body>', '<script src="pwa.js"></script>\n</body>');

/* 4. 빌드 이름 — 셋 중 하나라도 바뀌면 바뀐다. 서비스 워커가 이걸로 갱신을 안다 */
const pwajs = fs.readFileSync(path.join(HERE, 'pwa.js'), 'utf8');
const manifest = fs.readFileSync(path.join(HERE, 'app.webmanifest'), 'utf8');
const stamp = crypto.createHash('sha256').update(html + pwajs + manifest).digest('hex').slice(0, 10);
const sw = fs.readFileSync(path.join(HERE, 'sw.js'), 'utf8').replace(/__BUILD__/g, stamp);

fs.mkdirSync(OUT, {recursive:true});
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'pwa.js'), pwajs);
fs.writeFileSync(path.join(OUT, 'app.webmanifest'), manifest);
fs.writeFileSync(path.join(OUT, 'sw.js'), sw);

/* 아이콘은 icons.mjs 가 docs/app/icons 에 바로 그린다. 있는지만 본다 */
const need = ['icon-32.png','icon-180.png','icon-192.png','icon-512.png','maskable-512.png'];
const missing = need.filter(f => !fs.existsSync(path.join(OUT, 'icons', f)));
if(missing.length) throw new Error('아이콘이 없다: ' + missing.join(', ') + ' — node pwa/icons.mjs 를 먼저 돌려라');

const ver = (html.match(/>v(\d+)<\/button>/) || [])[1] || '?';
console.log(`빌드 ${stamp} · 앱 v${ver} · ${before} → ${html.length}바이트`);
console.log('나온 곳: docs/app/');
