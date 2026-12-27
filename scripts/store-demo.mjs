import { readFileSync } from 'node:fs';

const logo = readFileSync('assets/icon.svg', 'utf8');

const text = {
  en: [
    ['Turn QR codes into links', 'See the destination on the page, then open it in a new tab.'],
    ['Catch a code on hover', 'Move to the link even after the page hides the code.'],
    ['Copy the full address', 'Keep the entire link, including query parameters and fragments.'],
  ],
  zh_CN: [
    ['把二维码变成链接', '在原网页看清网址，点一下就能在新标签页中打开。'],
    ['悬停时出现的码也能扫', '鼠标移向链接时，即使网页收起二维码，你仍然可以打开链接。'],
    ['一键复制完整网址', '复制时保留所有参数和页面锚点。'],
  ],
};

function pattern(color, count, flip = false) {
  const boxes = [];
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      const n = (i * 43 + j * 113 + 13 * i * j) % 53;
      const distance = Math.hypot(i, j);
      if (n < 25 || distance > count) continue;
      const r = Math.max(0.6, 4.4 * (1 - distance / count));
      boxes.push('<rect x="' + (i * 18 + 9 - r) + '" y="' + (j * 18 + 9 - r) + '" width="' + r * 2 + '" height="' + r * 2 + '" rx="1.4" />');
    }
  }
  return '<svg aria-hidden="true" class="pattern ' + (flip ? 'flip' : '') + '" width="' + (count * 18) + '" height="' + (count * 18) + '" fill="' + color + '">' + boxes.join('') + '</svg>';
}

// The QR, hover trigger and page art are demo content. The card, link and copy
// feedback in the resulting screenshots come from the loaded extension itself.
export function demo(locale, index, data) {
  const zh = locale === 'zh_CN';
  const [headline, line] = text[locale][index];
  const dark = index === 1;
  const label = zh ? '显示二维码' : 'Show QR';
  const poster = '<div class="paper"><img alt="QR" width="188" height="188" src="' + data + '"></div>';
  const trigger = '<button id="reveal"><svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 2H8V8H2zM12 2H18V8H12zM2 12H8V18H2zM12 12h3v3h3v3h-6z"/></svg>' + label + '</button>';
  return `<!doctype html>
<html lang="${zh ? 'zh-Hans' : 'en'}"><meta charset="utf-8">
<title>QR Sidecar</title>
<style>
*{box-sizing:border-box}
body{margin:0;overflow:hidden;height:100vh;background:var(--bg);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink);--ink:#0a302f;--sub:#376561;--bg:#e9f9f1;--accent:#03816b;--line:#b4dace}
body.scene1{--ink:#eafff9;--sub:#b2d8cf;--bg:#092d31;--accent:#90f3cd;--line:#366362}
body.scene2{--ink:#1d342f;--sub:#555f58;--bg:#fff7e7;--accent:#096c5c;--line:#e6d6b9}
.pattern{pointer-events:none;position:absolute;right:-8px;top:-5px;transform:scaleX(-1);opacity:.32}
.pattern.flip{left:-4px;top:auto;bottom:-7px;transform:scaleY(-1)}
header{margin:0 44px;height:79px;display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:9px;font-size:17px;font-weight:660;letter-spacing:-.4px}
.brand svg{width:28px;height:28px}
h1{font-size:${zh ? '36px' : '42px'};line-height:1.18;margin:10px 20px 0;text-align:center;letter-spacing:${zh ? '-.9px' : '-1.05px'};font-weight:710}
p{font-size:16px;font-weight:430;line-height:24px;color:var(--sub);text-align:center;margin:10px 0 0;letter-spacing:-.15px}
.paper{background:white;border:1px solid #0b35351a;box-shadow:0 2px 5px #0a302f08,0 11px 21px #062e2714;display:grid;place-items:center;width:214px;height:214px;border-radius:15px;position:absolute;left:120px;top:214px}
.paper img{display:block}
.paper:before,.paper:after{content:'';position:absolute;width:34px;height:34px;border:3px solid var(--accent);border-radius:22px 0 0 0;border-right:0;border-bottom:0;left:-9px;top:-9px}
.paper:after{inset:auto -9px -9px auto;transform:rotate(180deg)}
.scene1 .paper{width:184px;height:184px;left:222px;top:226px;visibility:hidden;transition:visibility 0s linear .8s}
.scene1 img{width:158px;height:158px}
#reveal{position:absolute;left:57px;top:295px;display:flex;align-items:center;justify-content:center;gap:9px;background:#97f7d2;color:#103d37;border:0;box-shadow:0 0 0 5px #8df9d424;border-radius:26px;width:131px;height:44px;font:650 15px -apple-system,BlinkMacSystemFont,sans-serif;cursor:pointer}
#reveal:hover+.paper,#reveal:focus-visible+.paper{visibility:visible;transition-delay:0s}
.scene2 .paper{left:117px}
footer{display:flex;align-items:center;gap:9px;position:absolute;right:45px;bottom:31px;}
footer i{display:block;width:8px;height:8px;background:var(--line);border-radius:5px}
footer i.on{width:22px;background:var(--accent)}
</style>
<body class="scene${index}">
${pattern(dark ? '#81e5c3' : '#518b73',10)}${pattern(dark ? '#81e5c3' : '#518b73',9,true)}
<header><div class="brand">${logo} QR Sidecar</div></header>
<h1>${headline}</h1><p>${line}</p>
${dark ? trigger : ''}${poster}
<footer>${[0,1,2].map(n=>'<i class="'+(n===index?'on':'')+'"></i>').join('')}</footer>
</body></html>`;
}

export function promo(small) {
  const size = small ? 188 : 398;
  const scale = size / 200;
  const offset = small ? 0 : 10;
  return `<!doctype html><style>
*{box-sizing:border-box}body{margin:0;overflow:hidden;background:radial-gradient(ellipse at 45% 55%,#17564e,#08302f 66%,#052627);display:grid;place-items:center;height:100vh}
.pattern{position:absolute;left:0;top:0;opacity:.38}.pattern.flip{right:0;left:auto;top:auto;bottom:0;transform:rotate(180deg)}
main{position:relative;width:316px;height:206px;transform:translateY(${offset}px) scale(${scale})}
.icon{position:absolute;left:18px;top:7px;width:186px;height:186px;border-radius:44px;box-shadow:0 11px 0 #005647,0 20px 25px #021d1dc2;transform:rotate(-8deg)}
.icon svg{width:100%;height:100%}
.link{width:132px;height:86px;position:absolute;left:163px;top:64px;border-radius:22px;background:#f5fffc;box-shadow:0 7px 0 #9adcc8,0 15px 24px #01171875;display:grid;place-items:center;transform:rotate(7deg)}
.star{position:absolute;color:#a7ffdf;top:1px;left:250px;transform:rotate(11deg)}
</style>
${pattern('#7acfae',small ? 8 : 18)}${pattern('#7acfae',small ? 8 : 18,true)}
<main><div class="icon">${logo}</div>
<div class="link"><svg viewBox="0 0 24 24" width="66" height="66" fill="none" stroke="#036955" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9.8 13.9a5 5 0 0 0 7.3.2l3.2-3.2a5 5 0 0 0-7-7.1l-1.7 1.7M14.2 10.1a5 5 0 0 0-7.3-.2l-3.2 3.2a5 5 0 0 0 7 7.1l1.7-1.7"/></svg></div>
<svg class="star" width="42" height="42" viewBox="0 0 42 42"><path fill="currentColor" d="M21 0Q23 19 42 21Q23 23 21 42Q19 23 0 21Q19 19 21 0"/></svg></main>`;
}
