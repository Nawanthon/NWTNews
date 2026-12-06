(() => {
  'use strict';
  const $=(s,root=document)=>root.querySelector(s);
  const N=window.NWT;
  if(!N){document.querySelector('main').textContent='เกิดข้อผิดพลาดในการโหลดระบบ';return;}
  let db=null;
  const state={stories:[],editing:null,user:null,filtered:[]};
  const panels=['setupPanel','loginPanel','dashboardPanel','editorPanel'];
  const show=(panel)=>{panels.forEach(id=>$('#'+id).classList.toggle('hidden',id!==panel));};
  const message=(id,txt,ok=false)=>{const el=$('#'+id);el.textContent=txt;el.classList.toggle('success',ok);};
  const slugify=(s)=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g,'').trim().replace(/\s+/g,'-').replace(/-+/g,'-');
  function parseSources(s){
    return String(s).split(/\r?\n/).filter(x=>x.trim()).map(line=>{
      const sep=line.indexOf('|');if(sep<0)throw new Error('กรุณาใส่แหล่งอ้างอิงในรูปแบบ ชื่อแหล่ง | https://...');
      const name=line.slice(0,sep).trim(),url=line.slice(sep+1).trim();
      if(!name || !/^https?:\/\//i.test(url) || N.safeLink(url)==='#') throw new Error('ลิงก์แหล่งอ้างอิงไม่ถูกต้อง: '+line);
      return [name,url];
    });
  }
  async function isEditor(user){
    if(!user) return false;
    const {data,error}=await db.from('editors').select('user_id').eq('user_id',user.id).maybeSingle();
    return !error && Boolean(data);
  }
  async function start(){
    await window.NWT_SDK_READY;
    db=N.client();
    if(!db){show('setupPanel');return;}
    try{
      const {data:{session},error}=await db.auth.getSession();
      if(error)throw error;
      if(session?.user){
        if(await isEditor(session.user)){state.user=session.user;await dashboard();return;}
        await db.auth.signOut();message('loginMessage','บัญชีนี้ไม่ได้รับสิทธิ์ Editor กรุณาติดต่อเจ้าของเว็บไซต์');
      }
      show('loginPanel');
    } catch(e){show('loginPanel');message('loginMessage',e.message||'ไม่สามารถติดต่อระบบได้');}
  }
  $('#loginForm').addEventListener('submit',async(e)=>{
    e.preventDefault();const b=$('#loginButton');b.disabled=true;b.textContent='กำลังตรวจสอบ...';message('loginMessage','');
    const fd=new FormData(e.currentTarget);
    try{
      const {data,error}=await db.auth.signInWithPassword({email:fd.get('email'),password:fd.get('password')});
      if(error)throw error;
      if(!await isEditor(data.user)){
        await db.auth.signOut();throw new Error('บัญชีถูกต้อง แต่ไม่ได้รับสิทธิ์ Editor');
      }
      state.user=data.user;await dashboard();
    }catch(err){message('loginMessage',err.message||'เข้าสู่ระบบไม่สำเร็จ');}
    finally{b.disabled=false;b.textContent='เข้าสู่ระบบ';}
  });
  async function dashboard(){
    show('dashboardPanel');$('#currentUser').textContent=state.user.email;$('#currentUser').classList.remove('hidden');
    const {data,error}=await db.from('articles').select('*').order('updated_at',{ascending:false}).limit(500);
    if(error){N.showToast('ไม่สามารถโหลดข่าวได้: '+error.message);return;}
    state.stories=data||[];renderList();
  }
  function renderList(){
    const total=state.stories.length, pub=state.stories.filter(s=>s.status==='published').length, draft=total-pub;
    $('#dashboardStats').innerHTML=[['ทั้งหมด',total],['เผยแพร่แล้ว',pub],['ฉบับร่าง',draft]].map(([label,n])=>`<div class="dashboard-stat"><strong>${n}</strong><span>${label}</span></div>`).join('');
    const q=$('#adminSearch').value.trim().toLocaleLowerCase('th');
    const filtered=state.stories.filter(s=>`${s.title} ${s.category} ${s.region}`.toLocaleLowerCase('th').includes(q));
    $('#dashboardCount').textContent=`${filtered.length} รายการ`;
    $('#adminList').innerHTML=filtered.length?filtered.map(s=>`<article class="admin-row"><div><span class="status-pill ${s.status==='published'?'published':'draft'}">${s.status==='published'?'เผยแพร่แล้ว':'ฉบับร่าง'}</span><h3>${N.escapeHtml(s.title)}</h3><p>${N.escapeHtml(s.category)} • ${N.formatDate(s.updated_at||s.published_at)}</p></div><button type="button" data-edit="${N.escapeHtml(s.id)}">แก้ไขบทความ →</button></article>`).join(''):'<div class="admin-empty">ยังไม่มีบทความในรายการที่ค้นหา</div>';
  }
  $('#adminSearch').addEventListener('input',renderList);
  $('#adminList').addEventListener('click',e=>{const btn=e.target.closest('[data-edit]');if(btn){openEditor(state.stories.find(s=>s.id===btn.dataset.edit));}});
  $('#newButton').addEventListener('click',()=>openEditor());
  $('#backButton').addEventListener('click',()=>dashboard());
  $('#logoutButton').addEventListener('click',async()=>{await db.auth.signOut();state.user=null;$('#currentUser').classList.add('hidden');show('loginPanel');});
  $('#exportButton').addEventListener('click',()=>{
    const blob=new Blob([JSON.stringify(state.stories,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='nwt-world-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);
  });
  const form=$('#articleForm');
  const fields=()=>Object.fromEntries(new FormData(form).entries());
  function openEditor(story=null){
    state.editing=story;form.reset();$('#previewPane').classList.add('hidden');$('#fieldSlug').dataset.manual='';
    $('#editorHeading').textContent=story?'แก้ไขบทความ':'เขียนข่าวใหม่';
    $('#deleteButton').classList.toggle('hidden',!story);
    const f=form.elements;
    if(story){
      for(const field of ['title','kicker','body','category','region','author','slug','read_time','cover_url','cover_alt','image_credit','image_source','image_license','image_license_url','image_caption']){
        if(f[field])f[field].value=story[field]??'';
      }
      f.feature.checked=Boolean(story.feature);
      f.sources.value=(story.sources||[]).map(s=>Array.isArray(s)?s.join(' | '):'').join('\n');
    }else{
      f.author.value='NWT WORLD';f.read_time.value=5;f.category.value='ภูมิรัฐศาสตร์';f.region.value='โลก';f.cover_url.value='';
    }
    $('#fieldSlug').dataset.manual=story?'yes':'';
    $('#editorStatus').textContent=story?.status==='published'?'PUBLISHED':'DRAFT';
    $('#editorStatus').className='status-pill '+(story?.status==='published'?'published':'draft');
    $('#publishButton').textContent=story?.status==='published'?'บันทึกและเผยแพร่การแก้ไข':'เผยแพร่บทความ';
    $('#uploadMessage').textContent='รองรับ JPG, PNG, WebP ไม่เกิน 5 MB';
    message('saveMessage','');updateCover();show('editorPanel');window.scrollTo({top:0,behavior:'instant'});
  }
  $('#fieldTitle').addEventListener('input',()=>{
    if(!state.editing && !$('#fieldSlug').dataset.manual){
      const proposed=slugify($('#fieldTitle').value);if(proposed)$('#fieldSlug').value=proposed;
    }
  });
  $('#fieldSlug').addEventListener('input',()=>$('#fieldSlug').dataset.manual='yes');
  function updateCover(){const cover=$('#fieldCover').value;$('#coverPreview').innerHTML='';if(cover && N.safeLink(cover)!=='#'){
    const img=document.createElement('img');img.src=cover;img.alt='ตัวอย่างภาพหน้าปก';img.onerror=()=>$('#coverPreview').textContent='โหลดภาพนี้ไม่สำเร็จ';$('#coverPreview').append(img);
  }else{$('#coverPreview').textContent='ยังไม่มีภาพหน้าปก';}}
  $('#fieldCover').addEventListener('input',updateCover);
  $('#coverFile').addEventListener('change',async(e)=>{
    const file=e.target.files[0];if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)){message('saveMessage','รองรับเฉพาะ PNG, JPG และ WebP');return;}
    if(file.size>5*1024*1024){message('saveMessage','รูปภาพต้องมีขนาดไม่เกิน 5 MB');return;}
    $('#uploadMessage').textContent='กำลังอัปโหลดภาพ...';
    try{
      const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
      const token=(typeof crypto.randomUUID==='function'?crypto.randomUUID():String(Date.now()));
      const fileName=`covers/${Date.now()}-${token}.${ext}`;
      const {error}=await db.storage.from('news-covers').upload(fileName,file,{cacheControl:'3600',upsert:false,contentType:file.type});
      if(error)throw error;
      const {data}=db.storage.from('news-covers').getPublicUrl(fileName);
      if(!data?.publicUrl)throw new Error('ไม่พบ URL รูปภาพ');
      $('#fieldCover').value=data.publicUrl;updateCover();$('#uploadMessage').textContent='อัปโหลดภาพเรียบร้อย';
    }catch(err){$('#uploadMessage').textContent='อัปโหลดไม่สำเร็จ: '+err.message;}
    e.target.value='';
  });
  $('.editor-toolbar').addEventListener('click',e=>{
    const kind=e.target.dataset.insert;if(!kind)return;
    const el=$('#fieldBody'),start=el.selectionStart,end=el.selectionEnd;
    const picked=el.value.slice(start,end)||'พิมพ์ข้อความที่นี่';
    const snippets={heading:`\n## ${picked}\n`,bold:`**${picked}**`,quote:`\n> ${picked}\n`,bullet:`\n- ${picked}\n`};
    el.setRangeText(snippets[kind],start,end,'end');el.focus();
  });
  $('#previewButton').addEventListener('click',()=>{
    const pane=$('#previewPane');pane.classList.toggle('hidden');pane.innerHTML=pane.classList.contains('hidden')?'':N.markdown($('#fieldBody').value);
  });
  async function save(status){
    if(!form.reportValidity())return;
    message('saveMessage','');
    const d=fields();
    let sources;
    try{sources=parseSources(d.sources||'');}catch(e){message('saveMessage',e.message);return;}
    const slug=(d.slug||slugify(d.title)||('news-'+Date.now())).toLowerCase();
    if(!/^[a-z0-9-]+$/.test(slug)){message('saveMessage','Slug ต้องเป็นภาษาอังกฤษ a-z, ตัวเลข หรือเครื่องหมาย - เท่านั้น');return;}
    if(d.cover_url && N.safeLink(d.cover_url)==='#'){message('saveMessage','URL รูปภาพต้องเป็น http(s)');return;}
    if(['image_source','image_license_url'].some(k=>d[k] && N.safeLink(d[k])==='#')){message('saveMessage','ลิงก์เครดิตภาพ/สัญญาอนุญาตต้องเป็น http(s)');return;}
    const payload={
      title:d.title.trim(),kicker:d.kicker.trim(),body:d.body.trim(),category:d.category,
      region:d.region?.trim()||'โลก',author:d.author?.trim()||'NWT WORLD',slug,
      read_time:Number(d.read_time)||5,feature:form.elements.feature.checked,
      cover_url:d.cover_url?.trim()||null,cover_alt:d.cover_alt?.trim()||null,
      image_credit:d.image_credit?.trim()||null,image_source:d.image_source?.trim()||null,
      image_license:d.image_license?.trim()||null,image_license_url:d.image_license_url?.trim()||null,image_caption:d.image_caption?.trim()||null,
      sources,status,palette:state.editing?.palette||'ocean',tone:state.editing?.tone||'ANALYSIS',
      is_seed:state.editing?.is_seed||false,
      published_at:status==='published'?(state.editing?.published_at||new Date().toISOString()):null
    };
    if(status==='published' && sources.length===0){if(!confirm('ยังไม่มีแหล่งข้อมูลอ้างอิง ยืนยันจะเผยแพร่โดยไม่มีแหล่งอ้างอิงหรือไม่?'))return;}
    const buttons=['saveDraftButton','publishButton','deleteButton'].map(id=>$('#'+id));buttons.forEach(b=>b.disabled=true);message('saveMessage','กำลังบันทึก...');
    try{
      const query=state.editing?db.from('articles').update(payload).eq('id',state.editing.id):db.from('articles').insert(payload);
      const {data,error}=await query.select().single();if(error)throw error;
      message('saveMessage',status==='published'?'เผยแพร่บทความแล้ว':'บันทึกฉบับร่างแล้ว',true);
      N.showToast(status==='published'?'เผยแพร่ข่าวสำเร็จ':'บันทึกร่างสำเร็จ');
      await dashboard();
    }catch(err){message('saveMessage',err.message||'บันทึกไม่สำเร็จ');}
    finally{buttons.forEach(b=>b.disabled=false);}
  }
  $('#saveDraftButton').addEventListener('click',()=>save('draft'));
  $('#publishButton').addEventListener('click',()=>save('published'));
  $('#deleteButton').addEventListener('click',async()=>{
    if(!state.editing)return;
    if(!confirm('ยืนยันลบบทความนี้ออกจากเว็บไซต์อย่างถาวร?'))return;
    const {error}=await db.from('articles').delete().eq('id',state.editing.id);
    if(error){message('saveMessage',error.message);return;}
    N.showToast('ลบบทความแล้ว');await dashboard();
  });
  start();
})();
