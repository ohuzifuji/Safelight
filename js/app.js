import { readExif, exifRows, fmtSS } from './exif.js';
import { stats, standout, cropFor, histNote, warmNote, review } from './analysis.js';
import { settingSteps, GLOSSARY } from './device.js';
import { mountDial, develop, match } from './dial.js';
import { esc, pen, ring, hanamaru, digits, icon } from './pencil.js';
import * as store from './store.js';

const MAX_ACTIVE = 5, FILM = 6, FRAME = 36, DEVELOP_MS = 2500;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view'), nav = $('#nav');
const go = h => { location.hash = h; };
let photos = [], device, pending = null, urls = [], renderId = 0;
const byId = id => photos.find(p => p.id === id);
const src = p => `img/${p.id}.jpg`;
const blobUrl = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
/** **語** を重要語に。用語集にあればタップで説明 */
const rich = t => esc(t).replace(/\*\*(.+?)\*\*([、。]?)/g, (_, w, end) => { // 句読点が行頭に来ないよう、語とまとめる
  const g = Object.keys(GLOSSARY).find(k => w.includes(k));
  return `<span style="white-space:nowrap">${g ? `<button class="k" data-term="${g}">${w}</button>` : `<b class="k">${w}</b>`}${end}</span>`;
});

let toastTimer, toastAt;
/** ボタン付きのお知らせは、下のボタンを隠さないよう画面の上に出す */
function toast(msg, label, fn) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ''}`; t.classList.add('on2'); t.classList.toggle('up', !!label);
  if (label) $('button', t).onclick = () => { t.classList.remove('on2'); fn(); };
  toastAt = location.hash; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on2'), 5000);
}

// ---- 画像
const loadImg = url => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error('image')); i.src = url; });
function draw(img, max) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height); return c;
}
const imgStats = img => { const c = draw(img, 160); return stats(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); };
const look = (img, at) => { const c = draw(img, 200), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return { ...stats(d), sep: at ? standout(d, c.width, c.height, at) : undefined, d }; };
/** 提出写真を取り込む。描き直して保存するので、位置情報などの付帯情報は残らない */
async function intake(file) {
  const exif = readExif(await file.slice(0, 262144).arrayBuffer()), u = URL.createObjectURL(file);
  try {
    const img = await loadImg(u), c = draw(img, 1600);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.88));
    return { blob, exif, stats: imgStats(img), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(u); }
}
async function pick(file, then) {
  if (!file) return;
  try { then(await intake(file)); } catch { toast('この写真は開けませんでした。別の1枚を選んでみてください。'); }
}

// ---- 写真の上に重ねるもの
const line = (...p) => `<line x1="${p[0]}" y1="${p[1]}" x2="${p[2]}" y2="${p[3]}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
const GRID = {
  thirds: line(33.3, 0, 33.3, 100) + line(66.7, 0, 66.7, 100) + line(0, 33.3, 100, 33.3) + line(0, 66.7, 100, 66.7),
  center: line(50, 0, 50, 100) + line(0, 50, 100, 50),
  diagonal: line(0, 0, 100, 100) + line(100, 0, 0, 100),
};
const gridSvg = g => `<svg data-l="grid" hidden viewBox="0 0 100 100" preserveAspectRatio="none" style="filter:drop-shadow(0 0 1px #000)">${GRID[g]}</svg>`;
const histInner = s => { const m = Math.max(...s.hist.slice(1, -1), 0.01); return `<svg viewBox="0 0 63 40" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,40 ${s.hist.map((v, i) => `${i},${(40 - Math.min(1, v / m) * 38).toFixed(1)}`).join(' ')} 63,40" fill="#fff"/></svg>暗い　→　明るい`; };
/** 写真の実寸比に合わせた座標(幅1000)で、注目点を赤鉛筆で囲む */
function marks(p) {
  const W = 1000, H = W * p.h / p.w, k = p.w >= p.h ? 1 : 1.45;
  const one = (h, i) => { const [x, y, w, t] = h.box, cx = (x + w / 2) * W, cy = (y + t / 2) * H, rx = Math.min(w * W * .56, W * .47), ry = Math.min(t * H * .58, H * .46); const bx = Math.max(34 * k, cx - rx * .8), by = Math.max(34 * k, cy - ry * .8);
    return pen(ring(cx, cy, rx, ry, i + 2), (i ? 8 : 13) * k, i) + `<circle cx="${bx}" cy="${by}" r="${32 * k}" fill="#d4202a"/><text x="${bx}" y="${by + 14 * k}" text-anchor="middle" fill="#fff" font-size="${40 * k}" font-weight="900">${i + 1}</text>`; };
  return `<svg data-l="hl" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${p.highlights.map(one).join('')}</svg>`;
}
const exifBlock = e => `<dl class="exif">${exifRows(e).map(([k, v]) => `<div><dt>${k}</dt><dd class="${v === '記録なし' ? 'no' : ''}">${v}</dd></div>`).join('')}</dl>`;

