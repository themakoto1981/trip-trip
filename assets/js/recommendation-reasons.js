(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.computeRecommendationReasons = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function computeRecommendationReasons(d, ctx) {
    var reasons = [];

    // 「島」はこのサイトの全候補が常に当てはまる属性なので、理由としては出さない
    if (ctx.tag1 && ctx.tag1 !== 'island' && d.tags && d.tags[ctx.tag1] >= 4) {
      reasons.push(ctx.tagLabelMap[ctx.tag1] + 'との相性が高い');
    }
    if (ctx.tag2 && ctx.tag2 !== 'island' && d.tags && d.tags[ctx.tag2] >= 4) {
      reasons.push(ctx.tagLabelMap[ctx.tag2] + 'との相性が高い');
    }
    if (d.best_months && d.best_months.indexOf(ctx.currentMonth) !== -1) {
      reasons.push('この時期がベストシーズン');
    }
    if (d.beach_visibility !== null && d.beach_visibility !== undefined && d.beach_visibility >= 4) {
      reasons.push('海の透明度が高い');
    }
    if (d.beach_sand !== null && d.beach_sand !== undefined && d.beach_sand >= 4) {
      reasons.push('白砂のビーチ');
    }
    if (ctx.companion && d.suited_for && d.suited_for.indexOf(ctx.companion) !== -1) {
      reasons.push(ctx.companionLabelMap[ctx.companion] + '旅行に向いている');
    }
    if (ctx.budget && ctx.budget !== '999999999' && d.totalMin <= parseInt(ctx.budget, 10) * 0.8) {
      reasons.push('予算に余裕あり');
    }

    return reasons.slice(0, 3);
  }

  return computeRecommendationReasons;
});
