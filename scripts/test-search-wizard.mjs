import assert from 'node:assert/strict';
import SW from '../assets/js/search-wizard.js';

// --- 気分 → 既存の8タグ・2つ選択へのマッピング（destinations.yml の実データで候補が分かれる組み合わせ、2026-12-27） ---
assert.deepEqual(SW.MOODS.map(m => [m.id, m.tags]), [
  ['beach_activity', ['beach', 'activity']], ['island_relax', ['island', 'relax']],
  ['resort_relax', ['resort', 'relax']], ['resort_city', ['resort', 'city_base']],
  ['city_beach', ['city_base', 'party']], ['party_island', ['party', 'island']],
  ['city_sightseeing', ['city_base', 'sightseeing']], ['night_food', ['city_base', 'relax']],
  ['activity_party', ['activity', 'party']], ['activity_city', ['activity', 'city_base']], ['resort_party', ['resort', 'party']], ['none', null]
]);
// 同じタグの組み合わせの気分が2つあると、results の表示名と戻り値が決まらない
assert.equal(new Set(SW.MOODS.filter(m => m.tags).map(m => m.tags.slice().sort().join('+'))).size, SW.MOODS.filter(m => m.tags).length);
// 1問目「どんな島旅にする？」は島のタイプの大分類、2問目でタグの組み合わせに決まる（2027-01-02）。「おまかせ」なら2問目は飛ばす
assert.deepEqual(SW.SCENES.map(x => x[1]), ['とことん海を楽しむ', 'ホテルを楽しむ', '夜遊びも楽しむ', '街歩きも楽しむ', 'おまかせ']);
assert.deepEqual(SW.SCENES.map(x => x[0]), ['sea', 'hotel', 'night', 'city', 'none']);
assert.deepEqual(SW.moodOptions('sea').map(m => m.label), ['シュノーケル・ダイビング', '静かな離島でのんびり', '特にない']);
assert.deepEqual(SW.moodOptions('hotel').map(m => m.label), ['離島のリゾート', '街に近いリゾート', '特にない']);
assert.deepEqual(SW.moodOptions('night').map(m => m.label), ['繁華街のあるビーチ', 'パーティの島', '特にない']);
assert.deepEqual(SW.moodOptions('city').map(m => m.label), ['街歩き・観光', '夜ご飯（屋台・海鮮）', '特にない']);
for (const sc of ['sea', 'hotel', 'night', 'city']) { assert.equal(SW.nextStep('scene', { scene: sc }), 'mood'); }
assert.equal(SW.answer({ scene: 'hotel', mood: 'resort_city' }, 'scene', 'city').mood, undefined);
assert.equal(SW.toQuery({ scene: 'hotel', mood: 'resort_city' }), 'nights=3&tag1=resort&tag2=city_base');
assert.equal(SW.toQuery({ scene: 'city', mood: 'city_sightseeing' }), 'nights=3&tag1=city_base&tag2=sightseeing');
// 旧リンク（tag1/tag2）は新しいタイプに入る。気分の id（GA4 の mood）は以前と同じ
assert.deepEqual(SW.fromQuery('?tag1=sightseeing&tag2=city_base'), { scene: 'city', mood: 'city_sightseeing' });
assert.deepEqual(SW.fromQuery('?tag1=island&tag2=relax'), { scene: 'sea', mood: 'island_relax' });
assert.deepEqual(SW.fromQuery('?tag1=activity&tag2=beach'), { scene: 'sea', mood: 'beach_activity' });
assert.deepEqual(SW.fromQuery('?tag1=resort&tag2=relax'), { scene: 'hotel', mood: 'resort_relax' });
assert.deepEqual(SW.fromQuery('?tag1=city_base&tag2=resort'), { scene: 'hotel', mood: 'resort_city' });
assert.deepEqual(SW.fromQuery('?tag1=city_base&tag2=party'), { scene: 'night', mood: 'city_beach' });
assert.deepEqual(SW.fromQuery('?tag1=city_base&tag2=relax&food=1'), { scene: 'city', mood: 'night_food' });
// 自由入力の観光の言葉も街歩きに。「街歩き」の「街」は夜の街ではない。遊ぶ・ホテル・夜の言葉があればそちら
assert.equal(SW.parseFreeText('街歩きしたい').mood, 'city_sightseeing');
assert.equal(SW.parseFreeText('世界遺産の街並みを散策').mood, 'city_sightseeing');
assert.equal(SW.parseFreeText('ホイアンの旧市街').mood, 'city_sightseeing');
assert.equal(SW.parseFreeText('シュノーケルと観光').mood, 'beach_activity');
assert.equal(SW.parseFreeText('観光して夜はクラブ').mood, 'party_island');
// 「夜ご飯」は食事の島を前に出す（food=1）
assert.equal(SW.toQuery({ scene: 'city', mood: 'night_food' }), 'nights=3&tag1=city_base&tag2=relax&food=1');
assert.equal(SW.toQuery({ scene: 'city', mood: 'night_food', food: true }), 'nights=3&tag1=city_base&tag2=relax&food=1');
assert.equal(SW.fromQuery('?tag1=city_base&tag2=relax&food=1').mood, 'night_food');
// 海の過ごし方＋夜の希望は組み合わせで拾う（片方が消えない）。「パーティの島」「夜もにぎやかなビーチ」は今まで通り
assert.equal(SW.parseFreeText('海で遊んで夜はバー').mood, 'activity_party');
assert.equal(SW.toQuery(SW.parseFreeText('海で遊んで夜はバー')), 'nights=3&tag1=activity&tag2=party');
assert.equal(SW.parseFreeText('シュノーケルして夜は街でショッピング').mood, 'activity_city');
assert.equal(SW.parseFreeText('リゾートホテルでまったりして夜はクラブ').mood, 'resort_party');
assert.equal(SW.parseFreeText('プールヴィラに泊まって夜は繁華街').mood, 'resort_city');
assert.equal(SW.parseFreeText('パーティの島').mood, 'party_island');
assert.equal(SW.parseFreeText('夜もにぎやかなビーチ').mood, 'city_beach');
assert.deepEqual(SW.parseFreeText('海も楽しみたいけど、夜ご飯を楽しみたい'), { scene: 'sea', mood: 'island_relax', food: true });
assert.equal(SW.fromQuery('?tag1=party&tag2=activity').mood, 'activity_party');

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