// ---- 写真の一覧。横長は1枚ずつ大きく、縦長は2枚並べる（横スクロールは使わない）
let marksOf = {};
const loadMarks = async () => { marksOf = Object.fromEntries((await store.allQuests()).map(x => [x.id, x.status])); };
const card = p => { const m = marksOf[p.id];
  return `<a class="card" data-photo="${p.id}" href="#photo/${p.id}" style="flex:${(p.w / p.h).toFixed(3)} 1 0"><span class="im"><img src="${src(p)}" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" loading="lazy">${m === 'done' ? hanamaru(80, 9).replace('hana', p.subject[0] > .55 ? 'hana l' : 'hana') : m === 'active' ? '<em>挑戦中</em>' : ''}</span><b>${esc(p.copy.join(''))}</b></a>`; };
function sheet(list) {
  const rows = []; let tall = null;
  for (const p of list) {
    if (p.w >= p.h) rows.push([p]);
    else if (tall) { tall.push(p); tall = null; } else rows.push(tall = [p]);
  }
  return rows.map(r => `<div class="row">${r.map(card).join('')}</div>`).join('');
}
const examples = p => `<p class="ex"><span>たとえば</span>${p.examples.map(x => `<b>${esc(x)}</b>`).join('')}</p>`;

// ---- 画面
function pageOnboard() {
  document.body.className = 'dark'; nav.hidden = true;
  view.innerHTML = `<div class="on"><div class="glow"></div><div class="lamp"></div><strong>Safelight</strong>
  <p style="font-weight:700">好きな写真を読み解いて、まねして撮る。<br>あなたのカメラは、どちらですか？</p>
  <button class="btn red" data-d="phone">スマホ</button><button class="btn" data-d="camera">一眼・ミラーレス</button>
  <p class="sub">18歳以上の方が対象です。撮った写真は、この端末の中だけで使います。</p></div>`;
  $$('[data-d]').forEach(b => b.onclick = async () => { await store.setKV('device', device = b.dataset.d); location.hash === '#home' ? render() : go('home'); });
}

