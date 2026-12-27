// TRIP×TRIP 地図ジェネレーター
//
// 出力（assets/images/maps/ 以下）:
//   base/asia.svg               … 日本〜東南アジアのベース地図（使い回し用）
//   base/asia-destinations.svg  … ベース地図＋全行き先のドット
//   islands/<slug>.svg          … 各行き先の島（エリア）拡大図
//   routes/<slug>.svg           … 東京・大阪からのアーチ＋所要時間＋島の拡大図インセット（記事用の完成形）
//
// 使い方は scripts/maps/README.md を参照。
// データ: Natural Earth（world-atlas, パブリックドメイン）／GSHHG 全解像度海岸線（Wessel & Smith, LGPL）

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const topojson = require("topojson-client");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const OUT = path.join(ROOT, "assets/images/maps");
const CACHE = path.join(HERE, ".cache");

// ---------------------------------------------------------------- スタイル
const C = {
  sea: "#E3ECEC",
  land: "#A9BCA3",
  landEdge: "#97AC92",
  border: "#EEF1E8",
  countryText: "#5D7260",
  seaText: "#6F8D96",
  city: "#4B2E1E",
  cityText: "#4B2E1E",
  route: "#8C7A5B",
  dest: "#C8364B",
  pill: "#6E5A32",
  panel: "#F7F3EA",
  islandLand: "#D3BF94",
  islandEdge: "#B39F75",
  islandOther: "#EBE5D8",
  islandSea: "#FFFFFF",
  islandText: "#4B2E1E",
};
const SERIF = `'Noto Serif JP','Hiragino Mincho ProN','Yu Mincho',serif`;
const SANS = `'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif`;

// ---------------------------------------------------------------- ラベル
const COUNTRIES = [
  ["日本", 136.2, 37.6, 22],
  ["韓国", 128.0, 36.3, 15],
  ["中華人民共和国", 113.0, 29.5, 20],
  ["台湾", 121.0, 23.7, 14],
  ["フィリピン", 122.6, 15.6, 17],
  ["ベトナム", 107.6, 14.2, 15],
  ["ラオス", 102.7, 19.3, 14],
  ["タイ", 100.9, 15.6, 17],
  ["カンボジア", 104.8, 12.8, 14],
  ["ミャンマー", 96.0, 21.4, 16],
  ["マレーシア", 102.3, 4.0, 15],
  ["マレーシア", 116.3, 4.6, 15],
  ["インドネシア", 113.6, -1.1, 18],
  ["インドネシア", 102.0, -2.5, 15],
];
const SEAS = [
  ["日本海", 134.5, 40.4, 16],
  ["東シナ海", 125.2, 29.6, 16],
  ["太平洋", 141.5, 27.0, 20],
  ["フィリピン海", 132.0, 18.5, 16],
  ["南シナ海", 113.5, 13.5, 18],
  ["アンダマン海", 96.0, 10.5, 14],
  ["タイランド湾", 101.4, 9.4, 13],
  ["スールー海", 120.4, 8.4, 13],
  ["セレベス海", 122.6, 3.6, 13],
  ["ジャワ海", 112.0, -5.2, 14],
  ["インド洋", 100.0, -7.5, 18],
];
// [名前, lng, lat, ラベル位置] 位置: r/l/t/b
const CITIES = [
  ["東京", 139.77, 35.68, "r"],
  ["大阪", 135.50, 34.69, "b"],
  ["ソウル", 126.98, 37.57, "t"],
  ["那覇", 127.68, 26.21, "r"],
  ["台北", 121.56, 25.04, "r"],
  ["香港", 114.17, 22.32, "b"],
  ["マニラ", 120.98, 14.60, "l"],
  ["ハノイ", 105.85, 21.03, "r"],
  ["バンコク", 100.50, 13.76, "l"],
  ["ホーチミン", 106.66, 10.76, "r"],
  ["クアラルンプール", 101.69, 3.14, "l"],
  ["シンガポール", 103.82, 1.35, "r"],
  ["ジャカルタ", 106.85, -6.21, "b"],
];
const ORIGINS = { tokyo: ["東京", 139.77, 35.68], osaka: ["大阪", 135.50, 34.69] };

// 島マップの表示範囲（km）を自動判定から上書きしたいもの。半径ではなく「一辺」の目安
// spanKm: 表示範囲の一辺の目安（km）／center: [lat, lng]
// marker: 島全体ではなく「島の一部・本土の街」を指す行き先なので赤いピンを立てる
// highlightKm: 中心からこの距離以内の島をすべて主役色で塗る（諸島の場合）
const ISLAND_OVERRIDES = {
  "bali-guide": { spanKm: 260, center: [-8.4, 115.3] },
  "bohol-guide": { local: "港・空港→アロナビーチ：車 約20〜30分", spanKm: 110, center: [9.85, 124.15], targetAt: [[9.85, 124.15], [9.57, 123.78]] },
  "cebu-guide": { spanKm: 230, center: [10.3, 123.85] },
  "lombok-guide": { spanKm: 110, center: [-8.6, 116.35] },
  "el-nido-guide": { local: "空港→エルニドの町：トライシクル 約15分", spanKm: 60, marker: true },
  "coron-guide": { local: "空港→コロンの町：車 約30分", spanKm: 55, center: [11.95, 120.15], marker: true },
  "danang-hoian-guide": { local: "空港→ダナン市内：車 約10〜15分", spanKm: 60, center: [16.0, 108.3], marker: true },
  "nhatrang-guide": { spanKm: 45, marker: true },
  "mui-ne-guide": { spanKm: 45, marker: true },
  "pattaya-guide": { local: "バス乗り場→宿泊エリア：Grabカー 約20〜30分", spanKm: 45, center: [12.88, 100.85], marker: true },
  "krabi-guide": { spanKm: 45, center: [8.0, 98.85], marker: true },
  // パリ島は小さすぎてGSHHSに輪郭が無いので、ジャカルタ湾ごと見せてピンで示す
  "pulau-pari-guide": { spanKm: 70, center: [-5.95, 106.72], marker: true },
  "komodo-guide": { local: "ラブアンバジョ空港→町：車 約10分", spanKm: 70, center: [-8.6, 119.55], highlightKm: 22 },
  "perhentian-guide": { spanKm: 18, highlightKm: 5 },
  "gili-trawangan-guide": { spanKm: 14, center: [-8.36, 116.06] },
  "gili-air-guide": { spanKm: 14, center: [-8.36, 116.06] },
  "gili-meno-guide": { spanKm: 14, center: [-8.36, 116.06] },
  "nusa-penida-guide": { spanKm: 36, center: [-8.72, 115.5] },
  "nusa-lembongan-guide": { spanKm: 36, center: [-8.72, 115.5] },
  "koh-rong-guide": { spanKm: 45, center: [10.6, 103.3] },
  "koh-rong-samloem-guide": { spanKm: 45, center: [10.6, 103.3] },
  "koh-phiphi-guide": { local: "島内は車が走れないため、ホテルまでは徒歩", spanKm: 20 },
  "koh-larn-guide": { spanKm: 20, center: [12.92, 100.83] },
  "redang-guide": { spanKm: 30 },
  "koh-lipe-guide": { spanKm: 22, center: [6.52, 99.27] },
  "karimunjawa-guide": { spanKm: 30, center: [-5.82, 110.46], marker: true },
  "koh-yao-noi-guide": { spanKm: 22, center: [8.10, 98.59], marker: true },
  "huahin-guide": { local: "バスターミナル→宿泊エリア：Grabカー 約10〜15分", spanKm: 45, center: [12.57, 99.96], marker: true },
  "moalboal-guide": { spanKm: 70, center: [9.95, 123.45], marker: true },
  "koh-kradan-guide": { spanKm: 10, center: [7.3103, 99.2524], marker: true },
  "bantayan-guide": { spanKm: 45, center: [11.21, 123.75], marker: true },
  "apo-guide": { local: "マラタパイ港→アポ島：ボート 約30分〜1時間", spanKm: 15, center: [9.079, 123.271], marker: true },
  "koh-ngai-guide": { local: "パクメン桟橋→ガイ島：ロングテールボート 約45分", spanKm: 12, center: [7.4111, 99.2042], marker: true },
  "koh-mook-guide": { spanKm: 9, center: [7.370857, 99.297964], marker: true },
  "koh-payam-guide": { spanKm: 10, center: [9.74, 98.415], marker: true },
  "camotes-islands-guide": { spanKm: 25, center: [10.62, 124.31], marker: true },
  "dinagat-islands-guide": { local: "サンホセ⇔周辺ビーチ：トライシクル／ハバルハバル 約10〜20分", spanKm: 35, center: [10.00, 125.50], marker: true },
  "raja-ampat-guide": { spanKm: 120, center: [-0.50, 130.60], marker: true },
  "pangkor-guide": { local: "パンコール桟橋→各ビーチ：乗り合いタクシー 約10〜15分", spanKm: 20, center: [4.24, 100.575] },
  "sumba-guide": { local: "タンボラカ空港→各ホテル：車 約20分〜2時間", spanKm: 130, center: [-9.62, 119.4] },
  "phu-quy-guide": { local: "フークイ港→各ホテル：車 約2〜3分", spanKm: 12, center: [10.52, 108.95] },
  "penghu-guide": { local: "澎湖空港→馬公の町なか：タクシー 約15〜20分", spanKm: 70, center: [23.43, 119.50] },
  "andaman-havelock-guide": { local: "ハヴロック島の桟橋→各ホテル：タクシー 約20〜30分", spanKm: 30, center: [11.99, 92.98] },
  "koh-jum-guide": { local: "クラビ空港→各宿：乗り合いバン＋ロングテールボート 約1時間45分", spanKm: 14, center: [7.82, 98.97] },
  "koh-libong-guide": { local: "トラン空港→各宿：乗り合いバン＋ロングテールボート 約2時間40分", spanKm: 20, center: [7.25, 99.40] },
  "puerto-galera-guide": { local: "バラテロ港→各ビーチ：トライシクル 約12〜19分", spanKm: 16, center: [13.505, 120.935] },
  "port-barton-guide": { local: "バスターミナル→各宿：徒歩 約7〜8分", spanKm: 14, center: [10.42, 119.172], marker: true },
  "cat-ba-guide": { local: "カットバの町→各宿：タクシー 約4〜9分", spanKm: 30, center: [20.76, 107.02] },
  "quy-nhon-guide": { local: "フーカット空港→市街地：車 約50分", spanKm: 50, center: [13.82, 109.17], marker: true },
  "samal-guide": { local: "ダバオ空港→ササ埠頭：車 約13分＋フェリー 約30分", spanKm: 40, center: [7.06, 125.69], marker: true },
  "xiaoliuqiu-guide": { local: "白沙尾港→各宿：電動アシスト自転車 約5分", spanKm: 8, center: [22.342, 120.372], marker: true },
  "koh-si-chang-guide": { local: "シーラチャー→島：フェリー 約45分", spanKm: 18, center: [13.165, 100.86], marker: true },
  "gili-gede-guide": { local: "ココモの桟橋→各宿：徒歩 約3〜19分", spanKm: 14, center: [-8.735, 115.91], marker: true },
};
// 島マップのラベル（長い名前を短く）
const SHORT_NAMES = {
  "el-nido-guide": "エルニド",
  "coron-guide": "コロン",
  "krabi-guide": "ライレイビーチ",
  "danang-hoian-guide": "ダナン・ホイアン",
};

// ---------------------------------------------------------------- 投影（メルカトル）
const rad = (d) => (d * Math.PI) / 180;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2));
function makeProj(b, W, H) {
  // b = {west, east, south, north}; 縦横比は W/H に合わせて自動で広げる
  let x0 = rad(b.west), x1 = rad(b.east);
  let y0 = mercY(b.south), y1 = mercY(b.north);
  const k = Math.min(W / (x1 - x0), H / (y1 - y0));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const f = ([lng, lat]) => [W / 2 + (rad(lng) - cx) * k, H / 2 - (mercY(lat) - cy) * k];
  f.inv = ([x, y]) => {
    const lng = ((x - W / 2) / k + cx) * 180 / Math.PI;
    const lat = (2 * Math.atan(Math.exp((H / 2 - y) / k + cy)) - Math.PI / 2) * 180 / Math.PI;
    return [lng, lat];
  };
  f.k = k;
  return f;
}

// ---------------------------------------------------------------- データ
function polysOf(geom) {
  if (!geom) return [];
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  if (geom.type === "GeometryCollection") return geom.geometries.flatMap(polysOf);
  return [];
}
function ringBBox(r) {
  let w = 1e9, e = -1e9, s = 1e9, n = -1e9;
  for (const [x, y] of r) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return { west: w, east: e, south: s, north: n };
}
const hit = (a, b) => a.west <= b.east && a.east >= b.west && a.south <= b.north && a.north >= b.south;

