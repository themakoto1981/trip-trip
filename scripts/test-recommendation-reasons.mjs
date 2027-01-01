import assert from 'node:assert/strict';
import computeRecommendationReasons from '../assets/js/recommendation-reasons.js';

// 理由文は宣伝調（「〜を求めるならここ」等）にせず、データにある事実だけを書く（2026-12-27）。
// ただし点数の羅列で終わらず、評価基準の中身（どう見えるか）やビーチ名で具体的にする（2026-12-27 見直し）
const { decidingFactor } = computeRecommendationReasons;
const companionLabelMap = { couple: 'カップル・夫婦' };
const baseCtx = { tag1: '', tag2: '', currentMonth: 6, nights: 3, companion: '', budget: '', companionLabelMap };
const texts = (d, ctx) => computeRecommendationReasons(d, { ...baseCtx, ...ctx }).map(r => r.text);

// --- 選んだ気分のタグ ---
// 2つとも同じ点数なら1行にまとめる
assert.deepEqual(
  texts({ tags: { beach: 5, relax: 5 }, totalMin: 100000 }, { tag1: 'beach', tag2: 'relax' }),
  ['ビーチの充実度・のんびり度ともに5段階中5']
);
// 点数が違えば並べて書く。4未満のタグは出さない
assert.deepEqual(
  texts({ tags: { resort: 4, relax: 5 }, totalMin: 100000 }, { tag1: 'resort', tag2: 'relax' }),
  ['リゾート感4・のんびり度5（5段階）']
);
assert.deepEqual(
  texts({ tags: { resort: 3, relax: 5 }, totalMin: 100000 }, { tag1: 'resort', tag2: 'relax' }),
  ['のんびり度は5段階中5']
);
// タグの「beach」は海の透明度の評価ではない。「透明な海5」とカードの透明度★3が並んで矛盾して見えないよう、透明という言葉を使わない
assert.ok(!texts({ tags: { beach: 5, activity: 4 }, beach_visibility: 3, totalMin: 100000 }, { tag1: 'beach', tag2: 'activity' }).join('').includes('透明'));
// d.tags が無くても例外にならない
assert.deepEqual(texts({ totalMin: 100000 }, { tag1: 'beach', tag2: 'relax' }), []);
// 「離島でのんびり」（island×relax）を選んだ時は島タグも出す（順位は2つの合計で決まるので、片方だけ書くと的外れになる）
assert.deepEqual(
  texts({ tags: { island: 5, relax: 5 }, totalMin: 100000 }, { tag1: 'island', tag2: 'relax' }),
  ['離島らしさ・のんびり度ともに5段階中5']
);
// 選んでいない時の補い（5段階中5の強み）には島タグを使わない（ほとんどの候補が5なので）
assert.deepEqual(texts({ tags: { island: 5, relax: 3 }, totalMin: 100000 }, {}), []);

// --- ベストシーズン：その月だけでなく期間も書く（年をまたぐ期間・飛び飛びの期間も） ---
assert.deepEqual(texts({ best_months: [12, 1, 2], totalMin: 100000 }, { currentMonth: 1 }), ['1月はベストシーズン（12〜2月）']);
assert.deepEqual(texts({ best_months: [5, 6, 9, 10], totalMin: 100000 }, {}), ['6月はベストシーズン（5〜6月・9〜10月）']);
assert.deepEqual(texts({ best_months: [6], totalMin: 100000 }, {}), ['6月はベストシーズン']);
assert.deepEqual(texts({ best_months: [1], totalMin: 100000 }, {}), []);

// --- ビーチ：点数だけでなく評価基準の中身とビーチ名で書く ---
assert.deepEqual(
  texts({ beach_name: 'ホワイトビーチ', beach_visibility: 5, beach_sand: 4, totalMin: 100000 }, {}),
  ['ホワイトビーチは砂紋まで見える透明度（5段階中5）', '明るい色の細かい砂浜（5段階中4）']
);
assert.deepEqual(texts({ beach_name: 'A', beach_visibility: 3, beach_sand: null, beach_underwater: 3, totalMin: 100000 }, {}), []);
// シュノーケル（beach×activity）なら水中の美しさを最初に出す（これまで水中の評価は一度も理由に出ていなかった）
assert.deepEqual(
  texts({ beach_name: 'A', beach_visibility: 4, beach_sand: 5, beach_underwater: 5, totalMin: 100000 }, { tag1: 'beach', tag2: 'activity' })[0],
  'Aはサンゴが広く群生し魚も多い（水中の美しさ5段階中5）'
);
// 街・観光の気分では、ビーチの評価より季節を先に出す
assert.deepEqual(
  texts({ tags: { city_base: 5, sightseeing: 5 }, best_months: [6], beach_name: 'A', beach_visibility: 5, totalMin: 100000 }, { tag1: 'city_base', tag2: 'sightseeing' }),
  ['街の便利さ・観光スポットの多さともに5段階中5', '6月はベストシーズン', 'Aは砂紋まで見える透明度（5段階中5）']
);