const TAGS = ['夕焼け', '花', '夜景', '水辺', '動物'];
let q = '', tag = '';
async function pageHome(mine) {
  await loadMarks(); if (mine !== undefined && mine !== renderId) return;
  const d = new Date(), t = photos[Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5) % photos.length];
  view.innerHTML = `<a class="hero" href="#photo/${t.id}"><img src="${src(t)}" alt="${esc(t.alt)}" style="object-position:${t.subject[0] * 100}% ${t.subject[1] * 100}%">
    <span class="brand">Safelight</span><span class="today">今日の一枚</span><span class="copy">${t.copy.map(c => `<span>${esc(c)}</span>`).join('')}</span><span class="go">読み<br>解く</span></a>
  <section id="find"><div class="find"><h1>どれを撮る？</h1><button class="rb" id="s" aria-label="写真の特徴で検索" aria-expanded="${!!q}">${icon('search')}</button></div>
  <div class="sb" ${q ? '' : 'hidden'}><input type="search" id="q" aria-label="撮りたい写真の特徴" placeholder="例：夕焼け 逆光" value="${esc(q)}"></div>
  <div class="tags">${['', ...TAGS].map(x => `<button data-tag="${x}" aria-pressed="${x === tag}">${x || 'すべて'}</button>`).join('')}</div><div id="t"></div></section>`;
  const list = () => {
    const words = [tag, ...q.split(/[\s　]+/)].filter(Boolean);
    const hit = photos.filter(p => words.every(w => [...p.tags, p.skill, p.alt].some(x => x.includes(w))));
    $('#t').innerHTML = hit.length ? sheet(hit) : `<div class="pad" id="none"><p>見つかりませんでした。こちらはどうですか？</p>${TAGS.slice(0, 3).map(x => `<button class="btn" style="margin-top:10px" data-try="${x}">${x}</button>`).join('')}</div>`;
    $$('[data-try]').forEach(b => b.onclick = () => { q = $('#q').value = ''; choose(b.dataset.try); });
  };
  const choose = x => { tag = x; $$('[data-tag]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tag === x)); list(); };
  $('#s').onclick = () => { const s = $('.sb'); s.hidden = !s.hidden; $('#s').setAttribute('aria-expanded', !s.hidden); if (!s.hidden) $('#q').focus(); else if (q) { q = $('#q').value = ''; list(); } };
  $('#q').oninput = e => { q = e.target.value; list(); };
  $$('[data-tag]').forEach(b => b.onclick = () => choose(b.dataset.tag));
  list();
}

function pageRank() {
  const l = [...photos].sort((a, b) => a.rank - b.rank), [a, b, c, ...rest] = l, pos = p => `object-position:${p.subject[0] * 100}% ${p.subject[1] * 100}%`;
  view.innerHTML = `<a class="first" href="#photo/${a.id}"><img src="${src(a)}" alt="${esc(a.alt)}" style="${pos(a)}"><h1>いま、<br>まねしたい。</h1>${digits(1, 5)}<b>${esc(a.quest)}</b></a>
  <div class="pair">${[b, c].map(p => `<a href="#photo/${p.id}"><img src="${src(p)}" alt="${esc(p.alt)}" style="${pos(p)}">${digits(p.rank, 6)}<b>${esc(p.quest)}</b></a>`).join('')}</div>
  <div class="rows">${rest.map(p => `<a href="#photo/${p.id}">${digits(p.rank, 5)}<span>${esc(p.quest)}</span><img src="${src(p)}" alt="" style="${pos(p)}" loading="lazy"></a>`).join('')}</div>
  <p class="pad sub">この順位は見本です。公開後に利用者が増えたら、挑戦した人数の順に変わります。</p>`;
}

async function pagePhoto(id, mine) {
  const p = byId(id); if (!p) return go('home');
  await loadMarks(); const quest = await store.getQuest(id), img = await loadImg(src(p)), s = imgStats(img); if (mine !== renderId) return;
  const cta = !quest ? '上に払って、挑戦' : quest.status === 'done' ? 'ふりかえりを見る' : 'クエストを開く';
  view.className = 'detail';
  view.innerHTML = `<div class="st"><button class="rb" id="back" aria-label="戻る">${icon('back', 24)}</button>
  <div class="stage" style="--r:${p.w / p.h}"><img src="${src(p)}" alt="${esc(p.alt)}"><canvas data-l="dial" hidden></canvas>${gridSvg(p.grid)}${marks(p)}<div class="hist" style="${p.subject[0] > .5 ? 'right:auto;left:8px' : ''}" data-l="dial" hidden>${histInner(s)}</div></div></div>
  <div class="seg"><button data-t="hl" aria-pressed="true">${icon('mark', 22)}要点</button><button data-t="grid" aria-pressed="false">${icon('grid', 22)}グリッド</button><button data-t="dial" aria-pressed="false">${icon('dial', 22)}変化</button></div>
  <div class="dial" hidden></div>
  <div class="panel"><p class="hand">${esc(p.note)}</p>${exifBlock(p.exif)}<p>${rich(p.text)}</p>
    <ol style="margin-top:12px">${p.highlights.map(h => `<li><b>${esc(h.label)}</b>：${esc(h.note)}</li>`).join('')}</ol>
    <h2>${device === 'phone' ? 'スマホ' : '一眼・ミラーレス'}で撮るなら</h2><ul>${settingSteps(p, device).map(x => `<li>${x}</li>`).join('')}</ul>
    <h2>身近なもので撮るなら</h2>${examples(p)}
    <h2>似た写真</h2><div class="tail">${sheet(similar(p).slice(0, 4))}</div>
    <p class="sub">${esc(p.exif.model)}／ホワイトバランス：${p.exif.wb}（見た目：${warmNote(s)}）<br>写真：<a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.author)}</a>（${p.licenseUrl ? `<a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license)}、Wikimedia Commonsより。縮小して表示。「変化」では明るさと色を変えて表示）</p></div>
  <button class="bar" id="go">${cta}${icon('up', 22, 3)}</button>`;
  const show = (k, on) => { $(`[data-t=${k}]`).setAttribute('aria-pressed', on); $$(`[data-l=${k}]`).forEach(e => e.toggleAttribute('hidden', !on)); };
  let ready = false;
  $$('[data-t]').forEach(b => b.onclick = () => {
    const k = b.dataset.t, on = b.getAttribute('aria-pressed') !== 'true'; show(k, on);
    if (k === 'dial') {
      $('.dial').hidden = !on; $('.panel').hidden = on; if (on) show('hl', false); // 変化を見るときは写真を隠さない
      if (on && !ready) { ready = true; mountDial($('.dial'), $('canvas'), img, x => { $('.hist').innerHTML = histInner(x); }); }
    }
  });
  $('#back').onclick = () => go(from);
  const accept = async () => {
    if (quest) return go(quest.status === 'done' ? `result/${id}` : `quest/${id}`);
    const st = $('.stage');
    if ((await store.allQuests()).filter(x => x.status === 'active').length >= MAX_ACTIVE) {
      st.style.transform = ''; return toast(`進行中は${MAX_ACTIVE}件までです。どれかを終えるか、やめると追加できます。`, '一覧へ', () => go('quests'));
    }
    st.style.transition = 'transform .35s, opacity .35s'; st.style.transform = 'translateY(-80%) scale(.4)'; st.style.opacity = 0; navigator.vibrate?.(20);
    await store.putQuest({ id, status: 'active', accepted: Date.now(), checks: [] });
    setTimeout(() => { go(`quest/${id}`); toast('クエストを受けました。', '元に戻す', async () => { await store.delQuest(id); go(`photo/${id}`); }); }, 330);
  };
  $('#go').onclick = accept; swipe($('.stage'), accept, () => go(`similar/${id}`));
}

/** 写真の高さの25%以上動かして離したら成立。戻せば取り消し */
function swipe(el, up, down) {
  let y0 = null, d = 0;
  el.onpointerdown = e => { if (!e.isPrimary) return; y0 = e.clientY; d = 0; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; };
  el.onpointermove = e => { if (y0 === null || !e.isPrimary) return; d = e.clientY - y0; el.style.transform = `translateY(${d}px) scale(${1 - Math.min(0.3, Math.abs(d) / 1200)})`; };
  el.onpointerup = () => { if (y0 === null) return; y0 = null; el.style.transition = 'transform .2s'; const t = el.offsetHeight * 0.25; if (d < -t) up(); else if (d > t) down(); else el.style.transform = ''; };
  el.onpointercancel = () => { y0 = null; el.style.transform = ''; };
}

function similar(p) {
  const n = x => x.tags.filter(t => p.tags.includes(t)).length + (x.skill === p.skill ? 1 : 0);
  return photos.filter(x => x !== p && n(x) > 0).sort((a, b) => n(b) - n(a));
}
async function pageSimilar(id, mine) {
  const p = byId(id); if (!p) return go('home'); await loadMarks(); if (mine !== renderId) return;
  const l = similar(p);
  view.innerHTML = `<div class="find" style="padding-bottom:18px"><h1>似た写真</h1><a class="rb" href="#photo/${id}" aria-label="元の写真へ戻る">${icon('back', 24)}</a></div>${l.length ? sheet(l) : '<p class="pad">まだ似た写真がありません。</p>'}`;
}

const row = (x, sub) => { const p = byId(x.id); return `<a href="#${x.status === 'done' ? 'result' : 'quest'}/${x.id}"><span>${esc(p.quest)}<br><span class="sub">${sub}</span></span><img src="${src(p)}" alt=""></a>`; };
async function pageQuests(mine) {
  const all = (await store.allQuests()).filter(x => byId(x.id)), a = all.filter(x => x.status === 'active'), d = all.filter(x => x.status === 'done').sort((x, y) => y.doneAt - x.doneAt);
  if (mine !== renderId) return;
  view.innerHTML = `<div class="pad"><h1>${a.length ? `挑戦中、<br>${a.length}つ。` : 'まだ、<br>まっさら。'}</h1></div>
  ${a.length ? `<div class="rows q">${a.map(x => row(x, `例：${byId(x.id).examples.slice(0, 2).join('、')}`)).join('')}</div>` : '<div class="pad" style="padding-top:0"><p style="margin-bottom:16px">気に入った写真を上に払うと、ここに入ります。</p><a class="btn red" href="#home">写真をさがす</a></div>'}
  ${d.length ? `<h2 style="margin-inline:20px">完了</h2><div class="rows q">${d.map(x => row(x, new Date(x.doneAt).toLocaleDateString('ja-JP'))).join('')}</div>` : ''}
  <div class="pad"><button class="btn" id="dev">機材を変える（いま：${device === 'phone' ? 'スマホ' : '一眼・ミラーレス'}）</button></div>`;
  $('#dev').onclick = pageOnboard;
}

async function pageQuest(id, mine) {
  const p = byId(id), quest = p && await store.getQuest(id); if (mine !== renderId) return; if (!quest) return go('quests');
  const steps = [p.compose, ...settingSteps(p, device)], H = 1000 * p.h / p.w;
  view.innerHTML = `<div class="qh"><div><a class="rb" style="background:none" href="#quests" aria-label="一覧へ">${icon('back', 26)}</a>クエスト</div></div>
  <a class="print" href="#photo/${id}"><img src="${src(p)}" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}"><svg viewBox="0 0 1000 ${H}" style="width:calc(100% - 22px);height:auto;aspect-ratio:${p.w / p.h}" aria-hidden="true">${pen(ring(p.subject[0] * 1000, p.subject[1] * H, 170, 150, 3), 13)}</svg></a>
  <div class="pad"><h1 style="font-size:clamp(30px,9.4vw,40px)">${esc(p.quest)}</h1><p class="sub" style="margin:8px 0 4px">テーマ：${esc(p.skill)}　期限はありません</p>${examples(p)}
  ${steps.map((s, i) => `<label class="chk"><input type="checkbox" data-i="${i}" ${quest.checks.includes(i) ? 'checked' : ''}><span>${esc(s)}</span><svg viewBox="0 0 44 44" aria-hidden="true">${pen('M4 20Q10 30 14 34Q23 14 38 2', 5.5)}</svg></label>`).join('')}
  <p class="sub" style="margin:12px 0">いつものカメラで撮って、ここに戻ってきてください。</p>${quest.status === 'active' ? '<button id="quit" style="min-height:44px;text-decoration:underline;text-underline-offset:4px;font-size:14px">このクエストをやめる</button>' : ''}</div>
  <button class="bar" id="pick">撮った写真を出す${icon('plus', 22, 3)}</button><input type="file" id="f" accept="image/jpeg,image/png,image/webp" hidden>`;
  $$('[data-i]').forEach(c => c.onchange = async () => { quest.checks = $$('[data-i]').filter(x => x.checked).map(x => +x.dataset.i); await store.putQuest(quest); });
  $('#pick').onclick = () => $('#f').click();
  $('#f').onchange = e => pick(e.target.files[0], r => { pending = { id, ...r }; go(`tap/${id}`); });
  if ($('#quit')) $('#quit').onclick = async () => { await store.delQuest(id); go('quests'); toast('クエストをやめました。', '元に戻す', async () => { await store.putQuest(quest); render(); }); };
}

function pageTap(id) {
  if (pending?.id !== id) return go(`quest/${id}`);
  view.className = 'detail';
  view.innerHTML = `<div class="pad"><h1>主役は、どこ？</h1><p style="margin-top:8px">写真をタップしてください。位置を作例と比べます。</p></div>
  <div class="st"><div class="stage" style="--r:${pending.w / pending.h};touch-action:manipulation;cursor:crosshair"><img src="${blobUrl(pending.blob)}" alt="あなたの写真"></div></div>
  <div style="flex:1;display:grid;place-items:center"><button id="skip" style="min-height:48px;padding:0 20px;text-decoration:underline;text-underline-offset:4px">スキップ</button></div>
  <button class="bar" id="ok" disabled>これで現像する${icon('up', 22, 3)}</button>`;
  let tap = null; const st = $('.stage');
  st.onclick = e => {
    const r = st.getBoundingClientRect(); tap = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    $('.dot')?.remove(); st.insertAdjacentHTML('beforeend', `<span class="dot" style="left:${tap[0] * 100}%;top:${tap[1] * 100}%"><svg viewBox="-40 -40 80 80">${pen(ring(0, 0, 32, 30, 4), 5)}</svg></span>`); $('#ok').disabled = false;
  };
  $('#ok').onclick = () => submit(id, tap); $('#skip').onclick = () => submit(id, null);
}

async function submit(id, tap) {
  const sub = pending; if (!sub) return; pending = null; // 二度押し対策
  const p = byId(id), quest = await store.getQuest(id), first = quest.status !== 'done';
  try {
    await store.putQuest({ ...quest, status: 'done', doneAt: quest.doneAt ?? Date.now(), blob: sub.blob, exif: sub.exif, tap });
  } catch { pending = sub; return toast('保存できませんでした。端末の空き容量を確かめて、もう一度お試しください。'); }
  view.className = ''; document.body.className = 'dark'; nav.hidden = true;
  view.innerHTML = `<button class="dev" aria-label="現像をスキップ"><span class="glow"></span><span class="lamp"></span><span class="tray"><span class="paper"><img src="${blobUrl(sub.blob)}" alt=""></span><i class="rip"></i><i class="rip"></i></span><p>浮かんできました<br><span class="sub">タップで結果へ</span></p></button>`;
  const here = location.hash; let done = false; const next = () => { if (done || location.hash !== here) return; done = true; if (first) sessionStorage.setItem('new', id); location.replace(`#result/${id}`); };
  $('.dev').onclick = next; setTimeout(next, DEVELOP_MS + 300);
}

