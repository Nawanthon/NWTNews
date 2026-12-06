// อ่านเนื้อข่าวต้นทางเพื่อให้ AI สรุปข้อเท็จจริง (ไม่เก็บหรือเผยแพร่ข้อความต้นฉบับ)
import { JSDOM, VirtualConsole } from 'jsdom';
import { Readability } from '@mozilla/readability';

export async function extractArticle(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NWTNewsBot/1.0)' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const vc = new VirtualConsole(); // ปิด log CSS/JS ของหน้าเว็บ
  const dom = new JSDOM(html, { url, virtualConsole: vc });
  const art = new Readability(dom.window.document).parse();
  const text = (art?.textContent || '').replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (text.length < 600) throw new Error('article text too short');
  return text.slice(0, 12000);
}