// --- 同行者 ---
assert.deepEqual(texts({ suited_for: ['couple'], totalMin: 100000 }, { companion: 'couple' }), ['カップル・夫婦向き']);

// --- 予算：何泊の金額かを書く（予算内なら必ず。「上限なし」・未指定では出さない）。
// 以前は予算の8割以下の時だけだったが、指定した条件は理由に書く方針にした（2026-12-29） ---
assert.deepEqual(texts({ totalMin: 76000 }, { budget: '120000' }), ['最安プランなら3泊で約7.6万円から']);
assert.deepEqual(texts({ totalMin: 110000 }, { budget: '120000' }), ['最安プランなら3泊で約11万円から']);
assert.deepEqual(texts({ totalMin: 130000 }, { budget: '120000' }), []);
assert.deepEqual(texts({ totalMin: 76000 }, { budget: '999999999' }), []);

// --- 理由が3つに満たないときの補い ---
// 直行便で行ける時は移動の短さを書く
assert.deepEqual(
  texts({ best_months: [6], flight_hours: '約5時間（成田・関西直行便）', totalMin: 100000 }, {}),
  ['6月はベストシーズン', '日本から直行便で約5時間']
);
assert.deepEqual(texts({ flight_hours: '約7〜8時間（直行便）、乗継便の場合は12〜14時間', totalMin: 100000 }, {}), ['日本から直行便で約7〜8時間']);
// 乗り継ぎや船が要る長い移動は、選ぶ理由にならないので書かない（以前は「片道約14〜16時間」が理由として出ていた）
assert.deepEqual(texts({ flight_hours: '約14〜16時間（ホーチミン経由、シアヌークビルから船で約1時間）', totalMin: 100000 }, {}), []);
assert.deepEqual(texts({ flight_hours: '約7〜8時間（デンパサール直行便）、サヌールから高速ボートで約30分', totalMin: 100000 }, {}), []);
// 選んだ気分以外でも5段階中5の強みがあれば補う（「特にない」で街やビーチの点数しか出ない問題）
assert.deepEqual(
  texts({ tags: { party: 5, island: 5, relax: 3 }, best_months: [6], totalMin: 100000 }, {}),
  ['6月はベストシーズン', 'ナイトライフの充実度は5段階中5']
);

// 5段階中5の強みも無く理由が1つ以下なら、5段階中4の強みで補う（以前は長い乗り継ぎ時間が理由として出ていた島で、理由が空になるのを防ぐ）
assert.deepEqual(
  texts({ tags: { resort: 4, relax: 4, city_base: 4, island: 1 }, best_months: [6], totalMin: 100000 }, {}),
  ['6月はベストシーズン', 'のんびり度は5段階中4']
);
assert.deepEqual(texts({ tags: { resort: 4, relax: 3 }, totalMin: 100000 }, {}), ['リゾート感は5段階中4']);

// --- 第2・第3候補は第1候補との違いを先に書く ---
const top = { totalMin: 150000, beach_visibility: 3, beach_sand: 4 };
assert.deepEqual(
  texts({ totalMin: 98000, best_months: [6], beach_name: 'B', beach_visibility: 5 }, { top }),
  ['第1候補より最安で約5.2万円安い', '6月はベストシーズン', 'Bは砂紋まで見える透明度（5段階中5）']
);
// 差が1万円未満なら書かない
assert.deepEqual(texts({ totalMin: 145000, best_months: [6] }, { top }), ['6月はベストシーズン']);

// --- 波：指定した時、合うビーチなら書く ---
assert.deepEqual(texts({ beach_waves: 'なし', totalMin: 100000 }, { waves: 'なし' }), ['ビーチは波が穏やか']);
assert.deepEqual(texts({ beach_waves: 'あり', totalMin: 100000 }, { waves: 'あり' }), ['ビーチは波がある']);
assert.deepEqual(texts({ beach_waves: 'あり', totalMin: 100000 }, { waves: 'なし' }), []);
assert.deepEqual(texts({ beach_waves: 'なし', totalMin: 100000 }, {}), []);