// ふりかえりは開くたびに計算する。判定を良くすると、過去の写真にも反映される
const GAUGE = [['mean', 'light', '明るさ', '暗い', '明るい', 0, 255], ['warm', 'color', '色あい', '涼しい', '暖かい', -.4, .4], ['contrast', 'contrast', 'メリハリ', 'おだやか', 'くっきり', 10, 100], ['sat', 'sat', 'あざやかさ', '控えめ', 'あざやか', 0, .7], ['sep', 'sep', '主役の目立ち方', 'なじむ', '目立つ', 0, 260]];
function gauges(a, b, lines) {
  return GAUGE.filter(g => lines[g[1]]).map(([k, line, name, lo, hi, min, max]) => { const at = v => Math.max(2, Math.min(98, (v - min) / (max - min) * 100)).toFixed(1);
    return `<div class="ga"><h3>${name}</h3><div class="track" aria-hidden="true"><i style="left:${at(a[k])}%"></i><i class="me" style="left:${at(b[k])}%"></i></div><div class="ends"><span>${lo}</span><span>${hi}</span></div><p>${esc(lines[line])}</p></div>`; }).join('');
}
/** 「次に試すこと」を、本人の写真でやってみせる */
function preview(key, img, a, b, tap, target) {
  const c = draw(img, 720), x = c.getContext('2d'); let say = '';
  if (key === 'composition') {
    const r = cropFor(tap, target); if (!r) return null;
    const o = document.createElement('canvas'); o.width = Math.round(c.width * r.s); o.height = Math.round(c.height * r.s);
    o.getContext('2d').drawImage(c, -r.x * c.width, -r.y * c.height); return { c: o, say: '主役の位置を、作例にそろえて切り取ると' };
  }
  if (key !== 'light' && key !== 'color') return null;
  const v = key === 'light' ? match(b.d, 'mean', a.mean) : match(b.d, 'warm', a.warm); if (!v) return null;
  const d = x.getImageData(0, 0, c.width, c.height); develop(d.data, d.data, key === 'light' ? v : 0, key === 'color' ? v : 0); x.putImageData(d, 0, 0);
  say = key === 'light' ? `明るさを${v > 0 ? '+' : '−'}${Math.abs(v)}くらいにすると` : `色を少し${v > 0 ? '暖かい' : '涼しい'}ほうへ動かすと`;
  return { c, say };
}
async function pageResult(id, mine) {
  const p = byId(id), x = p && await store.getQuest(id), all = await store.allQuests(); if (mine !== renderId) return; if (x?.status !== 'done') return go('quests');
  const url = blobUrl(x.blob), [ia, ib] = await Promise.all([loadImg(src(p)), loadImg(url)]); if (mine !== renderId) return;
  const a = look(ia, p.subject), b = look(ib, x.tap), r = review({ photo: p, a, b, tap: x.tap, ex: x.exif, device }), pv = preview(r.key, ib, a, b, x.tap, p.subject);
  const A = exifRows(p.exif), B = exifRows(x.exif), n = all.filter(y => y.status === 'done' && byId(y.id)).length, side = (x.tap?.[0] ?? .6) > .5 ? 'left:8px' : 'right:8px';
  const shot = (u, img, at, name, alt) => { const R = img.naturalWidth / img.naturalHeight, H = 1000 / R; return `<div><div class="fit" style="--r:${R}"><img src="${u}" alt="${alt}">${at ? `<svg viewBox="0 0 1000 ${H}" aria-hidden="true"><g stroke="#fff" stroke-width="3" opacity=".75">${[1, 2].map(i => `<path d="M${i * 333.3} 0V${H}M0 ${H * i / 3}H1000"/>`).join('')}</g>${pen(ring(at[0] * 1000, at[1] * H, 95, 90, 3), 13)}</svg>` : ''}</div><span ${name === 'あなた' && side.startsWith('left') ? 'style="left:auto;right:0"' : ''}>${name}</span></div>`; };
  view.innerHTML = `<div class="cmp">${shot(src(p), ia, x.tap && p.subject, '作例', '作例')}${shot(url, ib, x.tap, 'あなた', 'あなたの写真')}${hanamaru().replace('<svg ', `<svg style="${side}" `)}</div>
  <div class="pad" style="padding-top:30px"><h1>よく、<br>撮れました。</h1><ul style="margin-top:14px">${r.good.map(g => `<li>${esc(g)}</li>`).join('')}</ul>
  <h2 class="hand" style="font-size:18px">次に試すこと</h2><p class="hand next">${esc(r.next)}</p></div>
  ${pv ? `<figure class="pv"><div id="pv"></div><figcaption>${esc(pv.say)}、こう見えます。</figcaption><button id="hold" class="btn" aria-pressed="false">元の写真と見くらべる</button></figure>` : ''}
  <div class="pad"><h2 style="margin-top:0">作例とくらべると</h2><p class="key"><i></i>作例<i class="me"></i>あなた</p>${gauges(a, b, r.lines)}
  <h2>設定のちがい</h2><table><tr><th></th><th>作例</th><th>あなた</th></tr>${A.map((e, i) => `<tr><td>${e[0]}</td><td>${e[1]}</td><td>${B[i][1]}</td></tr>`).join('')}</table>${r.lines.setting ? `<p style="margin-top:10px">${esc(r.lines.setting)}</p>` : ''}
  <p class="sub" style="margin-top:14px">明るさ・色・主役の位置を、この端末の中で計算しています。何が写っているかや、表情の良さまでは見ていません。</p>
  <p><a href="#quest/${id}" style="display:inline-block;line-height:44px;font-size:14px;text-underline-offset:4px">もう一度、撮り直す</a></p></div>
  <a class="bar" href="#film">フィルムを見る<span class="num" style="font-size:22px">${(n - 1) % FILM + 1} / ${FILM}</span></a>`;
  if (pv) {
    const old = loadImg(url).then(i => { i.alt = '元の写真'; i.hidden = true; $('#pv')?.append(i); }); pv.c.setAttribute('role', 'img'); pv.c.setAttribute('aria-label', '次に試すことを反映した写真'); $('#pv').append(pv.c);
    $('#hold').onclick = async e => { const btn = e.currentTarget; await old; const on = btn.getAttribute('aria-pressed') !== 'true'; btn.setAttribute('aria-pressed', on); btn.textContent = on ? '試したあとを見る' : '元の写真と見くらべる'; pv.c.hidden = on; $('#pv img').hidden = !on; };
  }
}

