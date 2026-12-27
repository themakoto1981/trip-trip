import assert from 'node:assert/strict';
import SW from '../assets/js/search-wizard.js';

// --- 気分 → 既存の8タグ・2つ選択へのマッピング ---
assert.deepEqual(SW.MOODS.map(m => m.tags), [
  ['beach', 'relax'], ['resort', 'relax'], ['beach', 'activity'], ['activity', 'party'],
  ['city_base', 'sightseeing'], ['resort', 'sightseeing'], ['city_base', 'party'], null
]);

// --- ステップ遷移 ---
// 何も答えていなければ最初は気分
assert.equal(SW.nextStep(null, {}), 'mood');
assert.equal(SW.nextStep('mood', { mood: 'beach_relax' }), 'period');
// 時期を範囲で選んだら月の詳細へ
assert.equal(SW.nextStep('period', { mood: 'none', period: 'q1' }), 'month');
// 「今月」「決めてない」は月の詳細を飛ばして日数へ
assert.equal(SW.nextStep('period', { period: 'now' }), 'nights');
assert.equal(SW.nextStep('period', { period: 'none' }), 'nights');
assert.equal(SW.nextStep('month', { period: 'q1', month: 3 }), 'nights');
assert.equal(SW.nextStep('nights', { nights: '3' }), 'budget');
assert.equal(SW.nextStep('budget', { budget: '120000' }), 'country');
// 国が最後。その先は無い
assert.equal(SW.nextStep('country', { country: 'any' }), null);
// 自由入力で埋まった項目は飛ばす（気分・月・国が埋まっていれば 日数 → 予算 → 国（最後は必ず表示））
const pre = { mood: 'beach_relax', period: 'q1', month: 3, country: 'thailand' };
assert.equal(SW.nextStep(null, pre), 'nights');
assert.equal(SW.nextStep('nights', { ...pre, nights: '4' }), 'budget');
assert.equal(SW.nextStep('budget', { ...pre, nights: '4', budget: '180000' }), 'country');
// 全部埋まっていても最後の国の画面は出す（「検索する」ボタンがあるため）
assert.equal(SW.nextStep(null, { ...pre, nights: '4', budget: '180000' }), 'country');

// 「戻る」は答え済みでも順番どおり1つ前へ（自由入力で埋まった項目も直せるように）。月は時期が今月・決めてないなら飛ばす
assert.equal(SW.prevStep('mood', {}), null);
assert.equal(SW.prevStep('nights', { period: 'q1', month: 3 }), 'month');
assert.equal(SW.prevStep('nights', { period: 'now' }), 'period');
assert.equal(SW.prevStep('nights', { period: 'none' }), 'period');
assert.equal(SW.prevStep('country', pre), 'budget');

// 進捗番号はステップ固有（飛ばしても番号が飛ぶ）
assert.equal(SW.stepNumber('mood'), 1);
assert.equal(SW.stepNumber('nights'), 4);
assert.equal(SW.stepNumber('country'), 6);
assert.equal(SW.STEPS.length, 6);

// 時期を変えたら範囲外の月はクリア、範囲内なら残す
assert.deepEqual(SW.answer({ period: 'q1', month: 3 }, 'period', 'q2'), { period: 'q2' });
assert.deepEqual(SW.answer({ period: 'q1', month: 3 }, 'period', 'q1'), { period: 'q1', month: 3 });
assert.deepEqual(SW.answer({ period: 'q1', month: 3 }, 'period', 'now'), { period: 'now' });

// 月の選択肢は時期の範囲内
assert.deepEqual(SW.monthOptions('q1'), [1, 2, 3]);
assert.deepEqual(SW.monthOptions('q4'), [10, 11, 12]);

// --- URLパラメータ変換（results.html の既存形式） ---
assert.equal(
  SW.toQuery({ mood: 'beach_relax', period: 'q1', month: 3, nights: '4', budget: '120000', country: 'thailand' }),
  'month=3&nights=4&budget=120000&country=thailand&tag1=beach&tag2=relax'
);
// 「特にない」「今月」「決めてない」「気にしない」「どこでもいい」は指定なし（nights は results 既定の3）
assert.equal(
  SW.toQuery({ mood: 'none', period: 'now', nights: 'none', budget: 'none', country: 'any' }),
  'nights=3'
);
assert.equal(SW.toQuery({ period: 'none' }), 'nights=3');

// 逆変換（results の「条件を変更する」から戻った時の復元）
assert.deepEqual(
  SW.fromQuery('?month=3&nights=4&budget=120000&country=thailand&tag1=beach&tag2=relax'),
  { mood: 'beach_relax', period: 'q1', month: 3, nights: '4', budget: '120000', country: 'thailand' }
);
assert.deepEqual(SW.fromQuery('?tag1=relax&tag2=beach'), { mood: 'beach_relax' });
assert.deepEqual(SW.fromQuery(''), {});
// 一覧に無いタグの組み合わせは気分として復元しない
assert.deepEqual(SW.fromQuery('?tag1=island&tag2=party'), {});

// --- 自由入力のキーワード解析 ---
assert.deepEqual(SW.parseFreeText('3月にタイのビーチでのんびりしたい'),
  { mood: 'beach_relax', period: 'q1', month: 3, country: 'thailand' });
assert.deepEqual(SW.parseFreeText('海がきれいで静かな島に安く'),
  { mood: 'beach_relax', budget: '120000' });
assert.deepEqual(SW.parseFreeText('１２月にセブでダイビング、3泊で'),
  { mood: 'beach_activity', period: 'q4', month: 12, nights: '3', country: 'philippines' });
assert.deepEqual(SW.parseFreeText('バリで贅沢なリゾートステイ'),
  { mood: 'resort_relax', budget: '999999999', country: 'indonesia' });
assert.deepEqual(SW.parseFreeText('夜遊びできる都会'), { mood: 'city_party' });
assert.deepEqual(SW.parseFreeText('パーティで盛り上がりたい'), { mood: 'activity_party' });
assert.deepEqual(SW.parseFreeText('遺跡観光と街歩き、予算10万'), { mood: 'city_sightseeing', budget: '120000' });
assert.deepEqual(SW.parseFreeText('リゾートに泊まって観光も'), { mood: 'resort_sightseeing' });
assert.deepEqual(SW.parseFreeText('週末にベトナム'), { nights: '2', country: 'vietnam' });
assert.deepEqual(SW.parseFreeText('1週間くらい'), { nights: '6' });
assert.deepEqual(SW.parseFreeText('今月行けるところ'), { period: 'now' });
assert.deepEqual(SW.parseFreeText('格安で'), { budget: '80000' });
assert.deepEqual(SW.parseFreeText('予算50万'), { budget: '999999999' });
// 「したい」の「たい」をタイと誤認しない
assert.deepEqual(SW.parseFreeText('ゆっくりしたい'), { mood: 'beach_relax' });
assert.deepEqual(SW.parseFreeText(''), {});

console.log('search-wizard: all tests passed');
