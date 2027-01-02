# 検索ウィザードのロジック（全体像）

トップページの「行き先を探す」の質問の流れと、結果ページで島を絞り込む順番。
新しい検索ワードや分類の変更、島ごとの評価軸の追加を考える時は、まずこの図で全体像を確かめてから決める。
**ウィザードの分岐・タグ・絞り込み順を変えたら、同じコミットでこのファイルも更新する。**

- 最終更新：2027-01-02（1問目を島のタイプ5択に変更、21f034f）
- 島の数：destinations.yml 69島（この時点）。カッコ内の「◯島」は、その組み合わせで気分のタグが弱くない（どちらも3以上）島の数
- コード：`assets/js/search-wizard.js`（質問・気分・自由入力の辞書）、`_includes/search-wizard.html`（質問文・画面）、
  `_layouts/results.html`（絞り込み・並べ順）、`assets/js/result-ranking.js`（前に出す条件）、`assets/js/recommendation-reasons.js`（おすすめ理由）

## 質問の流れ

```
Q1「どんな島旅にする？」
├─ とことん海を楽しむ（sea）→ Q2「海でどう過ごしたい？」
│    ├─ シュノーケル・ダイビング（beach_activity）… beach×activity 56島：コモド／セブ／ペルヘンティアン／エルニド／クラビ
│    ├─ 静かな離島でのんびり（island_relax）…… island×relax 58島：ギリ・アイール／ランタ／ポートバートン／クード
│    └─ 特にない
├─ ホテルを楽しむ（hotel）→ Q2「どんなホテルがいい？」
│    ├─ 離島のリゾート（resort_relax）………… resort×relax 46島：ビンタン／ヤオ・ノイ／フーコック／ヤオ・ヤイ
│    ├─ 街に近いリゾート（resort_city）……… resort×city_base 8島：ダナン／バリ／ニャチャン／プーケット／パタヤ
│    └─ 特にない
├─ 夜遊びも楽しむ（night）→ Q2「どんな夜がいい？」
│    ├─ 繁華街のあるビーチ（city_beach）…… city_base×party 4島：バリ／プーケット／パタヤ／セブ
│    ├─ パーティの島（party_island）………… party×island 9島：ボラカイ／パンガン／ピピ／ギリ・トラワンガン
│    └─ 特にない
├─ 街歩きも楽しむ（city）→ Q2「街で何を楽しむ？」
│    ├─ 街歩き・観光（city_sightseeing）…… city_base×sightseeing 8島：バリ／ダナン／ニャチャン／澎湖／プーケット
│    ├─ 夜ご飯（屋台・海鮮）（night_food）… city_base×relax 9島＋food=1（食事の島を前に）：パタヤ／バリ／ホアヒン／ダナン
│    └─ 特にない
└─ おまかせ（none）→ Q2なし（気分の条件なし）
        │
        ▼（ここから先はどのルートも共通）
Q3「何月に行く？」 今月／1月〜12月／決めてない（＝今月として扱う）
Q4「何日くらい？」 2泊3日／3泊4日／4泊5日／5泊以上（nights=6）／決めてない（＝3泊）
Q5「予算はどのくらい？（総額）」 〜8万／〜12万／〜18万／〜25万／〜40万／気にしない
Q6「どの国へ行く？」 どこでもいい／タイ／インドネシア／フィリピン／ベトナム／マレーシア／カンボジア／台湾／インド
        │
        ▼［検索する］→ /results/?month=&nights=&budget=&country=&tag1=&tag2=（&food=1 &theme= &place= &daytrip=1）
```

- 1島が複数のタイプに入ってよい（ダナンは「街に近いリゾート」1位・「街歩き・観光」2位、プーケットは街歩きと夜遊びの両方）
- 島のタイプで振り分けるのは Q1・Q2 だけ。Q3〜Q6 はどのルートでも同じように絞る
- 気分の id（GA4 の mood）とタグの組み合わせは固定。1問目の分け方を変えても id とタグを残せば、旧リンクは fromQuery でそのまま新しいタイプに入る
- 選択肢に出さない組み合わせ（自由入力だけ）：activity_party（海で遊んで夜はパーティ）、activity_city（海で遊んで夜は街へ）、resort_party（ホテルで過ごして夜はパーティ）
- 同じタグの組み合わせの気分を2つ作らない（テストで確認している）

## 結果ページで島を絞る順番

