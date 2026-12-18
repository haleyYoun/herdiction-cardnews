// Renders a deck (content.json) into 1080x1350 PNG cards in the herdiction style.
// Usage: node src/render.mjs posts/2026-12-21/content.json
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const W = 1080, H = 1350;

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// *x* -> pink italic serif, **x** -> pink bold, plain otherwise
const md = (s = "") =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b class="hl">$1</b>')
    .replace(/\*(.+?)\*/g, '<em class="pi">$1</em>')
    .replace(/\n/g, "<br>");

const fontFace = (fam, file, extra = "") =>
  `@font-face{font-family:'${fam}';src:url('file://${ROOT}/fonts/${file}');${extra}}`;

const CSS = `
${fontFace("Anton", "Anton-Regular.ttf")}
${fontFace("DMSerif", "DMSerifDisplay-Regular.ttf")}
${fontFace("DMSerif", "DMSerifDisplay-Italic.ttf", "font-style:italic;")}
${fontFace("Archivo", "ArchivoNarrow.ttf", "font-weight:400 700;")}
${fontFace("Archivo", "ArchivoNarrow-Italic.ttf", "font-weight:400 700;font-style:italic;")}
${fontFace("NotoKR", "NotoSansKR.ttf", "font-weight:100 900;")}
:root{--bg:#EDEBE6;--ink:#1F1F1F;--pink:#D9628A;--mute:#77746F;--line:#D6D3CD;--dark:#1E1E1E;--grey:#9A9895;}
*{box-sizing:border-box;margin:0;padding:0}
body{width:${W}px;height:${H}px;overflow:hidden;background:var(--bg);color:var(--ink);
  font-family:'Archivo','NotoKR',sans-serif;-webkit-font-smoothing:antialiased}
.card{position:relative;width:${W}px;height:${H}px;padding:90px 80px;overflow:hidden}
.ko{font-family:'NotoKR',sans-serif}
.label{font-family:'Archivo';font-size:22px;letter-spacing:.22em;text-transform:uppercase;color:var(--mute);margin-bottom:56px}
.serif{font-family:'DMSerif','NotoKR',serif;font-weight:400;letter-spacing:-.01em}
.pi{font-family:'DMSerif',serif;font-style:italic;color:var(--pink)}
.hl{color:var(--pink);font-weight:700}
.anton{font-family:'Anton','NotoKR',sans-serif;line-height:.92;letter-spacing:-.005em}
.handle{position:absolute;left:80px;bottom:70px;right:80px;border-top:2px solid var(--line);padding-top:26px;
  font-family:'Archivo';font-size:24px;color:var(--ink);display:flex;justify-content:space-between}
.handle b{color:var(--pink);font-weight:600}
.fit{white-space:nowrap}

/* cover */
.cover{background:radial-gradient(120% 80% at 50% 25%,#3a4a5c 0%,#1d2530 55%,#12161c 100%);color:#F3F0EA}
.cover.photo{background-size:cover;background-position:center}
.cover .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15) 0%,rgba(0,0,0,0) 35%,rgba(0,0,0,.55) 75%,rgba(0,0,0,.7) 100%)}
.cover .tag{position:absolute;top:80px;left:80px;font-family:'Archivo';letter-spacing:.18em;font-size:22px;opacity:.8}
.cover .kick{position:absolute;top:120px;left:80px;right:80px;font-family:'Archivo';font-size:24px;letter-spacing:.12em;text-transform:uppercase;opacity:.75}
.cover .hd{position:absolute;left:80px;right:80px;bottom:420px;font-size:64px;line-height:1.12}
.cover .sub{position:absolute;left:80px;right:80px;bottom:350px;font-size:32px;opacity:.6;font-weight:300}
.cover .big{position:absolute;left:-10px;right:-10px;bottom:40px;text-align:center;color:var(--pink);white-space:nowrap}

/* trend */
.trend .top{position:absolute;left:0;right:0;top:0;height:470px;background:#2b2f36;color:#F3F0EA;display:flex;align-items:center;justify-content:center;
  font-family:'Anton';font-size:150px;letter-spacing:.02em;overflow:hidden}
.trend .top.photo{background-size:cover;background-position:center}
.trend .top span{opacity:.9;color:var(--pink);text-shadow:0 4px 30px rgba(0,0,0,.4);padding:0 60px;text-align:center;line-height:1}
.trend .body{position:absolute;top:540px;left:80px;right:80px}
.trend h2{font-size:66px;line-height:1.08;margin-bottom:34px}
.trend p{font-size:31px;line-height:1.62;color:#3a3936}
.quote{margin-top:44px;background:#F6F4F0;border:2px solid var(--line);border-radius:22px;padding:30px 34px;display:flex;gap:24px}
.quote .av{width:64px;height:64px;border-radius:50%;background:#CFCBC4;flex:none}
.quote .who{font-size:24px;color:var(--mute);margin-bottom:10px}.quote .who b{color:var(--ink)}
.quote .en{font-size:26px;line-height:1.4}.quote .en b{font-style:italic}
.quote .kq{font-size:24px;color:#3D6FA8;margin-top:8px;line-height:1.5}

/* word */
.word .w{color:var(--pink);margin-top:40px}
.word .pos{margin-top:70px;font-size:30px;color:var(--ink)}
.word .ipa{font-size:32px;margin-top:6px}
.meaning{position:absolute;left:80px;right:80px;bottom:150px;border:2px solid var(--line);background:#F3F1EC;padding:44px 48px}
.meaning .t{font-size:22px;letter-spacing:.2em;color:var(--pink);margin-bottom:22px}
.meaning .m{font-size:38px;font-weight:500;margin-bottom:10px}
.meaning .n{font-size:27px;color:var(--mute);margin-bottom:34px}
.meaning .d{font-family:'DMSerif';font-style:italic;font-size:36px;line-height:1.35;color:#4a4845}

/* chat */
.chat{display:flex;flex-direction:column;gap:46px;margin-top:40px}
.bub{max-width:82%;padding:34px 44px;border-radius:44px;font-family:'Archivo';font-size:38px;line-height:1.3}
.bub b{font-weight:700}
.row{display:flex;flex-direction:column}
.row.l{align-items:flex-start}.row.r{align-items:flex-end}
.row.l .bub{background:#DEDAD3;color:var(--ink)}
.row.r .bub{background:var(--pink);color:#fff}
.tr{font-size:26px;color:#3D6FA8;margin-top:14px;padding:0 30px}
.notes{position:absolute;left:80px;right:80px;bottom:110px}
.notes:before{content:"";display:block;width:90px;height:3px;background:var(--pink);margin-bottom:34px}
.notes div{font-size:27px;line-height:1.75;color:#3a3936}

/* nuance */
.nuance{background:var(--dark);color:#F3F0EA}
.nuance .label{color:#9c978f}
.nuance .vs{position:absolute;left:60px;right:60px;top:420px;text-align:center;font-size:118px;color:#F3F0EA}
.nuance .vs i{font-style:normal;color:var(--pink);margin:0 .12em;font-family:'NotoKR';font-weight:900}
.nuance .body{position:absolute;left:90px;right:90px;top:700px;font-size:33px;line-height:1.7;color:#d9d5ce}
.nuance .ex{position:absolute;left:90px;right:90px;bottom:120px;border-top:1px solid #3a3a3a;padding-top:36px}
.nuance .ex .en{font-family:'DMSerif';font-style:italic;font-size:38px;color:var(--pink)}
.nuance .ex .k{font-size:27px;color:#b8b3ab;margin-top:10px}

/* bonus */
.bonus h2{font-size:70px;line-height:1.1;padding-bottom:30px;border-bottom:8px solid #CFCBC4;margin-bottom:56px}
.item{padding:10px 0 50px}.item+.item{border-top:2px solid var(--line);padding-top:56px}
.pill{display:inline-block;background:#CDBDB8;border-radius:34px;padding:16px 30px;font-family:'Anton';font-size:40px;margin-bottom:24px}
.item .d{font-size:30px;margin-bottom:6px}.item .n{font-size:25px;color:var(--mute);margin-bottom:24px}
.item .ex{font-family:'DMSerif';font-style:italic;font-size:42px;color:var(--pink);line-height:1.25}
.item .k{font-size:26px;color:#3D6FA8;margin-top:8px}

/* takeaway */
.take .line{position:absolute;left:80px;right:80px;top:380px;font-size:150px;line-height:.98}
.take .k{position:absolute;left:80px;right:80px;bottom:160px;font-size:34px}
.take .k:before{content:"";display:block;width:110px;height:3px;background:var(--pink);margin-bottom:34px}

/* save */
.save{background:var(--grey);color:#fff}
.save .label{color:#56544f}
.save .bm{position:absolute;left:80px;top:400px;width:52px;height:68px}
.save .line{position:absolute;left:80px;right:80px;top:510px;font-size:80px;line-height:1.08}
.save .line .pi{color:#fff}
.save .k{position:absolute;left:80px;right:80px;top:760px;font-size:32px;color:#2e2d2a}
.save .handle{border-color:#7b7975;color:#2e2d2a}

/* title (Wed/Fri cover) */
.title{text-align:center;padding-top:70px}
.title h1{font-size:150px;margin-bottom:22px}
.title .sub{font-size:33px;color:#4a4845;margin-bottom:56px}
.tiles{display:flex;flex-direction:column;gap:26px;padding:0 70px}
.tile{display:flex;align-items:center;justify-content:space-between;border-radius:30px;padding:30px 46px;text-align:left;color:#fff;min-height:150px}
.tile .tw{font-family:'Anton';font-size:58px;line-height:1}
.tile .tk{font-size:27px;opacity:.85;margin-top:8px}
.tile .num{font-family:'Archivo';font-size:76px;font-weight:300}
.title .handle{border:none;justify-content:flex-end;color:var(--mute)}

/* expression (Wed/Fri) */
.expr{background:linear-gradient(160deg,var(--c1) 0%,var(--c2) 100%);color:#fff}
.expr.photo{background-size:cover;background-position:center}
.expr .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,.05) 40%,rgba(0,0,0,.35))}
.chip{position:absolute;left:60px;top:60px;width:440px;border:3px solid var(--pink);border-radius:24px;background:rgba(20,20,22,.78);padding:22px 30px;display:flex;justify-content:space-between}
.chip .a{font-family:'Archivo';font-weight:700;font-size:32px}.chip .b{font-size:20px;opacity:.75;margin-top:2px}
.chip .c{font-family:'Archivo';font-size:52px;font-weight:300;line-height:1}
.expr .w{position:absolute;left:60px;right:40px;top:230px;font-size:190px;color:#F5F1EA;text-transform:uppercase}
.expr .ipa{position:absolute;left:66px;top:var(--ipaTop);font-size:30px}
.card2{position:absolute;left:60px;width:700px;top:var(--mTop);background:#F5F3EF;color:var(--ink);border-radius:20px;padding:26px 34px}
.card2 .a{font-family:'Archivo';font-weight:700;font-size:40px}.card2 .b{font-size:33px;margin-top:4px}
.expr .chat2{position:absolute;left:60px;right:60px;top:var(--cTop);display:flex;flex-direction:column;gap:30px}
.expr .bub{font-size:34px;padding:24px 36px;border-radius:32px}
.expr .row.l .bub{background:#ECEAE6}
.expr .tr{color:#fff;font-size:27px;text-shadow:0 1px 6px rgba(0,0,0,.5)}
.tip{position:absolute;left:60px;right:60px;bottom:70px;background:rgba(28,28,30,.88);border-radius:20px;padding:34px 44px;text-align:center;font-size:32px;line-height:1.6}
.tip b{color:#fff;font-weight:800}

/* list summary */
.list h1{font-size:140px;line-height:.92;margin:0 0 40px -6px}
.lrow{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid var(--line);padding:18px 0}
.lrow .k{font-size:31px;color:#3a3936;padding-bottom:10px}
.lrow .r{text-align:right}.lrow .w{font-family:'Anton';font-size:64px}.lrow .p{font-size:20px;color:var(--mute)}
.list .foot{position:absolute;left:80px;right:80px;bottom:80px;display:flex;justify-content:space-between;font-size:26px}
.list .foot .a{color:var(--pink)}.list .foot .b{color:var(--mute);font-family:'Archivo'}

/* outro (Wed/Fri) */
.outro .bm{position:absolute;left:80px;top:250px;width:52px;height:68px}
.outro .big{position:absolute;left:-14px;top:380px;font-size:300px;white-space:nowrap}
.outro .bar{position:absolute;left:0;top:640px;width:980px;height:22px;background:var(--pink);transform:rotate(-2.2deg);transform-origin:left}
.outro .k{position:absolute;left:80px;right:80px;top:770px;font-size:34px;line-height:1.9}
`;

