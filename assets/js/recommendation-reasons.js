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
      reasons.push({ category: 'tag1', text: ctx.tagLabelMap[ctx.tag1] + 'を求めるならここ' });
    }
    if (ctx.tag2 && ctx.tag2 !== 'island' && d.tags && d.tags[ctx.tag2] >= 4) {
      reasons.push({ category: 'tag2', text: ctx.tagLabelMap[ctx.tag2] + 'も楽しめる' });
    }
    if (d.best_months && d.best_months.indexOf(ctx.currentMonth) !== -1) {
      reasons.push({ category: 'season', text: '今がベストシーズン' });
    }
    if (d.beach_visibility !== null && d.beach_visibility !== undefined && d.beach_visibility >= 4) {
      reasons.push({ category: 'visibility', text: '海の透明度はかなり高め' });
    }
    if (d.beach_sand !== null && d.beach_sand !== undefined && d.beach_sand >= 4) {
      reasons.push({ category: 'sand', text: '砂浜の白さも魅力' });
    }
    if (ctx.companion && d.suited_for && d.suited_for.indexOf(ctx.companion) !== -1) {
      reasons.push({ category: 'companion', text: ctx.companionLabelMap[ctx.companion] + 'にちょうどいい' });
    }
    if (ctx.budget && ctx.budget !== '999999999' && d.totalMin <= parseInt(ctx.budget, 10) * 0.8) {
      reasons.push({ category: 'budget', text: '予算にも余裕あり' });
    }

    return reasons.slice(0, 3);
  }

  return computeRecommendationReasons;
});