function loadCountries() {
  const topo = require("world-atlas/countries-10m.json");
  const fc = topojson.feature(topo, topo.objects.countries);
  const area = { west: 85, east: 155, south: -15, north: 50 };
  const polys = [];
  for (const f of fc.features) for (const p of polysOf(f.geometry)) {
    const bb = ringBBox(p[0]);
    if (hit(bb, area)) polys.push({ rings: p, bb });
  }
  return polys;
}

function loadCoast() {
  // extract_gshhs.py が作るキャッシュ（GSHHS全解像度の海岸線）
  const f = path.join(CACHE, "gshhs-f.json");
  if (!fs.existsSync(f)) throw new Error("先に scripts/maps/extract_gshhs.py を実行してください（README参照）");
  const all = JSON.parse(fs.readFileSync(f, "utf8"));
  return { land: all.filter((p) => p.type === 1 || p.type === 3), water: all.filter((p) => p.type === 2 || p.type === 4) };
}

// ---------------------------------------------------------------- SVG部品
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (n) => Math.round(n * 10) / 10;

function clipRing(pts, x0, y0, x1, y1) {
  // Sutherland–Hodgman（画面の矩形でポリゴンを切り抜く）
  const edges = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]],
  ];
  let out = pts;
  for (const [inside, cut] of edges) {
    const input = out; out = [];
    if (!input.length) break;
    let prev = input[input.length - 1];
    for (const cur of input) {
      if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); }
      else if (inside(prev)) out.push(cut(prev, cur));
      prev = cur;
    }
  }
  return out;
}

