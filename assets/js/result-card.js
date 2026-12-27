// 検索結果カードの記号的な表示（予算3行・海の★1本・ハッシュタグ）に使う値の計算（2026-12-27）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ResultCard = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  // 記事の予算カード（post.html の buildBudgetTiers）と同じ計算。泊数は検索した泊数
  function tierTotals(d, nights) {
    return {
      yasu: d.flight_min + (d.yasu_hotel + d.yasu_transport + d.yasu_food) * nights,
      yuru: d.flight_max + (d.yuru_hotel + d.yuru_transport + d.yuru_food) * nights,
      ragu: d.flight_max + (d.ragu_hotel + d.ragu_transport + d.ragu_food) * nights
    };
  }

  // 海の透明度・水中の美しさ・砂浜の美しさのうち、評価済みの項目の平均（未確認は入れない）
  function seaRating(d) {
    var vals = [d.beach_visibility, d.beach_underwater, d.beach_sand].filter(function (v) { return v !== null && v !== undefined; });
    if (vals.length === 0) { return null; }
    var avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
    return { stars: Math.round(avg), average: Math.round(avg * 10) / 10, count: vals.length };
  }

  // [12, 1, 2] → 「12〜2月」
  function monthRanges(months) {
    var has = {};
    months.forEach(function (m) { has[m] = true; });
    if (months.length >= 12) { return '通年'; }
    var ranges = [];
    for (var m = 1; m <= 12; m++) {
      if (!has[m] || has[m === 1 ? 12 : m - 1]) { continue; }
      var end = m;
      while (has[end === 12 ? 1 : end + 1]) { end = end === 12 ? 1 : end + 1; }
      ranges.push(end === m ? m + '月' : m + '〜' + end + '月');
    }
    return ranges.join('・');
  }

  // 国・選んだ気分・季節・波。ハッシュタグなので括弧書きと空白は落とす
  function hashtags(d, ctx) {
    var tags = [d.country];
    if (ctx.moodLabel) { tags.push(ctx.moodLabel.replace(/[（(].*?[）)]/g, '')); }
    if (d.inSeason) {
      tags.push(ctx.currentMonth + '月がベストシーズン');
    } else if (d.best_months && d.best_months.length) {
      tags.push('ベストシーズンは' + monthRanges(d.best_months));
    }
    if (d.beach_waves) { tags.push('波' + d.beach_waves); }
    return tags.map(function (t) { return t.replace(/\s/g, ''); });
  }

  return { tierTotals: tierTotals, seaRating: seaRating, hashtags: hashtags };
});
