(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.computeRecommendationReasons = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  // 理由文は宣伝調にせず、destinations.yml にある事実（評価の点数・月・金額など）だけを書く（2026-12-27）。
  // ただし点数の羅列だけだと無機質で中身が伝わらないので、ビーチは評価基準の中身（どう見えるか）とビーチ名で書く。
  // 結果画面では理由を「、」でつないで1文にするため、1つの理由の中には「、」を入れない
  function rated(v) { return v !== null && v !== undefined && v >= 4; }
  function man(yen) { return Math.round(yen / 1000) / 10 + '万円'; }

  // タグ（destinations.yml の tags）の点数は「その島がその気分にどれだけ合うか」の5段階。
  // beach は透明度の評価ではないので「透明」とは書かない（カードの透明度★と矛盾して見えるため）
  var TAG_LABELS = {
    beach: 'ビーチの充実度', relax: 'のんびり度', resort: 'リゾート感', activity: 'アクティビティの充実度',
    party: 'ナイトライフの充実度', city_base: '街の便利さ', sightseeing: '観光スポットの多さ', island: '離島らしさ'
  };
  var TRAIT_ORDER = ['beach', 'relax', 'activity', 'resort', 'sightseeing', 'party', 'city_base'];

  // 評価基準（results.html の RUBRIC）を短くした言い方
  var BEACH = {
    visibility: { 5: '砂紋まで見える透明度（5段階中5）', 4: '底がはっきり見える透明度（5段階中4）' },
    sand: { 5: '白くパウダー状の砂浜（5段階中5）', 4: '明るい色の細かい砂浜（5段階中4）' },
    underwater: { 5: 'サンゴが広く群生し魚も多い（水中の美しさ5段階中5）', 4: 'サンゴも魚も多い（水中の美しさ5段階中4）' }
  };

  function chosenTags(ctx) {
    var tags = [];
    [ctx.tag1, ctx.tag2].forEach(function (t) {
      // 「島」はほとんどの候補が5なので補いには使わないが、選んだ気分（離島でのんびり等）に含まれる時は順位の根拠なので出す
      if (t && TAG_LABELS[t] && tags.indexOf(t) === -1) { tags.push(t); }
    });
    return tags;
  }

  // 選んだ気分のタグの点数を1行にまとめる。minScore 未満のタグは省く
  function tagSummary(d, ctx, minScore) {
    var tags = chosenTags(ctx).filter(function (t) {
      return d.tags && d.tags[t] !== undefined && d.tags[t] >= minScore;
    });
    if (tags.length === 0) { return null; }
    var a = tags[0], sa = d.tags[a];
    if (tags.length === 1) { return TAG_LABELS[a] + 'は5段階中' + sa; }
    var b = tags[1], sb = d.tags[b];
    if (sa === sb) { return TAG_LABELS[a] + '・' + TAG_LABELS[b] + 'ともに5段階中' + sa; }
    return TAG_LABELS[a] + sa + '・' + TAG_LABELS[b] + sb + '（5段階）';
  }

  // [12, 1, 2] → 「12〜2月」、[5, 6, 9, 10] → 「5〜6月・9〜10月」
  function monthRanges(months) {
    var has = {};
    months.forEach(function (m) { has[m] = true; });
    if (months.length >= 12) { return '通年'; }
    var ranges = [];
    for (var m = 1; m <= 12; m++) {
      var prev = m === 1 ? 12 : m - 1;
      if (!has[m] || has[prev]) { continue; }
      var end = m;
      while (has[end === 12 ? 1 : end + 1]) { end = end === 12 ? 1 : end + 1; }
      ranges.push(end === m ? m + '月' : m + '〜' + end + '月');
    }
    return ranges.join('・');
  }

  // 直行便だけで着く行き先の移動時間（乗り継ぎ・船が要る長い移動は選ぶ理由にならないので null）
  function directAccess(flightHours) {
    var m = (flightHours || '').match(/^約([\d〜時間分]+)（[^）]*直行便）(、乗継便の場合.*)?$/);
    return m ? '日本から直行便で約' + m[1] : null;
  }

  function hasFood(d) {
    return !!(d.tags && (d.tags.food_market || d.tags.food_seafood || d.tags.food_variety));
  }

  function foodSummary(d) {
    if (!hasFood(d)) { return null; }
    var m = d.tags.food_market, s = d.tags.food_seafood, v = d.tags.food_variety;
    if (m && s && v) { return 'ナイトマーケット・海鮮・レストランと食事の選択肢が豊富'; }
    var enjoy = [];
    if (m) { enjoy.push('ナイトマーケットや屋台の食べ歩き'); }
    if (s) { enjoy.push('新鮮な魚介'); }
    if (!enjoy.length) { return 'レストランやカフェの選択肢が多い'; }
    return v
      ? enjoy.join('と') + 'を楽しめ、レストランやカフェの選択肢も多い'
      : enjoy.join('と') + 'を楽しめる';
  }

  function computeRecommendationReasons(d, ctx) {
    var nights = ctx.nights || 3;
    var activityMood = ctx.tag1 === 'activity' || ctx.tag2 === 'activity';
    var picked = [];

    // 第2・第3候補は、第1候補との違いを先に書く
    if (ctx.top && ctx.top.totalMin - d.totalMin >= 10000) {
      picked.push({ category: 'compare', text: '第1候補より最安で約' + man(ctx.top.totalMin - d.totalMin) + '安い' });
    }
    var tagText = tagSummary(d, ctx, 4);
    if (tagText) { picked.push({ category: 'tag1', text: tagText }); }
    // 食事の言葉で探した時。当てはまる軸（destinations.yml の food_market/food_seafood/food_variety）だけを書く
    var foodText = ctx.food ? foodSummary(d) : null;
    if (foodText) { picked.push({ category: 'food', text: foodText }); }

    var beach = [];
    var beachOrder = activityMood ? ['underwater', 'visibility', 'sand'] : ['visibility', 'sand', 'underwater'];
    beachOrder.forEach(function (k) {
      var v = d['beach_' + k];
      if (rated(v)) { beach.push({ category: k, text: BEACH[k][v] }); }
    });
    // シュノーケルの気分なら、水中の美しさを季節より先に出す
    if (activityMood && beach.length && beach[0].category === 'underwater') { picked.push(beach.shift()); }

    if (ctx.companion && d.suited_for && d.suited_for.indexOf(ctx.companion) !== -1) {
      picked.push({ category: 'companion', text: ctx.companionLabelMap[ctx.companion] + '向き' });
    }
    if (d.best_months && d.best_months.indexOf(ctx.currentMonth) !== -1) {
      var range = monthRanges(d.best_months);
      picked.push({ category: 'season', text: ctx.currentMonth + '月はベストシーズン' + (d.best_months.length > 1 ? '（' + range + '）' : '') });
    }
    if (ctx.budget && ctx.budget !== '999999999' && d.totalMin <= parseInt(ctx.budget, 10) * 0.8) {
      picked.push({ category: 'budget', text: '最安プランなら' + nights + '泊で約' + man(d.totalMin) + 'から' });
    }
    picked = picked.concat(beach);

    // 3つに満たない時は、選んだ気分以外の強み（5段階中5、理由が1つ以下なら4も）→ 直行便の近さ で補う（中身の薄い1行にしないため）
    if (picked.length < 3 && d.tags) {
      var chosen = chosenTags(ctx);
      var trait = null;
      [5, 4].forEach(function (score) {
        if (trait || (score === 4 && picked.length >= 2)) { return; }
        for (var i = 0; i < TRAIT_ORDER.length && !trait; i++) {
          if (chosen.indexOf(TRAIT_ORDER[i]) === -1 && d.tags[TRAIT_ORDER[i]] === score) { trait = TRAIT_ORDER[i]; }
        }
        if (trait) { picked.push({ category: 'trait', text: TAG_LABELS[trait] + 'は5段階中' + score }); }
      });
    }
    var access = directAccess(d.flight_hours);
    if (picked.length < 3 && access) { picked.push({ category: 'access', text: access }); }

    picked = picked.slice(0, 3);
    // 最初に出てくるビーチの評価にだけビーチ名を付ける
    for (var j = 0; j < picked.length; j++) {
      if (BEACH[picked[j].category]) {
        if (d.beach_name) { picked[j].text = d.beach_name + 'は' + picked[j].text; }
        break;
      }
    }
    return picked;
  }

  function bothRated(d, ctx) {
    var tags = chosenTags(ctx);
    return tags.length > 0 && !!d.tags && tags.every(function (t) { return rated(d.tags[t]); });
  }

  // 第1候補の決め手（第2候補との比較）。results.html の並び順（気分の点数 → 同行者 → 季節 → 最安の目安）に対応する
  function decidingFactor(top, runnerUp, ctx) {
    if (!runnerUp) { return null; }
    if (ctx.food && hasFood(top) && !hasFood(runnerUp)) {
      return { categories: ['food'], text: '候補の中で食事も楽しめる島' };
    }
    if (top.tagScore !== null && runnerUp.tagScore !== null && top.tagScore !== runnerUp.tagScore) {
      // 4未満の点数（例：アクティビティ2）を決め手として見せると的外れに読めるので、その時は合計が高いことだけ書く
      return bothRated(top, ctx)
        ? { categories: ['tag1', 'tag2'], text: tagSummary(top, ctx, 4) + 'で候補の中でいちばん高い' }
        : { categories: [], text: '選んだ気分の点数の合計が候補の中でいちばん高い' };
    }
    if (top.matchesCompanion !== runnerUp.matchesCompanion) {
      return { categories: ['companion'], text: (ctx.companionLabelMap[ctx.companion] || ctx.companion) + '向きの条件を満たしている' };
    }
    if (top.inSeason !== runnerUp.inSeason) {
      return { categories: ['season'], text: '候補の中でこの時期がベストシーズンに当たる' };
    }
    // 気分・同行者・季節が同点の場合、総額の差が実質的な決め手になる。
    // ただし「価格だけで1位が決まった」ように読めないよう、条件が同水準であることを前置きする（2026-12-04、ユーザー指摘）
    var price = 'いちばん安く行ける（' + (ctx.nights || 3) + '泊で約' + man(top.totalMin) + 'から）';
    if (top.tagScore !== null && bothRated(top, ctx)) {
      return { categories: ['budget', 'tag1', 'tag2'], text: tagSummary(top, ctx, 4) + 'の候補の中で' + price };
    }
    if (top.tagScore !== null) {
      return { categories: ['budget'], text: '選んだ気分の点数が並ぶ候補の中で' + price };
    }
    return { categories: ['budget'], text: '候補の中で' + price };
  }

  computeRecommendationReasons.decidingFactor = decidingFactor;
  return computeRecommendationReasons;
});