const doneList = async () => (await store.allQuests()).filter(x => x.status === 'done' && byId(x.id)).sort((a, b) => a.doneAt - b.doneAt);
async function pageFilm(mine) {
  const d = await doneList(); if (mine !== renderId) return;
  const fresh = sessionStorage.getItem('new'); sessionStorage.removeItem('new'); document.body.className = 'dark';
  const left = FILM - d.length % FILM, full = Math.floor(d.length / FILM), u = Object.fromEntries(d.map(x => [x.id, blobUrl(x.blob)]));
  // 1本=6コマを、スマホで見やすいよう3コマずつ2段で見せる。新しいフィルムが上
  const rolls = Array.from({ length: full + 1 }, (_, r) => r).reverse().map(r => `<div class="neg" style="--a:${[-2.2, 1.6, -1.1][r % 3]}deg"><div>${Array.from({ length: FILM }, (_, i) => { const x = d[r * FILM + i], n = r * FILM + i + 1; return x ? `<a href="#result/${x.id}" class="${x.id === fresh ? 'new' : ''}"><img src="${u[x.id]}" alt="${n}コマ目：${esc(byId(x.id).quest)}"></a>` : `<i>${n}</i>`; }).join('')}</div></div>`).join('');
  view.innerHTML = `<div class="fh"><h1>あと${left}コマ。</h1><p><span class="num">${d.length}</span>コマ　<span class="num">${full}</span>本完成<a href="#room">部屋へ</a></p></div>
  <div class="table">${rolls}<p class="pad hand" style="font-size:20px">${d.length ? 'コマを押すと、ふりかえりが見られます。' : 'クエストを終えると、1コマ目が入ります。'}</p></div>`;
}

