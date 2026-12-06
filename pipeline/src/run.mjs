// รอบทำงานหลัก: ดึงข่าว → เขียนใหม่เป็นไทย → สร้างการ์ด → บันทึกลง Supabase → โพสต์โซเชียล
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { fetchCandidates, similarity } from './sources.mjs';
import { extractArticle } from './extract.mjs';
import { rewriteThai } from './rewrite.mjs';
import { renderCard } from './card.mjs';
import { platforms } from './social.mjs';

const env = process.env;
const DRY = env.DRY_RUN === '1';
const MODEL = env.MODEL || 'claude-haiku-5-5';
const DAILY_LIMIT = Number(env.DAILY_LIMIT || 10);
const PER_RUN_LIMIT = Number(env.PER_RUN_LIMIT || 5);
const SITE_URL = (env.SITE_URL || 'https://nwtworld.netlify.app').replace(/\/$/, '');
const config = JSON.parse(readFileSync(new URL('../feeds.json', import.meta.url)));
const log = [];
const note = (entry) => { log.push({ t: new Date().toISOString(), ...entry }); console.log(JSON.stringify(entry)); };

if (env.PIPELINE_ENABLED === 'false') {
  console.log('PIPELINE_ENABLED=false: หยุดทำงาน (kill switch)');
  process.exit(0);
}

if (!env.ANTHROPIC_API_KEY || (!DRY && !(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY))) {
  console.log('ยังไม่ได้ตั้ง secret ANTHROPIC_API_KEY / SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY: ข้ามรอบนี้');
  process.exit(0);
}

const db = DRY ? null : createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

const bangkokMidnight = () => {
  const d = new Date(Date.now() + 7 * 3600_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 7 * 3600_000).toISOString();
};
const thaiDate = () => new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date());
const cleanSlug = (s) => String(s).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'story';
const readTime = (body) => Math.min(60, Math.max(1, Math.round(body.length / 700)));

let runId = null;
async function finish(status) {
  if (db && runId) await db.from('pipeline_runs').update({ finished_at: new Date().toISOString(), status, log }).eq('id', runId);
}

async function publishStories() {
  let remaining = PER_RUN_LIMIT;
  let recent = [];
  if (db) {
    const today = await must(db.from('articles').select('id', { count: 'exact' }).eq('origin', 'pipeline').gte('created_at', bangkokMidnight()));
    remaining = Math.min(PER_RUN_LIMIT, DAILY_LIMIT - today.length);
    recent = await must(db.from('articles').select('source_url,source_title').eq('origin', 'pipeline')
      .gte('created_at', new Date(Date.now() - 4 * 86400_000).toISOString()));
  }
  note({ step: 'quota', remaining });
  if (remaining <= 0) return;

  const clusters = await fetchCandidates(config, log);
  note({ step: 'candidates', clusters: clusters.length });
  const seenUrls = new Set(recent.map((r) => r.source_url));
  const isDup = (c) => c.items.some((i) => seenUrls.has(i.link) || recent.some((r) => r.source_title && similarity(r.source_title, i.title) >= 0.6));

  let made = 0;
  for (const c of clusters) {
    if (made >= remaining) break;
    if (isDup(c)) continue;
    // ลองทีละสำนักในกลุ่มจนกว่าจะอ่านเนื้อข่าวได้
    let primary = null, text = '';
    for (const it of c.items) {
      try { text = await extractArticle(it.link); primary = it; break; }
      catch (e) { note({ step: 'extract', link: it.link, error: String(e.message) }); }
    }
    if (!primary) continue;
    try {
      const s = await rewriteThai({ source: primary.source, title: primary.title, link: primary.link, text, model: MODEL });
      note({ step: 'rewrite', link: primary.link, skip: s.skip, reason: s.skip_reason, tokens: s.usage });
      c.items.forEach((i) => seenUrls.add(i.link));
      if (s.skip) continue;

      const holds = [s.involves_death && 'เกี่ยวกับการเสียชีวิต', s.unverified && 'มีข้อมูลที่ยังไม่ยืนยัน'].filter(Boolean);
      const status = holds.length ? 'draft' : 'published';
      const slug = `${cleanSlug(s.slug)}-${createHash('sha1').update(primary.link).digest('hex').slice(0, 6)}`;
      const jpg = await renderCard({ title: s.title, category: s.category, source: primary.source, dateText: thaiDate() });
      const sources = [primary, ...c.items.filter((i) => i !== primary)].slice(0, 4).map((i) => [`${i.source}: ${i.title}`, i.link]);

      const row = {
        slug, title: s.title.slice(0, 160), kicker: s.kicker,
        body: `${s.body.trim()}\n\n*เรียบเรียงเป็นภาษาไทยด้วยระบบ AI จากรายงานของ ${primary.source} ดูต้นฉบับได้ในแหล่งอ้างอิงด้านล่าง*`, category: s.category, region: s.region,
        author: 'NWT WORLD Desk', status, sources, read_time: readTime(s.body), tone: 'NEWS', palette: 'ocean',
        published_at: status === 'published' ? new Date().toISOString() : null,
        origin: 'pipeline', source_url: primary.link, source_name: primary.source, source_title: primary.title,
        social_text: s.social_text, hold_reason: holds.join(', ') || null,
      };

      if (DRY) {
        mkdirSync('out', { recursive: true });
        writeFileSync(`out/${slug}.jpg`, jpg);
        writeFileSync(`out/${slug}.json`, JSON.stringify(row, null, 2));
      } else {
        const path = `pipeline/${slug}.jpg`;
        await must(db.storage.from('news-covers').upload(path, jpg, { contentType: 'image/jpeg', upsert: true }));
        row.cover_url = db.storage.from('news-covers').getPublicUrl(path).data.publicUrl;
        row.cover_alt = s.title;
        await must(db.from('articles').insert(row));
      }
      made++;
      note({ step: 'saved', slug, status, hold: row.hold_reason });
    } catch (e) {
      note({ step: 'story', link: primary.link, error: String(e.message || e) });
    }
  }
}