```
① 国　　：Q6 の国の島だけ
② 予算　：やす旅の最低総額（flight_min ＋ やす旅の1日あたり現地費用×泊数）が予算以内
③ 泊数　：recommended_nights の先頭の数字に足りない島は外す（全部外れる時は外さずに出す）
④ 時期　：Q3 の月が best_months に入る島だけ（全部外れる時は外さずに出す）
⑤ 気分　：Q2 のタグのどちらかが2以下の島は外す（全部外れる時は「合う島が見つかりませんでした」と参考表示）
⑥ 並べ順：2つのタグの合計点 → 同行者が合う → シーズン内 → 安い順
⑦ 前に出す（自由入力で拾えた時だけ）：食事の言葉（food=1）→ 検索ワードの基準点（theme=）→ 島・町の名前（place=）
⑧ 上位3島を第1〜第3候補として表示（おすすめ理由・やす旅／ゆる旅／らぐ旅の予算）
　 泊数が足りないだけで外れた、もっと気分に合う島があれば「◯泊にすると□□も候補に」と案内
```

## 自由入力（キーワード辞書だけで解釈、拾えた項目の質問は飛ばす）

- 気分：MOOD_WORDS（beach/relax/resort/activity/party/city/sightseeing）の有無で決める
  - 海の過ごし方（遊ぶ・ホテル）と夜の希望（パーティ・街）が両方あれば組み合わせ（例「海で遊んで夜はバー」→ activity_party）
  - 街・夜遊び → city_beach、パーティ → party_island、観光だけ → city_sightseeing、遊ぶ → beach_activity、ホテル → resort_relax、海・のんびり・にぎやかさを嫌う → island_relax
  - 「街歩き・街並み・旧市街」の「街」は夜の街ではない。「飲み」単独はパーティにしない（飲み歩・飲み屋・飲み会・お酒で拾う）。「食べ歩き」は食事として拾う。否定（「にぎやかじゃない」など）は打ち消す
- 食事：food の言葉 → food=1（食事3軸 food_market/food_seafood/food_variety のどれかが1の島を前に）
- 検索ワードの基準点：THEME_WORDS → theme=<key>（destinations.yml の ratings.<key> の高い島を前に）
  - 今ある軸：newyear（年越し・カウントダウン・大晦日・年末年始・元日・正月）、valentine、whiteday、halloween
- 月・泊数・予算・国・島の名前（place）・日帰り（daytrip）
- GA4：search_freetext の matched に mood/month/nights/budget/country/food/theme を送る（個人情報らしき入力は送らない）

## 島の個性（評価軸）

| 軸 | 場所 | 値 | 使われ方 |
|---|---|---|---|
| 気分タグ | tags.beach/resort/island/city_base/sightseeing/relax/party/activity | 0〜5 | Q2 の組み合わせの合計で並べる・2以下は外す |
| 食事3軸 | tags.food_market/food_seafood/food_variety | 0/1 | food=1 で前に出す・おすすめ理由 |
| 検索ワードの基準点 | ratings.newyear/valentine/whiteday/halloween ＋ rating_notes | 0〜3 | theme= で前に出す・おすすめ理由。基準は destinations.yml 先頭 |
| ビーチ評価 | beach_visibility/underwater/sand、beach_waves | ★1〜5・波あり/なし | 結果カードの表示、waves= の絞り込み |

## 育て方（常設の方針、2027-01-02 ユーザー指示）

1. **検索ワードからマーケットをつかむ**：週次の自由入力ログレビュー（matched=none/partial の辞書追加）に加えて、
   検索ワードの傾向からどんなニーズの塊があるかを見て、Q1/Q2 の分類や選択肢の構成そのものを見直す
2. **島の個性を細かく育てる**：気分タグだけでは候補が多すぎる組み合わせ（beach_activity 56島、island_relax 58島、resort_relax 46島）がある。
   「観光」なら有名なお寺・橋・フォトスポットがあるか、のように、記事の内容からその島固有の資源を採点して ratings.<key> ＋ rating_notes で付けていく。
   新しい軸には基準（destinations.yml 先頭）・全島の点数・validate_destinations.rb の確認・テストを揃える
3. 新しい軸や分類を足したら、このファイルの図と表を更新する

## 変更履歴

- 2027-01-02：パーティの言葉「飲み」を「飲み歩・飲み屋・飲み会」に（「コーヒー飲みながら」をパーティと誤認しない）
- 2027-01-02：1問目を「とことん海を楽しむ／ホテルを楽しむ／夜遊びも楽しむ／街歩きも楽しむ／おまかせ」に。ホテルの下に「街に近いリゾート」（resort_city）を選択肢として追加、「離島でのんびり」を海の下へ、「夜ご飯」を街の下へ（21f034f）
- 2027-01-02：「街歩きも楽しむ」を1問目に追加、夜ご飯の選択肢を追加、theme を GA4 matched に追加
- 2027-01-01：検索ワードの基準点（ratings）を導入（newyear、続いて valentine/whiteday/halloween）
- 2026-12-29：食事3軸と food=1
- 2026-12-27：気分を2問（海か夜か → 各3択）に見直し
