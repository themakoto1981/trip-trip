// 記事の旅程を、選んだ泊数に合わせて伸び縮みさせる（post.html の右上「東京発・◯泊」から使う、2027-01-02）
// 旅程の日を「行きの移動日」「島で過ごす日」「帰りの移動日」に分け、島で過ごす日だけを足し引きする。
// 足す日は、まだ旅程に出ていないスポットへ出かける日と、ホテルやビーチでゆっくり休む日を交互に入れる。
// 島で過ごす日が2日より少なくなる泊数（CLAUDE.md「丸2日は楽しめる」）には縮めない
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TripStretch = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var MIN_STAY_DAYS = 2;
  var MAX_EXTRA_NIGHTS = 3;
  // この言葉がある日は移動日として扱い、足し引きしない。「ツアーに出発（…）」の「発（」は移動ではないので除く
  var TRAVEL_RE = /[^出]発（|空港|チェックアウト|チェックイン|港発|桟橋発|港へ|桟橋へ|船着場|発の(?:船|高速船|フェリー|バス|ミニバン|スピードボート)|国内線|乗り継|乗継/;

  function isStayDay(day) {
    if (day.label.indexOf('終日フリー') !== -1) { return true; }
    if (/(機内泊|帰国日)/.test(day.label)) { return false; }
    return !day.items.some(function (it) { return TRAVEL_RE.test(it.text); });
  }

  // 島で過ごす日の位置。行きと帰りの移動日の間にあるものだけ（途中の島の移動日は動かさない）
  function stayIndexes(days) {
    var idx = [];
    days.forEach(function (d, i) { if (isStayDay(d)) { idx.push(i); } });
    return idx;
  }

  // 元の泊数 base から縮められる・伸ばせる範囲。島で過ごす日が1日も無い旅程は null（伸び縮み対象外）
  function range(days, base) {
    var stays = stayIndexes(days).length;
    if (!stays) { return null; }
    return { min: base - Math.max(0, stays - MIN_STAY_DAYS), max: base + MAX_EXTRA_NIGHTS };
  }

  function relabel(label, n) {
    return label.replace(/^\d+日目/, n + '日目');
  }

  // 旅程にまだ出ていないスポット（ビーチ・見どころ。宿は除く）
  function unusedSpots(days, spots) {
    var text = days.map(function (d) { return d.label + d.items.map(function (it) { return it.text; }).join(''); }).join('');
    return (spots || []).filter(function (s) {
      return s && s.name && s.type !== 'hotel' && (s.category === 'beach' || s.category === 'spot') && text.indexOf(s.name) === -1;
    });
  }

  function item(time, text) {
    return { html: time + '　' + text, text: time + '　' + text, added: true };
  }
  function spotDay(spot) {
    return {
      label: '日目（終日フリー）',
      added: true,
      items: [
        item('09:00', spot.name + 'へ' + (spot.desc ? '。' + spot.desc : '')),
        item('13:00', 'ランチのあと、ホテルに戻ってひと休み'),
        item('18:00', 'ホテル近くのレストランで夕食')
      ]
    };
  }
  function restDay() {
    return {
      label: '日目（ホテルでゆっくり）',
      added: true,
      items: [
        item('09:00', 'ホテルでゆっくり朝食'),
        item('10:30', 'ホテルのプールや目の前のビーチでのんびり'),
        item('15:00', 'スパやマッサージで休憩'),
        item('18:00', 'ホテル近くのレストランで夕食')
      ]
    };
  }

  // days: [{ label, items: [{ html, text }] }]、base: 元の泊数、target: 選んだ泊数、spots: spots.yml のその島の一覧
  // 戻り値：伸び縮みした days（範囲外の target は範囲内に丸める）。伸び縮みできない旅程は null
  function stretch(days, base, target, spots) {
    var r = range(days, base);
    if (!r) { return null; }
    var n = Math.max(r.min, Math.min(r.max, target));
    var out = days.slice();
    var stays = stayIndexes(days);
    if (n < base) {
      // 後ろの「島で過ごす日」から減らす（「終日フリー」の日を先に）
      var removable = stays.slice().sort(function (a, b) {
        var fa = days[a].label.indexOf('終日フリー') !== -1 ? 1 : 0;
        var fb = days[b].label.indexOf('終日フリー') !== -1 ? 1 : 0;
        return fb - fa || b - a;
      }).slice(0, base - n);
      out = days.filter(function (d, i) { return removable.indexOf(i) === -1; });
    } else if (n > base) {
      var pool = unusedSpots(days, spots);
      var extra = [];
      for (var k = 0; k < n - base; k++) {
        // スポットの日から始めて、休む日と交互に。スポットが足りなければ休む日
        var useSpot = k % 2 === 0 && pool.length;
        extra.push(useSpot ? spotDay(pool.shift()) : restDay());
      }
      var at = stays[stays.length - 1] + 1;
      out = days.slice(0, at).concat(extra, days.slice(at));
    }
    return out.map(function (d, i) {
      var label = d.added ? (i + 1) + d.label : relabel(d.label, i + 1);
      return { label: label, items: d.items, added: !!d.added };
    });
  }

  return { isStayDay: isStayDay, range: range, stretch: stretch, MAX_EXTRA_NIGHTS: MAX_EXTRA_NIGHTS };
});
