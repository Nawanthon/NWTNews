// Lazily load Supabase only after an owner configures a project.
// This keeps the public demo site completely functional offline and without credentials.
window.NWT_SDK_READY = new Promise((resolve) => {
  const cfg=window.NWT_CONFIG||{};
  if(!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {resolve(false);return;}
  if(window.supabase?.createClient){resolve(true);return;}
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
  script.async=true;
  let done=false;
  const finish=(ok)=>{if(done)return;done=true;resolve(ok);};
  script.onload=()=>finish(Boolean(window.supabase?.createClient));
  script.onerror=()=>finish(false);
  document.head.appendChild(script);
  setTimeout(()=>finish(false),10000);
});
