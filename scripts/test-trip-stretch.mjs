// 記事の旅程の伸び縮み（assets/js/trip-stretch.js、2027-01-02）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import TS from '../assets/js/trip-stretch.js';

const it = t => ({ html: t, text: t });
const day = (label, ...items) => ({ label, items: items.map(it) });
// プーケットのやす旅（4泊5日、うち機内1泊）を簡単にしたもの
const phuket = [
  day('1日目', '08:55　成田発（タイ・ベトジェット・エア、直行）', '19:00　プーケット空港着'),
  day('2日目', '07:30　ホテルの送迎でピピ諸島の日帰りスピードボートツアーに出発'),
  day('3日目', '07:30　ジェームズボンド島の日帰りツアーに出発'),
  day('4日目（機内泊）', '09:00　カタビーチでのんびり', '17:30　プーケット発（タイ・ベトジェット・エア）', '23:45　バンコク発（ZIPAIR、直行）'),
  day('5日目（帰国日）', '07:30　成田着')
];
const spots = [
  { name: 'カタビーチ', category: 'beach' },
  { name: 'プロムテップ岬', category: 'spot', desc: '夕日の名所' },
  { name: 'The Nai Harn', type: 'hotel', category: 'spot' }
];

assert.equal(TS.isStayDay(phuket[1]), true);
assert.equal(TS.isStayDay(phuket[0]), false);
assert.equal(TS.isStayDay(phuket[3]), false);
// 「ツアーに出発（…）」は移動日ではない（プーケットの2日目が移動日扱いになり、泊数も夜発も効かなかった）
assert.equal(TS.isStayDay(day('2日目', '07:30　ホテルの送迎でピピ諸島のツアーに出発（シュノーケリング、昼食付き）')), true);
assert.equal(TS.isStayDay(day('3日目（終日フリー）', '08:00　港へ移動してボートツアー')), true);
// 島で過ごす日が2日なので縮められない。伸ばすのは3泊まで
assert.deepEqual(TS.range(phuket, 4), { min: 4, max: 7 });
assert.equal(TS.range([phuket[0], phuket[4]], 1), null);

// 伸ばす：最後の「島で過ごす日」のあとに、まだ出ていないスポットの日→休む日→…の順で足す
const six = TS.stretch(phuket, 4, 6, spots);
assert.deepEqual(six.map(d => d.label), ['1日目', '2日目', '3日目', '4日目（終日フリー）', '5日目（ホテルでゆっくり）', '6日目（機内泊）', '7日目（帰国日）']);
assert.match(six[3].items[0].text, /プロムテップ岬へ。夕日の名所/);
assert.equal(six[3].added, true);
assert.equal(six[5].added, false);
// 宿とすでに旅程に出ているスポットは使わない。スポットが尽きたら休む日
const seven = TS.stretch(phuket, 4, 7, spots);
assert.deepEqual(seven.slice(3, 6).map(d => d.label.replace(/^\d+/, '')), ['日目（終日フリー）', '日目（ホテルでゆっくり）', '日目（ホテルでゆっくり）']);
// 範囲の外は範囲内に丸める
assert.equal(TS.stretch(phuket, 4, 20, spots).length, 4 + 3 + 1);
assert.equal(TS.stretch(phuket, 4, 2, spots).length, 5);

// 縮める：「終日フリー」の日から、後ろの方から減らす
const long = [
  day('1日目', '09:00　成田発（ANA、直行）'),
  day('2日目（終日フリー）', '09:00　ビーチ'),
  day('3日目', '09:00　島めぐりツアー'),
  day('4日目（終日フリー）', '09:00　スパ'),
  day('5日目（帰国日）', '10:00　チェックアウト', '14:00　空港発（ANA）')
];
assert.deepEqual(TS.range(long, 4), { min: 3, max: 7 });
assert.deepEqual(TS.stretch(long, 4, 3, []).map(d => d.label), ['1日目', '2日目（終日フリー）', '3日目', '4日目（帰国日）']);

// 全記事の旅程のうち、伸び縮みできるものの数（下回ったら見分け方が壊れている）
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
let total = 0, ok = 0;
for (const f of fs.readdirSync(path.join(root, '_posts')).filter(f => f.endsWith('.md'))) {
  const s = fs.readFileSync(path.join(root, '_posts', f), 'utf8');
  for (const block of s.split(/^(?=## )/m)) {
    const heading = block.split('\n', 1)[0];
    const m = heading.match(/^## おすすめ旅程.*?(\d+)泊\d+日/);
    if (!m) { continue; }
    total += 1;
    const parts = block.split(/^\*\*(\d+日目.*)\*\*\s*$/m);
    const days = [];
    for (let i = 1; i < parts.length; i += 2) {
      days.push({ label: parts[i], items: [...parts[i + 1].matchAll(/^- (.+)$/gm)].map(x => it(x[1])) });
    }
    if (TS.range(days, +m[1])) { ok += 1; }
  }
}
assert.ok(ok / total >= 0.9, `伸び縮みできる旅程が少なすぎる：${ok}/${total}`);
console.log(`test-trip-stretch: ok（伸び縮みできる旅程 ${ok}/${total}）`);