function chaikin(pts, iter) {
  // 角を丸めて、GSHHSの階段状の海岸線をなめらかにする
  for (let k = 0; k < iter; k++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}

function pathFor(polys, proj, view, tol = 0.6, W = 0, H = 0, smooth = 0) {
  // view: 画面範囲 {west,east,south,north}（経緯度）。範囲外のポリゴンは捨て、はみ出す部分は切り抜く
  const m = 20;
  let d = "";
  for (const { rings, bb } of polys) {
    if (!hit(bb, view)) continue;
    for (const ring of rings) {
      const rb = ring.length > 50 ? ringBBox(ring) : bb;
      if (!hit(rb, view)) continue;
      let pts = [], last = null;
      for (const c of ring) {
        const p = proj(c);
        if (last && Math.abs(p[0] - last[0]) < tol && Math.abs(p[1] - last[1]) < tol) continue;
        pts.push(p); last = p;
      }
      if (smooth && pts.length >= 4) pts = chaikin(pts, smooth);
      if (W) pts = clipRing(pts, -m, -m, W + m, H + m);
      if (pts.length < 3) continue;
      d += "M" + pts.map(([x, y]) => fmt(x) + " " + fmt(y)).join("L") + "Z";
    }
  }
  return d;
}

function viewOf(proj, W, H, pad = 0.05) {
  const [w, n] = proj.inv([-W * pad, -H * pad]);
  const [e, s] = proj.inv([W * (1 + pad), H * (1 + pad)]);
  return { west: w, east: e, south: s, north: n };
}

function text(x, y, s, { size = 14, fill = "#000", font = SANS, weight = 500, anchor = "middle", spacing = 0, halo = null, cls = "" } = {}) {
  const common = `x="${fmt(x)}" y="${fmt(y)}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${spacing}"${cls ? ` class="${cls}"` : ""}`;
  const h = halo ? `<text ${common} fill="none" stroke="${halo}" stroke-width="${Math.max(3, size / 4)}" stroke-linejoin="round">${esc(s)}</text>` : "";
  return h + `<text ${common} fill="${fill}">${esc(s)}</text>`;
}

function cityLabel(x, y, name, pos, size) {
  const off = size * 0.75;
  const [dx, dy, anchor] = { r: [off, size * 0.35, "start"], l: [-off, size * 0.35, "end"], t: [0, -off * 0.9, "middle"], b: [0, off + size * 0.75, "middle"] }[pos];
  return text(x + dx, y + dy, name, { size, fill: C.cityText, weight: 700, anchor, halo: "rgba(255,255,255,0.75)" });
}

// ---------------------------------------------------------------- ベース地図
function renderBase(bounds, W, H, { countries, scale = 1, cities = CITIES, showSeas = true, showCountries = true }) {
  const proj = makeProj(bounds, W, H);
  const view = viewOf(proj, W, H);
  const land = pathFor(countries, proj, view, 0.8, W, H);
  const s = scale;
  let g = "";
  g += `<rect id="sea" width="${W}" height="${H}" fill="${C.sea}"/>`;
  g += `<path id="land" d="${land}" fill="${C.land}" stroke="${C.border}" stroke-width="${0.9 * s}" stroke-linejoin="round"/>`;
  if (showSeas) {
    g += `<g id="labels-sea">`;
    for (const [n, lng, lat, size] of SEAS) { const [x, y] = proj([lng, lat]); g += text(x, y, n, { size: size * s, fill: C.seaText, font: SERIF, spacing: 2 * s }); }
    g += `</g>`;
  }
  if (showCountries) {
    g += `<g id="labels-country">`;
    for (const [n, lng, lat, size] of COUNTRIES) { const [x, y] = proj([lng, lat]); g += text(x, y, n, { size: size * s, fill: C.countryText, font: SERIF, spacing: 2 * s }); }
    g += `</g>`;
  }
  g += `<g id="cities">`;
  for (const [n, lng, lat, pos] of cities) {
    const [x, y] = proj([lng, lat]);
    g += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${4.5 * s}" fill="${C.city}" stroke="#fff" stroke-width="${1.2 * s}"/>`;
    g += cityLabel(x, y, n, pos, 15 * s);
  }
  g += `</g>`;
  return { proj, body: g };
}

function svgDoc(W, H, body, { title = "", credit = "" } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"${title ? ` aria-label="${esc(title)}"` : ""}>` +
    (title ? `<title>${esc(title)}</title>` : "") + body +
    (credit ? text(W - 8, H - 8, credit, { size: 10, fill: "rgba(75,46,30,0.55)", anchor: "end", weight: 400 }) : "") +
    `</svg>\n`;
}

// ---------------------------------------------------------------- 島マップ
const KM_PER_DEG = 111.32;
function islandBounds(dest, osm, aspect = 1) {
  const ov = ISLAND_OVERRIDES[dest.slug] || {};
  let [clat, clng] = ov.center || [dest.lat, dest.lng];
  let span = ov.spanKm;
  if (!span) {
    // 行き先の座標を含む（なければ最寄りの）陸地ポリゴンの大きさから表示範囲を決める
    let best = null, bestD = 1e9;
    for (const p of osm.land) {
      const bb = p.bb;
      const dx = Math.max(bb.west - dest.lng, 0, dest.lng - bb.east);
      const dy = Math.max(bb.south - dest.lat, 0, dest.lat - bb.north);
      const d = Math.hypot(dx, dy);
      const size = Math.hypot(bb.east - bb.west, bb.north - bb.south);
      if (d < bestD - 1e-9 || (d < 1e-9 && size < Math.hypot(best.bb.east - best.bb.west, best.bb.north - best.bb.south))) { best = p; bestD = d; }
    }
    const bb = best.bb;
    const wKm = (bb.east - bb.west) * KM_PER_DEG * Math.cos(rad(dest.lat));
    const hKm = (bb.north - bb.south) * KM_PER_DEG;
    span = Math.min(Math.max(wKm, hKm) * 1.35, 60);
    span = Math.max(span, 8);
    if (Math.max(wKm, hKm) * 1.35 <= 60) { clat = (bb.north + bb.south) / 2; clng = (bb.east + bb.west) / 2; }
  }
  // 枠（箱）の縦横比に span を合わせ、正方形の範囲を箱に収めたときに生じる左右・上下の余白をなくす
  const spanW = span * Math.max(aspect, 1), spanH = span * Math.max(1 / aspect, 1);
  const dLat = spanH / 2 / KM_PER_DEG, dLng = spanW / 2 / (KM_PER_DEG * Math.cos(rad(clat)));
  return { bounds: { west: clng - dLng, east: clng + dLng, south: clat - dLat, north: clat + dLat }, span };
}

function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function kmBetween([lng1, lat1], [lng2, lat2]) {
  return Math.hypot((lng2 - lng1) * KM_PER_DEG * Math.cos(rad(lat1)), (lat2 - lat1) * KM_PER_DEG);
}
// 行き先の主役となる島（ポリゴン）を選ぶ
function targetPolys(dest, land) {
  const ov = ISLAND_OVERRIDES[dest.slug] || {};
  if (ov.highlightKm) {
    const c = ov.center ? [ov.center[1], ov.center[0]] : [dest.lng, dest.lat];
    return new Set(land.filter((p) => Math.abs(p.bb.west - c[0]) < 1 && Math.abs(p.bb.south - c[1]) < 1 && p.rings[0].some((v) => kmBetween(c, v) <= ov.highlightKm)));
  }
  if (ov.marker) return new Set();
  const picks = (ov.targetAt || [[dest.lat, dest.lng]]).map(([lat, lng]) => [lng, lat]);
  const out = new Set();
  for (const pt of picks) {
    let best = null, bestD = 1e9;
    for (const p of land) {
      const bb = p.bb;
      if (bb.east - bb.west + bb.north - bb.south > 5) continue; // 大陸・大きな島は主役にしない
      if (pt[0] < bb.west - 0.3 || pt[0] > bb.east + 0.3 || pt[1] < bb.south - 0.3 || pt[1] > bb.north + 0.3) continue;
      let d = 0;
      if (!pointInRing(pt, p.rings[0])) { d = 1e9; for (const v of p.rings[0]) d = Math.min(d, kmBetween(pt, v)); }
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) out.add(best);
  }
  return out;
}

function niceScale(kmPerPx, maxPx) {
  const steps = [0.5, 1, 2, 3, 5, 10, 20, 30, 50, 100];
  let km = steps[0];
  for (const s of steps) if (s / kmPerPx <= maxPx) km = s;
  return { km, px: km / kmPerPx };
}

function renderIsland(dest, osm, W, H, { frame = true, scale = 1, bounds: forced = null, overlay = null, noTitle = false } = {}) {
  const bounds = forced || islandBounds(dest, osm).bounds;
  const proj = makeProj(bounds, W, H);
  const view = viewOf(proj, W, H);
  const s = scale;
  const targets = targetPolys(dest, osm.land);
  const ov = ISLAND_OVERRIDES[dest.slug] || {};
  const d = pathFor(osm.land.filter((p) => !targets.has(p)), proj, view, 1.2, W, H, 2);
  const dt = pathFor([...targets], proj, view, 1.2, W, H, 2);
  const lakes = pathFor(osm.water, proj, view, 1.2, W, H, 2);
  let g = "";
  if (frame) g += `<rect width="${W}" height="${H}" fill="${C.islandSea}"/>`;
  const otherFill = targets.size ? C.islandOther : C.islandLand;
  g += `<path id="land-other" d="${d}" fill="${otherFill}" stroke="${C.islandEdge}" stroke-width="${0.8 * s}" stroke-linejoin="round"/>`;
  if (dt) g += `<path id="land-target" d="${dt}" fill="${C.islandLand}" stroke="${C.islandEdge}" stroke-width="${1.2 * s}" stroke-linejoin="round"/>`;
  if (lakes) g += `<path d="${lakes}" fill="${C.islandSea}" stroke="${C.islandEdge}" stroke-width="${0.6 * s}"/>`;
  // マーカー（行き先の代表地点）
  const [px, py] = proj([dest.lng, dest.lat]);
  if (ov.marker) g += `<g id="marker"><circle cx="${fmt(px)}" cy="${fmt(py)}" r="${9 * s}" fill="${C.dest}" fill-opacity="0.18"/><circle cx="${fmt(px)}" cy="${fmt(py)}" r="${5 * s}" fill="${C.dest}" stroke="#fff" stroke-width="${1.6 * s}"/></g>`;
  if (overlay) g += overlay(proj);
  // 名前ラベル
  const name = SHORT_NAMES[dest.slug] || dest.name;
  if (!noTitle) {
  const labelSize = 26 * s;
  const lx = W - 18 * s, ly = 18 * s + labelSize;
  g += text(lx, ly, name, { size: labelSize, fill: C.islandText, font: SERIF, weight: 700, anchor: "end", spacing: 3 * s, halo: "rgba(255,255,255,0.9)" });
  g += text(lx, ly + 18 * s, dest.en_name || "", { size: 11 * s, fill: C.islandText, anchor: "end", weight: 400, halo: "rgba(255,255,255,0.9)" });
  }
  // スケールバー
  const midLat = (bounds.north + bounds.south) / 2;
  const kmPerPx = (6371 * Math.cos(rad(midLat))) / proj.k;
  const sc = niceScale(kmPerPx, W * 0.22);
  const sx = noTitle ? W - 18 * s - sc.px : 18 * s, sy = noTitle ? 30 * s : H - 18 * s;
  g += `<g id="scale" stroke="${C.islandText}" stroke-width="${1.4 * s}" fill="none"><path d="M${fmt(sx)} ${fmt(sy - 5 * s)}V${fmt(sy)}H${fmt(sx + sc.px)}V${fmt(sy - 5 * s)}"/></g>`;
  g += text(sx + sc.px / 2, sy - 8 * s, `${sc.km}km`, { size: 11 * s, fill: C.islandText, weight: 500, halo: "rgba(255,255,255,0.9)" });
  return { body: g, proj, marker: [px, py] };
}

// ---------------------------------------------------------------- 経由ルート（行き方マップ）
// 各記事の「行き方」セクション（と destinations.yml の flight_hours）に書かれている基本ルートを写したもの。
// 記事の行き方を変えたら、ここも合わせて直すこと。記事に書いていない時間は書かない（ラベルは手段だけにする）。
//
// from : 日本側の出発空港の表記
// legs : [到着地点名, lng, lat, 手段, ラベル, メモ]  最後の要素は行き先（地点名・座標は null で destinations.yml の値を使う）
//        手段: air=飛行機（実線） / car=車・バス（破線） / boat=船（点線）
// alt  : 別ルートの注記。altFromPoint（[地名, lng, lat]）があれば拡大図に細い点線で描く
//        （dualOrigin用の altFrom＝出発地名の配列とは別物。混同しないこと）
// local: 着いてからの現地移動（空港→ホテルなど）。記事に所要時間が書いてあるものだけ
const P = {
  bkk: ["バンコク", 100.75, 13.69], kul: ["クアラルンプール", 101.71, 2.74], mnl: ["マニラ", 121.02, 14.51],
  sgn: ["ホーチミン", 106.66, 10.82], cgk: ["ジャカルタ", 106.66, -6.13], ceb: ["セブ", 123.98, 10.31],
  dps: ["デンパサール", 115.17, -8.75], sin: ["シンガポール", 103.99, 1.36],
};
const L = (pt, by, label, note) => [...pt, by, label, note];
const D = (by, label, note) => [null, null, null, by, label, note];
// 国際線（日本→乗継空港）の所要時間。出典：同じ乗継空港を使う既存記事の記載
const INTL_BKK = "国際線 約6〜6.5時間"; // koh-chang-guide ほか（成田・羽田・関西→バンコク）
const INTL_MNL = "国際線 直行 約5時間"; // coron-guide（成田→マニラ）
const INTL_CEB = "国際線 直行 約5時間"; // cebu-guide（成田→セブ。関西発は約4時間25分）
const INTL_SGN = "国際線 直行 約6時間"; // con-dao-guide・nhatrang-guide（→ホーチミン）
const INTL_CGK = "国際線 直行 約8時間"; // pulau-pari-guide（ANA直行便→ジャカルタ）
const INTL_KUL = "国際線 直行 約7〜8時間"; // 記事に記載なし。成田→KL直行の時刻表（7時間15分〜7時間40分）をWebSearchで確認、2026-11-20
const ROUTES = {
  "bali-guide": { from: "成田", legs: [D("air", "国際線 直行 約7〜8時間")], altFrom: ["羽田", "関西"], altMain: { via: P.kul, label: "クアラルンプール", note: "ここで乗継 約12〜14時間", inLabel: "国際線 約7時間", outLabel: "国際線 約3時間" } },
  "bintan-guide": { local: "港→ラゴイ地区：車 約15分", from: "成田・羽田・関西", legs: [L(P.sin, "air", "国際線 直行 約7時間"), D("boat", "高速フェリー 約1時間")] },
  "belitung-guide": { local: "空港→タンジュンクラヤン：車 約30〜40分", from: "成田", legs: [L(P.cgk, "air", "国際線 直行 約7時間50分"), D("air", "国内線 約1時間10分")], altFrom: ["関西"], altMain: { via: P.kul, label: "クアラルンプール", note: "ここで乗継", inLabel: "国際線 約7時間", outLabel: "国際線 約2時間10分" } },
  "cebu-guide": { from: "成田・関西", legs: [D("air", "国際線 直行 約5時間")] },
  "moalboal-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB), D("car", "車 約3〜4時間")] },
  "danang-hoian-guide": { from: "成田・関西", legs: [D("air", "国際線 直行 約5時間40分")] },
  "boracay-guide": { from: "成田・羽田・関西", legs: [L(P.mnl, "air", INTL_MNL, "ここで1泊"), L(["カティクラン空港", 121.95, 11.93], "air", "国内線 約1時間"), D("boat", "トライシクル＋船 約30分")], alt: "カリボ空港（車で約1時間30分）経由の別ルートあり" },
  "phuket-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), D("air", "国内線 約1時間30分")] },
  "langkawi-guide": { from: "成田・関西", legs: [L(P.kul, "air", INTL_KUL), D("air", "国内線 約1時間15分")], alt: "ペナン島から高速フェリーの別ルートあり" },
  "kota-kinabalu-guide": { local: "空港→市内（ガヤストリート周辺）：車で約20分", from: "成田・関西", legs: [L(P.kul, "air", INTL_KUL), D("air", "国内線 約2時間40分")] },
  "koh-lipe-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["ハジャイ", 100.39, 6.93], "air", "国内線 約1時間半", "ここで1泊"), L(["パクバラ桟橋", 99.73, 6.86], "car", "車"), D("boat", "スピードボート 約1時間30分", "最終便 13:30頃")], alt: "ランカウイ島（マレーシア）からフェリーの別ルートあり", altFromPoint: ["ランカウイ島", 99.85, 6.30] },
  "redang-guide": { from: "成田・関西", legs: [L(P.kul, "air", INTL_KUL), L(["クアラトレンガヌ", 103.10, 5.38], "air", "国内線 約1時間"), D("boat", "車 約30分＋フェリー 約1時間")] },
  "koh-phiphi-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["プーケット", 98.32, 8.11], "air", "国内線 約1時間30分", "ここで1泊"), D("boat", "車 約55分＋船 約1〜2時間")], alt: "クラビ経由（船 約1時間30分〜2時間）の別ルートあり" },
  "koh-chang-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["トラート", 102.32, 12.27], "air", "国内線"), D("boat", "車＋フェリー")], alt: "バンコクの空港から直行バスの別ルートあり" },
  "pulau-pari-guide": { from: "成田（関西発はシンガポール乗継）", legs: [L(P.cgk, "air", "国際線 直行 約8時間"), D("boat", "高速船（1日1往復）")] },
  "phuquoc-guide": { from: "成田・関西", legs: [L(P.sgn, "air", "国際線 約6〜7時間", "乗継 2.5〜3時間"), D("air", "国内線 約1時間")], alt: "ハノイ経由の別ルートあり" },
  "koh-samui-guide": { local: "空港→チャウエン周辺：Grabカー 約15〜20分", from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), D("air", "国内線 約1時間")], alt: "スラタニ＋フェリーの節約ルートあり" },
  "koh-tao-guide": { from: "成田・関西", legs: [L(P.bkk, "air", "国際線 約6〜7時間"), L(["サムイ島", 100.06, 9.55], "air", "国内線 約1時間"), D("boat", "高速船")], alt: "チュンポン経由（安いが乗継多め）の別ルートあり" },
  "el-nido-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB), D("air", "国内線 約1時間50分")], alt: "クラーク経由の別ルートあり" },
  "nusa-penida-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7〜8時間"), L(["サヌール", 115.26, -8.68], "car", "車", "ここで1泊"), D("boat", "高速ボート 約30〜45分")] },
  "nusa-lembongan-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7〜8時間"), L(["サヌール", 115.26, -8.68], "car", "車", "ここで1泊"), D("boat", "高速ボート 約30分")] },
  "gili-trawangan-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7〜8時間"), L(["パダンバイ", 115.51, -8.53], "car", "車 1時間半〜2時間", "ここで前泊"), D("boat", "高速ボート 約1時間半")] },
  "gili-air-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7〜8時間"), L(["パダンバイ", 115.51, -8.53], "car", "車"), D("boat", "高速ボート 約2時間")] },
  "gili-meno-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7〜8時間"), L(["パダンバイ", 115.51, -8.53], "car", "車"), D("boat", "高速ボート 約2時間")] },
  "coron-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB, "ここで1泊"), D("air", "国内線 約1時間20分〜1時間40分")], alt: "クラーク経由の別ルートあり" },
  "con-dao-guide": { local: "空港→ホテル：タクシー 約10〜15分", from: "成田・関西", legs: [L(P.sgn, "air", "国際線 直行 約6時間", "ここで1泊"), D("air", "国内線 約50分")] },
  "siargao-guide": { local: "空港→ホテル：バン・トライシクル 約40〜60分", from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB, "ここで1泊"), D("air", "国内線 約50分")] },
  "camiguin-guide": { local: "空港→ホテル：トライシクル 約20分", from: "成田・関西", legs: [L(P.mnl, "air", INTL_MNL, "ここで1泊"), D("air", "国内線（1日1便）")] },
  "nhatrang-guide": { from: "成田・関西", legs: [L(P.sgn, "air", "国際線 直行 約6〜7時間", "ここで乗継"), D("air", "国内線 約1時間10分")] },
  "krabi-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["クラビ空港", 98.99, 8.10], "air", "国内線 約1時間20分"), D("boat", "車 約50分＋ロングテールボート 約20分")] },
  "tioman-guide": { from: "成田・関西", legs: [L(P.kul, "air", INTL_KUL), L(["メルシン", 103.84, 2.43], "car", "バス 約5時間", "ここで前泊"), D("boat", "フェリー 約1.5〜2時間")] },
  "koh-larn-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", "国際線 約6〜7時間"), L(["パタヤ", 100.88, 12.93], "car", "車 約1.5〜2時間"), D("boat", "スピードボート 約15〜20分")] },
  "perhentian-guide": { from: "成田・関西", legs: [L(P.kul, "air", INTL_KUL, "ここで1泊"), L(["コタバル空港", 102.293, 6.1669], "air", "国内線 約1時間10分"), L(["クアラブス桟橋", 102.56, 5.83], "car", "車 約1時間"), D("boat", "スピードボート 約30〜40分")] },
  "koh-kood-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["トラート", 102.32, 12.27], "air", "国内線"), D("boat", "車＋フェリー（船は約1時間）")] },
  "koh-phangan-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["サムイ島", 100.06, 9.55], "air", "国内線 約1時間"), D("boat", "車 約15分＋フェリー 約30分")] },
  "koh-rong-guide": { from: "成田・関西", legs: [L(P.sgn, "air", INTL_SGN), L(["シアヌークビル", 103.64, 10.58], "air", "国内線 約1時間15分"), D("boat", "車 約15分＋フェリー 約1時間")] },
  "koh-rong-samloem-guide": { from: "成田・関西", legs: [L(P.sgn, "air", INTL_SGN), L(["シアヌークビル", 103.64, 10.58], "air", "国内線 約1時間15分"), D("boat", "車 約15分＋フェリー 約45分〜1時間")] },
  "komodo-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7〜8時間", "ここで1泊"), L(["ラブアンバジョ", 119.89, -8.49], "air", "国内線 約1時間15分"), D("boat", "ボート")] },
  "pulau-weh-guide": { local: "バロハン港→イボイ・ガパン：車 約1時間", from: "成田（関西発はKL経由）", legs: [L(P.cgk, "air", INTL_CGK), L(["バンダアチェ", 95.42, 5.52], "air", "国内線"), D("boat", "車 約35分＋高速船 約1時間")] },
  "bohol-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB), D("boat", "高速船 約2時間")], alt: "マニラ経由で国内線の別ルートあり（マニラで1泊）" },
  "lombok-guide": { from: "成田（関西発はKL乗継）", legs: [L(P.dps, "air", "国際線 直行 約7時間55分"), D("air", "国内線 約45分＋車 約25分")] },
  "koh-lanta-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["クラビ空港", 98.99, 8.10], "air", "国内線 約1時間20分"), D("car", "ミニバン＋車両フェリー 約2.5〜3.5時間")] },
  "pattaya-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), D("car", "直行バス 約2時間30分")] },
  "koh-samet-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["バンペー桟橋", 101.44, 12.63], "car", "直行ミニバン 約3時間"), D("boat", "フェリー 約30〜40分")] },
  "mui-ne-guide": { from: "成田・関西", legs: [L(P.sgn, "air", "国際線 直行 約6時間", "ここで1泊"), D("car", "バス 約5.5時間")] },
  "koh-mak-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["トラート", 102.32, 12.27], "air", "国内線"), D("boat", "車＋スピードボート（船は約50分）")] },
  "siquijor-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB), D("boat", "高速船 約4〜5時間")] },
  "karimunjawa-guide": { from: "成田・羽田・関西", legs: [L(P.cgk, "air", INTL_CGK), L(["スマラン", 110.42, -6.97], "air", "国内線 約1時間10分"), L(["ジュパラ", 110.67, -6.59], "car", "車 約1時間", "ここで前泊"), D("boat", "高速船 約1時間45分〜2時間15分")] },
  "koh-yao-noi-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["プーケット", 98.32, 8.11], "air", "国内線 約1時間20分", "ここで前泊"), L(["バンロン桟橋", 98.416, 8.0497], "car", "車 約30分"), D("boat", "高速ボート 約30分")] },
  "koh-yao-yai-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["プーケット", 98.32, 8.11], "air", "国内線 約1時間20分", "ここで前泊"), L(["ラッサダ桟橋", 98.4148, 7.8729], "car", "車 約50分"), D("boat", "高速ボート 約30分〜1時間")] },
  "huahin-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK), D("car", "直行ミニバン 約3時間〜3時間30分")] },
  "koh-kradan-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK, "ここで1泊"), L(["トラン空港", 99.6167, 7.5086], "air", "国内線 約1時間20分〜1時間35分"), D("car", "送迎バン＋フェリー 約1時間30分")] },
  "bantayan-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB, "ここで1泊"), L(["ハグナヤ港", 123.9455, 11.0933], "car", "車 約4〜4.5時間（目安）"), D("boat", "フェリー 約1〜1.5時間")] },
  "apo-guide": { from: "成田・関西", legs: [L(P.mnl, "air", INTL_MNL, "ここで1泊"), L(["ドゥマゲテ", 123.3011, 9.3342], "air", "国内線 約1時間20分〜1時間30分"), L(["マラタパイ港", 123.2196, 9.1342], "car", "車 約45分〜1時間"), D("boat", "ボート 約30分〜1時間")] },
  "koh-ngai-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK, "ここで1泊"), L(["トラン空港", 99.6167, 7.5086], "air", "国内線 約1時間20分〜1時間35分"), L(["パクメン桟橋", 99.312213, 7.5070097], "car", "車 約45分"), D("boat", "ロングテールボート 約45分")] },
  "koh-mook-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK, "ここで1泊"), L(["トラン空港", 99.6167, 7.5086], "air", "国内線 約1時間20分〜1時間35分"), D("car", "送迎バン＋フェリー 約1時間30分")] },
  "koh-payam-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK, "ここで1泊"), L(["ラノーン空港", 98.5855, 9.7776], "air", "国内線 約1時間20分"), L(["サパンプラー桟橋", 98.5988, 9.9475], "car", "車 約25分"), D("boat", "スピードボート 約40分〜2時間")] },
  "camotes-islands-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB), L(["ダナオ港", 124.029715, 10.5206391], "car", "車 約40分〜1時間30分"), D("boat", "フェリー 約2時間30分")] },
  "dinagat-islands-guide": { from: "成田・関西", legs: [L(P.ceb, "air", INTL_CEB, "ここで1泊"), L(["スリガオ空港", 125.4812908, 9.7608264], "air", "国内線 約55分〜1時間"), D("boat", "フェリー 約1時間15分")] },
  "raja-ampat-guide": { from: "成田・関西", legs: [L(P.cgk, "air", "国際線 約8〜12時間（直行便または経由便）"), L(["ソロン空港", 131.2870152, -0.8931468], "air", "国内線 夜行便 約4時間"), D("boat", "フェリー 約2時間")] },
  "pangkor-guide": { from: "成田・関西", legs: [L(P.kul, "air", INTL_KUL), L(["マリーナ島の桟橋", 100.6035, 4.2098], "car", "長距離バス 約3時間20分〜5時間15分"), D("boat", "フェリー 約15分")] },
  "sumba-guide": { from: "成田（関西発は経由便）", legs: [L(P.dps, "air", "国際線 直行 約7時間25分", "ここで1泊"), L(["タンボラカ空港", 119.2458, -9.4123], "air", "国内線 約1時間10分"), D("car", "車 約20分〜2時間")] },
  "phu-quy-guide": { from: "成田・関西", legs: [L(P.sgn, "air", "国際線 直行 約5〜7時間", "ここで1泊"), L(["ファンティエット", 108.1031, 10.9203], "car", "長距離バス 約3時間", "ここで1泊"), D("boat", "高速フェリー 約2時間30分〜3時間")] },
  "penghu-guide": { from: "成田・関西（羽田発は台北松山経由）", legs: [L(["高雄", 120.3471, 22.5749], "air", "国際線 直行 約3〜4時間"), D("air", "国内線 約40〜45分")] },
  "andaman-havelock-guide": { from: "成田・関西", legs: [L(["デリー", 77.10, 28.56], "air", "国際線 経由便 約13〜15時間", "ここで1泊"), L(["ポートブレア", 92.7302, 11.6417], "air", "国内線 約3時間45分"), D("boat", "高速フェリー 約1時間30分〜2時間30分")] },
  "koh-jum-guide": { from: "成田・関西", legs: [L(P.bkk, "air", INTL_BKK), L(["クラビ空港", 98.9832, 8.0993], "air", "国内線 約1時間30分", "ここで1泊"), D("boat", "バン＋ロングテールボート 約1時間45分")] },
  "koh-libong-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK, "ここで1泊"), L(["トラン空港", 99.6178, 7.5046], "air", "国内線 約1時間20〜35分"), D("boat", "バン＋ロングテールボート 約2時間40分")] },
  "puerto-galera-guide": { from: "成田・関西", legs: [L(P.mnl, "air", "国際線 直行 約4時間30分〜5時間30分", "ここで1泊"), L(["バタンガス港", 121.0435, 13.7596], "car", "長距離バス 約2時間"), D("boat", "高速船 約45分")] },
  "port-barton-guide": { from: "成田・関西", legs: [L(P.mnl, "air", "国際線 直行 約4時間30分〜5時間30分"), L(["プエルトプリンセサ", 118.7575, 9.7428], "air", "国内線 約1時間20分", "ここで1泊"), D("car", "乗り合いバン 約3時間30分")] },
  "cat-ba-guide": { from: "成田・関西", legs: [L(["ハノイ（ノイバイ空港）", 105.8026, 21.2178], "air", "国際線 直行 約5時間〜5時間40分"), D("car", "バス＋フェリー 約4時間30分")] },
  "quy-nhon-guide": { from: "成田・関西", legs: [L(P.sgn, "air", "国際線 直行 約6〜7時間", "ここで1泊"), D("air", "国内線 約1時間10分")] },
  "samal-guide": { from: "成田・関西", legs: [L(P.ceb, "air", "国際線 直行 約4〜5時間30分"), L(["ダバオ", 125.6435, 7.1249], "air", "国内線 約1時間15分", "ここで1泊"), D("boat", "フェリー 約30分")] },
  "xiaoliuqiu-guide": { from: "成田・関西", legs: [L(["高雄", 120.3471, 22.5749], "air", "国際線 直行 約3時間30分〜4時間40分"), L(["東港", 120.4452, 22.4685], "car", "タクシー 約35分"), D("boat", "船 約15〜20分")] },
  "koh-si-chang-guide": { from: "成田・羽田・関西", legs: [L(P.bkk, "air", INTL_BKK, "ここで1泊"), L(["シーラチャー", 100.9197, 13.1754], "car", "バス 約3時間10分"), D("boat", "フェリー 約45分")] },
  "gili-gede-guide": { from: "成田・関西", legs: [L(["デンパサール", 115.1668, -8.7467], "air", "国際線 直行 約7時間25分", "ここで1泊"), D("boat", "高速船 約2時間15分")] },
};