// 島のタイプを変えたら合わない気分は消す。同じなら残す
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
  { scene: 'sea', mood: 'beach_activity', month: 12, nights: '3', country: 'philippines', place: 'セブ' });
assert.deepEqual(SW.parseFreeText('バリで贅沢なリゾートステイ'),
  { scene: 'hotel', mood: 'resort_relax', budget: '999999999', country: 'indonesia', place: 'バリ' });
assert.deepEqual(SW.parseFreeText('夜遊びできる都会'), { scene: 'night', mood: 'city_beach' });
assert.deepEqual(SW.parseFreeText('パーティで盛り上がりたい'), { scene: 'night', mood: 'party_island' });
// 観光の言葉は「街歩きも楽しむ」（2027-01-02）。「街」は夜もにぎやかなビーチ
assert.deepEqual(SW.parseFreeText('遺跡観光、予算10万'), { scene: 'city', mood: 'city_sightseeing', budget: '120000' });
assert.deepEqual(SW.parseFreeText('街に泊まりたい'), { scene: 'night', mood: 'city_beach' });
assert.deepEqual(SW.parseFreeText('リゾートに泊まって観光も'), { scene: 'hotel', mood: 'resort_relax' });
assert.deepEqual(SW.parseFreeText('週末にベトナム'), { nights: '2', country: 'vietnam' });
assert.deepEqual(SW.parseFreeText('1週間くらい'), { nights: '6' });
assert.deepEqual(SW.parseFreeText('今月行けるところ'), { month: 'now' });
// 月の言葉（2026-12-28）：連休・行事・季節も月として拾い、月の質問を飛ばす
assert.deepEqual(SW.parseFreeText('正月に秘境的な島に行きたい'), { scene: 'sea', mood: 'island_relax', month: 1, theme: 'newyear' });
assert.equal(SW.parseFreeText('お正月休みに').month, 1);
assert.equal(SW.parseFreeText('年末年始に海外').month, 1);
assert.equal(SW.parseFreeText('年明けに').month, 1);
assert.equal(SW.parseFreeText('年末に').month, 12);
assert.equal(SW.parseFreeText('クリスマスに').month, 12);
assert.equal(SW.parseFreeText('冬休みに').month, 12);
assert.equal(SW.parseFreeText('GWに').month, 5);
assert.equal(SW.parseFreeText('ＧＷに').month, 5);
assert.equal(SW.parseFreeText('ゴールデンウィークに').month, 5);
assert.equal(SW.parseFreeText('お盆休みに').month, 8);
assert.equal(SW.parseFreeText('夏休みに').month, 8);
assert.equal(SW.parseFreeText('シルバーウィークに').month, 9);
assert.equal(SW.parseFreeText('春休みに').month, 3);
assert.equal(SW.parseFreeText('卒業旅行で').month, 3);
assert.equal(SW.parseFreeText('夏に').month, 8);
assert.equal(SW.parseFreeText('冬の寒さから逃げたい').month, 1);
assert.equal(SW.parseFreeText('春に').month, 4);
assert.equal(SW.parseFreeText('秋に').month, 10);
// 数字の月が優先（「年末の12月」「3月の春休み」）
assert.equal(SW.parseFreeText('3月の春休み').month, 3);
assert.equal(SW.parseFreeText('2月の冬').month, 2);
// 来月：今日の日付から
assert.equal(SW.parseFreeText('来月', new Date(2026, 11, 28)).month, 1);
assert.equal(SW.parseFreeText('来月', new Date(2026, 4, 1)).month, 6);
assert.equal(SW.parseFreeText('ゆっくりしたい').month, undefined);
assert.deepEqual(SW.parseFreeText('格安で'), { budget: '80000' });
assert.equal(SW.parseFreeText('海の日の連休').month, 7);
assert.equal(SW.parseFreeText('梅雨明けに').month, 7);
assert.equal(SW.parseFreeText('紅葉の時期に').month, 11);
assert.equal(SW.parseFreeText('卒旅').month, 3);
assert.equal(SW.parseFreeText('十二月に').month, 12);
assert.equal(SW.parseFreeText('三月に').month, 3);

