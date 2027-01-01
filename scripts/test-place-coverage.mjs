// 検索の言葉が島の選び方として働くかの確認（2027-01-01）。
// destinations.yml と _drafts/*.data.yml のすべての島について、日本語名・英語名で自由入力した時に
// その島の国になり、その国の島の中で名前の一致でその島が先頭に来ることを見る。
// 新しい島を公開・下書きした時は、search-wizard.js の COUNTRY_WORDS・EN_WORDS にその島の名前を足すこと。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import SW from '../assets/js/search-wizard.js';
import RR from '../assets/js/result-ranking.js';

const root = new URL('../', import.meta.url);
const parse = (y, src) => y.split(/^\s*- name: /m).slice(1).map(b => ({
  src,
  name: b.split('\n')[0].trim().replace(/^"|"$/g, ''),
  en: ((b.match(/^\s+en_name: "?([^"\n]*)"?/m) || [])[1] || ''),
  slug: (b.match(/^\s+slug: (\S+)/m) || [])[1],
  country: (b.match(/^\s+country_slug: (\S+)/m) || [])[1]
})).filter(d => d.slug && d.country);

const dests = parse(fs.readFileSync(new URL('_data/destinations.yml', root), 'utf8'), 'destinations.yml');
const drafts = fs.readdirSync(new URL('_drafts/', root)).filter(f => f.endsWith('.data.yml'))
  .flatMap(f => parse(fs.readFileSync(new URL('_drafts/' + f, root), 'utf8').replace(/^destinations: \|\n/m, ''), f));
const all = dests.concat(drafts.filter(d => !dests.some(x => x.slug === d.slug)));
assert.ok(dests.length >= 60, 'destinations.yml の読み取りに失敗');

const failures = [];
for (const d of all) {
  const enName = d.en.split(',')[0].replace(/\(.*?\)/g, '').trim();
  for (const [label, text] of [['日本語', d.name + 'に行きたい'], ['英語', enName + ' trip']]) {
    const a = SW.parseFreeText(text);
    const sameCountry = all.filter(x => x.country === a.country);
    const top = a.place ? RR.placeFirst(sameCountry, a.place, sameCountry)[0] : null;
    if (a.country !== d.country || !top || top.slug !== d.slug) {
      failures.push(`${d.slug}（${d.src}）${label}「${text}」→ country=${a.country} place=${a.place} 先頭=${top && top.slug}`);
    }
  }
}
assert.deepEqual(failures, [], '\n' + failures.join('\n'));
console.log(`place-coverage: all tests passed (${all.length} islands)`);
