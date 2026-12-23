// 「回してみる」: 露出と色温度を実際に計算し、写真とヒストグラムを同時に動かす
import { stats } from './analysis.js';
const dec = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const enc = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
/** 光の量を2^ev倍し、赤と青の比率を変えた変換表 */
export function luts(ev, wb) {
  return [1 + wb * .22, 1 + wb * .02, 1 - wb * .22].map(g => { const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = Math.round(enc(Math.min(1, dec(i / 255) * 2 ** ev * g)) * 255); return t; });
}
export function develop(src, out, ev, wb) {
  const [r, g, b] = luts(ev, wb);
  for (let i = 0; i < src.length; i += 4) { out[i] = r[src[i]]; out[i + 1] = g[src[i + 1]]; out[i + 2] = b[src[i + 2]]; out[i + 3] = 255; }
  return out;
}
/** 写真の平均(明るさ mean / 暖かさ warm)を作例に近づける量を、±limitの中で探す */
export function match(src, key, target, limit = 1.5) {
  const out = new Uint8ClampedArray(src.length); let lo = -limit, hi = limit;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, s = stats(develop(src, out, key === 'mean' ? m : 0, key === 'warm' ? m : 0)); if (s[key] < target) lo = m; else hi = m; }
  return Math.round((lo + hi)) / 2; // 0.5刻み
}
export function caption(mode, v, base, now, who = '作例') {
  if (Math.abs(v) < .12) return mode === 'ev' ? `${who}の明るさ。` : `${who}の色。`;
  if (mode === 'wb') return v > 1 ? '夕方のような、あたたかい色に。' : v > 0 ? '少しやさしい印象に。' : v < -1 ? '夜明けのような、冷たい色に。' : '少しすっきりした印象に。';
  const end = (s, a, b) => s.hist.slice(a, b).reduce((x, y) => x + y, 0);
  if (v > 0) return end(now, 61, 64) - end(base, 61, 64) > .12 ? '明るい部分が白く飛んで、色が消える。' : '暗い部分まで見えてくる。';
  return end(now, 0, 5) - end(base, 0, 5) > .12 ? '暗い部分がつぶれて、形だけが残る。' : '色が深く、落ち着いた印象に。';
}

const STEP = 17, C = 320;
function face(mode) {
  let t = '';
  for (let k = -34; k <= 34; k++) t += `<line x1="${C}" y1="14" x2="${C}" y2="${k % 8 ? 24 : 36}" stroke="${k % 8 ? '#8f8a90' : '#fff'}" stroke-width="${k % 8 ? 1.5 : 3}" transform="rotate(${k * STEP / 8} ${C} ${C})"/>`;
  const L = mode === 'ev' ? ['−2', '−1', '0', '+1', '+2'] : ['青', '', '0', '', '橙'];
  L.forEach((l, i) => { t += `<text x="${C}" y="82" text-anchor="middle" transform="rotate(${(i - 2) * STEP} ${C} ${C})" fill="${i === 2 ? '#ff4a50' : '#fff'}">${l}</text>`; });
  return `<circle cx="${C}" cy="${C}" r="318" fill="#0d0c0d"/><circle cx="${C}" cy="${C}" r="312" fill="none" stroke="#3a363b" stroke-width="2"/>${t}<circle cx="${C}" cy="${C}" r="212" fill="#1b191c"/>`;
}

/** stage内のcanvasとrootのダイヤルを結ぶ。imgは作例 */
export function mountDial(root, canvas, img, onHist, who = '作例') {
  const k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k);
  const cx = canvas.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const src = cx.getImageData(0, 0, canvas.width, canvas.height), out = cx.createImageData(canvas.width, canvas.height), base = stats(src.data);
  const v = { ev: 0, wb: 0 }; let mode = 'ev', raf = 0;
  root.innerHTML = `<div class="modes"><button data-m="ev" aria-pressed="true">明るさ</button><button data-m="wb" aria-pressed="false">色</button><button data-reset>元に戻す</button></div>
  <i class="tip"></i><div class="wheel" role="slider" tabindex="0" aria-valuemin="-2" aria-valuemax="2"><svg viewBox="0 0 640 640" aria-hidden="true"></svg></div><p class="say" aria-live="polite"></p>`;
  const wheel = root.querySelector('.wheel'), svg = root.querySelector('svg');
  const paint = () => {
    raf = 0; develop(src.data, out.data, v.ev, v.wb); cx.putImageData(out, 0, 0);
    const s = stats(out.data); onHist(s);
    svg.style.transform = `rotate(${-v[mode] * STEP}deg)`; root.querySelector('.say').textContent = caption(mode, v[mode], base, s, who);
    wheel.setAttribute('aria-valuenow', v[mode].toFixed(1)); wheel.setAttribute('aria-label', mode === 'ev' ? '明るさ' : '色');
  };
  const set = x => { const o = v[mode]; v[mode] = Math.max(-2, Math.min(2, x)); if (Math.round(o * 2) !== Math.round(v[mode] * 2)) navigator.vibrate?.(4); raf ||= requestAnimationFrame(paint); };
  const pick = m => { mode = m; svg.innerHTML = face(m); root.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); paint(); };
  root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => pick(b.dataset.m));
  root.querySelector('[data-reset]').onclick = () => { v.ev = v.wb = 0; paint(); };
  let x0 = null, s0;
  wheel.onpointerdown = e => { x0 = e.clientX; s0 = v[mode]; try { wheel.setPointerCapture(e.pointerId); } catch { /* 合成イベントでは捕捉できない */ } };
  wheel.onpointermove = e => { if (x0 !== null) set(s0 - (e.clientX - x0) / 90); };
  wheel.onpointerup = wheel.onpointercancel = () => { x0 = null; if (Math.abs(v[mode]) < .12) set(0); };
  wheel.onkeydown = e => { const d = { ArrowRight: .25, ArrowUp: .25, ArrowLeft: -.25, ArrowDown: -.25 }[e.key]; if (d) { e.preventDefault(); set(v[mode] + d); } };
  pick('ev');
}