// --- よくある検索ワードの網羅（2026-12-28） ---
const mood = t => SW.parseFreeText(t).mood;
// 気分
assert.equal(mood('秘境っぽいところ'), 'island_relax');
assert.equal(mood('穴場の島'), 'island_relax');
assert.equal(mood('絶景が見たい'), 'island_relax');
assert.equal(mood('インスタ映えするところ'), 'island_relax');
assert.equal(mood('人が少ないところ'), 'island_relax');
assert.equal(mood('ぼーっとしたい'), 'island_relax');
assert.equal(mood('南国でリフレッシュ'), 'island_relax');
assert.equal(mood('ハネムーン'), 'resort_relax');
assert.equal(mood('新婚旅行で'), 'resort_relax');
assert.equal(mood('女子旅でスパ'), 'resort_relax');
assert.equal(mood('子連れで家族旅行'), 'resort_relax');
assert.equal(mood('カップルで記念日'), 'resort_relax');
assert.equal(mood('ウミガメと泳ぎたい'), 'beach_activity');
assert.equal(mood('ジンベエザメ'), 'beach_activity');
assert.equal(mood('ダイバー向け'), 'beach_activity');
assert.equal(mood('アイランドホッピング'), 'beach_activity');
assert.equal(mood('カップルでシュノーケル'), 'beach_activity');
assert.equal(mood('フルムーンパーティー'), 'party_island');
assert.equal(mood('お酒を飲みたい'), 'party_island');
// 「コーヒー飲みながら」の「飲み」をパーティと誤認しない
assert.deepEqual(SW.parseFreeText('ベトナムの島でコーヒー飲みながら本を読む休日 3泊'),
  { scene: 'sea', mood: 'island_relax', nights: '3', country: 'vietnam' });
