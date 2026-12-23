// 赤鉛筆の線とアイコン
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const path = (d, w, i = 0) => `<path class="pl" pathLength="1" d="${d}" stroke-width="${w}" style="animation-delay:${i * .25}s"/><path class="pt" d="${d}" stroke-width="${w * .45}" stroke-dasharray="${w * 5} ${w * 1.4} ${w * 2} ${w * .8}" transform="translate(${w * .45} ${-w * .4})" style="animation-delay:${i * .25 + .4}s"/>`;
export const pen = (d, w = 4, i = 0) => `<g class="pen">${path(d, w, i)}</g>`;
/** 少しはみ出して閉じる手描きの丸 */
export function ring(cx, cy, rx, ry, seed = 1) {
  const N = 26, p = [];
  for (let i = 0; i <= N; i++) { const t = i / N, a = -2.3 + t * 7.04, k = 1 + .05 * Math.sin(a * 2 + seed) + (t - .5) * .09; p.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]); }
  let d = `M${p[0].map(Math.round)}`;
  for (let i = 1; i < N; i++) d += `Q${p[i].map(v => v.toFixed(1))} ${((p[i][0] + p[i + 1][0]) / 2).toFixed(1)} ${((p[i][1] + p[i + 1][1]) / 2).toFixed(1)}`;
  return d;
}
/** はなまる。中心(0,0)、半径r */
export function hanamaru(r = 80, w = 6.5) {
  let s = '', p = ''; const n = 9, T = Math.PI * 2;
  for (let i = 0; i < 70; i++) { const a = i / 70 * T * 2.35 - 1, q = r * .62 * (.12 + .88 * i / 70); s += `${i ? 'L' : 'M'}${(q * Math.cos(a)).toFixed(1)} ${(q * Math.sin(a)).toFixed(1)}`; }
  const at = (k, a) => `${(r * k * Math.cos(a)).toFixed(1)} ${(r * k * Math.sin(a)).toFixed(1)}`;
  for (let i = 0; i <= n; i++) { const a = i / n * T - 1.3, b = (i + 1) / n * T - 1.3; p += `${i ? '' : 'M' + at(.72, a)}C${at(1.18, a + .08)} ${at(1.18, b - .08)} ${at(.72, b)}`; }
  return `<svg class="hana" aria-hidden="true" viewBox="${-r * 1.1} ${-r * 1.1} ${r * 2.2} ${r * 2.2}">${pen(s, w)}${pen(p, w, 2)}</svg>`;
}
const DIGIT = ['M8 4Q-2 22 8 40Q24 46 26 22Q26 0 8 4', 'M4 12L16 2L15 44', 'M3 12Q10 -2 22 5Q32 16 4 43Q18 40 32 42', 'M4 6Q24 -4 25 9Q24 19 11 20Q31 20 28 33Q23 46 2 39', 'M17 2L3 28L31 27M23 14L22 45', 'M28 4L9 4L6 20Q28 14 28 30Q24 46 3 39', 'M23 2Q3 18 5 32Q10 46 24 38Q32 24 7 27', 'M3 5L29 4Q17 22 13 44', 'M22 6Q4 4 9 15Q30 24 26 36Q14 48 5 36Q6 26 24 14Q28 6 20 5', 'M26 12Q16 -2 7 9Q5 24 25 18L22 44'];
export function digits(n, w = 6) {
  const s = [...String(n)];
  return `<svg class="digit" role="img" aria-label="${n}位" viewBox="-6 -6 ${s.length * 34 + 10} 58">${s.map((c, i) => `<g transform="translate(${i * 34})">${pen(DIGIT[c], w, i)}</g>`).join('')}</svg>`;
}
const I = { search: '<circle cx="12" cy="12" r="7.5"/><path d="M18 18l7 7"/>', back: '<path d="M17 5l-9 9 9 9"/>', up: '<path d="M14 24V5M6 12l8-8 8 8"/>', grid: '<path d="M10 4v20M18 4v20M4 10h20M4 18h20"/>', dial: '<path d="M3 21a11 11 0 0 1 22 0M14 21l5-8M14 6v3M5.500 11l2 1.500"/>', mark: '<path d="M22 9c-4-6-17-4-17 5s14 10 18 2c2-5-2-11-9-11"/>', plus: '<path d="M14 5v18M5 14h18"/>' };
export const icon = (n, s = 26, w = 2.4) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
