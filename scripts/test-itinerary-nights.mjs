// 旅程見出しの「（うち機内N泊）」の付け忘れを見つける（2027-01-02）
// 予算カードは機内・車中・空港の夜のホテル代を数えないため、見出しに書いていないと予算が1泊分高く出る。
// 夜に飛行機で発って翌朝に着く、または深夜0〜5時台に発つ便があり、その前の夜にホテルを取っていない旅程を機内泊として数える。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import BN from '../assets/js/budget-nights.js';

// --- 見出しの読み取り ---
assert.deepEqual(BN.parseHeading('おすすめ旅程（やす旅向け／LCC利用・4泊5日（うち機内1泊）の例）'), { nights: 4, away: 1, awayLabel: '機内' });
assert.deepEqual(BN.parseHeading('おすすめ旅程（やす旅向け／チュンポン経由・5泊6日（うち車中2泊）の例）'), { nights: 5, away: 2, awayLabel: '車中' });
assert.deepEqual(BN.parseHeading('おすすめ旅程（ゆる旅向け／直行便・3泊4日の例）'), { nights: 3, away: 0, awayLabel: '' });
// 「バンコク1泊」「機内1泊＋島3泊の」のような経由地・内訳の泊数は合計として拾わない
assert.deepEqual(BN.parseHeading('おすすめ旅程（やす旅向け／LCC利用・機内1泊＋島3泊の5泊6日（うち機内1泊）の例）'), { nights: 5, away: 1, awayLabel: '機内' });
assert.deepEqual(BN.parseHeading('おすすめ旅程（ゆる旅向け／ホーチミン1泊・5泊6日（うち機内1泊）の例）').away, 1);
assert.equal(BN.parseHeading('おすすめ旅程（ゆる旅向け）'), null);

// --- 合計：機内泊の夜はホテル代だけ数えない ---
const danangRagu = { hotel: 28000, transport: 2800, food: 5500 };
assert.equal(BN.total(140000, danangRagu, 2, 1), 140000 + 28000 * 1 + (2800 + 5500) * 2);
assert.equal(BN.total(140000, danangRagu, 2, 0), 140000 + (28000 + 2800 + 5500) * 2);
assert.equal(BN.total(0, { hotel: 100, transport: 0, food: 0 }, 1, 3), 0);

// --- 全記事・下書きの旅程で、機内泊の数と見出しの表記が合っているか ---
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const files = ['_posts', '_drafts'].flatMap(dir =>
  fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.md')).map(f => path.join(dir, f)));
const isFlightDep = l => /発（/.test(l.text) && !/^(ホテル|車|Grab)/.test(l.text);
const hotelNight = heading => /泊/.test(heading) && !/(機内|車中|空港)泊/.test(heading);

function countOvernights(block) {
  const parts = block.split(/^(\*\*\d+日目.*\*\*)\s*$/m);
  const days = [];
  for (let i = 1; i < parts.length; i += 2) {
    const lines = [...parts[i + 1].matchAll(/^- (\d{2}):\d{2}\S*\s+(\S.*)$/gm)].map(m => ({ hh: +m[1], text: m[2] }));
    days.push({ heading: parts[i], lines });
  }
  let n = 0;
  let carried = false; // 前の日の夜の便で機内泊を数え済み（乗継で深夜にもう1便乗っても同じ夜）
  days.forEach((d, i) => {
    const already = carried;
    carried = false;
    if (!d.lines.length) { return; }
    const prev = days[i - 1];
    // 深夜0〜5時台に発つ便（前の夜にホテルを取っていなければ機内泊）
    const early = d.lines.find(l => l.hh < 6 && isFlightDep(l));
    if (early && !already && !(prev && hotelNight(prev.heading))) { n += 1; return; }
    // 夜に発って翌朝着く便
    const next = days[i + 1];
    const last = d.lines[d.lines.length - 1];
    if (next && next.lines.length && last.hh >= 18 && isFlightDep(last) && /着/.test(next.lines[0].text) && next.lines[0].hh < 12) { n += 1; carried = true; }
  });
  return n;
}

const problems = [];
for (const f of files) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  for (const block of s.split(/^(?=## )/m)) {
    const heading = block.split('\n', 1)[0];
    if (!heading.startsWith('## おすすめ旅程')) { continue; }
    const parsed = BN.parseHeading(heading);
    if (!parsed) { continue; }
    const found = countOvernights(block);
    if (found > parsed.away) { problems.push(`${f}: ${heading.slice(3)} → 機内泊${found}（見出しは${parsed.away}）`); }
  }
}
assert.deepEqual(problems, [], '見出しに「（うち機内N泊）」が足りない旅程:\n' + problems.join('\n'));

console.log('test-itinerary-nights: ok');