async function pageRoom(mine) {
  const d = await doneList(); if (mine !== renderId) return; document.body.className = 'dark';
  const n = Math.floor(d.length / FRAME), box = l => `<div class="frame"><div>${Array.from({ length: FRAME }, (_, i) => l[i] ? `<img src="${blobUrl(l[i].blob)}" alt="">` : '<i></i>').join('')}</div></div>`;
  view.innerHTML = `<div class="wall"><h1>${n ? `${n}枚の額が、<br>掛かりました。` : `36コマで、<br>壁に掛かる。`}</h1><p style="margin-top:8px;font-size:14px">次の額まで、あと<span class="num" style="font-size:24px"> ${FRAME - d.length % FRAME} </span>コマ</p>
  ${Array.from({ length: n + 1 }, (_, i) => i).reverse().map(i => box(d.slice(i * FRAME, i * FRAME + FRAME))).join('')}<p style="margin-top:44px"><a href="#film" style="line-height:44px;font-weight:700;text-underline-offset:5px">フィルムを見る</a></p></div>`;
}

function pageMine() {
  if (pending?.id !== '+') return go('home');
  const m = pending; view.className = 'detail';
  view.innerHTML = `<div class="st"><button class="rb" id="back" aria-label="閉じる">${icon('back', 24)}</button><div class="stage" style="--r:${m.w / m.h};touch-action:auto;cursor:auto"><img src="${blobUrl(m.blob)}" alt="追加した写真"><canvas data-l="dial" hidden></canvas>${gridSvg('thirds')}<div class="hist" data-l="dial" hidden></div></div></div>
  <div class="seg" style="grid-template-columns:1fr 1fr"><button data-t="grid" aria-pressed="false">${icon('grid', 22)}グリッド</button><button data-t="dial" aria-pressed="false">${icon('dial', 22)}変化</button></div><div class="dial" hidden></div>
  <div class="panel"><p class="hand">あなたの一枚。</p>${exifBlock(m.exif)}<p>${mineText(m)}</p><p class="sub" style="margin-top:12px">${m.exif.model ? esc(m.exif.model) : '撮影情報の記録がない写真では、明るさと色だけを見ています。'}<br>この写真は保存も送信もしません。</p></div>`;
  let ready = false;
  $$('[data-t]').forEach(b => b.onclick = async () => {
    const k = b.dataset.t, on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); $$(`[data-l=${k}]`).forEach(e => e.toggleAttribute('hidden', !on));
    if (k !== 'dial') return; $('.dial').hidden = !on; $('.panel').hidden = on;
    if (on && !ready) { ready = true; mountDial($('.dial'), $('canvas'), await loadImg($('.stage img').src), x => { $('.hist').innerHTML = histInner(x); }, 'この写真'); }
  });
  $('#back').onclick = () => { pending = null; go('home'); };
}
function mineText({ exif: e, stats: s }) {
  const t = [`${histNote(s)}で、**${warmNote(s)}**です。`];
  if (e.ss) t.push(e.ss <= 1 / 500 ? `**シャッター${fmtSS(e.ss)}**は速く、動きを止めやすい設定です。` : e.ss >= 1 / 30 ? `**シャッター${fmtSS(e.ss)}**は遅めなので、手ぶれに気をつけたい設定です。` : `**シャッター${fmtSS(e.ss)}**は、手持ちで撮りやすい速さです。`);
  if (e.iso) t.push(e.iso >= 1600 ? `**ISO${e.iso}**と高めなので、暗い場所でも写るかわりに少しざらつきます。` : `**ISO${e.iso}**なので、ざらつきは少なめです。`);
  t.push('グリッドを出して、主役が線の上にあるか確かめてみましょう。'); return rich(t.join(''));
}

