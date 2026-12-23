// 端末内の画像分析と「ふりかえり」。点数は出さず、近い点を良い点に、一番離れた点を次の一歩にする。

/** RGBA配列 → 明るさ(0-255)・暖かさ(-1〜1)・メリハリ(明るさの散らばり)・あざやかさ(0〜1)・輝度ヒストグラム */
export function stats(d) {
  const hist = new Array(64).fill(0); let l = 0, l2 = 0, w = 0, c = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    l += y; l2 += y * y; w += r - b; c += Math.max(r, g, b) - Math.min(r, g, b); hist[Math.min(63, y >> 2)]++;
  }
  const mean = l / n;
  return { mean, warm: w / n / 255, contrast: Math.sqrt(Math.max(0, l2 / n - mean * mean)), sat: c / n / 255, hist: hist.map(x => x / n) };
}

/** 主役のまわりと、その外側の色の差。大きいほど主役が背景から浮き上がって見える */
export function standout(d, w, h, [tx, ty]) {
  const s = Math.min(w, h), cx = tx * w, cy = ty * h, a = [0, 0, 0, 0], b = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.hypot(x - cx, y - cy) / s, t = r < .09 ? a : r > .2 && r < .38 ? b : null; if (!t) continue;
    const i = (y * w + x) * 4; t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; t[3]++;
  }
  return a[3] && b[3] ? Math.hypot(...[0, 1, 2].map(i => a[i] / a[3] - b[i] / b[3])) : 0;
}

/** 主役がtargetの位置に来る、一番大きい切り抜き。小さくなりすぎるならnull */
export function cropFor([x, y], [tx, ty]) {
  const s = Math.min(1, x / tx, (1 - x) / (1 - tx), y / ty, (1 - y) / (1 - ty));
  return s < .45 ? null : { x: x - tx * s, y: y - ty * s, s };
}

export function histNote(s) {
  const low = s.hist.slice(0, 21).reduce((a, b) => a + b), high = s.hist.slice(43).reduce((a, b) => a + b);
  if (low > 0.5) return '左に山＝暗い部分が多い写真';
  if (high > 0.5) return '右に山＝明るい部分が多い写真';
  return low > 0.3 && high > 0.3 ? '両端に山＝明暗の差が大きい写真' : '中ほどに山＝おだやかな明るさ';
}
export const warmNote = s => s.warm > 0.08 ? '暖かい色より' : s.warm < -0.08 ? '冷たい色より' : '自然な色み';

const near = { pos: 0.13, mean: 28, warm: 0.11, contrast: 16, sat: 0.11, sep: 45 };

