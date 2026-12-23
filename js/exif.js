// JPEGのEXIFから撮影設定だけを読む。位置情報は読まない。
const TAGS = { 0x0110: 'model', 0x829a: 'ss', 0x829d: 'f', 0x8827: 'iso', 0x920a: 'fl', 0xa405: 'fl35' };

export function readExif(buf) {
  try { return parse(new DataView(buf)); } catch { return {}; } // 壊れたEXIFは「記録なし」と同じ扱い
}

function parse(v) {
  if (v.getUint16(0) !== 0xffd8) return {};
  for (let p = 2; p + 4 < v.byteLength;) {
    const mark = v.getUint16(p), len = v.getUint16(p + 2);
    if (mark === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return tiff(v, p + 10);
    if ((mark & 0xff00) !== 0xff00 || mark === 0xffda) break;
    p += 2 + len;
  }
  return {};
}

function tiff(v, base) {
  const le = v.getUint16(base) === 0x4949, out = {};
  const u16 = o => v.getUint16(o, le), u32 = o => v.getUint32(o, le);
  const ifd = off => {
    for (let i = 0, n = u16(base + off); i < n; i++) {
      const e = base + off + 2 + i * 12, tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      if (tag === 0x8769) { ifd(u32(e + 8)); continue; }
      const key = TAGS[tag];
      if (!key) continue;
      if (type === 3) out[key] = u16(e + 8);
      else if (type === 4) out[key] = u32(e + 8);
      else if (type === 5) { const o = base + u32(e + 8), d = u32(o + 4); if (d) out[key] = u32(o) / d; }
      else if (type === 2) {
        const o = count > 4 ? base + u32(e + 8) : e + 8;
        let s = ''; for (let k = 0; k < count - 1; k++) s += String.fromCharCode(v.getUint8(o + k));
        out[key] = s.replace(/\0/g, '').trim();
      }
    }
  };
  ifd(u32(base + 4));
  return out;
}

export const fmtSS = s => s >= 0.3 ? `${+s.toFixed(1)}秒` : `1/${Math.round(1 / s)}`;
export function exifRows(e) {
  return [['F値', e.f && `F${+e.f.toFixed(1)}`], ['シャッター', e.ss && fmtSS(e.ss)], ['ISO', e.iso && `${e.iso}`],
    ['焦点距離', e.fl && `${Math.round(e.fl * 10) / 10}mm`]].map(([k, v]) => [k, v || '記録なし']);
}