const BOOKMARK = `<svg class="bm" viewBox="0 0 26 34"><path d="M2 2h22v30l-11-8-11 8z" fill="none" stroke="#D9628A" stroke-width="2.4"/></svg>`;
const handle = (tagline) =>
  `<div class="handle"><span><b>@herdiction</b> — ${esc(tagline)}</span></div>`;
const photoStyle = (p) => (p ? ` style="background-image:url('${p}')"` : "");
const fit = (txt, base, maxChars) => Math.round(base * Math.min(1, maxChars / Math.max(1, txt.length)));

const SLIDES = {
  cover: (s, d) => `<div class="card cover${s.photo ? " photo" : ""}"${photoStyle(s.photo)}><div class="shade"></div>
    <div class="tag">@HERDICTION</div>
    <div class="hd serif">${md(s.headline_en)}</div>
    <div class="sub ko">${md(s.sub_ko)}</div>
    <div class="big anton fit" style="font-size:300px">${esc(s.big_word)}</div></div>`,

  trend: (s) => `<div class="card trend"><div class="top${s.photo ? " photo" : ""}"${photoStyle(s.photo)}>${s.photo ? "" : `<span>${esc(s.banner || "")}</span>`}</div>
    <div class="body"><div class="label">${esc(s.label || "THE TREND")}</div>
    <h2 class="serif">${md(s.title_en)}</h2><p class="ko">${md(s.body_ko)}</p>
    ${s.quote ? `<div class="quote"><div class="av"></div><div><div class="who"><b>${esc(s.quote.name || "")}</b> ${esc(s.quote.handle || "")}</div>
      <div class="en">${md(s.quote.text_en)}</div><div class="kq ko">${md(s.quote.text_ko)}</div></div></div>` : ""}
    </div></div>`,

  word: (s) => `<div class="card word"><div class="label">${esc(s.label || "THE WORD")}</div>
    <div class="w anton fit" style="font-size:250px">${esc(s.word)}</div>
    <div class="pos">${esc(s.pos)}</div><div class="ipa ko">${esc(s.ipa)}&nbsp;&nbsp;${esc(s.pron_ko)}</div>
    <div class="meaning"><div class="t">MEANING</div><div class="m ko">${md(s.meaning_ko)}</div>
    <div class="n ko">ㄴ ${md(s.nuance_ko)}</div><div class="d">${md(s.definition_en)}</div></div></div>`,

  context: (s) => `<div class="card"><div class="label">${esc(s.label || "IN CONTEXT")}</div><div class="chat">
    ${s.bubbles.map((b) => `<div class="row ${b.side === "right" ? "r" : "l"}"><div class="bub">${md(b.en)}</div><div class="tr ko">${md(b.ko)}</div></div>`).join("")}
    </div>${s.notes?.length ? `<div class="notes ko">${s.notes.map((n) => `<div>${md(n)}</div>`).join("")}</div>` : ""}</div>`,

  nuance: (s) => `<div class="card nuance"><div class="label">${esc(s.label || "NUANCE")}</div>
    <div class="vs anton fit" style="font-size:130px">${esc(s.left)}<i>≠</i>${esc(s.right)}</div>
    <div class="body ko">${md(s.body_ko)}</div>
    ${s.example_en ? `<div class="ex"><div class="en">“${md(s.example_en)}”</div><div class="k ko">${md(s.example_ko)}</div></div>` : ""}</div>`,

  bonus: (s) => `<div class="card bonus"><div class="label">${esc(s.label || "BONUS")}</div>
    <h2 class="serif">+ ${md(s.title_en)}</h2>
    ${s.items.map((it) => `<div class="item"><div class="pill">${esc(it.term)}</div><div class="d ko">${md(it.desc_ko)}</div>
      <div class="n ko">ㄴ ${md(it.nuance_ko)}</div><div class="ex">“${md(it.example_en)}”</div><div class="k ko">${md(it.example_ko)}</div></div>`).join("")}</div>`,

  takeaway: (s) => `<div class="card take"><div class="label">${esc(s.label || "THE TAKEAWAY")}</div>
    <div class="line anton fith" data-maxh="620" style="font-size:150px">${esc(s.line_en)}</div><div class="k ko">${md(s.line_ko)}</div></div>`,

  save: (s, d) => `<div class="card save"><div class="label">${esc(s.label || "SAVE THIS")}</div>${BOOKMARK.replace('#D9628A', '#D9628A')}
    <div class="line serif">${md(s.line_en)}</div><div class="k ko">${md(s.line_ko)}</div>${handle(d.tagline)}</div>`,

  title: (s, d) => `<div class="card title" style="background:${d.theme.titleBg}"><h1 class="anton">${esc(s.title_en)}</h1>
    <div class="sub ko">${md(s.sub_ko)}</div><div class="tiles">
    ${s.items.map((it, i) => `<div class="tile" style="background:${d.theme.tiles[i % d.theme.tiles.length]}"><div><div class="tw">${esc(it.word)}</div><div class="tk ko">${md(it.ko)}</div></div><div class="num">0${i + 1}</div></div>`).join("")}
    </div><div class="handle"><span>@herdiction</span></div></div>`,

  expression: (s, d, i) => {
    const [c1, c2] = d.theme.exprGrad[i % d.theme.exprGrad.length];
    const fs = fit(s.word, 190, 9);
    const ipaTop = 230 + fs * 0.95 * Math.ceil(s.word.length / 11) + 20;
    const mTop = ipaTop + 74, cTop = mTop + 200;
    return `<div class="card expr${s.photo ? " photo" : ""}" style="--c1:${c1};--c2:${c2};--ipaTop:${ipaTop}px;--mTop:${mTop}px;--cTop:${cTop}px;${s.photo ? `background-image:url('${s.photo}')` : ""}">
    <div class="shade"></div>
    <div class="chip"><div><div class="a">${esc(s.chip_title || d.theme.chip)}</div><div class="b">${esc(s.chip_sub || "seoul · now")}</div></div><div class="c">0${i + 1}</div></div>
    <div class="w anton" style="font-size:${fs}px">${esc(s.word)}</div>
    <div class="ipa ko">${esc(s.ipa)}&nbsp;&nbsp;${esc(s.pron_ko)}</div>
    <div class="card2"><div class="a">${esc(s.word.toLowerCase())}</div><div class="b ko">${md(s.meaning_ko)}</div></div>
    <div class="chat2">${s.bubbles.map((b) => `<div class="row ${b.side === "right" ? "r" : "l"}"><div class="bub">${md(b.en)}</div><div class="tr ko">${md(b.ko)}</div></div>`).join("")}</div>
    <div class="tip ko">${md(s.tip_ko)}</div></div>`;
  },

  list: (s, d) => `<div class="card list"><div class="label">${esc(s.label)}</div><h1 class="anton">${md(s.title_en)}</h1>
    ${s.rows.map((r) => `<div class="lrow"><div class="k ko">${md(r.ko)}</div><div class="r"><div class="w">${esc(r.word)}</div><div class="p ko">${esc(r.pron_ko || "")}</div></div></div>`).join("")}
    <div class="foot"><span class="a ko">${md(s.footer_ko || "")}</span><span class="b">@herdiction</span></div></div>`,

  outro: (s, d) => `<div class="card outro">${BOOKMARK}<div class="big anton fit" style="font-size:300px">${esc(s.big)}</div><div class="bar"></div>
    <div class="k ko">${md(s.line_ko)}</div>${handle(d.tagline)}</div>`,
};