assert.equal(mood('コーヒーを飲みながら静かに読書 3泊'), 'island_relax');
assert.equal(mood('夜は飲み歩きたい'), 'party_island');
assert.equal(mood('飲み屋が多い島'), 'party_island');
assert.equal(mood('ナイトマーケットで買い物'), 'city_beach');
assert.equal(mood('海も夜も楽しみたい'), 'city_beach');
// 気分に結びつかない言葉は拾わない
assert.equal(mood('一人旅'), undefined);
assert.equal(mood('友達と'), undefined);
assert.equal(mood('初心者向けの定番'), undefined);
assert.equal(mood('バーベキュー'), undefined);
// 日数
const nights = t => SW.parseFreeText(t).nights;
assert.equal(nights('弾丸で'), '2');
assert.equal(nights('土日で'), '2');
assert.equal(nights('サクッと'), '2');
assert.equal(nights('3連休'), '2');
assert.equal(nights('4連休'), '3');
assert.equal(nights('5日間'), '4');
assert.equal(nights('4泊5日'), '4');
assert.equal(nights('三泊'), '3');
assert.equal(nights('10日間'), '6');
assert.equal(nights('2週間'), '6');
assert.equal(nights('ロングステイ'), '6');
assert.equal(nights('10日に出発'), undefined);
// 1泊は2泊に丸めない（結果ページで「1泊2日で組める島は無い」と伝える、2027-01-02）
assert.equal(nights('1泊2日'), '1');
assert.equal(nights('一泊'), '1');
assert.equal(nights('2日間'), '1');
assert.equal(nights('2泊'), '2');
assert.equal(SW.toQuery({ nights: '1' }), 'nights=1');
// 予算
const budget = t => SW.parseFreeText(t).budget;
assert.equal(budget('プチ贅沢'), '250000');
assert.equal(budget('ちょっと贅沢に'), '250000');
assert.equal(budget('贅沢に'), '999999999');
assert.equal(budget('豪華に'), '999999999');
assert.equal(budget('5つ星ホテル'), '999999999');
assert.equal(budget('コスパ重視'), '120000');
assert.equal(budget('学生旅行'), '80000');
assert.equal(budget('予算150,000円'), '180000');
assert.equal(budget('100000円'), '120000');
// 国（島の名前から）
const country = t => SW.parseFreeText(t).country;
assert.equal(country('リペ島'), 'thailand');
assert.equal(country('ランタ島'), 'thailand');
assert.equal(country('シアルガオ'), 'philippines');
assert.equal(country('コロン島'), 'philippines');
assert.equal(country('ロン島'), 'cambodia');
assert.equal(country('ヌサペニダ'), 'indonesia');
assert.equal(country('ラジャアンパット'), 'indonesia');
assert.equal(country('ホイアン'), 'vietnam');
assert.equal(country('レダン島'), 'malaysia');
assert.equal(country('澎湖諸島'), 'taiwan');
assert.equal(country('台湾の離島'), 'taiwan');
assert.equal(country('penghu'), 'taiwan');
assert.equal(country('インド'), 'india');
assert.equal(country('アンダマン諸島'), 'india');
assert.equal(country('ハヴロック島で5泊'), 'india');
assert.equal(country('andaman islands'), 'india');
assert.equal(country('インドネシア'), 'indonesia');
assert.equal(country('インドネシアのバリ'), 'indonesia');
// 国名を含む別の言葉で国を決めない
assert.equal(country('いいタイミングで'), undefined);
assert.equal(country('バリアフリー'), undefined);
assert.equal(country('ギリギリの予算'), undefined);