// 日本語を表示幅（全角=1、半角=0.55）で折り返す。「、」「）」の直後か「（」の直前を優先し、
// 行頭に「）」「、」「。」が来ないようにする
function wrapJa(str, max) {
  const w = (ch) => (/[\x00-\x7F]/.test(ch) ? 0.55 : 1);
  const out = [];
  let rest = str;
  while (rest.length) {
    let width = 0, end = 0;
    while (end < rest.length && width + w(rest[end]) <= max) width += w(rest[end++]);
    if (end >= rest.length) { out.push(rest); break; }
    let cut = -1;
    for (let i = end; i >= Math.floor(end * 0.45); i--) {
      if ("、）＋。".includes(rest[i - 1]) || rest[i] === "（") { cut = i; break; }
    }
    if (cut < 0) {
      cut = end;
      // 「1時間15分」「1〜1.5時間」「KL」「D7523」のような数字・英字表現の途中では切らない
      const num = /[0-9A-Za-z.〜~時間分]/;
      while (cut > 1 && num.test(rest[cut - 1]) && num.test(rest[cut])) cut--;
    }
    while (cut < rest.length && "）、。".includes(rest[cut])) cut++;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut);
  }
  return out;
}

// ---------------------------------------------------------------- ルート地図（記事用の完成形）

