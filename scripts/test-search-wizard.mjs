import assert from 'node:assert/strict';
import SW from '../assets/js/search-wizard.js';

// --- 気分 → 既存の8タグ・2つ選択へのマッピング（destinations.yml の実データで候補が分かれる組み合わせ、2026-12-27） ---
assert.deepEqual(SW.MOODS.map(m => [m.id, m.tags]), [
  ['beach_activity', ['beach', 'activity']], ['island_relax', ['island', 'relax']], ['resort_relax', ['resort', 'relax']],
  ['city_beach', ['city_base', 'party']], ['party_island', ['party', 'island']], ['none', null]
]);
// 1問目「海を楽しむ？夜も楽しむ？」→ それに合う2問目。「どちらでも」なら2問目は飛ばす
assert.deepEqual(SW.SCENES.map(x => x[0]), ['sea', 'night', 'none']);
assert.deepEqual(SW.moodOptions('sea').map(m => m.label), ['海で遊ぶ（シュノーケル）', '離島でのんびり', 'ホテルでまったり', '特にない']);
assert.deepEqual(SW.moodOptions('night').map(m => m.label), ['夜もにぎやかなビーチ', 'パーティの島', '特にない']);

// --- ステップ遷移 ---
assert.equal(SW.nextStep(null, {}), 'scene');
assert.equal(SW.nextStep('scene', { scene: 'sea' }), 'mood');
assert.equal(SW.nextStep('scene', { scene: 'none' }), 'month');
assert.equal(SW.nextStep('mood', { scene: 'night', mood: 'party_island' }), 'month');
// 月は1問だけ（以前は「いつ頃」→「何月」の2問だった）
assert.equal(SW.nextStep('month', { month: 3 }), 'nights');
assert.equal(SW.nextStep('month', { month: 'now' }), 'nights');
assert.equal(SW.nextStep('nights', { nights: '3' }), 'budget');
assert.equal(SW.nextStep('budget', { budget: '120000' }), 'country');
// 国が最後。その先は無い
assert.equal(SW.nextStep('country', { country: 'any' }), null);
// 自由入力で埋まった項目は飛ばす（最後の国の画面は「検索する」ボタンがあるので必ず出す）
const pre = { scene: 'sea', mood: 'island_relax', month: 3, country: 'thailand' };
assert.equal(SW.nextStep(null, pre), 'nights');
assert.equal(SW.nextStep('nights', { ...pre, nights: '4' }), 'budget');
assert.equal(SW.nextStep(null, { ...pre, nights: '4', budget: '180000' }), 'country');

// 進捗番号はステップ固有（飛ばしても番号が飛ぶ）
assert.equal(SW.stepNumber('scene'), 1);
assert.equal(SW.stepNumber('nights'), 4);
assert.equal(SW.stepNumber('country'), 6);
assert.equal(SW.STEPS.length, 6);

// 「海／街」を変えたら合わない気分は消す。同じなら残す
assert.deepEqual(SW.answer({ scene: 'sea', mood: 'island_relax' }, 'scene', 'night'), { scene: 'night' });
assert.deepEqual(SW.answer({ scene: 'sea', mood: 'island_relax' }, 'scene', 'sea'), { scene: 'sea', mood: 'island_relax' });
assert.deepEqual(SW.answer({ scene: 'sea', mood: 'island_relax' }, 'scene', 'none'), { scene: 'none' });

// --- URLパラメータ変換（results.html の既存形式） ---
assert.equal(
  SW.toQuery({ scene: 'night', mood: 'city_beach', month: 3, nights: '4', budget: '120000', country: 'thailand' }),
  'month=3&nights=4&budget=120000&country=thailand&tag1=city_base&tag2=party'
);
// 「特にない」「今月」「決めてない」「気にしない」「どこでもいい」は指定なし（nights は results 既定の3）
assert.equal(
  SW.toQuery({ scene: 'none', month: 'now', nights: 'none', budget: 'none', country: 'any' }),
  'nights=3'
);
assert.equal(SW.toQuery({ month: 'none' }), 'nights=3');
// 途中のステップから検索した時（未回答は指定なし）
assert.equal(SW.toQuery({ scene: 'sea', mood: 'beach_activity' }), 'nights=3&tag1=beach&tag2=activity');
assert.equal(SW.toQuery({}), 'nights=3');

// 逆変換（results の「条件を変更する」から戻った時の復元）
assert.deepEqual(
  SW.fromQuery('?month=3&nights=4&budget=120000&country=thailand&tag1=city_base&tag2=party'),
  { scene: 'night', mood: 'city_beach', month: 3, nights: '4', budget: '120000', country: 'thailand' }
);
assert.deepEqual(SW.fromQuery('?tag1=relax&tag2=island'), { scene: 'sea', mood: 'island_relax' });
assert.deepEqual(SW.fromQuery(''), {});
// 一覧に無いタグの組み合わせ（以前の選択肢「海でまったり」の beach×relax、変更前の「夜もにぎやかなビーチ」の city_base×beach など）は気分として復元しない
assert.deepEqual(SW.fromQuery('?tag1=beach&tag2=relax'), {});
assert.deepEqual(SW.fromQuery('?tag1=city_base&tag2=beach'), {});

// --- 自由入力のキーワード解析 ---
assert.deepEqual(SW.parseFreeText('3月にタイのビーチでのんびりしたい'),
  { scene: 'sea', mood: 'island_relax', month: 3, country: 'thailand' });
assert.deepEqual(SW.parseFreeText('海がきれいで静かな島に安く'),
  { scene: 'sea', mood: 'island_relax', budget: '120000' });
assert.deepEqual(SW.parseFreeText('１２月にセブでダイビング、3泊で'),
  { scene: 'sea', mood: 'beach_activity', month: 12, nights: '3', country: 'philippines' });
assert.deepEqual(SW.parseFreeText('バリで贅沢なリゾートステイ'),
  { scene: 'sea', mood: 'resort_relax', budget: '999999999', country: 'indonesia' });
assert.deepEqual(SW.parseFreeText('夜遊びできる都会'), { scene: 'night', mood: 'city_beach' });
assert.deepEqual(SW.parseFreeText('パーティで盛り上がりたい'), { scene: 'night', mood: 'party_island' });
// 観光だけの言葉は今の選択肢に無いので気分は拾わない。「街」は夜もにぎやかなビーチ
assert.deepEqual(SW.parseFreeText('遺跡観光、予算10万'), { budget: '120000' });
assert.deepEqual(SW.parseFreeText('街に泊まりたい'), { scene: 'night', mood: 'city_beach' });
assert.deepEqual(SW.parseFreeText('リゾートに泊まって観光も'), { scene: 'sea', mood: 'resort_relax' });
assert.deepEqual(SW.parseFreeText('週末にベトナム'), { nights: '2', country: 'vietnam' });
assert.deepEqual(SW.parseFreeText('1週間くらい'), { nights: '6' });
assert.deepEqual(SW.parseFreeText('今月行けるところ'), { month: 'now' });
assert.deepEqual(SW.parseFreeText('格安で'), { budget: '80000' });
assert.deepEqual(SW.parseFreeText('予算50万'), { budget: '999999999' });
// 「したい」の「たい」をタイと誤認しない
assert.deepEqual(SW.parseFreeText('ゆっくりしたい'), { scene: 'sea', mood: 'island_relax' });
assert.deepEqual(SW.parseFreeText(''), {});

console.log('search-wizard: all tests passed');
