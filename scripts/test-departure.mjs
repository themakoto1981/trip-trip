import assert from 'node:assert/strict';
import Dep from '../assets/js/departure.js';

// 記事ページの「東京発／関西発」切り替え（2026-12-27）：選んだ方だけを表示し、選択はブラウザに記憶して次の記事にも引き継ぐ

// --- 値の正規化：知らない値は東京発（既定） ---
assert.equal(Dep.normalize('kansai'), 'kansai');
assert.equal(Dep.normalize('tokyo'), 'tokyo');
assert.equal(Dep.normalize('osaka'), 'tokyo');
assert.equal(Dep.normalize(null), 'tokyo');
assert.equal(Dep.normalize(undefined), 'tokyo');

// --- 記憶（localStorage 互換のオブジェクト） ---
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m }; };
const s = mem();
assert.equal(Dep.load(s), 'tokyo');           // 何も保存していなければ東京発
Dep.save(s, 'kansai');
assert.equal(Dep.load(s), 'kansai');           // 次の記事でも関西発のまま
assert.equal(s._m[Dep.STORAGE_KEY], 'kansai');
Dep.save(s, 'nagoya');                         // 知らない値は保存しない（東京発として扱う）
assert.equal(Dep.load(s), 'tokyo');
// プライベートブラウズ等で localStorage が使えなくても例外にせず、東京発で動く
const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
assert.equal(Dep.load(broken), 'tokyo');
assert.doesNotThrow(() => Dep.save(broken, 'kansai'));
assert.equal(Dep.load(undefined), 'tokyo');
assert.doesNotThrow(() => Dep.save(undefined, 'kansai'));

// --- 出し分け：data-dep の付いた要素は選んだ方だけ表示。data-dep が無い要素（両方共通の文）は常に表示 ---
assert.equal(Dep.isVisible('tokyo', 'tokyo'), true);
assert.equal(Dep.isVisible('kansai', 'tokyo'), false);
assert.equal(Dep.isVisible('kansai', 'kansai'), true);
assert.equal(Dep.isVisible('tokyo', 'kansai'), false);
assert.equal(Dep.isVisible(null, 'kansai'), true);
assert.equal(Dep.isVisible('', 'tokyo'), true);

// --- ボタンの表記 ---
assert.deepEqual(Dep.OPTIONS, [['tokyo', '東京発'], ['kansai', '関西発']]);

console.log('departure: all tests passed');