// sp=false：PC用（1500×1000、拡大図・タイトル・凡例を地図に重ねる）
// sp=true ：スマホ用（幅750の縦長。タイトル→全体図→拡大図→凡例を縦に積み、文字を大きくする）
function renderRoute(dest, countries, osm, sp = false) {
  const route = ROUTES[dest.slug];
  if (!route) throw new Error(`ROUTES に ${dest.slug} の経由ルートがありません（記事の行き方を見て追加してください）`);
  const shortName = SHORT_NAMES[dest.slug] || dest.name;
  // 文字・線の大きさ
  const K = sp
    ? { pill: 23, stop: 25, stopIn: 23, pillIn: 20, dest: 24, jp: 32, from: 21, alt: 22, lw: 3.2, lwIn: 3.8, base: 1.7, short: 260 }
    : { pill: 20, stop: 22, stopIn: 24, pillIn: 20, dest: 27, jp: 22, from: 14, alt: 17, lw: 2.4, lwIn: 3, base: 1.3, short: 220 };
  const legs = route.legs.map((l) => (l[0] === null ? [shortName, dest.lng, dest.lat, ...l.slice(3)] : l));
  // 最後の飛行機の到着地点までを全体図、そこから先（車・船）を拡大図に描く
  let lastAir = -1;
  legs.forEach((l, i) => { if (l[3] === "air") lastAir = i; });
  const mainLegs = legs.slice(0, lastAir + 1);
  const localLegs = legs.slice(lastAir + 1);
  const hasLocal = localLegs.length > 0;
  const insetStart = lastAir >= 0 ? legs[lastAir] : null;

  // ---- レイアウト
  // PC・スマホ共通：凡例・拡大図を1枚の地図に重ねて収める（別パネルに分けない）
  let W, H, MX, MY, MW, MH, IX, IY, IW, IH;
  if (sp) {
    W = 750; H = 1020; MX = 0; MY = 0; MW = W; MH = H;
    // 日本まで入れた全体図に場所を残すため、拡大図は少し小さめ
    IW = hasLocal ? 480 : 320; IH = hasLocal ? 410 : 280; IX = W - IW; IY = H - IH - 16;
  } else {
    W = 1500; H = 1000; MX = 0; MY = 0; MW = W; MH = H;
    IW = hasLocal ? 720 : 600; IH = hasLocal ? 540 : 450; IX = W - IW; IY = H - IH; // 右下に端まで寄せる（参考：宮古島の地図）
  }

  // ---- 全体図の範囲（日本は右上の端に置くので、東南アジア側の地点だけで決める）
  const pts = legs.map((l) => [l[1], l[2]]);
  if (route.altMain) pts.push([route.altMain.via[1], route.altMain.via[2]]);
  let w = Math.min(...pts.map((p) => p[0])), e = Math.max(...pts.map((p) => p[0]));
  let so = Math.min(...pts.map((p) => p[1])), n = Math.max(...pts.map((p) => p[1]));
  const span = Math.max(e - w, n - so, sp ? 9 : 11);
  const bounds = sp
    ? { west: w - span * 0.3, east: e + span * 0.45, south: so - span * 0.18, north: n + span * 0.35 }
    : { west: w - span * 0.45, east: e + span * 0.95, south: so - span * 0.4, north: n + span * 0.3 };
  // 日本（出発地）も全体図に入れる。東京（関西発があれば大阪も）が、ラベルを置ける余白つきで
  // 収まるところまで東・北側だけ広げる。東南アジア側の西・南の端は上で決めた範囲のまま
  const altFromList = Array.isArray(route.altFrom) ? route.altFrom : route.altFrom ? [route.altFrom] : [];
  const originsAll = [route.from, ...altFromList].join("・");
  const jpPts = [ORIGINS.tokyo.slice(1)];
  if (/関西|大阪/.test(originsAll)) jpPts.push(ORIGINS.osaka.slice(1));
  bounds.east = Math.max(bounds.east, ORIGINS.tokyo[1] + (sp ? 3.5 : 5));
  bounds.north = Math.max(bounds.north, ORIGINS.tokyo[2] + (sp ? 6 : 3));
  pts.push(...jpPts);
  // 日本まで広げると東南アジア側が小さくなり、経由地が地図の左端・下端に張り付くので、
  // 広げた後の範囲に合わせて西・南の余白も取り直す
  const span2 = Math.max(bounds.east - bounds.west, bounds.north - bounds.south);
  bounds.west = Math.min(bounds.west, w - span2 * (sp ? 0.2 : 0.08));
  bounds.south = Math.min(bounds.south, so - span2 * (sp ? 0.1 : 0.06));
  // 重ねている要素（拡大図・タイトル・凡例）の下に経由地が隠れないよう範囲を広げる。PC・スマホ共通のロジック
  // マージンは「経由地の点」ではなく、そこに付くラベル（点より下・左右にはみ出す分）も含めて
  // 覆われないように広めに取る。スマホ版は文字が大きい分、ラベルも大きく張り出すので特に広く取る
  // スマホ版は日本（右上）から東南アジア（左下）への対角線の横に拡大図（右下）が来るので、
  // 拡大図の周りの余白を広く取りすぎると経由地を避けきれず、全体図が縮み続けてしまう。
  // 拡大図そのもの＋ラベル1つ分の余白だけを避ける
  const blocked = sp
    ? [[IX - 60, IY - 60, W, H], [0, 0, 480, 190]]
    : [[IX - 110, IY - 110, W, H], [0, 0, 460, 150]];
  // スマホ版（縦長）は横幅で縮尺が決まるので、そのままだと上下に余白が付き、日本より北
  // （モンゴルなど）まで描いて東南アジア側が下に押しやられる。上端を日本のすぐ北に固定し、
  // 残りの高さは南側に使う
  const anchorTop = () => {
    if (!sp) return;
    const k = MW / (rad(bounds.east) - rad(bounds.west));
    const yTop = mercY(bounds.north), yBot = yTop - MH / k;
    const south = (2 * Math.atan(Math.exp(yBot)) - Math.PI / 2) * 180 / Math.PI;
    if (south <= bounds.south) bounds.south = south;
  };
  anchorTop();
  for (let k = 0; k < 12; k++) {
    anchorTop();
    const pj = makeProj(bounds, MW, MH);
    const hitRect = (r) => pts.slice(0, pts.length - jpPts.length).some((q) => { const [x, y] = pj(q); return x > r[0] && x < r[2] && y > r[1] && y < r[3]; });
    if (hitRect(blocked[0])) { bounds.east += span * 0.25; bounds.south -= span * 0.25; continue; }
    if (hitRect(blocked[1])) { bounds.west -= span * 0.15; bounds.north += span * 0.15; continue; }
    break;
  }
  // 日本まで入れた引きの地図では、国名・海名が大きいと経由地のラベルとぶつかるので、スマホ版は小さめにする
  // 国名・海名は経路のラベルを置いた後に、重ならない場所のものだけ描く（下のGEO_LABELS）
  const base = renderBase(bounds, MW, MH, { countries, scale: K.base, cities: [], showSeas: false, showCountries: false });
  const proj = base.proj;
  const GEO_LABELS = "<!--geo-labels-->";
  let m = base.body + GEO_LABELS; // 全体図の中身（全体図の座標系）

  // ---- 部品
  const arc = ([x1, y1], [x2, y2], bend) => {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const c = [mx + nx * len * bend, my + ny * len * bend];
    return { d: `M${fmt(x1)} ${fmt(y1)}Q${fmt(c[0])} ${fmt(c[1])} ${fmt(x2)} ${fmt(y2)}`, mid: [0.25 * x1 + 0.5 * c[0] + 0.25 * x2, 0.25 * y1 + 0.5 * c[1] + 0.25 * y2], len, c, p0: [x1, y1], p2: [x2, y2], n: [nx * Math.sign(bend || 1), ny * Math.sign(bend || 1)] };
  };
  const dash = sp
    ? { air: "", car: ` stroke-dasharray="15 10"`, boat: ` stroke-dasharray="1 10"` }
    : { air: "", car: ` stroke-dasharray="10 7"`, boat: ` stroke-dasharray="1 7"` };
  const sw = (by, b) => (by === "boat" ? b * 1.5 : b);
  const textW = (t, size) => [...(t || "")].reduce((a, ch) => a + (/[\x00-\x7F]/.test(ch) ? 0.58 : 1), 0) * size;
  const pill = (x, y, label, sub, size, maxW) => {
    const wpx = Math.max(textW(label, size), textW(sub, size * 0.72)) + size * 1.4;
    const hpx = sub ? size * 2.6 : size * 1.75;
    if (maxW) x = Math.min(Math.max(x, wpx / 2 + 6), maxW - wpx / 2 - 6); // はみ出さないように寄せる
    return `<rect x="${fmt(x - wpx / 2)}" y="${fmt(y - hpx / 2)}" width="${fmt(wpx)}" height="${fmt(hpx)}" rx="3" fill="${C.pill}"/>` +
      text(x, y + (sub ? -size * 0.2 : size * 0.36), label, { size, fill: "#fff", weight: 700 }) +
      (sub ? text(x, y + size * 0.95, sub, { size: size * 0.72, fill: "#fff", weight: 400 }) : "");
  };
  const stopMark = (x, y, name, note, size, side = "r", gm = 1) => {
    const g0 = size * 0.65 * gm;
    const pos = {
      r: [g0, size * 0.36, "start"], l: [-g0, size * 0.36, "end"],
      t: [0, -size * (note ? 1.6 : 0.8) * gm, "middle"], b: [0, size * 1.45 * gm, "middle"],
    }[side];
    return `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${size * 0.36}" fill="${C.route}" stroke="#fff" stroke-width="${size * 0.085}"/>` +
      text(x + pos[0], y + pos[1], name, { size, fill: C.cityText, weight: 700, anchor: pos[2], halo: "rgba(255,255,255,0.85)" }) +
      (note ? text(x + pos[0], y + pos[1] + size * 1.15, note, { size: size * 0.72, fill: C.cityText, weight: 500, anchor: pos[2], halo: "rgba(255,255,255,0.85)" }) : "");
  };
  // 隣の地点と反対側にラベルを置く（はみ出すなら上下）
  const sideFor = (p, neighbors, name, size, Wmax) => {
    let vx = 0, vy = 0;
    for (const q of neighbors) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; vx += (q[0] - p[0]) / d; vy += (q[1] - p[1]) / d; }
    let side = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? "l" : "r") : (vy > 0 ? "t" : "b");
    const tw = textW(name, size);
    if (side === "r" && p[0] + size + tw > Wmax - 8) side = vy > 0 ? "t" : "b";
    if (side === "l" && p[0] - size - tw < 8) side = vy > 0 ? "t" : "b";
    if ((side === "t" || side === "b") && (p[0] - tw / 2 < 8 || p[0] + tw / 2 > Wmax - 8)) side = p[0] > Wmax / 2 ? "l" : "r";
    return side;
  };

  // ---- 全体図：日本（東京・大阪の実際の位置）→ 経由地
  // 出発空港によって経由地が変わる行き先（例：バリ島は羽田・関西発だとKL乗継）は、
  // 経由地が変わる空港を別の点（東京／大阪）から線を出して区別する
  const dualOrigin = altFromList.length > 0;
  const originOf = (name) => (/関西|大阪/.test(name) ? ORIGINS.osaka : ORIGINS.tokyo);
  const altBoxes = altFromList.map((name) => ({ label: name, anchor: proj(originOf(name).slice(1)) }));
  // 出発地のラベル：同じ都市から出る空港はまとめて1つのラベルにする（例：成田・羽田）
  const originLabels = new Map();
  const addOrigin = (city, name) => { const k = city[0]; if (!originLabels.has(k)) originLabels.set(k, { city, names: [] }); originLabels.get(k).names.push(name); };
  if (dualOrigin) { addOrigin(originOf(route.from), route.from); for (const n of altFromList) addOrigin(originOf(n), n); }
  const jp = proj(ORIGINS.tokyo.slice(1));
  let routeSvg = `<g id="routes" fill="none" stroke="${C.route}" stroke-linecap="round">`;
  let labelSvg = "";
  let prev = jp;
  const mainArcs = [];
  // 補足メモ枠（地図左上、着いてから/別ルートがある時だけ表示）のジオメトリ。
  // 経路ラベル・ピン等の衝突回避に使うため、実際の描画（下のg id="note"）より先にここで計算しておく
  const extra = [...(route.local ? wrapJa(`着いてから　${route.local}`, sp ? 30 : 46) : []), ...(route.alt ? wrapJa(`※${route.alt}`, sp ? 30 : 46) : [])];
  const extraSize = sp ? 17 : 13.5, extraStep = sp ? 26 : 20;
  const tx0 = sp ? 20 : 24, ty0 = sp ? 20 : 24, extraOff = sp ? 28 : 22;
  const tw = extra.length ? Math.max(sp ? 380 : 330, ...extra.map((t) => textW(t, extraSize) + (sp ? 50 : 60))) : 0;
  const th = extra.length ? (sp ? 24 : 18) + extra.length * extraStep : 0;
  // 拡大図の枠も避ける対象にする（経由地のラベルや区間ラベルが拡大図の下に隠れないように）
  const mainBoxes = [[IX - 4, IY - 4, W, H]];
  if (extra.length) mainBoxes.push([tx0 - 6, ty0 - 6, tx0 + tw + 6, ty0 + th + 6]);
  mainLegs.forEach((l, i) => {
    const to = proj([l[1], l[2]]);
    const a = arc(prev, to, i === 0 ? -0.08 : -0.18);
    routeSvg += `<path d="${a.d}" stroke-width="${sw(l[3], K.lw)}"${dash[l[3]]}/>`;
    mainArcs.push([a, l[4]]);
    prev = to;
  });
  routeSvg += `</g>`;
  m += routeSvg;
  // 白いくさびは経由地・行き先の印や名前より下に差し込む（日本まで入れた地図では、
  // 拡大図の脇の地点の名前がくさびに重なりやすいため、経路の線の直後に置く）
  const WEDGE = "<!--wedge-->";
  m += WEDGE;
  // 経由地どうしが地図上で近いと、優先方向（画面端を避けるだけの左右判定）だけでは
  // 別の経由地のラベルと重なったり画面外にはみ出したりすることがあるので、
  // 上下左右の4方向から、画面内に収まり他のラベルとも重ならないものを探す
  const placeMainStop = (x, y, label, note, size, neighbors = [], otherPointBoxes = []) => {
    const tw = Math.max(textW(label, size), note ? textW(note, size * 0.72) : 0), g0 = size * 0.65;
    const hhBottom = size * (note ? 1.6 : 0.5), hhTop = size * (note ? 1.9 : 1.1);
    const boxFor = (sd, gm = 1) => {
      const g = g0 * gm;
      return sd === "r" ? [x + g, y - size * 0.7, x + g + tw, y + hhBottom]
        : sd === "l" ? [x - g - tw, y - size * 0.7, x - g, y + hhBottom]
        : sd === "t" ? [x - tw / 2, y - g - hhTop, x + tw / 2, y - g]
        : [x - tw / 2, y + g, x + tw / 2, y + g + hhTop];
    };
    const within = (B) => B[0] > 4 && B[1] > 4 && B[2] < MW - 4 && B[3] < MH - 4;
    // pad: 数ピクセルの余白込みで衝突判定する。隙間なくギリギリ隣接するだけの配置
    // （数学的には重ならなくても、見た目には2つのラベルがくっついて見える）を避けるため
    const pad = size * 0.3;
    const overlapsMain = (B) => [...mainBoxes, ...otherPointBoxes].some((Q) => B[0] < Q[2] + pad && B[2] > Q[0] - pad && B[1] < Q[3] + pad && B[3] > Q[1] - pad);
    const edgePref = x + size + tw > MW - 8 ? "l" : "r";
    // 近くの地点（前後の経由地）がある場合は、そちらとは反対側を優先する
    // （経由地どうしが近いと、お互いのラベルに向かって伸びて重なりやすいため）
    let vx = 0, vy = 0;
    for (const q of neighbors) { const d = Math.hypot(q[0] - x, q[1] - y) || 1; vx += (q[0] - x) / d; vy += (q[1] - y) / d; }
    const prefSide = neighbors.length ? (Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? "l" : "r") : (vy > 0 ? "t" : "b")) : edgePref;
    const order = [prefSide, prefSide === "r" ? "l" : "r", "b", "t"];
    let side = order.find((sd) => within(boxFor(sd)) && !overlapsMain(boxFor(sd)));
    let gm = 1;
    // 通常の距離で4方向とも既存ラベルと衝突する場合（地点同士が近すぎる場合）は、
    // 少しずつ離して再探索する。諦めて重ねたまま描かない
    if (!side) {
      outer: for (const g of [1.8, 2.6, 3.4, 4.2, 5]) {
        for (const sd of order) {
          if (within(boxFor(sd, g)) && !overlapsMain(boxFor(sd, g))) { side = sd; gm = g; break outer; }
        }
      }
    }
    // 4方向とも置けない時（拡大図のすぐ脇の地点など）は、近くの空き場所に名前を置いて
    // 点まで細い引き出し線でつなぐ
    if (!side) {
      const hh = size * (note ? 2.3 : 1.2), cand = [];
      for (let iy = -12; iy <= 12; iy++) for (let ix = -10; ix <= 10; ix++) {
        const bx = x + ix * size * 1.2 - tw / 2, by = y + iy * size * 0.8 - hh / 2;
        cand.push([Math.hypot(ix * size * 1.2, iy * size * 0.8), [bx, by, bx + tw, by + hh]]);
      }
      cand.sort((p, q) => p[0] - q[0]);
      const hitB = cand.find(([, B]) => within(B) && !overlapsMain(B) && !(x > B[0] - 4 && x < B[2] + 4 && y > B[1] - 4 && y < B[3] + 4));
      if (hitB) {
        const B = hitB[1], ex = Math.min(Math.max(x, B[0]), B[2]), ey = Math.min(Math.max(y, B[1]), B[3]);
        m += `<path d="M${fmt(x)} ${fmt(y)}L${fmt(ex)} ${fmt(ey)}" stroke="${C.cityText}" stroke-width="${sp ? 2 : 1.5}" fill="none"/>` +
          `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${size * 0.36}" fill="${C.route}" stroke="#fff" stroke-width="${size * 0.085}"/>` +
          text(B[0], B[1] + size * 0.95, label, { size, fill: C.cityText, weight: 700, anchor: "start", halo: "rgba(255,255,255,0.85)" }) +
          (note ? text(B[0], B[1] + size * 2.05, note, { size: size * 0.72, fill: C.cityText, weight: 500, anchor: "start", halo: "rgba(255,255,255,0.85)" }) : "");
        mainBoxes.push([x - size * 0.5, y - size * 0.5, x + size * 0.5, y + size * 0.5]);
        mainBoxes.push(B);
        return;
      }
    }
    if (!side) { if (process.env.MAPS_DEBUG) console.warn(`OVERLAP stop ${dest.slug}${sp ? '-sp' : ''}: ${label}`); side = order.find((sd) => within(boxFor(sd))) || prefSide; gm = 1; }
    m += stopMark(x, y, label, note, size, side, gm);
    mainBoxes.push([x - size * 0.5, y - size * 0.5, x + size * 0.5, y + size * 0.5]);
    mainBoxes.push(boxFor(side, gm));
  };
  // 経由地どうしのラベルを置く前に、各経由地の座標（点そのもの）を把握しておく。
  // ラベルを置く際、自分以外の経由地の「周辺」も避けるようにする（そうしないと、
  // 先に処理された地点のラベルが、まだ処理されていない次の地点の真上まで伸びてしまう）
  // 出発地（日本）のラベル。単一出発地なら東京の点に「日本から」＋空港名、
  // 出発空港で経由地が変わる行き先は都市ごとに「成田・羽田から」「関西から」
  if (dualOrigin) {
    for (const { city, names } of originLabels.values()) { const [x, y] = proj(city.slice(1)); placeMainStop(x, y, `${names.join("・")}から`, null, K.stop); }
  } else {
    const [x, y] = jp; placeMainStop(x, y, "日本から", route.from, K.stop);
  }
  const stopProj = mainLegs.map((l, i) => (i === legs.length - 1 ? null : proj([l[1], l[2]])));
  mainLegs.forEach((l, i) => {
    if (i === legs.length - 1) return;
    const [x, y] = stopProj[i];
    const nt = hasLocal && i === lastAir ? null : l[5];
    const neighbors = [stopProj[i - 1], stopProj[i + 1]].filter(Boolean);
    const otherPointBoxes = stopProj.filter((p, j) => p && j !== i).map((p) => [p[0] - K.stop * 0.9, p[1] - K.stop * 0.9, p[0] + K.stop * 0.9, p[1] + K.stop * 0.9]);
    placeMainStop(x, y, l[0], nt, K.stop, neighbors, otherPointBoxes);
  });
  // 出発空港によって経由地が変わる行き先（例：バリ島は羽田・関西発だとKL乗継）は、
  // それぞれの出発地からの線を経由地点に集約し、その先は1本の線で目的地まで描く
  if (route.altMain) {
    const [x, y] = proj([route.altMain.via[1], route.altMain.via[2]]);
    const bend = altBoxes.length > 1 ? [-0.08, -0.14, -0.2] : [-0.08];
    const a1s = altBoxes.map(({ anchor }, i) => arc(anchor, [x, y], bend[i] ?? -0.08));
    const a2 = arc([x, y], prev, -0.12);
    m += `<g fill="none" stroke="${C.route}" stroke-linecap="round">` +
      a1s.map((a) => `<path d="${a.d}" stroke-width="${K.lw}"/>`).join("") +
      `<path d="${a2.d}" stroke-width="${K.lw}"/></g>`;
    if (route.altMain.inLabel) a1s.forEach((a) => mainArcs.push([a, route.altMain.inLabel]));
    if (route.altMain.outLabel) mainArcs.push([a2, route.altMain.outLabel]);
    placeMainStop(x, y, route.altMain.label, route.altMain.note, K.stop);
  }

  // ---- 拡大図
  const headH = sp ? 46 : 36; // 拡大図の枠の中に見出しを置く（PC・スマホ共通）
  const MAPH = IH - headH;
  const ib = islandBounds(dest, osm, IW / MAPH).bounds;
  let insetBounds = ib;
  const insetPts = [...(insetStart ? [insetStart] : []), ...localLegs].map((l) => [l[1], l[2]]);
  if (route.altFromPoint) insetPts.push([route.altFromPoint[1], route.altFromPoint[2]]);
  if (hasLocal) {
    // 現地の区間（空港〜ビーチ等）だけにズームする。islandBounds()の外枠（ib、主役の島全体を
    // 見せるための広い範囲）は混ぜない：混ぜると、区間が狭い範囲に収まる場合でも
    // 島全体ぶんの余白が残ってしまう（例：クラビ空港〜ライレイビーチの左側に広い空白ができる）
    let iw = Math.min(...insetPts.map((p) => p[0])), ie = Math.max(...insetPts.map((p) => p[0]));
    let is = Math.min(...insetPts.map((p) => p[1])), inn = Math.max(...insetPts.map((p) => p[1]));
    const pw = (ie - iw) * 0.22 + 0.03, ph = (inn - is) * 0.2 + 0.03;
    insetBounds = { west: iw - pw, east: ie + pw, south: is - ph, north: inn + ph * (sp ? 1.3 : 1.5) };
  }
  const insetName = hasLocal ? `拡大図：${insetStart ? insetStart[0] : ""}〜${shortName}` : `拡大図：${shortName}`;
  const island = renderIsland(dest, osm, IW, MAPH, {
    frame: true, scale: sp ? 1.7 : 1.1, bounds: insetBounds, noTitle: true,
    overlay: (ip) => {
      let o = "";
      if (route.altFromPoint) {
        const a = arc(ip([route.altFromPoint[1], route.altFromPoint[2]]), ip([dest.lng, dest.lat]), 0.15);
        o += `<path d="${a.d}" fill="none" stroke="${C.route}" stroke-opacity="0.55" stroke-width="${K.lwIn * 0.8}" stroke-dasharray="${sp ? "1 10" : "2 6"}" stroke-linecap="round"/>`;
        const [x, y] = ip([route.altFromPoint[1], route.altFromPoint[2]]);
        o += text(x, y + K.alt * 1.7, route.altFromPoint[0] + "（別ルート）", { size: K.alt, fill: C.cityText, weight: 500, halo: "rgba(255,255,255,0.9)" });
      }
      // ---- ラベル配置（重なりを避ける）：地点の点 → 地名 → 区間ラベル の順に置く
      let lbl = "", stops = "";
      const chain = [...(insetStart ? [insetStart] : []), ...localLegs];
      const xy = chain.map((l) => ip([l[1], l[2]]));
      const dxy = ip([dest.lng, dest.lat]);
      const off = insetStart ? 1 : 0;
      const boxes = [];
      const over = (A, B) => A[0] < B[2] && A[2] > B[0] && A[1] < B[3] && A[3] > B[1];
      const inside = (A) => A[0] > 4 && A[1] > 4 && A[2] < IW - 4 && A[3] < MAPH - 4;
      const free = (A) => inside(A) && !boxes.some((B) => over(A, B));
      for (const q of xy) boxes.push([q[0] - 9, q[1] - 9, q[0] + 9, q[1] + 9]);
      const arcs = localLegs.map((l, i) => arc(xy[i + off - 1], xy[i + off], -0.12));
      arcs.forEach((a, i) => {
        o += `<path d="${a.d}" fill="none" stroke="${C.route}" stroke-width="${sw(localLegs[i][3], K.lwIn)}" stroke-linecap="round"${dash[localLegs[i][3]]}/>`;
      });
      // 地名：好みの向き → 残りの向き の順に、空いている所へ置く
      const placeName = (q, name, note, size, gap, pref, color, dot) => {
        const tw = textW(name, size), nw = note ? textW(note, size * 0.72) : 0, w2 = Math.max(tw, nw);
        const hh = size * (note ? 2.1 : 1.1);
        const box = (side) => side === "r" ? [q[0] + gap, q[1] - size * 0.6, q[0] + gap + w2, q[1] - size * 0.6 + hh]
          : side === "l" ? [q[0] - gap - w2, q[1] - size * 0.6, q[0] - gap, q[1] - size * 0.6 + hh]
          : side === "t" ? [q[0] - w2 / 2, q[1] - gap - hh, q[0] + w2 / 2, q[1] - gap]
          : [q[0] - w2 / 2, q[1] + gap, q[0] + w2 / 2, q[1] + gap + hh];
        const order = [pref, ...["r", "l", "b", "t"].filter((x) => x !== pref)];
        const side = order.find((sd) => free(box(sd))) || pref;
        const B = box(side); boxes.push(B);
        const anchor = side === "r" ? "start" : side === "l" ? "end" : "middle";
        const tx = side === "r" ? B[0] : side === "l" ? B[2] : q[0];
        const ty = B[1] + size * 0.88;
        return dot + text(tx, ty, name, { size, fill: color, weight: 700, anchor, halo: "rgba(255,255,255,0.9)" }) +
          (note ? text(tx, ty + size * 1.05, note, { size: size * 0.72, fill: C.cityText, weight: 500, anchor, halo: "rgba(255,255,255,0.9)" }) : "");
      };
      const r = K.dest * 0.58;
      const destDot = `<circle cx="${fmt(dxy[0])}" cy="${fmt(dxy[1])}" r="${fmt(r)}" fill="none" stroke="${C.dest}" stroke-width="${K.lwIn * 0.8}"/><circle cx="${fmt(dxy[0])}" cy="${fmt(dxy[1])}" r="${fmt(r * 0.45)}" fill="${C.dest}"/>`;
      boxes.push([dxy[0] - r - 2, dxy[1] - r - 2, dxy[0] + r + 2, dxy[1] + r + 2]);
      const dsNb = xy.length > 1 ? [xy[xy.length - 2]] : [];
      const destPref = dsNb.length ? sideFor(dxy, dsNb, shortName, K.dest, IW) : "b";
      stops += placeName(dxy, shortName, null, K.dest, r + 6, destPref, C.dest, destDot);
      chain.slice(0, -1).forEach((l, i) => {
        const nb = [xy[i - 1], xy[i + 1]].filter(Boolean);
        const dot = `<circle cx="${fmt(xy[i][0])}" cy="${fmt(xy[i][1])}" r="${K.stopIn * 0.36}" fill="${C.route}" stroke="#fff" stroke-width="${K.stopIn * 0.085}"/>`;
        stops += placeName(xy[i], l[0], l[5], K.stopIn, K.stopIn * 0.65, sideFor(xy[i], nb, l[0], K.stopIn, IW), C.cityText, dot);
      });
      // 区間ラベル：線に沿って位置をずらし、横にも逃がして、空いている所に置く
      arcs.forEach((a, i) => {
        const l = localLegs[i], sub = i === localLegs.length - 1 ? l[5] : null, size = K.pillIn;
        const wpx = Math.max(textW(l[4], size), textW(sub, size * 0.72)) + size * 1.4, hpx = sub ? size * 2.6 : size * 1.75;
        const at = (t) => [(1 - t) ** 2 * a.p0[0] + 2 * (1 - t) * t * a.c[0] + t * t * a.p2[0], (1 - t) ** 2 * a.p0[1] + 2 * (1 - t) * t * a.c[1] + t * t * a.p2[1]];
        let best = null, bestOverlap = Infinity, bestCand = null;
        outer: for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8, 9, -9, 10, -10]) for (const t of [0.5, 0.38, 0.62, 0.26, 0.74, 0.15, 0.85, 0.05, 0.95]) {
          const [px, py] = at(t);
          const cx = px + a.n[0] * d * hpx * 0.95, cy = py + a.n[1] * d * hpx * 0.95;
          const B = [cx - wpx / 2, cy - hpx / 2, cx + wpx / 2, cy + hpx / 2];
          if (free(B)) { best = [cx, cy, B]; break outer; }
          // 完全に空いている場所が無い場合に備えて、既存ラベルとの重なりが一番小さい候補も覚えておく
          // （無条件にt=0.5,d=0へフォールバックすると、既存ラベルの真上に重ねてしまうことがあるため）
          if (!inside(B)) continue;
          const overlapArea = boxes.reduce((sum, Q) => {
            const ox = Math.max(0, Math.min(B[2], Q[2]) - Math.max(B[0], Q[0]));
            const oy = Math.max(0, Math.min(B[3], Q[3]) - Math.max(B[1], Q[1]));
            return sum + ox * oy;
          }, 0);
          if (overlapArea < bestOverlap) { bestOverlap = overlapArea; bestCand = [cx, cy, B]; }
        }
        if (!best) best = bestCand || (() => { const [px, py] = at(0.5); return [px, py, [px - wpx / 2, py - hpx / 2, px + wpx / 2, py + hpx / 2]]; })();
        boxes.push(best[2]);
        lbl += pill(best[0], best[1], l[4], sub, size, IW);
      });
      return o + stops + lbl;
    },
  });
  // 全体図上の拡大範囲の枠
  const [rx0, ry0] = proj([insetBounds.west, insetBounds.north]), [rx1, ry1] = proj([insetBounds.east, insetBounds.south]);
  const rw = Math.max(rx1 - rx0, 14), rh = Math.max(ry1 - ry0, 10);
  const rcx = (rx0 + rx1) / 2, rcy = (ry0 + ry1) / 2;
  const box = [rcx - rw / 2, rcy - rh / 2, rw, rh];
  if (hasLocal) m += `<rect x="${fmt(box[0])}" y="${fmt(box[1])}" width="${fmt(box[2])}" height="${fmt(box[3])}" fill="none" stroke="${C.route}" stroke-width="${sp ? 2 : 1.2}"/>`;
  const [dx, dy] = proj([dest.lng, dest.lat]);
  const sq = sp ? 12 : 8;
  m += `<rect x="${fmt(dx - sq / 2)}" y="${fmt(dy - sq / 2)}" width="${sq}" height="${sq}" fill="${C.dest}"/>`;
  if (sp && !hasLocal) m += `<circle cx="${fmt(dx)}" cy="${fmt(dy)}" r="16" fill="none" stroke="${C.dest}" stroke-width="2.5"/>`;
  // 行き先の名前：左 → 右 → 下 → 上 の順に、経由地の名前と重ならない側へ
  if (!hasLocal) {
    const tw = textW(shortName, K.dest), gp = sq + (sp ? 14 : 4);
    const cands = [
      ["end", dx - gp, dy + K.dest * 0.33, [dx - gp - tw, dy - K.dest * 0.7, dx - gp, dy + K.dest * 0.45]],
      ["start", dx + gp, dy + K.dest * 0.33, [dx + gp, dy - K.dest * 0.7, dx + gp + tw, dy + K.dest * 0.45]],
      ["middle", dx, dy + gp + K.dest * 0.9, [dx - tw / 2, dy + gp, dx + tw / 2, dy + gp + K.dest * 1.1]],
      ["middle", dx, dy - gp - 4, [dx - tw / 2, dy - gp - K.dest * 1.1, dx + tw / 2, dy - gp]],
    ];
    const ok = (B) => B[0] > 4 && B[2] < MW - 4 && B[1] > 4 && B[3] < MH - 4 && !mainBoxes.some((Q) => B[0] < Q[2] && B[2] > Q[0] && B[1] < Q[3] && B[3] > Q[1]);
    const c = cands.find((q) => ok(q[3])) || cands[0];
    m += text(c[1], c[2], shortName, { size: K.dest, fill: C.dest, weight: 700, anchor: c[0], halo: "rgba(255,255,255,0.85)" });
    mainBoxes.push(c[3]);
  }
  // 行き先の印・名前も避ける対象にしてから、区間ラベルを空いている所に置く
  mainBoxes.push([dx - 18, dy - 18, dx + 18, dy + 18]);
  for (const [a, label] of mainArcs) {
    const wpx = textW(label, K.pill) + K.pill * 1.4, hpx = K.pill * 1.75;
    const at = (t) => [(1 - t) ** 2 * a.p0[0] + 2 * (1 - t) * t * a.c[0] + t * t * a.p2[0], (1 - t) ** 2 * a.p0[1] + 2 * (1 - t) * t * a.c[1] + t * t * a.p2[1]];
    let best = null;
    outer: for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      const [px, py] = at(t);
      const cx = Math.min(Math.max(px + a.n[0] * d * hpx, wpx / 2 + 6), MW - wpx / 2 - 6), cy = py + a.n[1] * d * hpx;
      const B = [cx - wpx / 2, cy - hpx / 2, cx + wpx / 2, cy + hpx / 2];
      if (B[1] > 4 && B[3] < MH - 4 && !mainBoxes.some((Q) => B[0] < Q[2] && B[2] > Q[0] && B[1] < Q[3] && B[3] > Q[1])) { best = [cx, cy, B]; break outer; }
    }
    // 線の近くに置けない時（短い国内線が拡大図の脇の狭い所に来た時など）は、
    // 近い空き場所に置いて、区間の線まで細い引き出し線でつなぐ
    if (!best) {
      const [mx, my] = at(0.5);
      const cand = [];
      for (let iy = -14; iy <= 14; iy++) for (let ix = -10; ix <= 10; ix++) {
        const cx = Math.min(Math.max(mx + ix * wpx * 0.2, wpx / 2 + 6), MW - wpx / 2 - 6), cy = my + iy * hpx * 0.6;
        cand.push([Math.hypot(cx - mx, cy - my), cx, cy]);
      }
      cand.sort((p, q) => p[0] - q[0]);
      for (const [, cx, cy] of cand) {
        const B = [cx - wpx / 2, cy - hpx / 2, cx + wpx / 2, cy + hpx / 2];
        if (B[1] > 4 && B[3] < MH - 4 && !mainBoxes.some((Q) => B[0] < Q[2] && B[2] > Q[0] && B[1] < Q[3] && B[3] > Q[1])) {
          const ex = Math.min(Math.max(mx, B[0]), B[2]), ey = Math.min(Math.max(my, B[1]), B[3]);
          labelSvg += `<path d="M${fmt(mx)} ${fmt(my)}L${fmt(ex)} ${fmt(ey)}" stroke="${C.pill}" stroke-width="${sp ? 2 : 1.5}" fill="none"/>`;
          best = [cx, cy, B]; break;
        }
      }
    }
    if (!best) { if (process.env.MAPS_DEBUG) console.warn(`OVERLAP pill ${dest.slug}${sp ? '-sp' : ''}: ${label}`); const [px, py] = at(0.5); best = [px, py, [px - wpx / 2, py - hpx / 2, px + wpx / 2, py + hpx / 2]]; }
    mainBoxes.push(best[2]);
    labelSvg += pill(best[0], best[1], label, null, K.pill, MW);
  }
  // ---- 拡大の引き出し（白い半透明のくさび）。ラベルより下に描く
  const wedge = (x0, y0, x1, y1, y2) => `<path d="M${fmt(x0)} ${fmt(y0)}L${fmt(x1)} ${fmt(y1)}L${fmt(x1)} ${fmt(y2)}Z" fill="#fff" fill-opacity="0.55"/>` +
    `<path d="M${fmt(x1)} ${fmt(y1)}L${fmt(x0)} ${fmt(y0)}L${fmt(x1)} ${fmt(y2)}" fill="none" stroke="#fff" stroke-width="1.5"/>`;
  // 拡大図は常にこの地図の右下に埋め込む（PC・スマホ共通。別パネルには分けない）
  const fromPt = hasLocal ? [box[0] + box[2], box[1] + box[3] / 2] : [dx, dy];
  m = m.replace(WEDGE, wedge(fromPt[0], fromPt[1], IX, IY, H));
  // 国名・海名：経由地・出発地のラベル、区間ラベル、補足メモ、拡大図、ほかの地名と重なるものは描かない
  // （日本まで入れた引きの地図では、文字どうしがぶつかりやすいため）
  {
    const gs = sp ? 1.15 : K.base;
    const placed = [...mainBoxes, [IX, IY, W, H]];
    let geo = "";
    const tryLabel = ([n, lng, lat, size], fill, sea) => {
      const [x, y] = proj([lng, lat]);
      const fs = size * gs, sp2 = 2 * gs, wpx = textW(n, fs) + sp2 * [...n].length;
      const B = [x - wpx / 2 - 4, y - fs * 0.9, x + wpx / 2 + 4, y + fs * 0.3];
      if (B[0] < 0 || B[2] > MW || B[1] < 0 || B[3] > MH) return;
      if (placed.some((Q) => B[0] < Q[2] + 8 && B[2] > Q[0] - 8 && B[1] < Q[3] + 6 && B[3] > Q[1] - 6)) return;
      placed.push(B);
      geo += text(x, y, n, { size: fs, fill, font: SERIF, spacing: sp2 });
    };
    for (const c of COUNTRIES) tryLabel(c, C.countryText);
    for (const c of SEAS) tryLabel(c, C.seaText);
    m = m.replace(GEO_LABELS, `<g id="labels-geo">${geo}</g>`);
  }
  m += labelSvg;

  // ---- 組み立て（PC・スマホ共通：タイトル・凡例・拡大図を1枚の地図に重ねる。別パネル・別枠の注記は作らない）
  let g = "";
  const insetSvg = `<g id="inset" transform="translate(${IX} ${IY})"><rect width="${IW}" height="${IH}" fill="#fff"/>` +
    text(18, headH * 0.75, insetName, { size: sp ? 22 : 17, fill: C.cityText, font: SERIF, weight: 700, anchor: "start" }) +
    `<svg x="0" y="${headH}" width="${IW}" height="${MAPH}" viewBox="0 0 ${IW} ${MAPH}" overflow="hidden">${island.body}</svg></g>`;
  g += m;
  g += insetSvg;
  if (extra.length) {
    g += `<g id="note"><rect x="${tx0}" y="${ty0}" width="${fmt(tw)}" height="${th}" rx="4" fill="#fff" fill-opacity="0.95"/>` +
      extra.map((t, i) => text(tx0 + 20, ty0 + extraOff + i * extraStep, t, { size: extraSize, fill: C.cityText, weight: t.startsWith("着いてから") ? 700 : 400, anchor: "start" })).join("") + `</g>`;
  }
  return svgDoc(W, H, g, { title: `${dest.name}への行き方` });
}

