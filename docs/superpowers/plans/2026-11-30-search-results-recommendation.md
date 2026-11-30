# 検索結果ページ「おすすめ理由」表示 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/results/` の検索結果一覧を、理由つきの「おすすめ／別の選択肢」2段階カード（上位3件）に作り替える。

**Architecture:** 既存の `_layouts/results.html` が持つフィルタ・ソート済み配列 `filtered`（変更しない）の上位3件を使う。新しい判定ロジック（おすすめ理由の生成）だけを独立した純粋関数として `assets/js/recommendation-reasons.js` に切り出し、ブラウザ（`<script src>`経由）とNode（テストスクリプト）の両方から同じコードを呼べるようにする。`_layouts/results.html` の変更は、この関数を呼び出して結果を描画するレンダリング部分のみ。

**Tech Stack:** Vanilla JS（ビルドツール・フレームワークなし。このリポジトリにJSテスト基盤は無いため、新規に導入しない）。検証はNode組み込みの`assert`によるスクリプトと、ブラウザでの手動確認で行う。

**Spec:** `docs/superpowers/specs/2026-11-30-search-results-recommendation-design.md`

## Global Constraints

- 新しいデータフィールドは追加しない（`_data/destinations.yml` は変更しない）
- 該当する理由だけを表示する。1候補につき最大3個まで
- 該当理由の個数で検索順位を変えない（`filtered` のソート順は変更しない）
- 未確認（`null`/`undefined`）のデータは判定対象外とし、「データが無い＝評価が低い」として扱わない
- `beach_sand >= 4` を「白砂のビーチ」と断定してよい（既存データに黒砂等の例外なし、確認済み）
- タグ・同行者のラベルは既存の `tagLabelMap` / `companionLabelMap`（`_layouts/results.html` に既存）をそのまま使う。新しいラベル定義を作らない
- ★評価の見せ方は変更しない（既存の `beachRatingBoxHtml`/`starsSvg` をそのまま使う）
- 「穴場」段階と比較機能は本計画のスコープ外（実装しない）

## Review Focus

- `d.tags` が無い（undefined）候補でタグ判定が例外を投げずスキップされること
- `d.best_months` が無い候補でシーズン判定が例外を投げずスキップされること
- `budget` パラメータが空文字（予算未指定）のとき、予算理由が出ず、`parseInt('') * 0.8` 絡みの誤判定も起きないこと
- 該当理由が0件の候補で、空の `<ul>` やラベルだけの空欄が描画されないこと（理由ブロックごと出ない）
- 該当理由が4件以上ある候補で、表示が3件に切り詰められること

---

### Task 1: おすすめ理由の判定ロジック（純粋関数）

**Files:**
- Create: `assets/js/recommendation-reasons.js`
- Test: `scripts/test-recommendation-reasons.mjs`

**Interfaces:**
- Produces: `computeRecommendationReasons(d, ctx)` — ブラウザでは `window.computeRecommendationReasons`、Node では `module.exports` 経由で使える関数。
  - `d`: `{ tags?: Record<string, number>, best_months?: number[], beach_visibility?: number|null, beach_sand?: number|null, suited_for?: string[], totalMin: number }`
  - `ctx`: `{ tag1: string|null, tag2: string|null, currentMonth: number, companion: string|null, budget: string|null, tagLabelMap: Record<string,string>, companionLabelMap: Record<string,string> }`
  - 戻り値: `string[]`（長さ0〜3）。要素の中身は下記ルール表の「表示文」そのもの（ラベル部分は`ctx`の該当マップから埋め込む）。

判定ルールと優先順位（この順で該当するものを集め、先頭から3件に切り詰める）：

1. `ctx.tag1` が真値かつ `d.tags && d.tags[ctx.tag1] >= 4` → `ctx.tagLabelMap[ctx.tag1] + 'との相性が高い'`
2. `ctx.tag2` が真値かつ `d.tags && d.tags[ctx.tag2] >= 4` → `ctx.tagLabelMap[ctx.tag2] + 'との相性が高い'`
3. `d.best_months && d.best_months.indexOf(ctx.currentMonth) !== -1` → `'この時期がベストシーズン'`
4. `d.beach_visibility !== null && d.beach_visibility !== undefined && d.beach_visibility >= 4` → `'海の透明度が高い'`
5. `d.beach_sand !== null && d.beach_sand !== undefined && d.beach_sand >= 4` → `'白砂のビーチ'`
6. `ctx.companion` が真値かつ `d.suited_for && d.suited_for.indexOf(ctx.companion) !== -1` → `ctx.companionLabelMap[ctx.companion] + '旅行に向いている'`
7. `ctx.budget` が真値かつ `d.totalMin <= parseInt(ctx.budget, 10) * 0.8` → `'予算に余裕あり'`