// --- 指定した条件（気分・食事・同行者・季節・波・予算）に合うものは、ビーチの評価などの補いより先に必ず書く（2026-12-29） ---
const many = { tags: { beach: 5, resort: 5 }, best_months: [6], beach_name: 'A', beach_visibility: 5, beach_sand: 5, suited_for: ['couple'], totalMin: 50000 };
// 指定した条件が3つ以下なら、残りをビーチの評価などで埋めて3つ
assert.deepEqual(
  texts(many, { tag1: 'beach', tag2: 'resort' }),
  ['ビーチの充実度・リゾート感ともに5段階中5', '6月はベストシーズン', 'Aは砂紋まで見える透明度（5段階中5）']
);
// 4つなら4つとも書く（ビーチの評価は入れない）
assert.deepEqual(
  texts(many, { tag1: 'beach', tag2: 'resort', companion: 'couple', budget: '100000' }),
  ['ビーチの充実度・リゾート感ともに5段階中5', 'カップル・夫婦向き', '6月はベストシーズン', '最安プランなら3泊で約5万円から']
);
// 5つ以上なら同行者と季節（さらに波）を1行にまとめて4行に収める
assert.deepEqual(
  texts({ ...many, tags: { ...many.tags, food_variety: 1 }, beach_waves: 'なし' }, { tag1: 'beach', tag2: 'resort', companion: 'couple', budget: '100000', food: true, waves: 'なし' }),
  ['ビーチの充実度・リゾート感ともに5段階中5', 'レストランやカフェの選択肢が多い', 'カップル・夫婦向き・6月はベストシーズン・ビーチは波が穏やか', '最安プランなら3泊で約5万円から']
);
// 第2・第3候補の「第1候補より安い」は先頭に残す。指定した条件と合わせて4行を超える時は同行者と季節をまとめる
assert.deepEqual(
  texts(many, { tag1: 'beach', tag2: 'resort', companion: 'couple', budget: '100000', top: { totalMin: 90000 } }),
  ['第1候補より最安で約4万円安い', 'ビーチの充実度・リゾート感ともに5段階中5', 'カップル・夫婦向き・6月はベストシーズン', '最安プランなら3泊で約5万円から']
);
// 第1候補は決め手（ctx.decisive）を先頭に置き、同じ内容の理由は省く。指定した条件は落とさない
assert.deepEqual(
  texts(many, { tag1: 'beach', tag2: 'resort', companion: 'couple', budget: '100000',
    decisive: { categories: ['tag1', 'tag2'], text: 'ビーチの充実度・リゾート感ともに5段階中5で候補の中でいちばん高い' } }),
  ['ビーチの充実度・リゾート感ともに5段階中5で候補の中でいちばん高い', 'カップル・夫婦向き', '6月はベストシーズン', '最安プランなら3泊で約5万円から']
);
// 決め手のほかに指定した条件が1つだけなら、補いで3つにする
assert.deepEqual(
  texts(many, { tag1: 'beach', tag2: 'resort', decisive: { categories: ['tag1', 'tag2'], text: '決め手' } }),
  ['決め手', '6月はベストシーズン', 'Aは砂紋まで見える透明度（5段階中5）']
);

// 結果画面では理由を「、」でつないで1文にするので、1つの理由の中に「、」を入れない。宣伝調の言い回しも残っていない
const full = { tags: { beach: 5, relax: 4, party: 5, food_market: 1, food_seafood: 1 }, best_months: [12, 1, 2, 6], beach_name: 'A', beach_visibility: 5, beach_sand: 5, beach_underwater: 4, suited_for: ['couple'], flight_hours: '約5時間（成田・関西直行便）', totalMin: 50000 };
[['beach', 'relax'], ['beach', 'activity'], ['city_base', 'party'], ['', '']].forEach(([tag1, tag2]) => {
  texts(full, { tag1, tag2, budget: '100000', companion: 'couple', food: true, top: { totalMin: 90000 } }).forEach(t => {
    assert.ok(!t.includes('、'), t);
    assert.ok(!/ならここ|楽しめる|魅力|ちょうどいい|かなり高め|おすすめ/.test(t), t);
  });
});

