// ดึง RSS แล้วรวมข่าวเรื่องเดียวกันจากหลายสำนัก เพื่อจัดลำดับและกันซ้ำ
import Parser from 'rss-parser';

const parser = new Parser({ timeout: 20000, headers: { 'User-Agent': 'NWTNewsBot/1.0 (+RSS reader)' } });

const STOP = new Set('a an the of in on at to for and or but with from by as is are was were be after over amid says say said new us uk un vs into its it his her their they this that will has have who what how why'.split(' '));
export const tokens = (s) =>
  new Set(String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
export function similarity(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

export function canonicalUrl(u) {
  try {
    const url = new URL(u);
    url.hash = '';
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|traffic_source|at_|cmp|ns_|ito)/i.test(k)) url.searchParams.delete(k);
    return url.toString();
  } catch { return u; }
}

export async function fetchCandidates(config, log, { maxAgeHours = 36 } = {}) {
  const items = [];
  const cutoff = Date.now() - maxAgeHours * 3600_000;
  for (const feed of config.feeds.filter((f) => f.enabled)) {
    try {
      const res = await parser.parseURL(feed.url);
      let n = 0;
      for (const it of res.items || []) {
        const link = canonicalUrl(it.link || '');
        const date = new Date(it.isoDate || it.pubDate || 0).getTime();
        if (!link.startsWith('http') || !it.title) continue;
        if (date && date < cutoff) continue;
        if (config.skipUrlPatterns.some((p) => link.includes(p))) continue;
        items.push({ source: feed.name, title: it.title.trim(), link, date: date || Date.now(), summary: (it.contentSnippet || '').slice(0, 600) });
        n++;
      }
      log.push({ step: 'feed', source: feed.name, items: n });
    } catch (e) {
      log.push({ step: 'feed', source: feed.name, error: String(e.message || e) });
    }
  }
  // รวมข่าวที่หัวข้อคล้ายกันเป็นกลุ่มเดียว เรื่องที่หลายสำนักรายงานได้คะแนนสูงกว่า
  const clusters = [];
  for (const it of items.sort((a, b) => b.date - a.date)) {
    const c = clusters.find((c) => similarity(c.items[0].title, it.title) >= 0.5);
    if (c) c.items.push(it); else clusters.push({ items: [it] });
  }
  for (const c of clusters) {
    const outlets = new Set(c.items.map((i) => i.source)).size;
    const ageH = (Date.now() - c.items[0].date) / 3600_000;
    c.score = outlets * 10 - ageH * 0.3;
  }
  return clusters.sort((a, b) => b.score - a.score);
}