// --- 否定表現（2026-12-28）：嫌う言葉は打ち消し、にぎやかな物を嫌えば静かな「離島でのんびり」に倒す ---
assert.equal(mood('パーティは嫌'), 'island_relax');
assert.equal(mood('クラブは苦手'), 'island_relax');
assert.equal(mood('混んでるの避けたい'), 'island_relax');
assert.equal(mood('人混みは無理'), 'island_relax');
assert.equal(mood('夜遊びなしで'), 'island_relax');
assert.equal(mood('パーティは嫌でシュノーケルしたい'), 'beach_activity');
assert.equal(mood('パーティは嫌、ホテルでのんびり'), 'resort_relax');
assert.equal(mood('都会じゃなくて静かな島'), 'island_relax');
assert.equal(mood('混んでない島'), 'island_relax');
assert.equal(mood('パーティで盛り上がりたい'), 'party_island');
// --- 英語・ローマ字 ---
assert.deepEqual(SW.parseFreeText('bali honeymoon'), { scene: 'hotel', mood: 'resort_relax', country: 'indonesia', place: 'バリ' });
assert.deepEqual(SW.parseFreeText('Cebu diving 3 nights'), { scene: 'sea', mood: 'beach_activity', nights: '3', country: 'philippines', place: 'セブ' });
assert.equal(country('phuket'), 'thailand');
assert.equal(country('BORACAY'), 'philippines');
assert.equal(country('Langkawi'), 'malaysia');
assert.equal(country('da nang'), 'vietnam');
assert.equal(country('danang'), 'vietnam');
assert.equal(country('hanoi'), 'vietnam');
assert.equal(country('bangkok'), 'thailand');
assert.equal(country('el nido'), 'philippines');
assert.equal(country('global'), undefined);            // 単語の途中の bali は拾わない
assert.equal(mood('snorkeling'), 'beach_activity');
assert.equal(mood('surfing'), 'beach_activity');
assert.equal(mood('resort'), 'resort_relax');
assert.equal(mood('beach'), 'island_relax');
assert.equal(mood('island'), 'island_relax');
assert.equal(mood('party'), 'party_island');
assert.equal(SW.parseFreeText('in March').month, 3);
assert.equal(SW.parseFreeText('golden week').month, 5);
assert.equal(SW.parseFreeText('5 days').nights, '4');
assert.equal(SW.parseFreeText('weekend').nights, '2');
// --- ひらがな・表記ゆれ ---
assert.equal(mood('しゅのーけりんぐしたい'), 'beach_activity');
assert.equal(mood('だいびんぐ'), 'beach_activity');
assert.equal(mood('はねむーん'), 'resort_relax');
assert.equal(mood('りぞーと'), 'resort_relax');
assert.equal(mood('ﾘｿﾞｰﾄ'), 'resort_relax');           // 半角カナ
assert.equal(mood('リゾ-ト'), 'resort_relax');          // 長音をハイフンで
assert.equal(mood('ぱーてぃ'), 'party_island');
assert.equal(SW.parseFreeText('ごーるでんうぃーく').month, 5);
assert.equal(country('ぷーけっと'), 'thailand');
assert.equal(country('ぼらかい'), 'philippines');
// 普通の言葉と同じ並びのものは変えない
assert.equal(mood('だいぶ疲れた'), undefined);
assert.equal(mood('いるかな'), undefined);
assert.equal(country('ゆっくりしたい'), undefined);
// --- 予算の表記ゆれ ---
assert.equal(budget('15万円以内'), '180000');
assert.equal(budget('15万くらい'), '180000');
assert.equal(budget('15万程度'), '180000');
assert.equal(budget('予算は15万円'), '180000');
assert.equal(budget('１５万円'), '180000');
assert.equal(budget('10〜15万'), '180000');           // 幅は上の方
assert.equal(budget('15万から20万'), '250000');
assert.equal(budget('7.5万'), '80000');
assert.deepEqual(SW.parseFreeText('予算50万'), { budget: '999999999' });
// 「したい」の「たい」をタイと誤認しない
assert.deepEqual(SW.parseFreeText('ゆっくりしたい'), { scene: 'sea', mood: 'island_relax' });
assert.deepEqual(SW.parseFreeText(''), {});

// --- 自由入力の記録（2026-12-28）：GA4 に送る中身。個人情報らしき入力は丸ごと送らない ---
assert.deepEqual(SW.freeTextEvent('正月に秘境的な島', SW.parseFreeText('正月に秘境的な島')), { text: '正月に秘境的な島', matched: 'mood,month,theme' });
assert.deepEqual(SW.freeTextEvent('よくわからない', {}), { text: 'よくわからない', matched: 'none' });
assert.deepEqual(SW.freeTextEvent('  タイ　で\n 3泊 ', SW.parseFreeText('タイで3泊')), { text: 'タイ で 3泊', matched: 'nights,country' });
assert.equal(SW.freeTextEvent('あ'.repeat(150), {}).text.length, 100);
assert.equal(SW.freeTextEvent('', {}), null);
assert.equal(SW.freeTextEvent('   ', {}), null);
// 個人情報らしきもの → 送らない
assert.equal(SW.freeTextEvent('taro@example.com に連絡ください', {}), null);
assert.equal(SW.freeTextEvent('ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍ', {}), null);
assert.equal(SW.freeTextEvent('090-1234-5678', {}), null);
assert.equal(SW.freeTextEvent('09012345678', {}), null);
assert.equal(SW.freeTextEvent('03 1234 5678まで', {}), null);
assert.equal(SW.freeTextEvent('+81 90 1234 5678', {}), null);
assert.equal(SW.freeTextEvent('０９０ー１２３４ー５６７８', {}), null);
assert.equal(SW.freeTextEvent('〒150-0001 渋谷区', {}), null);
assert.equal(SW.freeTextEvent('150-0001', {}), null);
assert.equal(SW.freeTextEvent('4111 1111 1111 1111', {}), null);
// 旅行の数字（予算・泊数・月日）は個人情報扱いしない
assert.equal(SW.looksPersonal('予算150,000円で4泊5日'), false);
assert.equal(SW.looksPersonal('12/28から1/3まで'), false);
assert.equal(SW.looksPersonal('2026年12月28日出発'), false);
assert.equal(SW.looksPersonal('10〜15万'), false);
assert.equal(SW.looksPersonal('100000000円'), false);