// ---------------------------------------------------------------- 日帰りサテライト記事の行き方マップ
// destinations.ymlに載らない軽量フォーマット（拠点＋日帰り島）専用。
// 「日本から拠点まで」は描かず、拠点→現地だけの拡大図1枚をそのまま記事の地図にする。
// ツアー種別によって発着桟橋が複数に分かれる行き先（記事の「行き方」本文と一致させること）は、
// basesに複数の発着点を列挙し、1本の線に集約しない（単純化すると「結局どこから乗るのか」が
// 地図から読み取れなくなるため。2026-12-05、ユーザー指摘で単一発着点表示から変更）
// bases: [{ name, lng, lat, mode, label, side }]  side省略時は自動
const SATELLITE_ROUTES = {
  "james-bond-island-daytrip": {
    name: "ジェームズボンド島", en_name: "James Bond Island, Thailand",
    lng: 98.500561, lat: 8.275378,
    from: { name: "プーケット空港", lng: 98.3058, lat: 8.1101 },
    // 行き方は代表的な1ルート（スピードボート／ロイヤルプーケットマリーナ発着）のみ地図化する。
    // ロングテールボート・ヨットの別ルートは本文のみで案内（2026-12-05、ユーザー指示で単一ルートに変更）
    bases: [
      { name: "ロイヤルプーケットマリーナ", lng: 98.3868, lat: 7.9633, mode: "boat", label: "スピードボート発着", side: "b" },
    ],
  },
  "coral-island-daytrip": {
    name: "コーラル島", en_name: "Coral Island (Koh Hae), Thailand",
    lng: 98.3655, lat: 7.7414,
    from: { name: "プーケット空港", lng: 98.3058, lat: 8.1101 },
    bases: [
      { name: "チャロン桟橋", lng: 98.3355, lat: 7.8205, mode: "boat", label: "スピードボート発着", side: "b" },
    ],
  },
};