const THEMES = {
  monday: { tagline: "trends, translated. no gatekeeping." },
  wednesday: {
    tagline: "english for the girlies",
    chip: "DAILY",
    titleBg: "#B9CFEA",
    tiles: ["linear-gradient(90deg,#7F9CC4,#A9C3E3)", "linear-gradient(90deg,#9C8F80,#C9B8A2)", "linear-gradient(90deg,#6F93C9,#9DBCE6)", "linear-gradient(90deg,#C98A4B,#E3B57A)", "linear-gradient(90deg,#8C7FA8,#B7A9CF)"],
    exprGrad: [["#5B6B7D", "#1F252C"], ["#7A6A58", "#2A231C"], ["#4F6A8C", "#1A2230"], ["#8C5F3C", "#2B1D14"], ["#6B5C7D", "#211B2B"]],
  },
  friday: {
    tagline: "english for the girlies who work",
    chip: "OFFICE",
    titleBg: "#E4DED5",
    tiles: ["linear-gradient(90deg,#2F3238,#555A63)", "linear-gradient(90deg,#6E5A4B,#9B826C)", "linear-gradient(90deg,#3E4C5E,#687A92)", "linear-gradient(90deg,#B4546F,#D9628A)", "linear-gradient(90deg,#4B5A4F,#7A8C7E)"],
    exprGrad: [["#3A3D44", "#141518"], ["#5E4C3F", "#1F1914"], ["#3E4C5E", "#14191F"], ["#6A3546", "#1E1015"], ["#44524A", "#141A16"]],
  },
};