// --- GA4 の入力ログから追加（2026-12-29） ---
// 「小さな子供と」は子連れ・家族と同じ扱い
assert.equal(mood('小さな子供と'), 'resort_relax');
assert.equal(mood('子ども連れで行きたい'), 'resort_relax');
assert.equal(mood('こどもと一緒に'), 'resort_relax');
assert.equal(mood('赤ちゃんと旅行'), 'resort_relax');
assert.equal(mood('子供とシュノーケル'), 'beach_activity');
assert.equal(mood('子供なしでパーティ'), 'party_island');
// 「フルムーンパーティ」は開催地のパンガン島まで拾う
assert.deepEqual(SW.parseFreeText('フルムーンパーティ'), { scene: 'night', mood: 'party_island', country: 'thailand', place: 'パンガン' });
assert.equal(SW.parseFreeText('ふるむーんぱーてぃー').place, 'パンガン');
assert.equal(country('フルムーンパーティは嫌'), undefined);
assert.equal(mood('フルムーンパーティは嫌'), 'island_relax');
assert.equal(country('フルムーン旅行'), undefined);
assert.equal(SW.parseFreeText('バリでフルムーンパーティ').country, 'indonesia');

// 食事の言葉だけでは気分を決めない（パーティ系の島が上に来る誤判定を避ける）
['ご飯が美味しい', '美味しいご飯', '食事', 'ごはん重視', 'ぐるめ', 'シーフードを食べたい', '屋台で食べ歩き'].forEach(function (x) {
  assert.equal(mood(x), undefined, x);
});
assert.equal(mood('静かな島で美味しいご飯'), 'island_relax');
assert.equal(mood('シュノーケルと海鮮'), 'beach_activity');
assert.equal(mood('ホテルの食事'), 'resort_relax');
assert.equal(mood('パーティとグルメ'), 'party_island');
assert.equal(mood('料理はいらない'), undefined);

// --- 食事の言葉は food=1 にする（気分は決めず、結果で食事を楽しめる島を前に） ---
const food = t => SW.parseFreeText(t).food;
['ご飯が美味しい', '美味しいご飯', '食事', 'グルメ', 'ぐるめ', 'シーフードを食べたい', '屋台で食べ歩き', '海鮮'].forEach(function (x) {
  assert.equal(food(x), true, x);
});
assert.equal(food('料理はいらない'), undefined);
assert.equal(food('静かな島'), undefined);
assert.equal(SW.toQuery({ food: true }).indexOf('food=1') !== -1, true);
assert.equal(SW.freeTextEvent('ご飯が美味しい島', SW.parseFreeText('ご飯が美味しい島')).matched.indexOf('food') !== -1, true);

// --- GA4 の入力ログから追加（2027-01-01） ---
// 「シルバーウィーク」の「バー」をパーティと誤認しない
assert.deepEqual(SW.parseFreeText('シルバーウィークに子連れで5泊6日、プール付きホテルでゆっくり'),
  { scene: 'hotel', mood: 'resort_relax', month: 9, nights: '6' });
assert.equal(mood('シルバーウイークに'), undefined);
assert.equal(mood('バーで飲みたい'), 'party_island');
// 「お酒は飲まない」「no nightlife」は打ち消し
assert.equal(mood('お酒は飲まない、朝ヨガとスパで整えたい'), 'resort_relax');
assert.equal(mood('お酒は飲めないので静かに'), 'island_relax');
assert.deepEqual(SW.parseFreeText('koh jum February, no nightlife please'),
  { scene: 'sea', mood: 'island_relax', month: 2, country: 'thailand', place: 'ジャム島' });