// --- 第1候補の決め手（第2候補との比較） ---
const dfCtx = { tag1: 'beach', tag2: 'relax', nights: 3, companion: '', companionLabelMap };
// 気分の点数で決まった時は、どの点数かを書く
assert.deepEqual(
  decidingFactor({ tags: { beach: 5, relax: 5 }, tagScore: 10, inSeason: true, totalMin: 90000 }, { tagScore: 9, inSeason: true }, dfCtx),
  { categories: ['tag1', 'tag2'], text: 'ビーチの充実度・のんびり度ともに5段階中5で候補の中でいちばん高い' }
);
// 気分の点数が並んで金額で決まった時は、金額も書く。1つの理由の中に「、」を入れない
assert.deepEqual(
  decidingFactor({ tags: { beach: 5, relax: 5 }, tagScore: 10, inSeason: true, totalMin: 73500 }, { tagScore: 10, inSeason: true }, dfCtx),
  { categories: ['budget', 'tag1', 'tag2'], text: 'ビーチの充実度・のんびり度ともに5段階中5の候補の中でいちばん安く行ける（3泊で約7.4万円から）' }
);
// 気分の点数が4未満のタグがあれば、低い点数を決め手として書かない（4以上のタグは別の理由として残す）
assert.deepEqual(
  decidingFactor({ tags: { beach: 4, activity: 2 }, tagScore: 6, inSeason: true, totalMin: 90000 }, { tagScore: 5, inSeason: true }, { ...dfCtx, tag2: 'activity' }),
  { categories: [], text: '選んだ気分の点数の合計が候補の中でいちばん高い' }
);
// 気分を選んでいない時（季節は次の理由で書くので、決め手には入れない）
assert.deepEqual(
  decidingFactor({ tagScore: null, inSeason: true, totalMin: 73500 }, { tagScore: null, inSeason: true }, { ...dfCtx, tag1: '', tag2: '' }),
  { categories: ['budget'], text: '候補の中でいちばん安く行ける（3泊で約7.4万円から）' }
);
assert.deepEqual(
  decidingFactor({ matchesCompanion: true, tagScore: null }, { matchesCompanion: false, tagScore: null }, { ...dfCtx, tag1: '', companion: 'couple' }),
  { categories: ['companion'], text: 'カップル・夫婦向きの条件を満たしている' }
);
assert.equal(decidingFactor({ tagScore: 10 }, undefined, dfCtx), null);

// --- 食事の言葉で探した時（ctx.food）は、食事を楽しめる島にその理由を出す（2026-12-29） ---
// 食事は3つの軸（food_market 屋台・ナイトマーケット／food_seafood 新鮮な魚介／food_variety レストラン・カフェ）。
// 当てはまる軸だけを具体的に書く（2026-12-29 見直し）
const foodText = (tags) => texts({ tags, totalMin: 100000 }, { food: true });
assert.deepEqual(foodText({ food_market: 1 }), ['ナイトマーケットや屋台で食べ歩きができる']);
assert.deepEqual(foodText({ food_seafood: 1 }), ['新鮮な魚介料理の店がある']);
assert.deepEqual(foodText({ food_variety: 1 }), ['レストランやカフェの選択肢が多い']);
// 2つなら1行につなげる（結果画面では理由を「、」でつなぐので、1つの理由の中には「、」を入れない）
assert.deepEqual(foodText({ food_market: 1, food_seafood: 1 }), ['ナイトマーケットや屋台で食べ歩きができ新鮮な魚介料理の店もある']);
assert.deepEqual(foodText({ food_market: 1, food_variety: 1 }), ['ナイトマーケットや屋台で食べ歩きができレストランやカフェの選択肢も多い']);
assert.deepEqual(foodText({ food_seafood: 1, food_variety: 1 }), ['新鮮な魚介料理の店がありレストランやカフェの選択肢も多い']);
// 3つとも当てはまる時は短くまとめる
assert.deepEqual(foodText({ food_market: 1, food_seafood: 1, food_variety: 1 }), ['ナイトマーケット・海鮮・レストランと食事の選択肢が多い']);
// 食事の言葉が無い時、どの軸も0の時は出さない
assert.deepEqual(texts({ tags: { food_market: 1 }, totalMin: 100000 }, {}), []);
assert.deepEqual(foodText({ food_market: 0, food_seafood: 0, food_variety: 0 }), []);
// 食事で並べ替えた結果、第1候補だけが食事を楽しめる島なら、それを決め手にする
assert.deepEqual(
  decidingFactor({ tags: { food_seafood: 1 }, tagScore: null, totalMin: 90000 }, { tags: { food_market: 0, food_seafood: 0, food_variety: 0 }, tagScore: null }, { ...dfCtx, tag1: '', tag2: '', food: true }),
  { categories: ['food'], text: '候補の中で屋台・海鮮・飲食店のどれかがある島' }
);
// 両方とも食事を楽しめるなら、いつもの決め手
assert.equal(
  decidingFactor({ tags: { food_market: 1 }, tagScore: null, totalMin: 90000 }, { tags: { food_variety: 1 }, tagScore: null }, { ...dfCtx, tag1: '', tag2: '', food: true }).categories[0],
  'budget'
);

