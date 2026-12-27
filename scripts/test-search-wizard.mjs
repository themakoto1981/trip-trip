import assert from 'node:assert/strict';
import SW from '../assets/js/search-wizard.js';

// --- 気分 → 既存の8タグ・2つ選択へのマッピング ---
assert.deepEqual(SW.MOODS.map(m => m.tags), [
  ['beach', 'relax'], ['resort', 'relax'], ['beach', 'activity'], ['activity', 'party'],
  ['city_base', 'sightseeing'], ['resort', 'sightseeing'], ['city_base', 'party'], null
]);

// 気分は「海／街」→ それに合う気分。「どちらでも」なら気分の画面は飛ばす（2026-12-27、1画面8択から2問に戻した）
assert.deepEqual(SW.SCENES.map(x => x[0]), ['beach', 'city', 'none']);
assert.deepEqual(SW.moodOptions('beach').map(m => m.id), ['beach_relax', 'resort_relax', 'beach_activity', 'activity_party', 'none']);
assert.deepEqual(SW.moodOptions('city').map(m => m.id), ['city_sightseeing', 'resort_sightseeing', 'city_party', 'none']);

// --- ステップ遷移 ---
assert.equal(SW.nextStep(null, {}), 'scene');
assert.equal(SW.nextStep('scene', { scene: 'beach' }), 'mood');
assert.equal(SW.nextStep('scene', { scene: 'none' }), 'month');
assert.equal(SW.nextStep('mood', { scene: 'city', mood: 'city_party' }), 'month');
// 月は1問だけ（以前は「いつ頃」→「何月」の2問だった）
assert.equal(SW.nextStep('month', { month: 3 }), 'nights');
assert.equal(SW.nextStep('month', { month: 'now' }), 'nights');
assert.equal(SW.nextStep('nights', { nights: '3' }), 'budget');
assert.equal(SW.nextStep('budget', { budget: '120000' }), 'country');
// 国が最後。その先は無い
assert.equal(SW.nextStep('country', { country: 'any' }), null);
// 自由入力で埋まった項目は飛ばす（最後の国の画面は「検索する」ボタンがあるので必ず出す）
const pre = { scene: 'beach', mood: 'beach_relax', month: 3, country: 'thailand' };
assert.equal(SW.nextStep(null, pre), 'nights');
assert.equal(SW.nextStep('nights', { ...pre, nights: '4' }), 'budget');
assert.equal(SW.nextStep(null, { ...pre, nights: '4', budget: '180000' }), 'country');

// 進捗番号はステップ固有（飛ばしても番号が飛ぶ）
assert.equal(SW.stepNumber('scene'), 1);
assert.equal(SW.stepNumber('nights'), 4);
assert.equal(SW.stepNumber('country'), 6);
assert.equal(SW.STEPS.length, 6);

// 「海／街」を変えたら合わない気分は消す。同じなら残す
assert.deepEqual(SW.answer({ scene: 'beach', mood: 'beach_relax' }, 'scene', 'city'), { scene: 'city' });
assert.deepEqual(SW.answer({ scene: 'beach', mood: 'beach_relax' }, 'scene', 'beach'), { scene: 'beach', mood: 'beach_relax' });
assert.deepEqual(SW.answer({ scene: 'beach', mood: 'beach_relax' }, 'scene', 'none'), { scene: 'none' });

// --- URLパラメータ変換（results.html の既存形式） ---
assert.equal(
  SW.toQuery({ scene: 'beach', mood: 'beach_relax', month: 3, nights: '4', budget: '120000', country: 'thailand' }),
  'month=3&nights=4&budget=120000&country=thailand&tag1=beach&tag2=relax'
);
// 「特にない」「今月」「決めてない」「気にしない」「どこでもいい」は指定なし（nights は results 既定の3）
assert.equal(
  SW.toQuery({ scene: 'none', month: 'now', nights: 'none', budget: 'none', country: 'any' }),
  'nights=3'
);
assert.equal(SW.toQuery({ month: 'none' }), 'nights=3');
// 途中のステップから検索した時（未回答は指定なし）
assert.equal(SW.toQuery({ scene: 'beach', mood: 'beach_activity' }), 'nights=3&tag1=beach&tag2=activity');
assert.equal(SW.toQuery({}), 'nights=3');

// 逆変換（results の「条件を変更する」から戻った時の復元）
assert.deepEqual(
  SW.fromQuery('?month=3&nights=4&budget=120000&country=thailand&tag1=beach&tag2=relax'),
  { scene: 'beach', mood: 'beach_relax', month: 3, nights: '4', budget: '120000', country: 'thailand' }
);
assert.deepEqual(SW.fromQuery('?tag1=relax&tag2=beach'), { scene: 'beach', mood: 'beach_relax' });
assert.deepEqual(SW.fromQuery(''), {});
// 一覧に無いタグの組み合わせは気分として復元しない
assert.deepEqual(SW.fromQuery('?tag1=island&tag2=party'), {});

// --- 自由入力のキーワード解析 ---
assert.deepEqual(SW.parseFreeText('3月にタイのビーチでのんびりしたい'),
  { scene: 'beach', mood: 'beach_relax', month: 3, country: 'thailand' });
assert.deepEqual(SW.parseFreeText('海がきれいで静かな島に安く'),
  { scene: 'beach', mood: 'beach_relax', budget: '120000' });
assert.deepEqual(SW.parseFreeText('１２月にセブでダイビング、3泊で'),
  { scene: 'beach', mood: 'beach_activity', month: 12, nights: '3', country: 'philippines' });
assert.deepEqual(SW.parseFreeText('バリで贅沢なリゾートステイ'),
  { scene: 'beach', mood: 'resort_relax', budget: '999999999', country: 'indonesia' });
assert.deepEqual(SW.parseFreeText('夜遊びできる都会'), { scene: 'city', mood: 'city_party' });
assert.deepEqual(SW.parseFreeText('パーティで盛り上がりたい'), { scene: 'beach', mood: 'activity_party' });
assert.deepEqual(SW.parseFreeText('遺跡観光と街歩き、予算10万'), { scene: 'city', mood: 'city_sightseeing', budget: '120000' });
assert.deepEqual(SW.parseFreeText('リゾートに泊まって観光も'), { scene: 'city', mood: 'resort_sightseeing' });
assert.deepEqual(SW.parseFreeText('週末にベトナム'), { nights: '2', country: 'vietnam' });
assert.deepEqual(SW.parseFreeText('1週間くらい'), { nights: '6' });
assert.deepEqual(SW.parseFreeText('今月行けるところ'), { month: 'now' });
assert.deepEqual(SW.parseFreeText('格安で'), { budget: '80000' });
assert.deepEqual(SW.parseFreeText('予算50万'), { budget: '999999999' });
// 「したい」の「たい」をタイと誤認しない
assert.deepEqual(SW.parseFreeText('ゆっくりしたい'), { scene: 'beach', mood: 'beach_relax' });
assert.deepEqual(SW.parseFreeText(''), {});

console.log('search-wizard: all tests passed');
