// โพสต์ลง Facebook Page, Instagram และ X
// แต่ละแพลตฟอร์มทำงานเมื่อมี secret ครบเท่านั้น ถ้าไม่มีจะข้าม
import { TwitterApi } from 'twitter-api-v2';

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || 'v26.0'}`;

async function graphPost(path, params) {
  const res = await fetch(`${GRAPH}/${path}`, { method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(60000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Graph ${path}: ${json.error?.message || res.status}`);
  return json;
}
async function graphGet(path, params) {
  const res = await fetch(`${GRAPH}/${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(30000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`Graph ${path}: ${json.error?.message || res.status}`);
  return json;
}

export const platforms = {
  facebook: {
    enabled: () => Boolean(process.env.FB_PAGE_ID && process.env.FB_PAGE_TOKEN),
    async post({ text, articleUrl, imageUrl, source }) {
      const message = `${text}\n\nที่มา: ${source}\nอ่านต่อ: ${articleUrl}`;
      const r = await graphPost(`${process.env.FB_PAGE_ID}/photos`, { url: imageUrl, message, access_token: process.env.FB_PAGE_TOKEN });
      return r.post_id || r.id;
    },
  },
  instagram: {
    enabled: () => Boolean(process.env.IG_USER_ID && process.env.FB_PAGE_TOKEN),
    async post({ text, imageUrl, source }) {
      const caption = `${text}\n\nที่มา: ${source}\nอ่านฉบับเต็มที่ลิงก์ในโปรไฟล์`;
      const token = process.env.FB_PAGE_TOKEN;
      const { id } = await graphPost(`${process.env.IG_USER_ID}/media`, { image_url: imageUrl, caption, access_token: token });
      for (let i = 0; i < 10; i++) {
        const s = await graphGet(id, { fields: 'status_code', access_token: token });
        if (s.status_code === 'FINISHED') break;
        if (s.status_code === 'ERROR') throw new Error('IG container error');
        await new Promise((r) => setTimeout(r, 3000));
      }
      const r = await graphPost(`${process.env.IG_USER_ID}/media_publish`, { creation_id: id, access_token: token });
      return r.id;
    },
  },
  x: {
    enabled: () => Boolean(process.env.X_API_KEY && process.env.X_API_SECRET && process.env.X_ACCESS_TOKEN && process.env.X_ACCESS_SECRET),
    async post({ text, source }) {
      // ไม่ใส่ลิงก์ เพราะโพสต์ที่มีลิงก์มีค่าใช้จ่ายสูงกว่ามาก
      const suffix = `\n\nที่มา: ${source}`;
      const clean = text.replace(/https?:\/\/\S+/g, '').trim();
      const body = [...clean].slice(0, 270 - [...suffix].length).join('') + suffix;
      const client = new TwitterApi({
        appKey: process.env.X_API_KEY, appSecret: process.env.X_API_SECRET,
        accessToken: process.env.X_ACCESS_TOKEN, accessSecret: process.env.X_ACCESS_SECRET,
      });
      const r = await client.v2.tweet(body);
      return r.data.id;
    },
  },
};