assert.equal(mood('no party'), 'island_relax');
assert.equal(mood('nightlife'), mood('ナイトライフ'));
// ジャム島
assert.equal(country('ジャム島へ2月に'), 'thailand');
assert.equal(country('いちごジャム'), undefined);
// リボン島・ポートバートン（2027-01の週次メンテナンス。「ポートバートン」の「バー」はパーティではない）
assert.deepEqual(SW.parseFreeText('リボン島に行きたい 2月'), { scene: 'sea', mood: 'island_relax', month: 2, country: 'thailand', place: 'リボン島' });
assert.deepEqual(SW.parseFreeText('koh libong in February'), { scene: 'sea', mood: 'island_relax', month: 2, country: 'thailand', place: 'リボン島' });
assert.deepEqual(SW.parseFreeText('ポートバートンに行きたい 2月'), { month: 2, country: 'philippines', place: 'ポートバートン' });
assert.deepEqual(SW.parseFreeText('port barton in February'), { month: 2, country: 'philippines', place: 'ポートバートン' });
assert.equal(mood('ポートバートンでバーに行きたい'), 'party_island');
// 「バレンタイン」の「タイ」はタイではなく2月。ホワイトデー・ハロウィン・元日も時期として拾う
assert.deepEqual(SW.parseFreeText('バレンタインに恋人と星空ディナー'), { month: 2, theme: 'valentine' });
assert.deepEqual(SW.parseFreeText('バレンタインにタイへ'), { month: 2, country: 'thailand', theme: 'valentine' });
assert.equal(SW.parseFreeText('ホワイトデーに行きたい').month, 3);
assert.equal(SW.parseFreeText('ハロウィンに行きたい').month, 10);
assert.equal(SW.parseFreeText('元日に行きたい').month, 1);
assert.deepEqual(SW.parseFreeText('タイに行きたい 2月'), { month: 2, country: 'thailand' });
// ひらがなの「りぺとう」「3がつ」
assert.deepEqual(SW.parseFreeText('りぺとうにいきたい 3がつ'), { scene: 'sea', mood: 'island_relax', month: 3, country: 'thailand', place: 'リペ' });
// 「ホテル込み」は予算の話で、ホテルでまったりではない
assert.deepEqual(SW.parseFreeText('9万円ぴったり、飛行機とホテル込みで収めたい'), { budget: '120000' });
assert.equal(mood('ホテル込みでリゾート'), 'resort_relax');
// 月の言葉
assert.equal(SW.parseFreeText('大晦日に初日の出').month, 12);
assert.equal(SW.parseFreeText('梅雨時期でも晴れやすい').month, 6);
assert.equal(SW.parseFreeText('梅雨明けに').month, 7);
// 食事の言葉
assert.deepEqual(SW.parseFreeText('朝市と市場めぐり、ローカル飯がうまい港町'), { food: true });

console.log('search-wizard: all tests passed');

// --- 検索ワードごとの基準（destinations.yml の ratings）：「年越し」→ theme=newyear（2027-01-01） ---
assert.deepEqual(SW.parseFreeText('年越し'), { month: 1, theme: 'newyear' });
assert.equal(SW.parseFreeText('カウントダウンを海外の島で').theme, 'newyear');
assert.equal(SW.parseFreeText('大晦日にビーチ').theme, 'newyear');
assert.equal(SW.parseFreeText('年末年始にタイ').theme, 'newyear');
assert.equal(SW.parseFreeText('正月休みに').theme, 'newyear');
assert.equal(SW.parseFreeText('元日に行きたい').theme, 'newyear');
// バレンタイン・ホワイトデー・ハロウィンも基準つきの言葉（theme）。月も一緒に決まる
assert.equal(SW.parseFreeText('ホワイトデーに行きたい').theme, 'whiteday');
assert.equal(SW.parseFreeText('ハロウィンに行きたい').theme, 'halloween');
assert.equal(SW.toQuery(SW.parseFreeText('バレンタイン')), 'month=2&nights=3&theme=valentine');
assert.equal(SW.fromQuery('?month=10&theme=halloween').theme, 'halloween');
assert.deepEqual(SW.freeTextEvent('バレンタイン', SW.parseFreeText('バレンタイン')), { text: 'バレンタイン', matched: 'month,theme' });
assert.equal(SW.toQuery({ month: 1, theme: 'newyear' }), 'month=1&nights=3&theme=newyear');
assert.equal(SW.fromQuery('?month=1&theme=newyear').theme, 'newyear');
assert.equal(SW.fromQuery('?theme=unknown').theme, undefined);
assert.deepEqual(SW.freeTextEvent('年越し', SW.parseFreeText('年越し')), { text: '年越し', matched: 'month,theme' });