function renderSatelliteRoute(slug, osm, sp = false) {
  const entry = SATELLITE_ROUTES[slug];
  const W = sp ? 750 : 1500, H = sp ? 1020 : 1000;
  const bases = entry.bases;
  const from = entry.from;
  const pts = [[from.lng, from.lat], ...bases.map((b) => [b.lng, b.lat]), [entry.lng, entry.lat]];
  const w = Math.min(...pts.map((p) => p[0])), e = Math.max(...pts.map((p) => p[0]));
  const so = Math.min(...pts.map((p) => p[1])), n = Math.max(...pts.map((p) => p[1]));
  const pw = (e - w) * 0.3 + 0.04, ph = (n - so) * 0.3 + 0.04;
  const bounds = { west: w - pw, east: e + pw, south: so - ph, north: n + ph };
  const dest = { slug, name: entry.name, en_name: entry.en_name, lng: entry.lng, lat: entry.lat };
  const K = sp
    ? { stopIn: 24, dest: 28, pillIn: 19, lwIn: 3.4, from: 26 }
    : { stopIn: 17, dest: 23, pillIn: 14, lwIn: 2.6, from: 19 };
  const dashLocal = sp ? { car: ` stroke-dasharray="15 10"`, boat: ` stroke-dasharray="1 10"` } : { car: ` stroke-dasharray="10 7"`, boat: ` stroke-dasharray="1 7"` };
  const sw = (by, b) => (by === "boat" ? b * 1.5 : b);
  const textWLocal = (t, size) => [...(t || "")].reduce((a, ch) => a + (/[\x00-\x7F]/.test(ch) ? 0.58 : 1), 0) * size;
  const arcLocal = ([x1, y1], [x2, y2], bend) => {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const c = [mx + nx * len * bend, my + ny * len * bend];
    return { d: `M${fmt(x1)} ${fmt(y1)}Q${fmt(c[0])} ${fmt(c[1])} ${fmt(x2)} ${fmt(y2)}`, p0: [x1, y1], c, p2: [x2, y2] };
  };
  const island = renderIsland(dest, osm, W, H, {
    frame: true, scale: sp ? 1.5 : 1, bounds,
    overlay: (ip) => {
      const dxy = ip([entry.lng, entry.lat]);
      const fxy = ip([from.lng, from.lat]);
      let o = "";
      const bends = bases.length > 1 ? [-0.1, 0.16, -0.22] : [-0.12];
      const fromBends = bases.length > 1 ? [0.12, -0.1, 0.2] : [0.1];
      bases.forEach((base, i) => {
        const bxy = ip([base.lng, base.lat]);
        // 空港→桟橋（車・ホテル経由。記事に時間の記載が無いため手段のみ表示）
        const fa = arcLocal(fxy, bxy, fromBends[i % fromBends.length]);
        o += `<path d="${fa.d}" fill="none" stroke="${C.route}" stroke-opacity="0.75" stroke-width="${sw('car', K.lwIn)}"${dashLocal.car} stroke-linecap="round"/>`;
        // 桟橋→目的地（船）
        const a = arcLocal(bxy, dxy, bends[i % bends.length]);
        o += `<path d="${a.d}" fill="none" stroke="${C.route}" stroke-width="${sw(base.mode, K.lwIn)}"${dashLocal[base.mode] || ""} stroke-linecap="round"/>`;
        o += `<circle cx="${fmt(bxy[0])}" cy="${fmt(bxy[1])}" r="${K.stopIn * 0.36}" fill="${C.route}" stroke="#fff" stroke-width="${K.stopIn * 0.085}"/>`;
        const side = base.side || "r";
        const pos = {
          r: [K.stopIn * 0.65, K.stopIn * 0.36, "start"], l: [-K.stopIn * 0.65, K.stopIn * 0.36, "end"],
          t: [0, -K.stopIn * 1.5, "middle"], b: [0, K.stopIn * 1.5, "middle"],
        }[side];
        o += text(bxy[0] + pos[0], bxy[1] + pos[1], base.name, { size: K.stopIn, fill: C.cityText, weight: 700, anchor: pos[2], halo: "rgba(255,255,255,0.9)" });
        if (base.label) {
          o += text(bxy[0] + pos[0], bxy[1] + pos[1] + K.stopIn * 1.1, base.label, { size: K.stopIn * 0.78, fill: C.cityText, weight: 500, anchor: pos[2], halo: "rgba(255,255,255,0.9)" });
        }
      });
      // 空港マーカー（出発地点）
      o += `<circle cx="${fmt(fxy[0])}" cy="${fmt(fxy[1])}" r="${K.from * 0.4}" fill="#fff" stroke="${C.route}" stroke-width="${K.lwIn * 0.9}"/>`;
      o += text(fxy[0], fxy[1] - K.from * 0.9, from.name, { size: K.from, fill: C.cityText, weight: 700, anchor: "middle", halo: "rgba(255,255,255,0.9)" });
      o += text(fxy[0], fxy[1] + K.from * 1.3, "車で送迎（ホテル経由）", { size: K.from * 0.7, fill: C.cityText, weight: 500, anchor: "middle", halo: "rgba(255,255,255,0.9)" });
      const r = K.dest * 0.58;
      o += `<circle cx="${fmt(dxy[0])}" cy="${fmt(dxy[1])}" r="${fmt(r)}" fill="none" stroke="${C.dest}" stroke-width="${K.lwIn * 0.8}"/><circle cx="${fmt(dxy[0])}" cy="${fmt(dxy[1])}" r="${fmt(r * 0.45)}" fill="${C.dest}"/>`;
      return o;
    },
  });
  return svgDoc(W, H, island.body, { title: `${entry.name}への行き方` });
}

