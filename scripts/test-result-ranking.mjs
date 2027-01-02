import assert from 'node:assert/strict';
import R from '../assets/js/result-ranking.js';

const isl = (name, tags, extra = {}) => ({ name, tags, totalMin: 100000, inSeason: true, tooShort: false, recommended_nights: '3泊', ...extra });

// --- 選んだ気分のタグが極端に低い（2以下）候補は外す（2026-12-27） ---
// 例：1月・3泊の「パーティの島」でチャン島（パーティ2・島5＝合計7）が1位に来ていた
const chang = isl('チャン島', { party: 2, island: 5 });
const phuket = isl('プーケット島', { party: 4, island: 3 });
const cebu = isl('セブ島', { party: 3, island: 3 });
assert.deepEqual(
  R.filterWeakMatches([chang, phuket, cebu], 'party', 'island').list.map(d => d.name),
  ['プーケット島', 'セブ島']
);
assert.equal(R.filterWeakMatches([chang, phuket, cebu], 'party', 'island').allWeak, false);
// 3は残す（「ふつう」なので外さない）
assert.equal(R.filterWeakMatches([cebu], 'party', 'island').list.length, 1);
// 全部が弱い時は外さずに元の一覧を返し、参考表示の注意を出せるようにする
const weakOnly = R.filterWeakMatches([chang], 'party', 'island');
assert.deepEqual(weakOnly.list.map(d => d.name), ['チャン島']);
assert.equal(weakOnly.allWeak, true);
// 気分を選んでいない時・候補が無い時は何もしない
assert.deepEqual(R.filterWeakMatches([chang], '', '').list.map(d => d.name), ['チャン島']);
assert.equal(R.filterWeakMatches([chang], '', '').allWeak, false);
assert.equal(R.filterWeakMatches([], 'party', 'island').allWeak, false);
// tags が無い候補は弱い扱い
assert.equal(R.filterWeakMatches([{ name: 'X' }, phuket], 'party', 'island').list.length, 1);

// --- 泊数が足りずに外れた、より気分に合う島の案内 ---
const boracay = isl('ボラカイ島', { party: 5, island: 5 }, { tooShort: true, recommended_nights: '4〜5泊' });
const phangan = isl('パンガン島', { party: 5, island: 4 }, { tooShort: true, recommended_nights: '4泊' });
const tao = isl('タオ島', { party: 3, island: 5 }, { tooShort: true, recommended_nights: '5泊' });
const offSeason = isl('ピピ島', { party: 4, island: 5 }, { tooShort: true, inSeason: false, recommended_nights: '3〜4泊' });
const weakLong = isl('W', { party: 1, island: 5 }, { tooShort: true, recommended_nights: '4泊' });
const pool = [chang, phuket, cebu, boracay, phangan, tao, offSeason, weakLong];
// 表示中の1位（プーケット 4+3=7）より点数が高く、季節は合っていて泊数だけ足りない島を、点数の高い順に2つまで
assert.deepEqual(R.longerStayHint(pool, [phuket, cebu], 'party', 'island'), { nights: 4, names: ['ボラカイ島', 'パンガン島'] });
// 最低泊数は、挙げた島のうちいちばん長いもの（その泊数なら挙げた島すべてに行ける）
assert.deepEqual(R.longerStayHint([phuket, tao, boracay], [phuket], 'party', 'island'), { nights: 5, names: ['ボラカイ島', 'タオ島'] });
// 1位と同点以下・季節外れ・気分のタグが弱い島は挙げない
assert.equal(R.longerStayHint([phuket, cebu, offSeason, weakLong], [phuket, cebu], 'party', 'island'), null);
assert.equal(R.longerStayHint([isl('Y', { party: 4, island: 3 }, { tooShort: true, recommended_nights: '4泊' }), phuket], [phuket], 'party', 'island'), null);
// 表示中の島が無い（予算などで0件）時も、泊数を延ばせば合う島があれば挙げる
assert.deepEqual(R.longerStayHint([boracay], [], 'party', 'island'), { nights: 4, names: ['ボラカイ島'] });
// 気分を選んでいない時は出さない
assert.equal(R.longerStayHint(pool, [phuket], '', ''), null);

