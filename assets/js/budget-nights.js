// 予算カードの泊数と合計（post.html から使う）
// 旅程見出しの「X泊Y日（うち機内N泊）」を読み、機内・車中・空港で過ごす夜はホテル代を数えない。
// 移動費・食費はその日も使うので X 泊ぶん数える（2027-01-02、機内泊の夜にもホテル代を足していたのを修正）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BudgetNights = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var AWAY_RE = /うち((?:機内|車中|空港)[^）)]*)/;

  // 見出しから合計泊数と、ホテルに泊まらない夜の数・種類を取り出す。X泊Y日が無ければ null
  function parseHeading(text) {
    var m = (text || '').match(/(\d+)泊(\d+)日/);
    if (!m) { return null; }
    var away = 0;
    var kinds = [];
    var inner = (text.match(AWAY_RE) || [])[1] || '';
    inner.replace(/(機内|車中|空港)(\d+)泊/g, function (_, kind, n) {
      away += parseInt(n, 10);
      if (kinds.indexOf(kind) === -1) { kinds.push(kind); }
      return _;
    });
    return { nights: parseInt(m[1], 10), away: away, awayLabel: kinds.join('・') };
  }

  // cost = { hotel, transport, food }（1泊あたり）
  function total(flight, cost, nights, away) {
    var hotelNights = Math.max(0, nights - (away || 0));
    return flight + cost.hotel * hotelNights + (cost.transport + cost.food) * nights;
  }

  return { parseHeading: parseHeading, total: total };
});