export async function render(contentPath) {
  const content = JSON.parse(fs.readFileSync(contentPath, "utf8"));
  const outDir = path.dirname(contentPath);
  const base = THEMES[content.day] || THEMES.monday;
  const d = { ...content, theme: base, tagline: base.tagline };
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const files = [];
  let exprIdx = 0;
  for (const [i, s] of content.slides.entries()) {
    const fn = SLIDES[s.type];
    if (!fn) throw new Error(`unknown slide type ${s.type}`);
    const body = fn(s, d, s.type === "expression" ? exprIdx++ : i);
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;
    const htmlPath = path.join(outDir, `.slide-${i + 1}.html`);
    fs.writeFileSync(htmlPath, html);
    await page.goto(`file://${path.resolve(htmlPath)}`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const el of document.querySelectorAll(".fit")) {
        let f = parseFloat(getComputedStyle(el).fontSize);
        const max = el.clientWidth;
        while (el.scrollWidth > max + 1 && f > 40) { f -= 2; el.style.fontSize = f + "px"; }
      }
      for (const el of document.querySelectorAll(".fith")) {
        let f = parseFloat(getComputedStyle(el).fontSize);
        const maxh = +el.dataset.maxh;
        while (el.scrollHeight > maxh && f > 40) { f -= 2; el.style.fontSize = f + "px"; }
      }
    });
    const file = path.join(outDir, `${String(i + 1).padStart(2, "0")}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 95 });
    fs.unlinkSync(htmlPath);
    files.push(file);
  }
  await browser.close();
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await render(process.argv[2]);
  console.log(files.join("\n"));
}