console.log('All recommendation-reasons tests passed.');

// --- 年越し（theme=newyear）：点数の根拠を書く。2点は季節の行と同じ話なので季節の行は出さない（2027-01-01） ---
{
  const nyCtx = Object.assign({}, baseCtx, { currentMonth: 1, theme: 'newyear' });
  const event = { name: 'X', best_months: [12, 1, 2], ratings: { newyear: 3 }, rating_notes: { newyear: 'パトンビーチで年越しのカウントダウン花火が上がる' }, tags: {}, totalMin: 100000 };
  const season = { name: 'Y', best_months: [12, 1, 2], ratings: { newyear: 2 }, tags: {}, totalMin: 100000 };
  const none = { name: 'Z', best_months: [1, 2, 3], ratings: { newyear: 1 }, tags: {}, totalMin: 100000 };
  const texts = d => computeRecommendationReasons(d, nyCtx).map(r => r.text);
  assert.equal(texts(event)[0], 'パトンビーチで年越しのカウントダウン花火が上がる');
  assert.ok(texts(event).includes('1月はベストシーズン（12〜2月）'));
  assert.equal(texts(season)[0], '12月と1月はどちらもベストシーズン');
  assert.ok(!texts(season).some(t => t.startsWith('1月はベストシーズン')));
  assert.equal(texts(none)[0], '1月はベストシーズン（1〜3月）');
  // theme が無ければ基準の行は出ない
  assert.ok(!computeRecommendationReasons(season, Object.assign({}, nyCtx, { theme: '' })).some(r => r.text.includes('どちらも')));
  const dfNy = Object.assign({}, nyCtx);
  assert.deepEqual(decidingFactor(event, season, dfNy), { categories: ['theme', 'season'], text: '候補の中で年越しのカウントダウンや花火がある島' });
  assert.deepEqual(decidingFactor(season, none, dfNy), { categories: ['theme', 'season'], text: '候補の中で12月と1月がどちらもベストシーズンの島' });
}

// --- バレンタイン（theme=valentine）：3点はまとめで挙げた理由（rating_notes.couple）を書き、2点は季節の行だけ（2027-01-01） ---
{
  const vCtx = Object.assign({}, baseCtx, { currentMonth: 2, theme: 'valentine' });
  const couple = { name: 'X', best_months: [12, 1, 2, 3], ratings: { valentine: 3 }, rating_notes: { couple: 'スカイブリッジから夕暮れのアンダマン海を一望できる' }, tags: {}, totalMin: 100000 };
  const season = { name: 'Y', best_months: [1, 2], ratings: { valentine: 2 }, tags: {}, totalMin: 100000 };
  const off = { name: 'Z', best_months: [6, 7], ratings: { valentine: 0 }, tags: {}, totalMin: 100000 };
  const texts = d => computeRecommendationReasons(d, vCtx).map(r => r.text);
  assert.equal(texts(couple)[0], 'カップル向けのまとめで選んだ島（スカイブリッジから夕暮れのアンダマン海を一望できる）');
  assert.ok(texts(couple).includes('2月はベストシーズン（12〜3月）'));
  assert.equal(texts(season)[0], '2月はベストシーズン（1〜2月）');
  assert.ok(!texts(season).some(t => t.startsWith('カップル')));
  assert.deepEqual(decidingFactor(couple, season, vCtx), { categories: ['theme', 'season'], text: '候補の中でカップル向けのまとめで選んだ島' });
  assert.deepEqual(decidingFactor(season, off, vCtx), { categories: ['theme', 'season'], text: '候補の中で2月がベストシーズンの島' });
  // ハロウィンは3点の島が無いので、2点は10月の季節の行だけ
  const h = { name: 'H', best_months: [10], ratings: { halloween: 2 }, tags: {}, totalMin: 100000 };
  assert.equal(computeRecommendationReasons(h, Object.assign({}, baseCtx, { currentMonth: 10, theme: 'halloween' }))[0].text, '10月はベストシーズン');
}
