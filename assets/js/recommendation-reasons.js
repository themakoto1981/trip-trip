(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.computeRecommendationReasons = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  // 理由文は宣伝調にせず、destinations.yml にある事実（評価の点数・月・金額など）だけを書く（2026-12-27）
  function rated(v) { return v !== null && v !== undefined && v >= 4; }

  function computeRecommendationReasons(d, ctx) {
    var reasons = [];

    // 「島」はこのサイトの全候補が常に当てはまる属性なので、理由としては出さない
    [['tag1', ctx.tag1], ['tag2', ctx.tag2]].forEach(function (t) {
      var tag = t[1];
      if (tag && tag !== 'island' && d.tags && rated(d.tags[tag])) {
        reasons.push({ category: t[0], text: ctx.tagLabelMap[tag] + 'の評価が5段階中' + d.tags[tag] });
      }
    });
    if (d.best_months && d.best_months.indexOf(ctx.currentMonth) !== -1) {
      reasons.push({ category: 'season', text: ctx.currentMonth + '月はベストシーズン' });
    }
    if (rated(d.beach_visibility)) {
      reasons.push({ category: 'visibility', text: '海の透明度は5段階中' + d.beach_visibility });
    }
    if (rated(d.beach_sand)) {
      reasons.push({ category: 'sand', text: '砂浜の美しさは5段階中' + d.beach_sand });
    }
    if (ctx.companion && d.suited_for && d.suited_for.indexOf(ctx.companion) !== -1) {
      reasons.push({ category: 'companion', text: ctx.companionLabelMap[ctx.companion] + '向き' });
    }
    if (ctx.budget && ctx.budget !== '999999999' && d.totalMin <= parseInt(ctx.budget, 10) * 0.8) {
      reasons.push({ category: 'budget', text: '最安プランなら約' + Math.round(d.totalMin / 1000) / 10 + '万円から' });
    }
    // 理由が1つ以下だと「今がベストシーズン。」だけのような中身の薄い1行になるので、移動時間で補う
    if (reasons.length < 2 && d.flight_hours) {
      var hours = d.flight_hours.split('、')[0];
      // かっこの中の「、」で切れた時は、かっこを閉じる（例：約10〜12時間（バンコク経由）
      if (hours.indexOf('（') !== -1 && hours.indexOf('）') === -1) { hours += '）'; }
      reasons.push({ category: 'access', text: '日本から片道' + hours });
    }

    return reasons.slice(0, 3);
  }

  return computeRecommendationReasons;
});