- [ ] **Step 1: Write the failing test**

`scripts/test-recommendation-reasons.mjs` を作成し、Node組み込みの `assert` を使って以下をテストする。`assets/js/recommendation-reasons.js` はブラウザでは素の`<script src>`（`type="module"`不要）として、Nodeでは下記のデフォルトimportで読み込める、軽量UMD形式で書く（Step 3で定義）：

```js
import assert from 'node:assert/strict';
import computeRecommendationReasons from '../assets/js/recommendation-reasons.js';

const tagLabelMap = { beach: '透明な海', resort: 'リゾート' };
const companionLabelMap = { couple: 'カップル・夫婦' };
const baseCtx = { tag1: null, tag2: null, currentMonth: 6, companion: null, budget: null, tagLabelMap, companionLabelMap };

// 1. 選択タグとの相性（両方該当）
assert.deepEqual(
  computeRecommendationReasons(
    { tags: { beach: 5, resort: 4 }, totalMin: 100000 },
    { ...baseCtx, tag1: 'beach', tag2: 'resort' }
  ),
  ['透明な海との相性が高い', 'リゾートとの相性が高い']
);

// d.tags が無い候補でも例外にならず空配列
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 100000 }, { ...baseCtx, tag1: 'beach' }),
  []
);

// 2. ベストシーズン（best_months が無い候補はスキップ）
assert.deepEqual(
  computeRecommendationReasons({ best_months: [6, 7], totalMin: 100000 }, baseCtx),
  ['この時期がベストシーズン']
);
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 100000 }, baseCtx),
  []
);

// 4-5. ビーチ評価
assert.deepEqual(
  computeRecommendationReasons({ beach_visibility: 4, beach_sand: 5, totalMin: 100000 }, baseCtx),
  ['海の透明度が高い', '白砂のビーチ']
);
assert.deepEqual(
  computeRecommendationReasons({ beach_visibility: 3, beach_sand: null, totalMin: 100000 }, baseCtx),
  []
);

// 6. 同行者タイプ
assert.deepEqual(
  computeRecommendationReasons(
    { suited_for: ['couple', 'family'], totalMin: 100000 },
    { ...baseCtx, companion: 'couple' }
  ),
  ['カップル・夫婦旅行に向いている']
);

// 7. 予算（空文字のときは発火しない）
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 70000 }, { ...baseCtx, budget: '100000' }),
  ['予算に余裕あり']
);
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 70000 }, { ...baseCtx, budget: '' }),
  []
);
assert.deepEqual(
  computeRecommendationReasons({ totalMin: 90000 }, { ...baseCtx, budget: '100000' }),
  []
);

// 4件以上該当する場合は3件に切り詰める
assert.deepEqual(
  computeRecommendationReasons(
    {
      tags: { beach: 5, resort: 5 },
      best_months: [6],
      beach_visibility: 5,
      beach_sand: 5,
      suited_for: ['couple'],
      totalMin: 50000
    },
    { tag1: 'beach', tag2: 'resort', currentMonth: 6, companion: 'couple', budget: '100000', tagLabelMap, companionLabelMap }
  ).length,
  3
);

console.log('All recommendation-reasons tests passed.');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node scripts/test-recommendation-reasons.mjs`
Expected: FAIL（`assets/js/recommendation-reasons.js` が存在しない、または `computeRecommendationReasons` が export されていないエラー）

- [ ] **Step 3: Implement `computeRecommendationReasons(d, ctx)` in `assets/js/recommendation-reasons.js`**

上記7ルールをこの順で判定し、該当した表示文を配列に積んで `.slice(0, 3)` で返す。ファイルは次の軽量UMD形式で包む（ブラウザでは素の`<script src>`読み込みで`window.computeRecommendationReasons`に、Nodeでは`module.exports`＝関数そのものになり、ESMから`import computeRecommendationReasons from '...'`でそのまま使える）：

```js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.computeRecommendationReasons = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function computeRecommendationReasons(d, ctx) {
    // ここに7ルールの判定を実装する
  }
  return computeRecommendationReasons;
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node scripts/test-recommendation-reasons.mjs`
Expected: `All recommendation-reasons tests passed.` が出力され、exit code 0

- [ ] **Step 5: Commit**

```bash
git add assets/js/recommendation-reasons.js scripts/test-recommendation-reasons.mjs
git commit -m "feat: add recommendation-reasons scoring for search results"
```