// ---- 画面の切り替え
const PAGES = { home: pageHome, rank: pageRank, photo: pagePhoto, similar: pageSimilar, quests: pageQuests, quest: pageQuest, tap: pageTap, result: pageResult, film: pageFilm, room: pageRoom, mine: pageMine };
const TAB = { photo: 'home', similar: 'home', quest: 'quests', tap: 'quests', result: 'quests', room: 'film' };
let from = 'home';
async function render() {
  const mine = ++renderId, old = urls; urls = [];
  if (location.hash !== toastAt) $('#toast').classList.remove('on2'); // 古い「元に戻す」で、完了した記録を消さないため
  let [name, id] = location.hash.slice(1).split('/'); if (!PAGES[name]) name = 'home';
  if (['home', 'rank', 'quests'].includes(name)) from = name;
  view.className = ''; document.body.className = '';
  nav.hidden = !device; // 最初の画面と現像中だけ隠す
  document.documentElement.style.setProperty('--navpad', nav.hidden ? '0px' : 'var(--nav)');
  $$('a', nav).forEach(a => a.ariaCurrent = a.hash === `#${name === 'photo' ? from : TAB[name] ?? name}` ? 'page' : null);
  scrollTo(0, 0);
  try { if (!device) pageOnboard(); else await (id === undefined ? PAGES[name](mine) : PAGES[name](id, mine)); }
  catch (e) { console.error(e); view.innerHTML = '<div class="pad"><p>この画面を開けませんでした。もう一度お試しください。</p><a class="btn" href="#home">さがすへ戻る</a></div>'; nav.hidden = false; }
  old.forEach(u => URL.revokeObjectURL(u));
}
addEventListener('hashchange', render);
document.addEventListener('click', e => { const b = e.target.closest('[data-term]'); if (b) toast(`${b.dataset.term}：${GLOSSARY[b.dataset.term]}`); });
$('#plus').onclick = () => $('#addFile').click();
$('#addFile').onchange = e => { pick(e.target.files[0], r => { pending = { id: '+', ...r }; go('mine'); }); e.target.value = ''; };

try {
  photos = await (await fetch('data/photos.json')).json();
  device = await store.getKV('device'); navigator.storage?.persist?.();
  render();
} catch (e) { console.error(e); view.innerHTML = '<p class="pad">アプリを読み込めませんでした。ブラウザのプライベートモードを使っている場合は、通常モードで開いてください。</p>'; }
