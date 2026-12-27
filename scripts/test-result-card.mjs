import assert from 'node:assert/strict';
import C from '../assets/js/result-card.js';

// 結果カードの記号的な表示（2026-12-27）：予算3行・海の★1本・ハッシュタグ
const d = {
  country: 'タイ', flight_min: 40000, flight_max: 120000,
  yasu_hotel: 2000, yasu_transport: 500, yasu_food: 1500,
  yuru_hotel: 8000, yuru_transport: 1000, yuru_food: 3000,
  ragu_hotel: 40000, ragu_transport: 2000, ragu_food: 8000,
  beach_visibility: 4, beach_underwater: 5, beach_sand: 3, beach_waves: 'なし',
  best_months: [12, 1, 2]
};

// --- 予算：記事の予算カード（post.html）と同じ計算。やす旅＝最安の航空券、ゆる旅・らぐ旅＝ANA・JAL（flight_max） ---
assert.deepEqual(C.tierTotals(d, 3), { yasu: 40000 + 4000 * 3, yuru: 120000 + 12000 * 3, ragu: 120000 + 50000 * 3 });

// --- 海の★：評価済みの項目の平均を四捨五入（未確認の項目は平均に入れない。全部未確認なら null） ---
assert.deepEqual(C.seaRating(d), { stars: 4, average: 4, count: 3 });
assert.deepEqual(C.seaRating({ beach_visibility: 4, beach_underwater: null, beach_sand: 5 }), { stars: 5, average: 4.5, count: 2 });
assert.deepEqual(C.seaRating({ beach_visibility: 3, beach_underwater: 2, beach_sand: 2 }), { stars: 2, average: 2.3, count: 3 });
assert.equal(C.seaRating({ beach_visibility: null }), null);

// --- ハッシュタグ：国・選んだ気分・季節・波 ---
const moodLabel = '海で遊ぶ（シュノーケル）';
assert.deepEqual(
  C.hashtags({ ...d, inSeason: true }, { currentMonth: 1, moodLabel }),
  ['タイ', '海で遊ぶ', '1月がベストシーズン', '波なし']
);
// 季節外れならおすすめ月を書く。気分を選んでいなければ気分のタグは出さない
assert.deepEqual(
  C.hashtags({ ...d, inSeason: false }, { currentMonth: 7, moodLabel: '' }),
  ['タイ', 'ベストシーズンは12〜2月', '波なし']
);
// ハッシュタグには括弧や空白を入れない（「海で遊ぶ（シュノーケル）」→「海で遊ぶ」）
assert.ok(C.hashtags({ ...d, inSeason: true }, { currentMonth: 1, moodLabel }).every(t => !/[（）()\s]/.test(t)));

console.log('result-card: all tests passed');