// ---------------------------------------------------------------- エリア別ベストシーズン概観図（まとめ記事専用）
// thai-malaysia-season-compare 用。記事の「エリア別｜どの島がいつベストか」の
// グルーピングと月表記（◎の月）をそのまま写したもの。記事の月表記を変えたらここも直すこと。
const SEASON_SPOTS = [
  { name: ["アンダマン海側", "(プーケット〜トラン)"], months: "12〜2月", lng: 98.7, lat: 7.6, pos: "l" },
  { name: ["タイ東部", "(パタヤ・サメットなど)"], months: "12〜2月", lng: 101.2, lat: 12.85, pos: "r" },
  { name: ["タイ湾:タオ島・パンガン島"], months: "12〜2月", lng: 99.9, lat: 10.35, pos: "l" },
  { name: ["サムイ島"], months: "2〜4月・9月", lng: 100.02, lat: 9.5, pos: "r" },
  { name: ["ランカウイ島"], months: "12〜2月", lng: 99.75, lat: 6.35, pos: "b" },
  { name: ["マレーシア東海岸", "(レダン・ティオマン・ペルヘンティアン)"], months: "5〜8月", lng: 103.3, lat: 4.5, pos: "r" },
  { name: ["コタキナバル"], months: "2〜3月", lng: 116.07, lat: 5.98, pos: "r" },
];

// 全角1文字をおよそ1em、半角文字を0.56emとして文字列の描画幅を見積もる（ボックス幅の計算用）
const textWEst = (s, size) => [...s].reduce((a, ch) => a + (/[\x00-\x7F]/.test(ch) ? 0.56 : 1), 0) * size;

function renderSeasonOverview(countries) {
  const W = 1300, H = 1050;
  const bounds = { west: 90.5, east: 120.5, south: -2, north: 16.5 };
  const base = renderBase(bounds, W, H, { countries, cities: [], showSeas: true, showCountries: true, scale: 1.15 });
  let g = base.body;
  const nameSize = 21, monthSize = 19, padX = 12, padY = 9, lead = nameSize * 1.2, gap = 14, rx = 10;
  g += `<g id="season-spots">`;
  for (const s of SEASON_SPOTS) {
    const [x, y] = base.proj([s.lng, s.lat]);
    const lines = s.name;
    const boxW = Math.max(...lines.map((l) => textWEst(l, nameSize)), textWEst(s.months, monthSize)) + padX * 2;
    const boxH = lines.length * lead + monthSize * 1.3 + padY * 2;
    let bx, by, lx1, ly1;
    if (s.pos === "l") { bx = x - gap - boxW; by = y - boxH / 2; lx1 = x - gap; ly1 = y; }
    else if (s.pos === "r") { bx = x + gap; by = y - boxH / 2; lx1 = x + gap; ly1 = y; }
    else if (s.pos === "t") { bx = x - boxW / 2; by = y - gap - boxH; lx1 = x; ly1 = y - gap; }
    else { bx = x - boxW / 2; by = y + gap; lx1 = x; ly1 = y + gap; }
    const bcx = bx + boxW / 2;
    g += `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(lx1)}" y2="${fmt(ly1)}" stroke="${C.dest}" stroke-width="1.6"/>`;
    g += `<rect x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(boxW)}" height="${fmt(boxH)}" rx="${rx}" fill="#fff" stroke="${C.islandEdge}" stroke-width="1.3"/>`;
    let ty = by + padY + nameSize * 0.82;
    for (const ln of lines) { g += text(bcx, ty, ln, { size: nameSize, fill: C.islandText, font: SERIF, weight: 700, anchor: "middle" }); ty += lead; }
    g += text(bcx, by + boxH - padY - monthSize * 0.28, s.months, { size: monthSize, fill: "#00704A", weight: 700, anchor: "middle" });
    g += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="8" fill="${C.dest}" fill-opacity="0.22"/>`;
    g += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="5.5" fill="${C.dest}" stroke="#fff" stroke-width="2"/>`;
  }
  g += `</g>`;
  return svgDoc(W, H, g, { title: "タイ・マレーシアの島 エリア別ベストシーズン", credit: "地図データ: Natural Earth" });
}

// ---------------------------------------------------------------- メイン
function loadDestinations() {
  // destinations.yml から name/slug/lat/lng/en_name だけを読む簡易パーサ
  const src = fs.readFileSync(path.join(ROOT, "_data/destinations.yml"), "utf8");
  const items = [];
  let cur = null;
  for (const line of src.split("\n")) {
    const m = line.match(/^(- |  )(name|slug|lat|lng|en_name|flight_hours):\s*"?(.*?)"?\s*$/);
    if (line.startsWith("- ")) { cur = {}; items.push(cur); }
    if (m && cur) cur[m[2]] = ["lat", "lng"].includes(m[2]) ? parseFloat(m[3]) : m[3];
  }
  return items.filter((d) => d.slug && Number.isFinite(d.lat));
}

function main() {
  const only = process.argv.slice(2);
  const countries = loadCountries();

  if (only.includes("season-overview")) {
    fs.mkdirSync(path.join(OUT, "overview"), { recursive: true });
    fs.writeFileSync(path.join(OUT, "overview/thai-malaysia-season.svg"), renderSeasonOverview(countries));
    console.log("overview/thai-malaysia-season.svg");
    return;
  }

  const osm = loadCoast();
  const dests = loadDestinations().filter((d) => !only.length || only.includes(d.slug));
  for (const sub of ["base", "islands", "routes"]) fs.mkdirSync(path.join(OUT, sub), { recursive: true });
  const credit = "地図データ: Natural Earth";

  if (!only.length) {
    const W = 1400, H = 1500;
    const bounds = { west: 92, east: 147, south: -11.5, north: 45.5 };
    const b = renderBase(bounds, W, H, { countries });
    fs.writeFileSync(path.join(OUT, "base/asia.svg"), svgDoc(W, H, b.body, { title: "日本と東南アジアの地図", credit }));
    let dots = `<g id="destinations">`;
    for (const d of dests) { const [x, y] = b.proj([d.lng, d.lat]); dots += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="5" fill="${C.dest}" stroke="#fff" stroke-width="1.5"><title>${esc(d.name)}</title></circle>`; }
    dots += `</g>`;
    fs.writeFileSync(path.join(OUT, "base/asia-destinations.svg"), svgDoc(W, H, b.body + dots, { title: "TRIP×TRIPの行き先マップ", credit }));
    console.log("base/asia.svg, base/asia-destinations.svg");
  }

  for (const d of dests) {
    const isl = renderIsland(d, osm, 800, 600);
    fs.writeFileSync(path.join(OUT, `islands/${d.slug}.svg`), svgDoc(800, 600, isl.body, { title: `${d.name}の地図`, credit: "地図データ: GSHHG" }));
    fs.writeFileSync(path.join(OUT, `routes/${d.slug}.svg`), renderRoute(d, countries, osm));
    fs.writeFileSync(path.join(OUT, `routes/${d.slug}-sp.svg`), renderRoute(d, countries, osm, true));
    console.log(`islands/${d.slug}.svg, routes/${d.slug}.svg`);
  }

  const satelliteSlugs = Object.keys(SATELLITE_ROUTES).filter((s) => !only.length || only.includes(s));
  for (const slug of satelliteSlugs) {
    fs.writeFileSync(path.join(OUT, `routes/${slug}.svg`), renderSatelliteRoute(slug, osm));
    fs.writeFileSync(path.join(OUT, `routes/${slug}-sp.svg`), renderSatelliteRoute(slug, osm, true));
    console.log(`routes/${slug}.svg (satellite)`);
  }
}

main();