---

### Task 2: `_layouts/results.html` への組み込み（表示の作り替え）

**Files:**
- Modify: `_layouts/results.html:222-262`（結果リストの描画ループ）、`_layouts/results.html:4-81`（`<style>`ブロックへのCSS追加）、`_layouts/results.html:87-88`付近（`<script type="module" src="...">`の追加）

**Interfaces:**
- Consumes: Task 1 の `computeRecommendationReasons(d, ctx)`（`window.computeRecommendationReasons` として呼ぶ）
- Consumes（既存・変更なし）: `filtered`（ソート済み配列）、`tagLabelMap`、`companionLabelMap`、`tag1`/`tag2`/`companion`/`budget`/`currentMonth`（すべて既存の変数名のまま）

- [ ] **Step 1: `<script src="{{ '/assets/js/recommendation-reasons.js' | relative_url }}"></script>` を、既存のインラインscriptタグ（88行目の`<script>`）の直前に追加する**

Task 1のUMDラッパーによりクラシックスクリプトとして同期的に実行されるため、既存のインラインscriptは変更不要（`window.computeRecommendationReasons`は後続のインラインscript実行時には既に定義済み）。

- [ ] **Step 2: CSSを追加**（`<style>`ブロック内、`.back-link`ルールの直後あたり）

```css
.result-reasons { list-style: none; padding: 0; margin: 0.3rem 0 0.6rem; display: flex; flex-direction: column; gap: 0.2rem; }
.result-reasons li { font-size: 0.82rem; font-weight: 600; color: var(--sb-green-dark); }
.result-reasons li::before { content: "✓ "; color: var(--sb-green); }
```

（段階バッジ「おすすめ」「別の選択肢」は新しいCSSを作らず、既存の `.mini-season.on` / `.mini-season.off` をそのまま使う）

- [ ] **Step 3: 描画ループを上位3件・理由つきに変更する（226-261行目）**

`filtered.forEach(function (d) { ... })` を `filtered.slice(0, 3).forEach(function (d, index) { ... })` に変更し、ループ内の先頭付近（`li.className = 'result-card';` の直後）に以下を追加する：

```js
var tierBadge = index === 0
  ? '<span class="mini-season on">おすすめ</span>'
  : '<span class="mini-season off">別の選択肢</span>';
var reasons = window.computeRecommendationReasons(d, {
  tag1: tag1, tag2: tag2, currentMonth: currentMonth, companion: companion, budget: budget,
  tagLabelMap: tagLabelMap, companionLabelMap: companionLabelMap
});
var reasonsHtml = reasons.length
  ? '<ul class="result-reasons">' + reasons.map(function (r) { return '<li>' + r + '</li>'; }).join('') + '</ul>'
  : '';
```

`li.innerHTML` の組み立て内、`.result-card-head` の冒頭（`seasonBadge`より前）に `tierBadge` を追加し、`.result-card-desc` の段落の直後・`.result-card-price` の直前に `reasonsHtml` を挿入する。`filtered.length === 0` の空判定（223行目）は変更しない（スライス前の `filtered` 全体で判定したままにする）。

- [ ] **Step 4: ブラウザでの手動確認**

Jekyllをローカルでビルドできない環境のため（`Gemfile`なし）、`scratchpad`配下に一時的な確認用HTMLファイル（例：`/tmp以下の作業用、リポジトリにはコミットしない`）を作り、`{{ site.data.destinations | jsonify }}` の代わりに手書きのサンプル配列（最低3件：①タグ・シーズン・ビーチ評価が揃って3件理由が出る候補、②理由が1件だけの候補、③理由が0件の候補）を埋め込んだ上で、`_layouts/results.html` の `<style>`と`<script>`部分（および`assets/js/recommendation-reasons.js`の内容）をそのまま貼り付けたページを用意し、ブラウザで開いてスクリーンショットを確認する：

- 1件目のカードに「おすすめ」バッジが付き、2〜3件目に「別の選択肢」バッジが付くこと
- 理由が3件揃う候補で、チェックマーク付きの理由リストが3行出ること
- 理由が0件の候補で、空の`<ul>`やラベルだけの空欄が出ないこと（理由ブロック自体が無いこと）
- 既存の★評価ボックス・価格・内訳の表示が壊れていないこと

確認後、この一時HTMLファイルは削除する（リポジトリにコミットしない）。

- [ ] **Step 5: Commit**

```bash
git add _layouts/results.html
git commit -m "feat: show recommendation tier and reasons on search results"
```
