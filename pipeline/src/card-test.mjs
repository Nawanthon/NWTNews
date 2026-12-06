// ทดสอบสร้างการ์ดตัวอย่างลง out/card-test.jpg
import { renderCard } from './card.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('out', { recursive: true });
const jpg = await renderCard({
  title: process.argv[2] || 'ผู้นำยุโรปเร่งหารือมาตรการรับมือภาษีนำเข้าใหม่ ก่อนการประชุมสุดยอดสัปดาห์หน้า',
  category: 'การเมืองระหว่างประเทศ',
  source: 'Al Jazeera',
  dateText: '6 ธ.ค. 2569',
});
writeFileSync('out/card-test.jpg', jpg);
console.log('out/card-test.jpg', jpg.length, 'bytes');