/** photo: 作例, a: 作例のstats, b: 提出写真のstats, tap: [x,y]かnull, ex: 提出写真のEXIF, device: 'phone'|'camera' */
export function review({ photo, a, b, tap, ex, device }) {
  const items = [];
  if (tap) {
    const dx = tap[0] - photo.subject[0], dy = tap[1] - photo.subject[1];
    const pan = Math.abs(dx) >= Math.abs(dy)
      ? (dx > 0 ? 'カメラを少し右へ向けて、主役をもう少し左' : 'カメラを少し左へ向けて、主役をもう少し右')
      : (dy > 0 ? 'カメラを少し下へ向けて、主役をもう少し上' : 'カメラを少し上へ向けて、主役をもう少し下');
    items.push({ key: 'composition', off: Math.hypot(dx, dy) / near.pos,
      good: '主役の位置が、作例とほぼ同じところに決まっています。',
      own: '主役を作例とは違う位置に置いた、自分らしい構図です。',
      next: `次は、${pan}に置いてみよう。` });
  }
  const dm = b.mean - a.mean;
  items.push({ key: 'light', off: Math.abs(dm) / near.mean,
    good: a.mean < 90 ? '暗い部分をしっかり残せていて、作例の雰囲気に近い明るさです。' : a.mean > 150 ? '作例と同じ、明るく軽やかな仕上がりです。' : '作例に近い、ちょうどよい明るさです。',
    own: dm > 0 ? '作例より明るく、さわやかな印象です。' : '作例より暗めで、落ち着いた印象です。',
    next: dm > 0 ? '次は、明るさ（露出補正）を少し下げてみよう。' : '次は、明るさ（露出補正）を少し上げてみよう。' });
  const dw = b.warm - a.warm;
  items.push({ key: 'color', off: Math.abs(dw) / near.warm,
    good: a.warm > 0.08 ? '作例と同じ、暖かい色が出ています。' : a.warm < -0.08 ? '作例と同じ、涼しげな色が出ています。' : '作例に近い、自然な色で撮れています。',
    own: dw > 0 ? '作例より暖かい色で、やさしい印象です。' : '作例より涼しい色で、すっきりした印象です。',
    next: dw > 0 ? '次は、色温度を少し青いほうへ動かしてみよう。' : '次は、色温度を少し暖かいほうへ動かしてみよう。' });
  const dc = b.contrast - a.contrast;
  items.push({ key: 'contrast', off: Math.abs(dc) / near.contrast * .8,
    good: a.contrast > 55 ? '明るい所と暗い所の差が、作例のようにしっかり出ています。' : '作例のような、おだやかな光で撮れています。',
    own: dc > 0 ? '作例より明暗がはっきりして、力強い印象です。' : '作例より明暗がおだやかで、やわらかい印象です。',
    next: dc > 0 ? '次は、日陰や曇りの日の、やわらかい光で撮ってみよう。' : '次は、横から光が当たる場所を探して、影を写してみよう。' });
  const ds = b.sat - a.sat;
  items.push({ key: 'sat', off: Math.abs(ds) / near.sat * .8,
    good: '色のあざやかさが、作例とよくそろっています。',
    own: ds > 0 ? '作例より色があざやかで、にぎやかな印象です。' : '作例より色が控えめで、落ち着いた印象です。',
    next: ds > 0 ? '次は、写す色の数を2つか3つにしぼってみよう。' : '次は、はっきりした色のものを、ひとつ入れてみよう。' });
  if (tap && a.sep !== undefined) items.push({ key: 'sep', off: Math.max(0, a.sep - b.sep) / near.sep,
    good: b.sep > 75 ? '主役と背景の色がしっかり違って、主役が目に飛び込んできます。' : '主役と背景のなじみ方が、作例に近い写真です。',
    own: '主役と背景がなじんだ、自然なまとまりがあります。',
    next: '次は、主役と明るさや色が違う背景を選んで、主役を浮き上がらせてみよう。' });
  const s = setting(photo, ex, device); if (s) items.push(s);

  const order = i => i.off * (i.key === photo.theme ? 1.3 : 1); // クエストのテーマを優先
  const sorted = [...items].sort((x, y) => order(x) - order(y));
  const worst = sorted.at(-1), hasNext = order(worst) > 1;
  const rest = hasNext ? sorted.slice(0, -1) : sorted;
  const good = rest.filter(i => i.off <= 1).map(i => i.good);
  for (const i of rest.filter(i => i.off > 1)) if (good.length < 2 && i.own) good.push(i.own);
  if (good.length < 2) good.push(`「${photo.skill}」をテーマに、1枚撮りきりました。`);
  const text = i => i.off <= 1 ? i.good : i.own || i.next;
  return { key: hasNext ? worst.key : null, lines: Object.fromEntries(items.map(i => [i.key, text(i)])), good: good.slice(0, 3), next: hasNext ? worst.next : '次は、同じ場所で一歩動いて、別の角度からも撮ってみよう。' };
}

function setting(photo, ex, device) {
  const s = photo.exif, stop = r => Math.log2(r);
  if (photo.focus === 'bokeh' && device === 'camera' && ex.f)
    return { key: 'setting', off: Math.max(0, 2 * stop(ex.f / s.f)) / 1.5, good: `F${+ex.f.toFixed(1)}で、背景をぼかせる設定にできています。`, own: '', next: '次は、F値をもっと小さくして、背景をぼかしてみよう。' };
  if (photo.focus === 'deep' && device === 'camera' && ex.f)
    return { key: 'setting', off: Math.max(0, 2 * stop(s.f / ex.f)) / 1.5, good: `F${+ex.f.toFixed(1)}で、奥までピントが合いやすい設定です。`, own: '', next: '次は、F値を8くらいまで上げて、奥までくっきり写してみよう。' };
  if (photo.focus === 'freeze' && ex.ss)
    return { key: 'setting', off: Math.max(0, stop(ex.ss / s.ss)) / 1.5, good: '速いシャッターで、動きを止める設定にできています。', own: '', next: device === 'camera' ? `次は、シャッターをもっと速くして動きを止めてみよう。` : '次は、もっと明るい場所で連写してみよう。' };
  if (photo.focus === 'flow' && ex.ss)
    return { key: 'setting', off: Math.max(0, stop(s.ss / ex.ss)) / 2, good: 'ゆっくりしたシャッターで、流れを写す設定にできています。', own: '', next: device === 'camera' ? '次は、カメラを固定して、シャッターをもっと遅くしてみよう。' : '次は、スマホを固定して、長時間露光を試してみよう。' };
  return null;
}
