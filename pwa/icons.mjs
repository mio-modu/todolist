/* icon.svg → docs/app/icons/*.png
   maskable 은 가운데 80% 원 안에 다 들어가야 하므로 따로, 더 작게 그린다. */
import pw from '/opt/node-tools/node_modules/playwright/index.js';
import fs from 'node:fs';
const { chromium } = pw;
const HERE = '/home/user/todolist/pwa';
const OUT = '/home/user/todolist/docs/app/icons';
fs.mkdirSync(OUT, {recursive:true});
const svg = fs.readFileSync(`${HERE}/icon.svg`, 'utf8');

const page = (inner, bg)=>`<!DOCTYPE html><html><body style="margin:0;background:${bg}">
<div id="c" style="width:512px;height:512px;overflow:hidden">${inner}</div></body></html>`;

const b = await chromium.launch();

async function shoot(html, size, file){
  const ctx = await b.newContext({viewport:{width:512, height:512}, deviceScaleFactor:size/512});
  const pg = await ctx.newPage();
  await pg.setContent(html);
  await pg.waitForTimeout(200);
  await pg.locator('#c').screenshot({path:`${OUT}/${file}`, omitBackground:true});
  await ctx.close();
  console.log(file, size+'px');
}

/* 보통 아이콘 — 모서리 둥근 사각형 그대로 */
for(const s of [512, 192, 180, 32]) await shoot(page(svg, 'transparent'), s, `icon-${s}.png`);

/* maskable — 꽉 찬 배경 위에 그림을 76%로 줄여 안전 영역 안에 넣는다 */
const masked = svg
  .replace('<rect width="512" height="512" rx="114" fill="url(#g)"/>',
           '<rect width="512" height="512" fill="url(#g)"/>')
  .replace('<g id="art">', '<g id="art" transform="translate(256,256) scale(0.78) translate(-256,-256)">');
await shoot(page(masked, '#0d1118'), 512, 'maskable-512.png');

await b.close();
