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

console.log('result-ranking: all tests passed');
