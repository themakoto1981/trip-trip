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
  // 気分は2問（海か街か → それぞれ4択前後）、時期は1問（今月・1〜12月・決めてない）（2026-12-27 見直し）
  var STEPS = ['scene', 'mood', 'month', 'nights', 'budget', 'country'];

  // 1問目は「海を楽しむ」か「夜も楽しむ」か。2問目の選択肢は destinations.yml の実データで
  // 候補がきちんと分かれるタグの組み合わせだけにした（2026-12-27。beach は53/63島が4以上で絞れないため単独の「透明な海」は置かない、
  // 「島」は relax と組むと町の無い静かな離島に絞れる、「夜もにぎやかなビーチ」は city_base+party でパタヤ・プーケット・バリが上位に来る。
  // city_base+beach だとナイトライフ1のホアヒンが残っていたため party に変更）
  // 1問目は島のタイプ（個性）の大分類、2問目でタグの組み合わせに決める（2027-01-02、ユーザー了承）。
  // 海＝海そのものが主役の島、ホテル＝離島のリゾートか街に近いリゾート（ダナンは resort×relax だと31位だが resort×city_base なら1位）、
  // 夜遊び＝パタヤ・プーケットなど、街歩き＝ダナン・プーケットなど。1島が複数のタイプに入ってよい。
  // 気分の id とタグは変えないので、GA4 の mood と旧リンク（tag1/tag2）はそのまま新しいタイプに入る
  var SCENES = [['sea', 'とことん海を楽しむ'], ['hotel', 'ホテルを楽しむ'], ['night', '夜遊びも楽しむ'], ['city', '街歩きも楽しむ'], ['none', 'おまかせ']];
  // 2問目を出さず、1問目だけで気分が決まるタイプ（今は無し）
  var SCENE_MOOD = {};

  // 気分の選択肢。tags は results.html の tag1/tag2（destinations.yml の tags のキー）。並び順が2問目の表示順
  var MOODS = [
    { id: 'beach_activity', scene: 'sea', label: 'シュノーケル・ダイビング', tags: ['beach', 'activity'] },
    { id: 'island_relax', scene: 'sea', label: '静かな離島でのんびり', tags: ['island', 'relax'] },
    { id: 'resort_relax', scene: 'hotel', label: '離島のリゾート', tags: ['resort', 'relax'] },
    { id: 'resort_city', scene: 'hotel', label: '街に近いリゾート', tags: ['resort', 'city_base'] },
    { id: 'city_beach', scene: 'night', label: '繁華街のあるビーチ', tags: ['city_base', 'party'] },
    { id: 'party_island', scene: 'night', label: 'パーティの島', tags: ['party', 'island'] },
    { id: 'city_sightseeing', scene: 'city', label: '街歩き・観光', tags: ['city_base', 'sightseeing'] },
    // 夜は食事を楽しみたい人向け（タグは街拠点×まったり。city_base×beach は以前の「夜もにぎやかなビーチ」なので使わない）。food=1 も付けて、屋台・海鮮・飲食店のある島を前にする（2027-01-02、ユーザー了承）
    { id: 'night_food', scene: 'city', label: '夜ご飯（屋台・海鮮）', tags: ['city_base', 'relax'], food: true },
    // 自由入力で海の過ごし方と夜の希望を両方書いた時の組み合わせ（「海で遊んで夜はバー」）。選択肢には出さない（hidden）
    { id: 'activity_party', scene: 'night', label: '海で遊んで夜はパーティ', tags: ['activity', 'party'], hidden: true },
    { id: 'activity_city', scene: 'city', label: '海で遊んで夜は街へ', tags: ['activity', 'city_base'], hidden: true },
    { id: 'resort_party', scene: 'night', label: 'ホテルで過ごして夜はパーティ', tags: ['resort', 'party'], hidden: true },
    { id: 'none', scene: null, label: '特にない', tags: null }
  ];

  // 選んだ島のタイプに合う気分の選択肢（最後に「特にない」）
  function moodOptions(scene) {
    return MOODS.filter(function (m) { return !m.hidden && (m.scene === scene || m.id === 'none'); });
  }

  function isSkipped(step, a) {
    return step === 'mood' && (a.scene === 'none' || SCENE_MOOD[a.scene] !== undefined);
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

  function stepNumber(step) { return STEPS.indexOf(step) + 1; }

  function assign(a, b) {
    var o = {};
    for (var k in a) { if (Object.prototype.hasOwnProperty.call(a, k)) { o[k] = a[k]; } }
    for (var j in b) { if (Object.prototype.hasOwnProperty.call(b, j)) { o[j] = b[j]; } }
    return o;
  }

  // 回答を反映した新しい回答オブジェクト。1問目を変えたら、それに合わない気分は消す
  function answer(a, step, value) {
    var o = assign(a, {});
    o[step] = value;
    if (step === 'scene' && SCENE_MOOD[value]) { o.mood = SCENE_MOOD[value]; return o; }
    if (step === 'scene' && o.mood !== undefined) {
      var m = moodById(o.mood);
      if (!m || m.scene !== value) { delete o.mood; }
    }
    return o;
  }

  function moodById(id) {
    for (var i = 0; i < MOODS.length; i++) { if (MOODS[i].id === id) { return MOODS[i]; } }
    return null;
  }

  function toQuery(a) {
    var p = [];
    // 「今月」は指定なし（results は月の指定が無ければ今月で判定する）
    if (typeof a.month === 'number') { p.push('month=' + a.month); }
    p.push('nights=' + (a.nights && a.nights !== 'none' ? a.nights : '3'));
    if (a.budget && a.budget !== 'none') { p.push('budget=' + a.budget); }
    if (a.country && a.country !== 'any') { p.push('country=' + a.country); }
    var mood = moodById(a.mood);
    if (mood && mood.tags) { p.push('tag1=' + mood.tags[0], 'tag2=' + mood.tags[1]); }
    // 自由入力で拾った町・島の名前（「パタヤから日帰り」のパタヤ）と日帰り
    if (a.place) { p.push('place=' + encodeURIComponent(a.place)); }
    if (a.daytrip) { p.push('daytrip=1'); }
    // 食事の言葉：結果で食事を楽しめる島（food_market/food_seafood/food_variety のどれかが1）を前にする
    if (a.food || (mood && mood.food)) { p.push('food=1'); }
    // 検索ワードごとの基準（destinations.yml の ratings）で並べる言葉（「年越し」→ theme=newyear）
    if (a.theme) { p.push('theme=' + a.theme); }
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
    if (m >= 1 && m <= 12) { a.month = m; }
    if (q.nights) { a.nights = q.nights; }
    if (q.budget) { a.budget = q.budget; }
    if (q.country) { a.country = q.country; }
    if (q.theme && THEME_WORDS[q.theme]) { a.theme = q.theme; }
    if (q.tag1 && q.tag2) {
      for (var j = 0; j < MOODS.length; j++) {
        var t = MOODS[j].tags;
        if (t && ((t[0] === q.tag1 && t[1] === q.tag2) || (t[0] === q.tag2 && t[1] === q.tag1))) { a.scene = MOODS[j].scene; a.mood = MOODS[j].id; }
      }
    }
    return a;
  }

  // --- 自由入力のキーワード辞書 ---
  var COUNTRY_WORDS = [
    ['thailand', ['タイ', 'プーケット', 'サムイ', 'クラビ', 'ピピ', 'パタヤ', 'リペ', 'チャン島', 'タオ島', 'ライレイ', 'ラン島', 'クード', 'パンガン', 'ランタ', 'サメット', 'マック島', 'ヤオ・ノイ', 'ヤオノイ', 'ヤオ・ヤイ', 'ヤオヤイ', 'ヤオ', 'ホアヒン', 'クラダン', 'コームック', 'パヤム', 'ガイ島', 'ジャム島', 'リボン島', 'シーチャン', 'バンコク']],
    ['indonesia', ['インドネシア', 'バリ', 'ロンボク', 'ギリ・アイール', 'ギリアイール', 'ギリ・メノ', 'ギリメノ', 'ギリ・グデ', 'ギリグデ', 'ギリ', 'パリ島', 'ペニダ', 'レンボンガン', 'コモド', 'ウェ島', 'ベリトゥン', 'ビンタン', 'カリムンジャワ', 'ラジャアンパット', 'スンバ', 'ジャカルタ']],
    ['philippines', ['フィリピン', 'セブ', 'ボラカイ', 'パラワン', 'エルニド', 'ボホール', 'コロン', 'シアルガオ', 'カミギン', 'シキホール', 'モアルボアル', 'バンタヤン', 'カモテス', 'アポ島', 'ディナガット', 'ポートバートン', 'プエルトガレラ', 'サマル島', 'マニラ']],
    ['vietnam', ['ベトナム', 'ダナン', 'ホイアン', 'ニャチャン', 'フーコック', 'コンダオ', 'ムイネー', 'フークイ', 'カットバ', 'クイニョン', 'ホーチミン', 'ハノイ']],
    ['malaysia', ['マレーシア', 'ランカウイ', 'ペナン', 'コタキナバル', 'レダン', 'ティオマン', 'ペルヘンティアン', 'パンコール', 'クアラルンプール']],
    ['cambodia', ['カンボジア', 'シアヌークビル', 'ロン島', 'ロンサンレム']],
    ['taiwan', ['台湾', '澎湖', '馬公', '七美', '小琉球', '台北', '高雄']],
    // インドネシアより後ろに置く（「インドネシア」が先に当たるように）
    ['india', ['インド', 'アンダマン', 'ハヴロック', 'ハブロック', 'スワラージ', 'ラダナガル', 'ポートブレア', 'デリー']]
  ];
  // 気分の言葉。目的が気分に結びつかない言葉（一人旅・友達と・初心者向け・定番など）は拾わない
  var MOOD_WORDS = {
    beach: ['ビーチ', '海', '透明', '白砂', '島', '秘境', '穴場', '南国', '絶景', '映え', 'エメラルド', 'サンセット', '夕日', '夕陽', '人が少な', '混んでな', '自然'],
    relax: ['のんびり', 'まったり', 'ゆっくり', '静か', '癒', 'くつろ', '何もしない', 'ぼーっと', 'ぼーっ', 'だらだら', 'ダラダラ', 'ごろごろ', 'ゴロゴロ', '休養', 'リフレッシュ', 'デトックス', '読書', 'のどか'],
    resort: ['リゾート', 'ホテル', 'プールヴィラ', 'ヴィラ', 'ハネムーン', '新婚', '記念日', 'カップル', '女子旅', 'スパ', 'エステ', 'マッサージ', '子連れ', '子供', '子ども', 'こども', '赤ちゃん', '家族', 'ファミリー', 'オールインクルーシブ', 'インフィニティプール', 'プール'],
    activity: ['アクティブ', 'アクティビティ', 'シュノーケ', 'スノーケ', 'ダイビング', 'ダイブ', '潜', 'マリンスポーツ', 'マリンアクティビティ', 'サーフィン', 'サーフ', '遊び', '遊ぶ', '遊ん', 'ウミガメ', 'カメと', 'ジンベエ', 'イルカ', 'マンタ', '魚', 'サンゴ', '珊瑚', 'カヤック', 'SUP', 'サップ', 'アイランドホッピング', 'ホッピング', '泳'],
    party: ['フルムーンパーティ', 'パーティ', 'パーティー', 'クラブ', '盛り上が', '夜遊び', 'ナイトライフ', 'バー', 'フルムーン', 'EDM', '飲み歩', '飲み屋', '飲み会', 'お酒', '騒ぎ'],
    city: ['都会', '街', '都市', 'ショッピング', '買い物', '繁華街', 'ナイトマーケット', '夜市', '夜も', 'にぎやか', '賑やか'],
    sightseeing: ['観光', '遺跡', '寺院', '食べ歩き', '世界遺産', '街歩き', '街並み', '旧市街', '古い町並み', '町歩き', '散策'],
    // 食事の言葉。気分（scene/mood）は決めず、food=1 で食事を楽しめる島を前にする（2026-12-29）。
    // 気分の選択肢に「グルメ」を足すのは見送り。自由入力の食事の検索がさらに増えたら検討する
    food: ['ご飯', 'ごはん', '食事', 'グルメ', '料理', '美味し', 'おいし', 'シーフード', '海鮮', '屋台', '食べ歩き', 'ローカル飯', '飯がうまい', '朝市']
  };
  // 検索ワードごとの基準点（destinations.yml の ratings.<キー>）で結果を並べる言葉。基準の定義は destinations.yml の先頭に書く。
  // 言葉を足す時は、基準を決めて全島に点数を付けること（2027-01-01、ユーザー指示）
  var THEME_WORDS = {
    newyear: ['年越し', 'カウントダウン', '大晦日', '年末年始', '元日', '正月'],
    valentine: ['バレンデー'],
    whiteday: ['ホワイトデー'],
    halloween: ['ハロウィン']
  };
  var BUDGET_OPTIONS = [80000, 120000, 180000, 250000, 400000];

  var KANJI_DIGITS = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
  function toHalfWidth(s) {
    // 全角英数・半角カナ（ﾘｿﾞｰﾄ）をそろえる
    s = s.normalize ? s.normalize('NFKC') : s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
    // カナの間の「-」「‐」は長音（リゾ-ト → リゾート）
    s = s.replace(/([ァ-ヶぁ-ゖ])[-‐－―](?=[ァ-ヶぁ-ゖ])/g, '$1ー');
    // 「三泊」「五日間」「十二月」などの漢数字（十一・十二まで）
    s = s.replace(/十([一二])(?=\s*月)/g, function (x, d) { return String(10 + KANJI_DIGITS[d]); });
    s = s.replace(/[一二三四五六七八九十](?=\s*(泊|日間|連休|週間|月))/g, function (c) { return String(KANJI_DIGITS[c]); });
    return s.replace(/(\d),(?=\d{3})/g, '$1');
  }
  // 英語・ローマ字の言葉 → 辞書の言葉（前後が英字でない時だけ。「global」の bali などは拾わない）
  var EN_WORDS = [
    ['thailand|thai', 'タイ'], ['bangkok', 'バンコク'], ['phuket', 'プーケット'], ['samui', 'サムイ'], ['krabi', 'クラビ'], ['phi ?phi', 'ピピ'],
    ['pattaya', 'パタヤ'], ['lipe', 'リペ'], ['koh ?tao', 'タオ島'], ['koh ?si ?chang|si ?chang', 'シーチャン'], ['koh ?chang', 'チャン島'], ['koh ?jum', 'ジャム島'], ['koh ?libong|libong', 'リボン島'],
    ['koh ?larn', 'ラン島'], ['koh ?kood|koh ?kut', 'クード'], ['koh ?mak', 'マック島'], ['koh ?yao ?noi', 'ヤオ・ノイ'], ['koh ?yao ?yai', 'ヤオ・ヤイ'],
    ['kradan', 'クラダン'], ['koh ?mook|koh ?muk', 'コームック'], ['phayam|payam', 'パヤム'], ['koh ?ngai|koh ?hai', 'ガイ島'], ['lanta', 'ランタ'], ['phangan', 'パンガン'],
    ['hua ?hin', 'ホアヒン'], ['samet', 'サメット'], ['railay', 'ライレイ'],
    ['indonesia', 'インドネシア'], ['bali', 'バリ'], ['lombok', 'ロンボク'], ['gili ?air', 'ギリ・アイール'], ['gili ?meno', 'ギリ・メノ'], ['gili ?gede', 'ギリ・グデ'], ['gili', 'ギリ'], ['penida', 'ペニダ'], ['lembongan', 'レンボンガン'],
    ['komodo', 'コモド'], ['bintan', 'ビンタン'], ['raja ?ampat', 'ラジャアンパット'], ['pulau ?pari', 'パリ島'], ['pulau ?weh|weh ?island', 'ウェ島'], ['belitung', 'ベリトゥン'], ['karimun ?jawa', 'カリムンジャワ'], ['sumba', 'スンバ'], ['jakarta', 'ジャカルタ'],
    ['philippines?|filipino', 'フィリピン'], ['cebu', 'セブ'], ['boracay', 'ボラカイ'], ['palawan', 'パラワン'], ['el ?nido', 'エルニド'],
    ['bohol', 'ボホール'], ['coron', 'コロン'], ['siargao', 'シアルガオ'], ['camiguin', 'カミギン'], ['siquijor', 'シキホール'],
    ['moalboal', 'モアルボアル'], ['port ?barton', 'ポートバートン'], ['puerto ?galera', 'プエルトガレラ'], ['samal', 'サマル島'], ['bantayan', 'バンタヤン'], ['camotes', 'カモテス'], ['apo ?island', 'アポ島'], ['dinagat', 'ディナガット'], ['manila', 'マニラ'],
    ['vietnam|viet ?nam', 'ベトナム'], ['da ?nang', 'ダナン'], ['hoi ?an', 'ホイアン'], ['nha ?trang', 'ニャチャン'], ['phu ?quoc', 'フーコック'],
    ['con ?dao', 'コンダオ'], ['mui ?ne', 'ムイネー'], ['phu ?quy', 'フークイ'], ['cat ?ba', 'カットバ'], ['quy ?nhon', 'クイニョン'], ['ho ?chi ?minh|saigon', 'ホーチミン'], ['hanoi', 'ハノイ'],
    ['malaysia', 'マレーシア'], ['langkawi', 'ランカウイ'], ['penang', 'ペナン'], ['kota ?kinabalu', 'コタキナバル'], ['redang', 'レダン'],
    ['tioman', 'ティオマン'], ['perhentian', 'ペルヘンティアン'], ['pangkor', 'パンコール'], ['kuala ?lumpur', 'クアラルンプール'],
    ['cambodia', 'カンボジア'], ['koh ?rong ?samloem|koh ?rong ?sanloem', 'ロンサンレム'], ['koh ?rong', 'ロン島'], ['taiwan', '台湾'], ['penghu', '澎湖'], ['xiaoliuqiu|liuqiu|lambai', '小琉球'],
    ['india', 'インド'], ['andaman', 'アンダマン'], ['havelock', 'ハヴロック'], ['port ?blair', 'ポートブレア'], ['delhi', 'デリー'],
    ['beach(es)?', 'ビーチ'], ['sea|ocean', '海'], ['islands?', '島'], ['relax(ing)?|chill', 'のんびり'], ['quiet', '静か'],
    ['resorts?', 'リゾート'], ['hotels?', 'ホテル'], ['villas?', 'ヴィラ'], ['spa', 'スパ'], ['honeymoon', 'ハネムーン'],
    ['snorkel(ing|ling)?', 'シュノーケル'], ['div(e|ing)', 'ダイビング'], ['surf(ing)?', 'サーフィン'], ['sup', 'サップ'],
    ['activit(y|ies)', 'アクティビティ'], ['part(y|ies)', 'パーティ'], ['club(bing)?|edm', 'クラブ'], ['nightlife', 'ナイトライフ'], ['bars?', 'バー'],
    ['city', '都会'], ['shopping', 'ショッピング'], ['luxury', '贅沢'], ['cheap', '格安'],
    ['gw|golden ?week', 'ゴールデンウィーク'], ['weekend', '週末'], ['day ?trips?|day ?tours?', '日帰り'],
    ['jan(uary)?', '1月'], ['feb(ruary)?', '2月'], ['mar(ch)?', '3月'], ['apr(il)?', '4月'], ['may', '5月'], ['june?', '6月'],
    ['july?', '7月'], ['aug(ust)?', '8月'], ['sep(t|tember)?', '9月'], ['oct(ober)?', '10月'], ['nov(ember)?', '11月'], ['dec(ember)?', '12月']
  ];
  function fromEnglish(s) {
    s = s.replace(/(\d+)\s*nights?(?![a-z])/gi, '$1泊').replace(/(\d+)\s*days?(?![a-z])/gi, '$1日間').replace(/(\d+)\s*weeks?(?![a-z])/gi, '$1週間');
    for (var i = 0; i < EN_WORDS.length; i++) {
      s = s.replace(new RegExp('(^|[^a-z])(' + EN_WORDS[i][0] + ')(?![a-z])', 'gi'), '$1' + EN_WORDS[i][1]);
    }
    // 「no nightlife」「no party」は打ち消し（日本語の「〜なし」にそろえる）
    return s.replace(/(^|[^a-z])no\s+(ナイトライフ|パーティ|クラブ|バー)/gi, '$1$2なし');
  }
  // ひらがなで打たれたカタカナ語（しゅのーけりんぐ・はねむーん）をカタカナに戻す。
  // 3文字以上のカナだけの言葉に限り、普通の言葉と同じ並びになるもの（いるか・だいぶ・ころん）は除く
  var HIRAGANA_SKIP = ['イルカ', 'ダイブ', 'コロン'];
  var hiraganaPairs = null;
  function toHira(w) { return w.replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }); }
  function fromHiragana(s) {
    if (!hiraganaPairs) {
      var all = [];
      for (var i = 0; i < COUNTRY_WORDS.length; i++) { all = all.concat(COUNTRY_WORDS[i][1]); }
      for (var k in MOOD_WORDS) { all = all.concat(MOOD_WORDS[k]); }
      for (var j = 0; j < MONTH_WORDS.length; j++) { all = all.concat(MONTH_WORDS[j][1]); }
      all = all.concat(['ダイビング', 'シュノーケル', 'パーティ', 'ラグジュアリー', 'リーズナブル', 'バックパック', 'ロングステイ', 'ショートトリップ']);
      hiraganaPairs = all.filter(function (w) { return /^[ァ-ヶー]{3,}$/.test(w) && HIRAGANA_SKIP.indexOf(w) === -1; })
        .sort(function (a, b) { return b.length - a.length; })
        .map(function (w) { return [toHira(w), w]; });
    }
    for (var n = 0; n < hiraganaPairs.length; n++) { s = s.split(hiraganaPairs[n][0]).join(hiraganaPairs[n][1]); }
    // 短くて上の自動変換に入らない島の名前
    return s.split('りぺとう').join('リペ島');
  }
  // 国名・気分の言葉を含んでしまう別の言葉（「タイミング」のタイ、「バリアフリー」のバリ、「ダイバー」のバー など）を先に外す
  var NOISE_WORDS = /タイミング|タイプ|タイム|ネクタイ|バリバリ|バリアフリー|バリエーション|ギリギリ|バーベキュー|オーバー|メンバー|カバー|レストラン/g;
  function normalize(text) {
    var s = fromHiragana(fromEnglish(toHalfWidth(text || '')));
    // 「バレンタイン」は「タイ」を含むので、国の言葉として拾う前に時期（2月）と「タイ」を含まない目印（THEME_WORDS.valentine）に置き換える
    return s.replace(/バレンタイン/g, '2月バレンデー').replace(/ダイバー/g, 'ダイビング').replace(NOISE_WORDS, '');
  }
  function hasAny(text, words) {
    for (var i = 0; i < words.length; i++) { if (text.indexOf(words[i]) !== -1) { return true; } }
    return false;
  }

  // 「パーティは嫌」「クラブは苦手」「混んでるの避けたい」：直前の言葉を打ち消す
  var NEGATION = '(嫌|いや|イヤ|苦手|避け|さけ|NG|ng|なし|無し|ナシ|いらない|要らない|不要|興味(が)?ない|無理|パス|じゃなく|じゃない|以外|より静か|飲まない|飲めない)';
  var BUSY_WORDS = ['混ん', '混雑', '人混み', '人ごみ', '人が多', '騒が', '騒ぎ', 'うるさ', 'にぎやか', '賑やか', '観光客'];
  function removeNegated(t, words) {
    var hit = false;
    for (var i = 0; i < words.length; i++) {
      var re = new RegExp(words[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^、。,.!?！？\\s]{0,5}?' + NEGATION, 'g');
      if (re.test(t)) { hit = true; t = t.replace(re, ''); }
    }
    return { t: t, hit: hit };
  }

  function parseMood(t) {
    // 「シルバーウィーク」「ポートバートン」の「バー」はパーティではない。「ホテル込み」は予算の話でホテル滞在の希望ではない
    t = t.replace(/シルバー(?=ウ)|ホテル込み|ポートバートン/g, '');
    // にぎやかな物（夜遊び・街・人混み）を嫌うと書いてあれば、打ち消した上で静かな「離島でのんびり」に倒す
    var noisy = removeNegated(t, MOOD_WORDS.party.concat(MOOD_WORDS.city, BUSY_WORDS));
    t = removeNegated(noisy.t, MOOD_WORDS.beach.concat(MOOD_WORDS.relax, MOOD_WORDS.resort, MOOD_WORDS.activity, MOOD_WORDS.food)).t;
    var f = {};
    for (var k in MOOD_WORDS) { f[k] = hasAny(t, MOOD_WORDS[k]); }
    // 「街歩き」「街並み」「旧市街」の「街」は夜の街ではない。「食べ歩き」は食事の言葉として food で拾い、観光の気分にはしない
    f.city = hasAny(t.replace(/街歩き|街並み|旧市街/g, ''), MOOD_WORDS.city);
    f.sightseeing = hasAny(t.replace(/食べ歩き/g, ''), MOOD_WORDS.sightseeing);
    // 「夜遊び」は party。activity の「遊び」で拾わないよう先に外す
    if (t.indexOf('夜遊び') !== -1 && !hasAny(t.replace(/夜遊び/g, ''), MOOD_WORDS.activity)) { f.activity = false; }
    // 海での過ごし方（遊ぶ・ホテル）と夜の希望（パーティ・街）が両方ある時は、片方に絞らず組み合わせる（「海で遊んで夜はバー」）。
    // 「島」「ビーチ」だけでは組み合わせない（「パーティの島」「夜もにぎやかなビーチ」は今まで通り）
    var night = t.indexOf('夜遊び') !== -1 || f.city ? 'city' : (f.party ? 'party' : null);
    var sea = f.activity ? 'activity' : (f.resort ? 'resort' : null);
    if (night && sea) { return sea + '_' + night; }
    // 街・夜遊びの言葉は「夜もにぎやかなビーチ」、パーティは「パーティの島」
    if (night === 'city') { return 'city_beach'; }
    if (f.party) { return 'party_island'; }
    // 観光の言葉は「街歩き・観光」。ただし夜・遊ぶ・ホテルの言葉があればそちら（「リゾートに泊まって観光も」はホテル）
    if (f.sightseeing && !f.activity && !f.resort) { return 'city_sightseeing'; }
    if (f.activity) { return 'beach_activity'; }
    if (f.resort) { return 'resort_relax'; }
    if (f.beach || f.relax || noisy.hit) { return 'island_relax'; }
    return null;
  }

  function parseBudget(t) {
    // 「15万円以内」「15万くらい」「15万程度」も数字の所だけ見る。「10〜15万」「15万から20万」は上の方
    var man = t.match(/\d+(\.\d+)?\s*万/g);
    var yenM = t.match(/(\d{5,7})\s*円/);
    var yen = null;
    if (man) { yen = Math.max.apply(null, man.map(function (x) { return parseFloat(x) * 10000; })); }
    else if (yenM) { yen = parseInt(yenM[1], 10); }
    if (yen) {
      for (var i = 0; i < BUDGET_OPTIONS.length; i++) { if (yen <= BUDGET_OPTIONS[i]) { return String(BUDGET_OPTIONS[i]); } }
      return '999999999';
    }
    // 「プチ贅沢」「ちょっと贅沢」は「贅沢」より先に見る
    if (hasAny(t, ['プチ贅沢', 'ちょっと贅沢', '少し贅沢', 'ちょい贅沢', 'プチリッチ', 'ちょっといい'])) { return '250000'; }
    if (hasAny(t, ['格安', '激安', '最安', '節約', 'バックパック', '貧乏', '学生', 'お金をかけず', 'お金かけず', '低予算', 'とにかく安'])) { return '80000'; }
    if (hasAny(t, ['安く', '安い', '安め', 'お手頃', '手頃', 'リーズナブル', 'コスパ', 'お得', 'プチプラ'])) { return '120000'; }
    if (hasAny(t, ['贅沢', '高級', 'ラグジュアリー', 'リッチ', 'ご褒美', '豪華', '5つ星', '五つ星', 'ラグジュ', 'お金に糸目', '予算は気にしない', '予算気にしない'])) { return '999999999'; }
    return null;
  }

  function nightsOption(n) {
    // 1泊は2泊に丸めず、そのまま結果ページへ（1泊2日で組める島が無いことを伝える、2027-01-02）
    if (n <= 1) { return '1'; }
    if (n === 2) { return '2'; }
    if (n === 3 || n === 4) { return String(n); }
    return '6';
  }

  function parseNights(t) {
    var m = t.match(/(\d+)\s*泊/);
    if (m) { return nightsOption(parseInt(m[1], 10)); }
    // 「5日間」「3連休」は泊数＝日数−1
    var d = t.match(/(\d+)\s*(日間|連休)/);
    if (d) { return nightsOption(Math.max(1, parseInt(d[1], 10) - 1)); }
    if (/(\d+)\s*週間/.test(t) || hasAny(t, ['1週間', '一週間', '長期', 'ロングステイ', '長め', '長く滞在', '2週間'])) { return '6'; }
    if (hasAny(t, ['週末', '連休', '弾丸', '土日', '短期', 'サクッと', 'さくっと', 'ショートトリップ', '有給1日', '休み少な'])) { return '2'; }
    return null;
  }

  // 連休・行事・季節の言葉 → 月（上から順に見る。「年末年始」は「年末」より先、「夏休み」は「夏」より先）
  var MONTH_WORDS = [
    [1, ['年末年始', '年越し', '正月', '年始', '年明け', '元日']],
    [3, ['ホワイトデー']],
    [10, ['ハロウィン']],
    [12, ['年末', '大晦日', 'クリスマス', '冬休み']],
    [5, ['ゴールデンウィーク', 'ゴールデンウイーク', 'GW', 'gw']],
    [8, ['お盆', '夏休み']],
    [9, ['シルバーウィーク', 'シルバーウイーク']],
    [3, ['春休み', '卒業旅行', '卒旅']],
    [7, ['海の日', '梅雨明け']],
    [6, ['梅雨']],
    [11, ['紅葉', '文化の日']],
    [8, ['夏']],
    [1, ['冬']],
    [4, ['春']],
    [10, ['秋']]
  ];

  function parseMonth(t, now) {
    var mm = t.match(/(\d{1,2})\s*(?:月|がつ)/);
    var month = mm ? parseInt(mm[1], 10) : null;
    if (month >= 1 && month <= 12) { return month; }
    if (hasAny(t, ['今月', '近いうち', 'すぐ'])) { return 'now'; }
    if (hasAny(t, ['来月'])) { return now.getMonth() + 2 > 12 ? 1 : now.getMonth() + 2; }
    for (var i = 0; i < MONTH_WORDS.length; i++) {
      if (hasAny(t, MONTH_WORDS[i][1])) { return MONTH_WORDS[i][0]; }
    }
    return null;
  }

  function parseFreeText(text, now) {
    var t = normalize(text);
    var a = {};
    var mood = parseMood(t);
    if (mood) { a.scene = moodById(mood).scene; a.mood = mood; }
    // 食事の言葉は気分を決めず、food として結果の並べ替えにだけ使う（「料理はいらない」のような打ち消しは拾わない）
    if (hasAny(removeNegated(t, MOOD_WORDS.food).t, MOOD_WORDS.food)) { a.food = true; }
    for (var th in THEME_WORDS) { if (hasAny(t, THEME_WORDS[th])) { a.theme = th; break; } }
    var month = parseMonth(t, now || new Date());
    if (month) { a.month = month; }
    var nights = parseNights(t);
    if (nights) { a.nights = nights; }
    var budget = parseBudget(t);
    if (budget) { a.budget = budget; }
    for (var i = 0; i < COUNTRY_WORDS.length; i++) {
      var words = COUNTRY_WORDS[i][1];
      if (hasAny(t, words)) {
        a.country = COUNTRY_WORDS[i][0];
        // 国名そのもの（先頭の語）でなく町・島の名前で拾った時は、その名前も残す。いちばん前に書かれた名前を使う
        var at = -1;
        for (var w = 1; w < words.length; w++) {
          var pos = t.indexOf(words[w]);
          // 同じ位置で重なる時は長い方（「ギリ・アイール」と「ギリ」なら「ギリ・アイール」）
          if (pos !== -1 && (at === -1 || pos < at || (pos === at && words[w].length > a.place.length))) { at = pos; a.place = words[w]; }
        }
        break;
      }
    }
    // 「フルムーンパーティ」はパンガン島の行事。ほかの国・島の名前が無く、打ち消されていない時だけ補う
    if (!a.country && a.mood === 'party_island' && /フルムーン\s*パーティ/.test(t)) { a.country = 'thailand'; a.place = 'パンガン'; }
    // 「日帰り」：泊まりの島の候補ではなく、拠点から日帰りで行ける島を出す
    if (hasAny(t, ['日帰り', '日帰', 'デイトリップ', 'デイツアー', '1日ツアー', '半日'])) { a.daytrip = true; delete a.nights; }
    return a;
  }

  // --- 自由入力の記録（GA4 の search_freetext イベント）。辞書の抜けを見つけて育てるため ---
  // 個人情報らしきもの（メールアドレス・電話番号・郵便番号・カード番号など長い数字）があれば、その入力は丸ごと送らない
  function looksPersonal(text) {
    var t = String(text || '');
    t = t.normalize ? t.normalize('NFKC') : t;
    if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(t) || /@[a-z0-9-]+\.[a-z]/i.test(t)) { return true; }
    if (/〒|\d{3}\s*[-ー－]\s*\d{4}(?!\d)/.test(t)) { return true; }
    var runs = t.match(/\+?\d[\d\s\-ー－().]{6,}\d/g) || [];
    for (var i = 0; i < runs.length; i++) { if (runs[i].replace(/\D/g, '').length >= 10) { return true; } }
    return false;
  }

  var MATCH_KEYS = ['mood', 'month', 'nights', 'budget', 'country', 'food', 'theme'];
  function freeTextEvent(text, parsed) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t || looksPersonal(t)) { return null; }
    var matched = MATCH_KEYS.filter(function (k) { return parsed && parsed[k] !== undefined; });
    return { text: t.slice(0, 100), matched: matched.length ? matched.join(',') : 'none' };
  }

  return {
    STEPS: STEPS,
    SCENES: SCENES,
    MOODS: MOODS,
    moodOptions: moodOptions,
    nextStep: nextStep,
    stepNumber: stepNumber,
    answer: answer,
    toQuery: toQuery,
    fromQuery: fromQuery,
    parseFreeText: parseFreeText,
    looksPersonal: looksPersonal,
    freeTextEvent: freeTextEvent
  };
});