// --- 日帰り（2026-12-28）：「パタヤから日帰り」でチャン島（3泊4日）が第1候補に出ていた。拠点の近く（直線45km以内）の島だけを出す ---
const pattaya = { name: 'パタヤ', slug: 'pattaya-guide', url: '/p/', lat: 12.8745, lng: 100.8735 };
const larn = { name: 'ラン島', slug: 'koh-larn-guide', url: '/l/', lat: 12.9180, lng: 100.7790 };
const changI = { name: 'チャン島', slug: 'koh-chang-guide', url: '/c/', lat: 12.0500, lng: 102.3300 };
const phuketD = { name: 'プーケット島', slug: 'phuket-guide', url: '/ph/', lat: 7.8804, lng: 98.3923 };
const sats = [{ name: 'ジェームズボンド島', url: '/jb/', lat: 8.275378, lng: 98.500561, base: 'phuket-guide' }, { name: 'コーラル島', url: '/co/', lat: 7.7414, lng: 98.3655, base: 'phuket-guide' }];
const all = [pattaya, larn, changI, phuketD];
// 距離はおおよそ正しい
assert.ok(Math.abs(R.distanceKm(pattaya, larn) - 11) < 2);
assert.ok(R.distanceKm(pattaya, changI) > 150);
// 拠点の名前から、近い順に。拠点そのものと遠い島は出さない
let dt = R.dayTripPicks(all, sats, 'パタヤ');
assert.equal(dt.base.name, 'パタヤ');
assert.deepEqual(dt.picks.map(x => x.name), ['ラン島']);
assert.equal(dt.picks[0].km, 11);
// 日帰りサテライト記事も候補に入る（ジェームズボンド島は直線46kmだが、プーケット発の日帰り記事なので出す）
dt = R.dayTripPicks(all, sats, 'プーケット');
assert.equal(dt.base.name, 'プーケット島');
assert.deepEqual(dt.picks.map(x => x.name), ['コーラル島', 'ジェームズボンド島']);
assert.equal(dt.picks[0].satellite, true);
// 拠点がわからない・近くに島が無い
assert.equal(R.dayTripPicks(all, sats, '').base, null);
assert.equal(R.dayTripPicks(all, sats, 'ハノイ').base, null);
assert.deepEqual(R.dayTripPicks(all, sats, 'チャン島').picks, []);
// 拠点の名前に合う島を先頭に（「パタヤで3泊」でチャン島が先に来ないように）
assert.deepEqual(R.placeFirst([changI, larn, pattaya], 'パタヤ').map(d => d.name), ['パタヤ', 'チャン島', 'ラン島']);
assert.deepEqual(R.placeFirst([changI, larn], '').map(d => d.name), ['チャン島', 'ラン島']);
assert.deepEqual(R.placeFirst([changI, larn], 'セブ').map(d => d.name), ['チャン島', 'ラン島']);
// 中黒の有無は区別しない（「ヤオヤイ」で「ヤオ・ヤイ島」）
assert.deepEqual(R.placeFirst([{ name: 'ヤオ・ノイ島' }, { name: 'ヤオ・ヤイ島' }], 'ヤオヤイ').map(d => d.name), ['ヤオ・ヤイ島', 'ヤオ・ノイ島']);
// 季節などで外れていても、名前で探した島は戻して先頭に
assert.deepEqual(R.placeFirst([changI, larn], 'パタヤ', all).map(d => d.name), ['パタヤ', 'チャン島', 'ラン島']);

// --- 自由入力に食事の言葉がある時は、食事を楽しめる島（food_market/food_seafood/food_variety のどれかが1）を前に。並びはそれぞれの中で保つ（2026-12-29） ---
const fA = isl('A', { food_market: 0, food_seafood: 0, food_variety: 0 }), fB = isl('B', { food_market: 1 }), fC = isl('C', { food_seafood: 0 }), fD = isl('D', { food_variety: 1 });
assert.deepEqual(R.foodFirst([fA, isl('S', { food_seafood: 1 })]).map(d => d.name), ['S', 'A']);
assert.deepEqual(R.foodFirst([fA, fB, fC, fD]).map(d => d.name), ['B', 'D', 'A', 'C']);
assert.deepEqual(R.foodFirst([fA, fC]).map(d => d.name), ['A', 'C']);
assert.deepEqual(R.foodFirst([isl('E', {}), fB]).map(d => d.name), ['B', 'E']);
// 名前で探した島は、食事より先（placeFirst を後からかける）
assert.deepEqual(R.placeFirst(R.foodFirst([fA, fB]), 'A').map(d => d.name), ['A', 'B']);

console.log('result-ranking: all tests passed');

// 検索ワードごとの基準（ratings）で並べる。同じ点数の中の並びは保つ。基準点の無い島は0点
const ny = (name, r) => ({ name, ratings: r === undefined ? undefined : { newyear: r } });
assert.deepEqual(R.themeFirst([ny('A', 1), ny('B', 3), ny('C'), ny('D', 2), ny('E', 3)], 'newyear').map(d => d.name), ['B', 'E', 'D', 'A', 'C']);
assert.deepEqual(R.themeFirst([ny('A', 1), ny('B', 3)], '').map(d => d.name), ['A', 'B']);

// --- 名前で探した島だけを出し、近い島を2つ添える（2027-01-02） ---
const phiphi = { name: 'ピピ島', lat: 7.74, lng: 98.77 };
const krabiP = { name: 'クラビ', lat: 8.03, lng: 98.83 };
const lantaP = { name: 'ランタ島', lat: 7.62, lng: 99.05 };
const changP = { name: 'チャン島', lat: 12.05, lng: 102.32 };
const huahinP = { name: 'ホアヒン', lat: 12.57, lng: 99.96 };
const pp = R.placePicks([changP, huahinP, phiphi, krabiP, lantaP], 'ピピ');
assert.equal(pp.hit.name, 'ピピ島');
assert.deepEqual(pp.nearby.map(x => x.dest.name), ['クラビ', 'ランタ島']);
assert.ok(pp.nearby[0].km > 0 && pp.nearby[0].km < 50);
assert.equal(R.placePicks([changP], 'ピピ'), null);
assert.equal(R.placePicks([changP], ''), null);
// 位置の無い島は近くの島に入れない
assert.deepEqual(R.placePicks([phiphi, { name: 'X' }], 'ピピ').nearby, []);
