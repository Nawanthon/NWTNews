(() => {
  'use strict';
  const $ = (s, root=document) => root.querySelector(s);
  const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeLink = (url) => { try { const u=/^https?:\/\//i.test(String(url))?new URL(url):new URL(url,location.href);return ['https:','http:'].includes(u.protocol)?u.href:'#'; } catch{return '#';} };
  const formatDate = (s) => {try{return new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(s))}catch{return s||''}};
  const isConfigured = () => Boolean(window.NWT_CONFIG?.SUPABASE_URL && window.NWT_CONFIG?.SUPABASE_ANON_KEY && window.supabase?.createClient);
  let db;
  const client = () => { if(!isConfigured()) return null; if(!db) db=window.supabase.createClient(window.NWT_CONFIG.SUPABASE_URL,window.NWT_CONFIG.SUPABASE_ANON_KEY);return db;};
  async function getStories(){
    await window.NWT_SDK_READY;
    if(client()){
      try{
        const {data,error}=await client().from('articles').select('*').eq('status','published').order('published_at',{ascending:false}).limit(100);
        if(!error) return data || [];
        console.warn('Unable to retrieve published stories:',error.message);
      } catch(e){console.warn(e);}
    }
    return window.NWT_STORIES || [];
  }
  function art(item,extra=''){
    const cover=item.cover_url && safeLink(item.cover_url)!=='#' ? `<img src="${escapeHtml(safeLink(item.cover_url))}" alt="${escapeHtml(item.cover_alt||item.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : '';
    return `<div class="art ${escapeHtml(item.palette||'ocean')} ${cover?'with-image':''} ${extra}">${cover}<span class="art-big" aria-hidden="true">NWT</span><span class="art-title">${escapeHtml(item.region||'WORLD')} / ${escapeHtml(item.tone||'ANALYSIS')}</span></div>`;
  }
  const storyUrl = item=>`/article.html?slug=${encodeURIComponent(item.slug)}`;
  const card = item => `<a class="story-card" href="${storyUrl(item)}" aria-label="อ่านข่าว ${escapeHtml(item.title)}">${art(item)}<div class="card-content"><span class="card-cat">${escapeHtml(item.category)}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.kicker||'')}</p><div class="card-foot"><span>${formatDate(item.published_at)}</span><span>อ่าน ${Number(item.read_time)||5} นาที ↗</span></div></div></a>`;
  const railStory = (item,slot='left',index=0) => `<a class="rail-story ${slot==='left'&&index===0?'with-thumb':''}" href="${storyUrl(item)}">${slot==='left'&&index===0?art(item,'rail-thumb'):''}<span class="card-cat">${escapeHtml(item.category)}</span><h3>${escapeHtml(item.title)}</h3><span class="rail-meta">${formatDate(item.published_at)}</span></a>`;
  const leadStory = item => `<a class="lead-story" href="${storyUrl(item)}" aria-label="อ่านข่าวเด่น ${escapeHtml(item.title)}"><span class="lead-label"><span class="signal-dot" aria-hidden="true"></span> HEADLINE / ${escapeHtml(item.category)}</span><h2>${escapeHtml(item.title)}</h2>${art(item,'lead-art')}<p>${escapeHtml(item.kicker||'')}</p><span class="lead-more">อ่านบทวิเคราะห์ฉบับเต็ม <span aria-hidden="true">→</span></span></a>`;
  function markdown(md){
    // All source HTML is escaped; only a deliberately small Markdown subset is rendered.
    const inline = (s) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>');
    let out='',paragraph=[],list=[];
    const flush=()=>{if(paragraph.length){out+=`<p>${inline(paragraph.join(' '))}</p>`;paragraph=[];}if(list.length){out+=`<ul>${list.map(x=>`<li>${inline(x)}</li>`).join('')}</ul>`;list=[];}};
    for(const raw of String(md||'').split(/\r?\n/)){
      const ln=raw.trim(); if(!ln){flush();continue;}
      if(ln.startsWith('## ')){flush();out+=`<h2>${inline(ln.slice(3))}</h2>`;continue;}
      if(ln.startsWith('### ')){flush();out+=`<h3>${inline(ln.slice(4))}</h3>`;continue;}
      if(ln.startsWith('> ')){flush();out+=`<blockquote>${inline(ln.slice(2))}</blockquote>`;continue;}
      if(ln.startsWith('- ')){if(paragraph.length)flush();list.push(ln.slice(2));continue;}
      if(list.length)flush();paragraph.push(ln);
    }flush();return out;
  }
  function showToast(message){const el=$('#toast');if(!el)return;el.textContent=message;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3000);}
  const byDate = (a,b)=>new Date(b.published_at||0)-new Date(a.published_at||0);
  async function renderHome(){
    const stories=(await getStories()).slice().sort(byDate);
    $('#year').textContent=String(new Date().getFullYear());
    const f=stories.find(x=>x.feature)||stories[0];
    const others=stories.filter(x=>x.slug!==f?.slug);
    const leftStories=others.slice(0,2);
    const rightStories=others.slice(2,6);
    $('#featuredGrid').innerHTML=f ? `<div class="top-left-rail"><div class="rail-heading">IN FOCUS <span></span></div>${leftStories.map((x,i)=>railStory(x,'left',i)).join('')}</div>${leadStory(f)}<aside class="top-right-rail"><div class="rail-heading">MORE TOP STORIES <span></span></div>${rightStories.map((x,i)=>railStory(x,'right',i)).join('')}</aside>` : '<div class="empty">ยังไม่มีข่าวเผยแพร่</div>';
    const ticker=$('#headlineTicker');
    if(ticker && stories.length) ticker.innerHTML=stories.slice(0,4).map((x,i)=>`<a href="${storyUrl(x)}">${escapeHtml(x.title)}</a>`).join('');
    const editionDate=$('#editionDate');
    if(editionDate) editionDate.textContent=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date()).toUpperCase();
    const categories=['ทั้งหมด',...new Set(stories.map(x=>x.category).filter(Boolean))].sort((a,b)=>a==='ทั้งหมด'?-1:b==='ทั้งหมด'?1:a==='การเมืองระหว่างประเทศ'?-1:b==='การเมืองระหว่างประเทศ'?1:0);
    const filterEl=$('#categoryFilters');const requestedCategory=new URLSearchParams(location.search).get('category');let selected=categories.includes(requestedCategory)?requestedCategory:'ทั้งหมด';let query='';
    filterEl.innerHTML=categories.map(c=>`<button class="chip" type="button" data-category="${escapeHtml(c)}" aria-pressed="${String(c===selected)}">${escapeHtml(c)}</button>`).join('');
    const grid=$('#storyGrid');
    const update=()=>{const filtered=stories.filter(x=>(selected==='ทั้งหมด'||x.category===selected)&&`${x.title} ${x.kicker} ${x.category} ${x.region} ${x.body}`.toLocaleLowerCase('th').includes(query));grid.innerHTML=filtered.length?filtered.map(card).join(''):(stories.length?'<div class="empty">ไม่พบข่าวตามคำค้นหาหรือหมวดหมู่ที่เลือก</div>':'<div class="empty">ยังไม่มีข่าวเผยแพร่</div>');};
    filterEl.addEventListener('click',e=>{const btn=e.target.closest('[data-category]');if(!btn)return;selected=btn.dataset.category;filterEl.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));update();});
    $('#searchInput').addEventListener('input',e=>{query=e.target.value.trim().toLocaleLowerCase('th');update();});
    update();
  }
  async function renderArticle(){
    const slug=new URLSearchParams(location.search).get('slug');
    const mount=$('#articleMount');const stories=await getStories();const story=stories.find(x=>x.slug===slug);
    if(!story){mount.innerHTML='<div class="notfound"><div><h1>404</h1><p>ไม่พบบทความที่คุณต้องการ</p><p><a href="/" class="editor-link">← กลับไปหน้าแรก</a></p></div></div>';return;}
    document.title=`${story.title} | NWT WORLD`;
    const d=$('meta[name="description"]');if(d)d.content=story.kicker||story.title;
    const links=(Array.isArray(story.sources)?story.sources:[]).filter(x=>Array.isArray(x)&&safeLink(x[1])!=='#');
    const sourceHtml=`<section class="source-box"><h3>เอกสารและแหล่งข้อมูลที่ใช้อ้างอิง</h3><ol>${links.map(s=>`<li><a href="${escapeHtml(safeLink(s[1]))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s[0])}</a></li>`).join('')}</ol></section>`;
    mount.innerHTML=`<div class="article-container"><nav class="article-crumb" aria-label="breadcrumb"><a href="/">หน้าแรก</a> / <span>${escapeHtml(story.category)}</span></nav><div class="article-header"><div class="eyebrow">${escapeHtml(story.region)} / ${escapeHtml(story.category)}</div><h1>${escapeHtml(story.title)}</h1><p class="article-subtitle">${escapeHtml(story.kicker)}</p><div class="article-bylines"><b>${escapeHtml(story.author||'NWT WORLD')}</b><span class="dotsep">•</span><span>${formatDate(story.published_at)}</span><span class="dotsep">•</span><span>อ่านประมาณ ${Number(story.read_time)||5} นาที</span></div></div>${art(story,'article-hero')}${story.image_credit&&story.image_source?`<p class="image-attribution">ภาพประกอบ: ${escapeHtml(story.image_caption||'ภาพประกอบบทความ ไม่ใช่ภาพเหตุการณ์ล่าสุด')} · ${escapeHtml(story.image_credit)} · <a href="${escapeHtml(safeLink(story.image_source))}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a> · <a href="${escapeHtml(safeLink(story.image_license_url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(story.image_license||'ดูสัญญาอนุญาต')}</a></p>`:''}<div class="article-columns"><div><div class="article-content">${markdown(story.body)}</div>${sourceHtml}</div><aside class="share-side"><b>SHARE / TOOLS</b><button id="copyLinkBtn" type="button">คัดลอกลิงก์</button><a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}" rel="noopener noreferrer" target="_blank">แชร์ Facebook ↗</a><button type="button" id="printBtn">พิมพ์บทความ</button></aside></div></div><div class="article-bottom"><div class="section-head"><div><div class="eyebrow">MORE STORIES</div><h3>อ่านต่อใน NWT WORLD</h3></div></div><div class="more-grid">${stories.filter(x=>x.slug!==story.slug).slice(0,3).map(card).join('')}</div></div>`;
    $('#copyLinkBtn')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);showToast('คัดลอกลิงก์แล้ว');}catch{showToast('กรุณาคัดลอกจากแถบ URL');}});
    $('#printBtn')?.addEventListener('click',()=>window.print());
    window.addEventListener('scroll',()=>{const total=document.documentElement.scrollHeight-innerHeight;$('#readingProgress').style.width=`${total>0?Math.max(0,Math.min(100,scrollY/total*100)):0}%`;},{passive:true});
  }
  const navToggle=$('#navToggle');
  const navLinks=$('#navLinks');
  navToggle?.addEventListener('click',()=>{const isOpen=navToggle.getAttribute('aria-expanded')==='true';navToggle.setAttribute('aria-expanded',String(!isOpen));navLinks?.classList.toggle('open',!isOpen);});
  navLinks?.addEventListener('click',event=>{if(event.target.closest('a')){navLinks.classList.remove('open');navToggle?.setAttribute('aria-expanded','false');}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){navLinks?.classList.remove('open');navToggle?.setAttribute('aria-expanded','false');}});
  const dateIndicator=$('#todayText');
  if(dateIndicator) dateIndicator.textContent=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date()).toUpperCase();
  window.NWT={getStories,client,isConfigured,escapeHtml,safeLink,markdown,formatDate,art,card,showToast};
  const page=document.body.dataset.page;
  if(page==='home')renderHome().catch(console.error);
  if(page==='article')renderArticle().catch(console.error);
})();
