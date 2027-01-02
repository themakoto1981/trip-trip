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

  // --- 日帰り（2026-12-28）：拠点の町・島の近くにある島だけを、近い順に出す ---
  // 直線距離。これより遠いと（例：ランカウイ⇔リペ島 57km、チャン島⇔クード島 53km）船の往復で1日が終わってしまう
  var DAYTRIP_KM = 45;
  function distanceKm(a, b) {
    var r = Math.PI / 180;
    var dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function findPlace(list, place) {
    if (!place) { return null; }
    // 「ヤオヤイ」と「ヤオ・ヤイ島」のように、中黒の有無は区別しない
    var key = place.replace(/・/g, '');
    for (var i = 0; i < list.length; i++) { if ((list[i].name || '').replace(/・/g, '').indexOf(key) !== -1) { return list[i]; } }
    return null;
  }
  function dayTripPicks(destinations, satellites, place) {
    var base = findPlace(destinations, place);
    if (!base) { return { base: null, picks: [] }; }
    var picks = destinations.filter(function (d) { return d !== base; }).map(function (d) { return { d: d, satellite: false }; })
      .concat((satellites || []).map(function (d) { return { d: d, satellite: true }; }))
      .filter(function (x) { return typeof x.d.lat === 'number' && typeof x.d.lng === 'number'; })
      .map(function (x) { return { name: x.d.name, url: x.d.url, km: Math.round(distanceKm(base, x.d)), satellite: x.satellite, dest: x.satellite ? null : x.d, fromBase: x.satellite && x.d.base === base.slug }; })
      // 日帰り記事（サテライト）は、拠点の記事が同じなら距離に関係なく出す
      .filter(function (x) { return x.fromBase || x.km <= DAYTRIP_KM; })
      .sort(function (a, b) { return a.km - b.km; });
    return { base: base, picks: picks };
  }
  // 町・島の名前で探した時は、その名前の島を先頭に置く（ほかの並びはそのまま）。
  // 季節や泊数の絞り込みで外れていても、名前で探した島なので pool（絞り込み前の一覧）から戻す
  function placeFirst(list, place, pool) {
    var hit = findPlace(list, place) || findPlace(pool || [], place);
    if (!hit) { return list; }
    return [hit].concat(list.filter(function (d) { return d !== hit; }));
  }

  // 町・島の名前で探した時（2027-01-02、「ピピに行きたい 2月」でチャン島・ホアヒンが第2・第3候補に出ていた）：
  // その島だけを候補にし、近い島を2つ添える（一緒に回る先の候補）。名前の島が無ければ null（いつもの並べ方）
  var NEARBY_COUNT = 2;
  function placePicks(pool, place) {
    var hit = findPlace(pool, place);
    if (!hit) { return null; }
    var hasPos = function (d) { return typeof d.lat === 'number' && typeof d.lng === 'number'; };
    var nearby = hasPos(hit) ? pool.filter(function (d) { return d !== hit && hasPos(d); })
      .map(function (d) { return { dest: d, km: Math.round(distanceKm(hit, d)) }; })
      .sort(function (a, b) { return a.km - b.km; })
      .slice(0, NEARBY_COUNT) : [];
    return { hit: hit, nearby: nearby };
  }

  // 検索ワードごとの基準（「年越し」→ newyear）で探した時は、destinations.yml の ratings.<theme> が高い順に。同じ点数の中の並びは保つ
  function themeFirst(list, theme) {
    if (!theme) { return list; }
    var score = function (d) { return (d.ratings && d.ratings[theme]) || 0; };
    return list.map(function (d, i) { return { d: d, i: i }; })
      .sort(function (x, y) { return score(y.d) - score(x.d) || x.i - y.i; })
      .map(function (x) { return x.d; });
  }

  // 食事の言葉で探した時は、食事を楽しめる島（food_market/food_seafood/food_variety のどれかが1）を前に。それぞれの中の並びは保つ
  function foodFirst(list) {
    var hasFood = function (d) { return !!(d.tags && (d.tags.food_market || d.tags.food_seafood || d.tags.food_variety)); };
    return list.filter(hasFood).concat(list.filter(function (d) { return !hasFood(d); }));
  }

  return { WEAK_SCORE: WEAK_SCORE, filterWeakMatches: filterWeakMatches, longerStayHint: longerStayHint,
    DAYTRIP_KM: DAYTRIP_KM, distanceKm: distanceKm, dayTripPicks: dayTripPicks, placeFirst: placeFirst, placePicks: placePicks, themeFirst: themeFirst,
    foodFirst: foodFirst };
});