async function postSocial() {
  if (DRY || env.SOCIAL_ENABLED === 'false') { note({ step: 'social', skipped: true }); return; }
  const active = Object.entries(platforms).filter(([, p]) => p.enabled()).map(([k]) => k);
  if (!active.length) { note({ step: 'social', skipped: 'no credentials' }); return; }
  // เฉพาะบทความที่ยังเผยแพร่อยู่ (ถ้าถอดเป็นร่างแล้วจะไม่ถูกโพสต์)
  const articles = await must(db.from('articles').select('id,slug,title,social_text,cover_url,source_name,status')
    .eq('origin', 'pipeline').eq('status', 'published')
    .gte('published_at', new Date(Date.now() - 48 * 3600_000).toISOString()).order('published_at'));
  for (const a of articles) {
    const done = await must(db.from('social_posts').select('platform,status,attempts').eq('article_id', a.id));
    for (const name of active) {
      const prev = done.find((d) => d.platform === name);
      if (prev && (prev.status === 'posted' || prev.attempts >= 3)) continue;
      // จองแถวก่อนโพสต์ กันโพสต์ซ้ำถ้ามีสองรอบทำงานพร้อมกัน
      if (!prev) {
        const { error } = await db.from('social_posts').insert({ article_id: a.id, platform: name, status: 'pending' });
        if (error) continue;
      }
      try {
        const id = await platforms[name].post({
          text: a.social_text || a.title, articleUrl: `${SITE_URL}/article.html?slug=${encodeURIComponent(a.slug)}`,
          imageUrl: a.cover_url, source: a.source_name,
        });
        await db.from('social_posts').update({ status: 'posted', external_id: String(id), posted_at: new Date().toISOString(), attempts: (prev?.attempts || 0) + 1, error: null })
          .eq('article_id', a.id).eq('platform', name);
        note({ step: 'social', platform: name, slug: a.slug, id });
      } catch (e) {
        await db.from('social_posts').update({ status: 'failed', attempts: (prev?.attempts || 0) + 1, error: String(e.message || e).slice(0, 500) })
          .eq('article_id', a.id).eq('platform', name);
        note({ step: 'social', platform: name, slug: a.slug, error: String(e.message || e) });
      }
    }
  }
}

try {
  if (db) runId = (await must(db.from('pipeline_runs').insert({}).select('id').single())).id;
  await publishStories();
  await postSocial();
  await finish('ok');
} catch (e) {
  note({ step: 'fatal', error: String(e.stack || e) });
  await finish('error');
  process.exitCode = 1;
}
