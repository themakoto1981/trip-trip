// トップページの「行き先を探す」チャット風ポップアップのロジック（画面描画以外の純粋な部分）
// 気分・時期・日数・予算・国の回答を、/results/ が既存で受け取っているURLパラメータに変換する。
// 自由入力はサーバーもAPIも使わず、下のキーワード辞書だけで解釈する（拾えた項目だけステップを飛ばす）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SearchWizard = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var STEPS = ['mood', 'period', 'month', 'nights', 'budget', 'country'];

  // 気分の選択肢。tags は results.html の tag1/tag2（destinations.yml の tags のキー）
  var MOODS = [
    { id: 'beach_relax', label: '海でまったり', tags: ['beach', 'relax'] },
    { id: 'resort_relax', label: 'リゾートでのんびり', tags: ['resort', 'relax'] },
    { id: 'beach_activity', label: 'シュノーケル', tags: ['beach', 'activity'] },
    { id: 'activity_party', label: '夜も盛り上がる', tags: ['activity', 'party'] },
    { id: 'city_sightseeing', label: '街歩き観光', tags: ['city_base', 'sightseeing'] },
    { id: 'resort_sightseeing', label: 'リゾート＋観光', tags: ['resort', 'sightseeing'] },
    { id: 'city_party', label: '夜遊び', tags: ['city_base', 'party'] },
    { id: 'none', label: '特にない', tags: null }
  ];

  var PERIODS = { q1: [1, 2, 3], q2: [4, 5, 6], q3: [7, 8, 9], q4: [10, 11, 12] };

  function monthOptions(period) { return (PERIODS[period] || []).slice(); }

  function periodOfMonth(m) {
    for (var k in PERIODS) { if (PERIODS[k].indexOf(m) !== -1) { return k; } }
    return null;
  }

  function isSkipped(step, a) {
    return step === 'month' && (a.period === 'now' || a.period === 'none');
  }

  // from の次に表示するステップ。答え済み・不要なステップは飛ばすが、最後の国の画面（検索ボタンがある）は必ず出す
  function nextStep(from, a) {
    var start = from === null ? 0 : STEPS.indexOf(from) + 1;
    for (var i = start; i < STEPS.length; i++) {
      var s = STEPS[i];
      if (s === 'country') { return from === 'country' ? null : s; }
      if (a[s] === undefined && !isSkipped(s, a)) { return s; }
    }
    return null;
  }

  // 「戻る」の行き先。答え済みかどうかに関係なく順番どおり1つ前（不要な月の詳細だけ飛ばす）
  function prevStep(from, a) {
    for (var i = STEPS.indexOf(from) - 1; i >= 0; i--) {
      if (!isSkipped(STEPS[i], a)) { return STEPS[i]; }
    }
    return null;
  }

  function stepNumber(step) { return STEPS.indexOf(step) + 1; }

  function assign(a, b) {
    var o = {};
    for (var k in a) { if (Object.prototype.hasOwnProperty.call(a, k)) { o[k] = a[k]; } }
    for (var j in b) { if (Object.prototype.hasOwnProperty.call(b, j)) { o[j] = b[j]; } }
    return o;
  }

  // 回答を反映した新しい回答オブジェクト。時期を変えたら、その範囲外の月は消す
  function answer(a, step, value) {
    var o = assign(a, {});
    o[step] = value;
    if (step === 'period' && typeof o.month === 'number' && monthOptions(value).indexOf(o.month) === -1) {
      delete o.month;
    }
    return o;
  }

  function moodById(id) {
    for (var i = 0; i < MOODS.length; i++) { if (MOODS[i].id === id) { return MOODS[i]; } }
    return null;
  }

  function toQuery(a) {
    var p = [];
    if (typeof a.month === 'number') { p.push('month=' + a.month); }
    p.push('nights=' + (a.nights && a.nights !== 'none' ? a.nights : '3'));
    if (a.budget && a.budget !== 'none') { p.push('budget=' + a.budget); }
    if (a.country && a.country !== 'any') { p.push('country=' + a.country); }
    var mood = moodById(a.mood);
    if (mood && mood.tags) { p.push('tag1=' + mood.tags[0], 'tag2=' + mood.tags[1]); }
    return p.join('&');
  }

  function fromQuery(search) {
    var q = {};
    (search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) { return; }
      var i = kv.indexOf('=');
      q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    var a = {};
    var m = parseInt(q.month, 10);
    if (m >= 1 && m <= 12) { a.period = periodOfMonth(m); a.month = m; }
    if (q.nights) { a.nights = q.nights; }
    if (q.budget) { a.budget = q.budget; }
    if (q.country) { a.country = q.country; }
    if (q.tag1 && q.tag2) {
      for (var j = 0; j < MOODS.length; j++) {
        var t = MOODS[j].tags;
        if (t && ((t[0] === q.tag1 && t[1] === q.tag2) || (t[0] === q.tag2 && t[1] === q.tag1))) { a.mood = MOODS[j].id; }
      }
    }
    return a;
  }

  // --- 自由入力のキーワード辞書 ---
  var COUNTRY_WORDS = [
    ['thailand', ['タイ', 'プーケット', 'サムイ', 'クラビ', 'ピピ', 'パタヤ']],
    ['indonesia', ['インドネシア', 'バリ', 'ロンボク', 'ギリ']],
    ['philippines', ['フィリピン', 'セブ', 'ボラカイ', 'パラワン', 'エルニド', 'ボホール']],
    ['vietnam', ['ベトナム', 'ダナン', 'ニャチャン', 'フーコック']],
    ['malaysia', ['マレーシア', 'ランカウイ', 'ペナン', 'コタキナバル']],
    ['cambodia', ['カンボジア', 'シアヌークビル']]
  ];
  var MOOD_WORDS = {
    beach: ['ビーチ', '海', '透明', '白砂', '島'],
    relax: ['のんびり', 'まったり', 'ゆっくり', '静か', '癒', 'くつろ', '何もしない'],
    resort: ['リゾート', 'ホテル', 'プールヴィラ', 'ヴィラ'],
    activity: ['アクティブ', 'アクティビティ', 'シュノーケ', 'ダイビング', 'マリンスポーツ', 'サーフィン', '遊び'],
    party: ['パーティ', 'クラブ', '盛り上が', '夜遊び', 'ナイトライフ', 'バー'],
    city: ['都会', '街', '都市', 'ショッピング'],
    sightseeing: ['観光', '遺跡', '寺院', '食べ歩き', '世界遺産']
  };
  var BUDGET_OPTIONS = [80000, 120000, 180000, 250000, 400000];

  function toHalfWidth(s) {
    return s.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  }
  function hasAny(text, words) {
    for (var i = 0; i < words.length; i++) { if (text.indexOf(words[i]) !== -1) { return true; } }
    return false;
  }

  function parseMood(t) {
    var f = {};
    for (var k in MOOD_WORDS) { f[k] = hasAny(t, MOOD_WORDS[k]); }
    // 「夜遊び」は party。activity の「遊び」で拾わないよう先に外す
    if (t.indexOf('夜遊び') !== -1 && !hasAny(t.replace(/夜遊び/g, ''), MOOD_WORDS.activity)) { f.activity = false; }
    if (f.party && f.city) { return 'city_party'; }
    if (t.indexOf('夜遊び') !== -1) { return 'city_party'; }
    if (f.party) { return 'activity_party'; }
    if (f.activity) { return 'beach_activity'; }
    if (f.sightseeing && f.resort) { return 'resort_sightseeing'; }
    if (f.sightseeing || f.city) { return 'city_sightseeing'; }
    if (f.resort) { return 'resort_relax'; }
    if (f.beach || f.relax) { return 'beach_relax'; }
    return null;
  }

  function parseBudget(t) {
    var m = t.match(/(\d+)\s*万/);
    if (m) {
      var yen = parseInt(m[1], 10) * 10000;
      for (var i = 0; i < BUDGET_OPTIONS.length; i++) { if (yen <= BUDGET_OPTIONS[i]) { return String(BUDGET_OPTIONS[i]); } }
      return '999999999';
    }
    if (hasAny(t, ['格安', '激安', '最安', '節約', 'バックパック'])) { return '80000'; }
    if (hasAny(t, ['安く', '安い', '安め', 'お手頃', 'リーズナブル'])) { return '120000'; }
    if (hasAny(t, ['贅沢', '高級', 'ラグジュアリー', 'リッチ', 'ご褒美'])) { return '999999999'; }
    return null;
  }

  function parseNights(t) {
    var m = t.match(/(\d+)\s*泊/);
    if (m) {
      var n = parseInt(m[1], 10);
      if (n <= 2) { return '2'; }
      if (n === 3 || n === 4) { return String(n); }
      return '6';
    }
    if (hasAny(t, ['1週間', '一週間', '長期'])) { return '6'; }
    if (hasAny(t, ['週末', '連休'])) { return '2'; }
    return null;
  }

  function parseFreeText(text) {
    var t = toHalfWidth(text || '');
    var a = {};
    var mood = parseMood(t);
    if (mood) { a.mood = mood; }
    var mm = t.match(/(\d{1,2})\s*月/);
    var month = mm ? parseInt(mm[1], 10) : null;
    if (month >= 1 && month <= 12) {
      a.period = periodOfMonth(month);
      a.month = month;
    } else if (hasAny(t, ['今月', '近いうち', 'すぐ'])) {
      a.period = 'now';
    }
    var nights = parseNights(t);
    if (nights) { a.nights = nights; }
    var budget = parseBudget(t);
    if (budget) { a.budget = budget; }
    for (var i = 0; i < COUNTRY_WORDS.length; i++) {
      if (hasAny(t, COUNTRY_WORDS[i][1])) { a.country = COUNTRY_WORDS[i][0]; break; }
    }
    return a;
  }

  return {
    STEPS: STEPS,
    MOODS: MOODS,
    monthOptions: monthOptions,
    nextStep: nextStep,
    prevStep: prevStep,
    stepNumber: stepNumber,
    answer: answer,
    toQuery: toQuery,
    fromQuery: fromQuery,
    parseFreeText: parseFreeText
  };
});
