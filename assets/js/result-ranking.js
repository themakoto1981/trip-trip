// 検索結果の候補の絞り込み（results.html から使う。並び順そのものは results.html の sort のまま）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ResultRanking = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  // 選んだ気分のタグがこの点数以下の候補は「気分に合わない」として外す。
  // 合計点だけで並べると、片方が5でもう片方が2の島（例：パーティの島でチャン島＝パーティ2・島5）が上位に来てしまうため（2026-12-27）
  var WEAK_SCORE = 2;

  function chosenScores(d, tag1, tag2) {
    var t = d.tags || {};
    return [t[tag1] || 0, t[tag2] || 0];
  }
  function isWeak(d, tag1, tag2) {
    return chosenScores(d, tag1, tag2).some(function (v) { return v <= WEAK_SCORE; });
  }
  function score(d, tag1, tag2) {
    var s = chosenScores(d, tag1, tag2);
    return s[0] + s[1];
  }
  function minNights(d) {
    var m = (d.recommended_nights || '').match(/(\d+)/);
    return m ? parseInt(m[1], 10) : null;
  }

  // 気分のタグが弱い候補を外す。全部が弱い時は外さず元の一覧を返す（allWeak で参考表示の注意を出す）
  function filterWeakMatches(list, tag1, tag2) {
    if (!tag1 || !tag2 || list.length === 0) { return { list: list, allWeak: false }; }
    var strong = list.filter(function (d) { return !isWeak(d, tag1, tag2); });
    return strong.length ? { list: strong, allWeak: false } : { list: list, allWeak: true };
  }

  // 泊数が足りないだけで外れた、表示中の1位より気分に合う島（季節が合い、気分のタグも弱くない）を点数の高い順に2つまで。
  // nights はその島すべてに行ける最低泊数
  function longerStayHint(pool, shown, tag1, tag2) {
    if (!tag1 || !tag2) { return null; }
    var best = shown.length ? score(shown[0], tag1, tag2) : -1;
    var better = pool.filter(function (d) {
      return d.tooShort && d.inSeason && !isWeak(d, tag1, tag2) && score(d, tag1, tag2) > best && minNights(d) !== null;
    }).sort(function (a, b) {
      return score(b, tag1, tag2) - score(a, tag1, tag2) || minNights(a) - minNights(b);
    }).slice(0, 2);
    if (better.length === 0) { return null; }
    return {
      nights: Math.max.apply(null, better.map(minNights)),
      names: better.map(function (d) { return d.name; })
    };
  }

  return { WEAK_SCORE: WEAK_SCORE, filterWeakMatches: filterWeakMatches, longerStayHint: longerStayHint };
});
