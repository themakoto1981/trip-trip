import assert from 'node:assert/strict';
import computeRecommendationReasons from '../assets/js/recommendation-reasons.js';

// 理由文は宣伝調（「〜を求めるならここ」等）にせず、データにある事実だけを書く（2026-12-27）
const tagLabelMap = { beach: '透明な海', resort: 'リゾート', island: '島' };
const companionLabelMap = { couple: 'カップル・夫婦' };
const baseCtx = { tag1: '', tag2: '', currentMonth: 6, companion: '', budget: '', tagLabelMap, companionLabelMap };
const texts = (d, ctx) => computeRecommendationReasons(d, { ...baseCtx, ...ctx }).map(r => r.text);

// 1. 選んだタグのスコア（4以上のみ、点数を出す）
assert.deepEqual(
  texts({ tags: { beach: 5, resort: 4 }, totalMin: 100000 }, { tag1: 'beach', tag2: 'resort' }),
  ['透明な海の評価が5段階中5', 'リゾートの評価が5段階中4']
);
assert.deepEqual(texts({ tags: { beach: 3 }, totalMin: 100000 }, { tag1: 'beach' }), []);
// d.tags が無くても例外にならない
assert.deepEqual(texts({ totalMin: 100000 }, { tag1: 'beach' }), []);
// 「島」タグは全候補に当てはまるので出さない
assert.deepEqual(texts({ tags: { island: 5 }, totalMin: 100000 }, { tag1: 'island' }), []);

// 2. ベストシーズン（検索した月を明記）
assert.deepEqual(texts({ best_months: [6, 7], totalMin: 100000 }, {}), ['6月はベストシーズン']);
assert.deepEqual(texts({ best_months: [1], totalMin: 100000 }, {}), []);

// 3-4. ビーチ評価（点数を出す。null は判定しない）
assert.deepEqual(
  texts({ beach_visibility: 4, beach_sand: 5, totalMin: 100000 }, {}),
  ['海の透明度は5段階中4', '砂浜の美しさは5段階中5']
);
assert.deepEqual(texts({ beach_visibility: 3, beach_sand: null, totalMin: 100000 }, {}), []);

// 5. 同行者
assert.deepEqual(texts({ suited_for: ['couple'], totalMin: 100000 }, { companion: 'couple' }), ['カップル・夫婦向き']);

// 6. 予算（予算の8割以下なら最安の目安を出す。「上限なし」・未指定では出さない）
assert.deepEqual(texts({ totalMin: 76000 }, { budget: '120000' }), ['最安プランなら約7.6万円から']);
assert.deepEqual(texts({ totalMin: 110000 }, { budget: '120000' }), []);
assert.deepEqual(texts({ totalMin: 76000 }, { budget: '999999999' }), []);

// 理由が1つ以下なら、移動時間を補って1行だけの理由にならないようにする
assert.deepEqual(
  texts({ best_months: [6], flight_hours: '約9〜12時間（マニラ経由）', totalMin: 100000 }, {}),
  ['6月はベストシーズン', '日本から片道約9〜12時間（マニラ経由）']
);
assert.deepEqual(
  texts({ flight_hours: '約7〜8時間（直行便）、乗継便の場合は12〜14時間', totalMin: 100000 }, {}),
  ['日本から片道約7〜8時間（直行便）']
);
// かっこの中の「、」で切れたら、かっこを閉じる
assert.deepEqual(
  texts({ flight_hours: '約10〜12時間（バンコク経由、乗継2回）', totalMin: 100000 }, {}),
  ['日本から片道約10〜12時間（バンコク経由）']
);
// 理由が2つ以上あれば補わない
assert.deepEqual(
  texts({ best_months: [6], beach_sand: 4, flight_hours: '約5時間', totalMin: 100000 }, {}),
  ['6月はベストシーズン', '砂浜の美しさは5段階中4']
);

// 最大3つ
assert.equal(
  texts(
    { tags: { beach: 5, resort: 5 }, best_months: [6], beach_visibility: 5, beach_sand: 5, suited_for: ['couple'], totalMin: 50000 },
    { tag1: 'beach', tag2: 'resort', companion: 'couple', budget: '100000' }
  ).length,
  3
);

// 宣伝調の言い回しが残っていない
const all = texts(
  { tags: { beach: 5, resort: 5 }, best_months: [6], beach_visibility: 5, beach_sand: 5, suited_for: ['couple'], totalMin: 50000 },
  { tag1: 'beach', tag2: 'resort' }
).join('');
assert.ok(!/ならここ|楽しめる|魅力|ちょうどいい|かなり高め/.test(all));

console.log('All recommendation-reasons tests passed.');
