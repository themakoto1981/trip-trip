import assert from 'node:assert/strict';
import computeRecommendationReasons from '../assets/js/recommendation-reasons.js';

const tagLabelMap = { beach: '透明な海', resort: 'リゾート' };
const companionLabelMap = { couple: 'カップル・夫婦' };
const baseCtx = { tag1: null, tag2: null, currentMonth: 6, companion: null, budget: null, tagLabelMap, companionLabelMap };

// 1. 選択タグとの相性（両方該当）
assert.deepEqual(
  computeRecommendationReasons(
    { tags: { beach: 5, resort: 4 }, totalMin: 100000 },
    { ...baseCtx, tag1: 'beach', tag2: 'resort' }
  ),
  ['透明な海との相性が高い', 'リゾートとの相性が高い']
);

// d.tags が無い候補でも例外にならず空配列
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 100000 }, { ...baseCtx, tag1: 'beach' }),
  []
);

// 2. ベストシーズン（best_months が無い候補はスキップ）
assert.deepEqual(
  computeRecommendationReasons({ best_months: [6, 7], totalMin: 100000 }, baseCtx),
  ['この時期がベストシーズン']
);
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 100000 }, baseCtx),
  []
);

// 4-5. ビーチ評価（レビュー指摘：「海の透明度」はbeach_visibility。beach_underwaterはサンゴ・魚の豊富さで別物）
assert.deepEqual(
  computeRecommendationReasons({ beach_visibility: 4, beach_sand: 5, totalMin: 100000 }, baseCtx),
  ['海の透明度が高い', '白砂のビーチ']
);
assert.deepEqual(
  computeRecommendationReasons({ beach_visibility: 3, beach_sand: null, totalMin: 100000 }, baseCtx),
  []
);
// beach_underwater（サンゴ・魚）が高くてもbeach_visibility（透明度）が低ければ「海の透明度が高い」は出ない
assert.deepEqual(
  computeRecommendationReasons({ beach_visibility: 2, beach_underwater: 5, totalMin: 100000 }, baseCtx),
  []
);

// 6. 同行者タイプ
assert.deepEqual(
  computeRecommendationReasons(
    { suited_for: ['couple', 'family'], totalMin: 100000 },
    { ...baseCtx, companion: 'couple' }
  ),
  ['カップル・夫婦旅行に向いている']
);

// 7. 予算（空文字のときは発火しない）
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 70000 }, { ...baseCtx, budget: '100000' }),
  ['予算に余裕あり']
);
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 70000 }, { ...baseCtx, budget: '' }),
  []
);
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 90000 }, { ...baseCtx, budget: '100000' }),
  []
);
// レビュー指摘：「上限なし」（検索パネルのbudgetLabelMapの999999999）を選んだときは、
// 予算を指定していないのと同じ扱いにする（毎回「予算に余裕あり」が出てしまわないように）
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 999999000 }, { ...baseCtx, budget: '999999999' }),
  []
);

// 4件以上該当する場合は3件に切り詰める
assert.deepEqual(
  computeRecommendationReasons(
    {
      tags: { beach: 5, resort: 5 },
      best_months: [6],
      beach_underwater: 5,
      beach_sand: 5,
      suited_for: ['couple'],
      totalMin: 50000
    },
    { tag1: 'beach', tag2: 'resort', currentMonth: 6, companion: 'couple', budget: '100000', tagLabelMap, companionLabelMap }
  ).length,
  3
);

// 「島」タグはこのサイトの全候補が常に該当する（差別化にならない）ため、理由としては出さない
const tagLabelMapWithIsland = { ...tagLabelMap, island: '島' };
assert.deepEqual(
  computeRecommendationReasons(
    { tags: { island: 5, resort: 5 }, totalMin: 100000 },
    { ...baseCtx, tag1: 'island', tag2: 'resort', tagLabelMap: tagLabelMapWithIsland }
  ),
  ['リゾートとの相性が高い']
);
assert.deepEqual(
  computeRecommendationReasons(
    { tags: { island: 5 }, totalMin: 100000 },
    { ...baseCtx, tag1: 'island', tag2: null, tagLabelMap: tagLabelMapWithIsland }
  ),
  []
);

console.log('All recommendation-reasons tests passed.');
