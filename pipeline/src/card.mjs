// สร้างการ์ดข่าว 1080x1080 (JPEG) จากข้อความที่ระบบเขียนเอง ไม่ใช้ภาพของสำนักข่าว
// ใช้ทั้งเป็นภาพปกบนเว็บและภาพโพสต์ Instagram (IG รับเฉพาะ JPEG)
// ใช้ librsvg ของ sharp (มี HarfBuzz จัดสระ/วรรณยุกต์ไทยได้ถูก และรองรับน้ำหนักของ variable font)
// fontconfig ต้องรู้ตำแหน่งฟอนต์ก่อนโหลด sharp จึง import แบบ dynamic หลังตั้ง FONTCONFIG_FILE
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
process.env.FONTCONFIG_FILE ||= path.join(FONT_DIR, 'fonts.conf');
const { default: sharp } = await import('sharp');
import { readFileSync } from 'node:fs';
// โลโก้ NWT สีขาวของเจ้าของเว็บ (812x288 ย่อเหลือสูง 160px)
const LOGO = 'data:image/png;base64,' + readFileSync(path.join(FONT_DIR, '..', 'assets', 'logo-white.png')).toString('base64');
const BRAND = '#c90016';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

// ภาษาไทยไม่มีเว้นวรรคระหว่างคำ ใช้ Intl.Segmenter ตัดคำก่อนขึ้นบรรทัดใหม่
// ความกว้างประมาณจากจำนวนอักษรที่กินที่ (ไม่นับสระบน/ล่างและวรรณยุกต์)
const COMBINING = /[ัิ-ฺ็-๎]/g;
const visualLen = (s) => s.replace(COMBINING, '').length;
export function wrapThai(text, maxChars, maxLines) {
  const seg = new Intl.Segmenter('th', { granularity: 'word' });
  const lines = [];
  let cur = '';
  for (const { segment } of seg.segment(text.trim())) {
    if (visualLen(cur + segment) > maxChars && cur.trim()) {
      lines.push(cur.trim());
      cur = segment.trimStart();
    } else cur += segment;
  }
  if (cur.trim()) lines.push(cur.trim());
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S{0,3}$/, '') + '…';
    return kept;
  }
  return lines;
}

export async function renderCard({ title, category, source, dateText }) {
  const lines = wrapThai(title, 23, 5);
  const fontSize = lines.length > 4 ? 66 : 76;
  const lineH = Math.round(fontSize * 1.42);
  const startY = 560 - ((lines.length - 1) * lineH) / 2;
  const titleSvg = lines
    .map((l, i) => `<text x="80" y="${startY + i * lineH}" font-size="${fontSize}" font-weight="700" fill="#ffffff">${esc(l)}</text>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080" font-family="Anuphan">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14161c"/><stop offset="1" stop-color="#262a33"/></linearGradient></defs>
  <rect width="1080" height="1080" fill="url(#g)"/>
  <rect x="0" y="0" width="1080" height="14" fill="${BRAND}"/>
  <image x="80" y="80" width="225" height="80" href="${LOGO}"/>
  <rect x="80" y="190" width="${Math.max(160, visualLen(category) * 19 + 48)}" height="58" rx="4" fill="${BRAND}"/>
  <text x="104" y="231" font-size="32" font-weight="600" fill="#ffffff">${esc(category)}</text>
  ${titleSvg}
  <rect x="80" y="930" width="920" height="2" fill="#ffffff" opacity="0.25"/>
  <text x="80" y="990" font-size="30" fill="#c9ccd3">ที่มา: ${esc(source)}</text>
  <text x="1000" y="990" font-size="30" fill="#c9ccd3" text-anchor="end">${esc(dateText)}</text>
</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}
