// 記事ページの「東京発／関西発」切り替えの値の扱い（2026-12-27）。
// 選んだ方の行き方・予算・旅程だけを表示し、選択はブラウザ（localStorage）に記憶して次の記事にも引き継ぐ
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Departure = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var STORAGE_KEY = 'tripxtrip.departure';
  var OPTIONS = [['tokyo', '東京発'], ['kansai', '関西発']];

  function normalize(v) { return v === 'kansai' ? 'kansai' : 'tokyo'; }

  // プライベートブラウズ等で localStorage が使えない時も、例外にせず東京発で動かす
  function load(storage) {
    try { return normalize(storage && storage.getItem(STORAGE_KEY)); } catch (e) { return 'tokyo'; }
  }
  function save(storage, dep) {
    try { if (storage) { storage.setItem(STORAGE_KEY, normalize(dep)); } } catch (e) { /* 記憶できなくても切り替え自体は動く */ }
  }

  // data-dep が無い（両方共通の）要素は常に表示、ある要素は選んだ方だけ
  function isVisible(elDep, current) { return !elDep || elDep === current; }

  return { STORAGE_KEY: STORAGE_KEY, OPTIONS: OPTIONS, normalize: normalize, load: load, save: save, isVisible: isVisible };
});
