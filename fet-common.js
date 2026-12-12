/* ============================================================
   FET — shared code for every page
   Loaded with <script src="fet-common.js"></script> BEFORE the
   page's own script. Change settings here, not in the pages.
   ============================================================ */

/* ── Settings ── */
// Apps Script web app that writes to the Google Sheet.
// If a NEW deployment is ever created, this is the only place to update the URL.
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyBELLDjEiCApI85nDOnmA9UGnBMnJa8IrRbn0pc0mSPznmWAJGj1Xme4FolMsIZ0V11A/exec";

// true  = testing: STQ-77 questions can be passed without an answer,
//         Part 1 never jumps straight back to a test.
// false = live site. Set to false before real participants take part.
const DEV_MODE = true;

// localStorage key of the half-filled Part 1 form
const PARTICIPANT_KEY = 'fet_participant';

/* ── Small helpers ── */
function fetReadJSON(key){
  try{ return JSON.parse(localStorage.getItem(key) || 'null'); }catch(e){ return null; }
}

/* ── Light / dark theme ── */
const FET_SUN  = `<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>`;
const FET_MOON = `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`;

function fetApplyTheme(t){
  document.documentElement.setAttribute('data-theme', t);
  try{ localStorage.setItem('fet-theme', t); }catch(e){}
  const icon = document.getElementById('toggleIcon');
  if(icon) icon.innerHTML = t === 'dark' ? FET_MOON : FET_SUN;
}
// Call once per page, after the toggle button exists.
// onChange(theme) is optional and runs after the user switches the theme.
function fetInitTheme(onChange){
  let saved = null;
  try{ saved = localStorage.getItem('fet-theme'); }catch(e){}
  if(saved) fetApplyTheme(saved);
  const btn = document.getElementById('themeToggle');
  if(btn) btn.addEventListener('click', ()=>{
    const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    fetApplyTheme(t);
    if(typeof onChange === 'function') onChange(t);
  });
}

/* ── Anonymous device ID (random, stored in this browser only) ── */
function getDeviceId(){
  try{
    let d = localStorage.getItem('fet_device_id');
    if(!/^D-[A-Za-z0-9]{12}$/.test(d||'')){
      const A='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
      const r = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(12)) : Array.from({length:12},()=>Math.floor(Math.random()*256));
      d = 'D-' + Array.from(r, x=>A[x % A.length]).join('');
      localStorage.setItem('fet_device_id', d);
    }
    return d;
  }catch(e){ return ''; }
}

/* ── Talking to the Apps Script ── */
function fetBody(payload){
  const body = new URLSearchParams();
  body.append('payload', JSON.stringify(payload));
  return body.toString();
}
// POST that waits for the server's JSON answer (simple request: no CORS preflight)
async function apiPost(payload){
  const res = await fetch(GOOGLE_SCRIPT_URL, {
    method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body: fetBody(payload)
  });
  return await res.json();
}
// Fire-and-forget POST: survives the page being closed, but the answer is not read
function apiBeacon(payload){
  const body = fetBody(payload);
  try{
    if(navigator.sendBeacon){
      const blob = new Blob([body], {type:'application/x-www-form-urlencoded;charset=UTF-8'});
      if(navigator.sendBeacon(GOOGLE_SCRIPT_URL, blob)) return;
    }
  }catch(e){}
  try{ fetch(GOOGLE_SCRIPT_URL,{method:'POST',mode:'no-cors',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body,keepalive:true}); }catch(e){}
}

/* ── Who is taking the test in this browser ── */
function getParticipant(){ return fetReadJSON(PARTICIPANT_KEY); }
function sessionPid(){
  const s = fetReadJSON('fet_active_session');
  return (s && s.participantID) || '';
}
// Part 1 done? participant-info.html clears fet_participant on submit and keeps only fet_active_session
function hasParticipantInfo(){
  const p = getParticipant();
  if(p && p.data && p.data.nickname) return true;
  return !!sessionPid();
}
// participantID to send with a finished test
function fetSubmitPid(){
  const pid = sessionPid();
  if(pid) return pid;
  const p = getParticipant();
  return p?.participantID || p?.data?.id || 'UNKNOWN';
}

/* ── Where this browser is in the three parts ── */
function fetJourney(){
  const J = fetReadJSON;
  const sess=J('fet_active_session'), part=J('fet_participant'), stq=J('fet_stq77_result'), sep=J('fet_sep_result');
  const sp=J('stq77_progress'), ep=J('sep_stq_progress');
  const stqDone = !!(stq && (!sess || stq.participantID===sess.participantID));
  const sepDone = !!(stqDone && sep && sep.participantID===stq.participantID);
  const pid = sess?.participantID || stq?.participantID || part?.participantID || '';
  if(sepDone) return {step:'done', pid};
  if(stqDone) return {step:'sep', pid, n: ep ? Object.keys(ep.answers||{}).length : 0, total:144};
  if(sess)    return {step:'stq', pid, n: sp && Array.isArray(sp.answers) ? sp.answers.filter(v=>v!==null).length : 0, total:77};
  if(part && part.data) return {step:'info', pid};
  return {step:'none', pid:''};
}

/* ── In-progress answers of a test → server (continue on another device) ──
   test: 'stq' | 'sep', storageKey: where the page keeps its progress.
   At most one save every 15 s, plus one when the tab is hidden.          */
function fetProgressSync(test, storageKey){
  let timer = null, done = false;
  function send(){
    const pid = sessionPid(); if(!pid || done) return;
    const progress = fetReadJSON(storageKey);
    if(!progress) return;
    apiBeacon({ form:'PROGRESS', test, participantID:pid, deviceId:getDeviceId(), progress });
  }
  document.addEventListener('visibilitychange', ()=>{
    if(document.visibilityState === 'hidden' && timer){ clearTimeout(timer); timer = null; send(); }
  });
  return {
    schedule(){ if(timer || done) return; timer = setTimeout(()=>{ timer = null; send(); }, 15000); },
    stop(){ done = true; if(timer){ clearTimeout(timer); timer = null; } }
  };
}

/* ── Consent ──
   consent.html shows the consent letter; agreeing stores a record in this browser.
   Part 1 does not open without it, and the record is sent to the sheet with the nickname.  */
// Label of the consent text on consent.html. Change it whenever that text changes.
const CONSENT_VERSION  = 'draft-20261212';
// true = the consent text is a draft that the ethics board has not approved yet
// (consent.html then shows a notice). Set to false once the approved text is in place.
const CONSENT_IS_DRAFT = true;

function fetConsent(){
  const c = fetReadJSON('fet_consent');
  return (c && c.v === CONSENT_VERSION && c.at) ? { v:c.v, at:c.at, lang:c.lang || '' } : null;
}
function fetGiveConsent(lang){
  localStorage.setItem('fet_consent', JSON.stringify({ v:CONSENT_VERSION, at:new Date().toISOString(), lang:lang || '' }));
}
// Sends the visitor to the consent page unless they have agreed. Returns true when it redirects.
function fetNeedConsent(lang){
  if(fetConsent()) return false;
  location.replace('consent.html' + (lang ? '?lang=' + encodeURIComponent(lang) : ''));
  return true;
}

/* ── "Exit and clear survey" (withdrawing from the study) ──
   fetExit.mount(lang) puts the button at the top of the page. Confirming deletes the
   participant's row in the sheet and everything this browser has stored, then goes home. */
const FET_LOCAL_KEYS = ['fet_participant','fet_active_session','stq77_progress','sep_stq_progress','fet_stq77_result','fet_sep_result','fet_consent'];
function fetClearLocal(){
  FET_LOCAL_KEYS.forEach(k=>{ try{ localStorage.removeItem(k); }catch(e){} });
}
const FET_EXIT_T = {
  en:{ btn:'Exit and clear survey', title:'Exit and clear survey?',
       body:'All the answers you have given in this study will be deleted. This cannot be undone.',
       yes:'Yes, delete my answers', no:'No, continue', working:'Deleting…',
       fail:'Your answers could not be deleted. Please check your internet connection and try again.',
       late:'Your answers have already been submitted, so they can no longer be withdrawn.',
       done:'You have left the study. All your answers have been deleted.' },
  fa:{ btn:'خروج و پاک‌کردن پاسخ‌ها', title:'خروج و پاک‌کردن پاسخ‌ها؟',
       body:'همه‌ی پاسخ‌هایی که در این مطالعه داده‌اید پاک می‌شود. این کار قابل بازگشت نیست.',
       yes:'بله، پاسخ‌هایم را پاک کن', no:'نه، ادامه می‌دهم', working:'در حال پاک‌کردن…',
       fail:'پاک‌کردن پاسخ‌ها انجام نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
       late:'پاسخ‌های شما قبلاً ثبت نهایی شده و دیگر قابل حذف نیست.',
       done:'شما از مطالعه خارج شدید. همه‌ی پاسخ‌هایتان پاک شد.' },
  ar:{ btn:'الخروج ومسح الإجابات', title:'الخروج ومسح الإجابات؟',
       body:'سيتم حذف جميع الإجابات التي قدمتها في هذه الدراسة. لا يمكن التراجع عن ذلك.',
       yes:'نعم، احذف إجاباتي', no:'لا، أريد المتابعة', working:'جارٍ الحذف…',
       fail:'تعذّر حذف إجاباتك. تحقق من اتصال الإنترنت وحاول مرة أخرى.',
       late:'تم إرسال إجاباتك نهائياً، ولا يمكن سحبها بعد الآن.',
       done:'لقد خرجت من الدراسة. تم حذف جميع إجاباتك.' },
  ru:{ btn:'Выйти и удалить ответы', title:'Выйти и удалить ответы?',
       body:'Все ответы, которые вы дали в этом исследовании, будут удалены. Это действие нельзя отменить.',
       yes:'Да, удалить мои ответы', no:'Нет, продолжить', working:'Удаление…',
       fail:'Не удалось удалить ваши ответы. Проверьте подключение к интернету и попробуйте ещё раз.',
       late:'Ваши ответы уже отправлены, и отозвать их больше нельзя.',
       done:'Вы вышли из исследования. Все ваши ответы удалены.' }
};
const fetExit = (function(){
  let lang = 'en', btn = null, ov = null, busy = false;
  const T = () => FET_EXIT_T[lang] || FET_EXIT_T.en;
  const rtl = () => lang === 'fa' || lang === 'ar';
  const CSS = `
.fet-exit{position:fixed;top:46px;right:1.2rem;z-index:1090;font:600 .7rem/1.1 Arial,Helvetica,sans-serif;letter-spacing:.03em;color:var(--muted,#2a4838);background:var(--surface,#fff);border:1.5px solid var(--line,rgba(30,60,30,.35));border-radius:999px;padding:.42rem .75rem;cursor:pointer;transition:color .2s,border-color .2s}
.fet-exit[dir=rtl]{top:10px;right:auto;left:1.2rem;letter-spacing:0;font-family:'Vazirmatn','Noto Sans Arabic',Arial,sans-serif;font-size:.74rem}
.fet-exit:hover,.fet-exit:focus-visible{color:#b3261e;border-color:#b3261e;outline:none}
.fet-exit[hidden]{display:none}
.fet-exit-ov{position:fixed;inset:0;z-index:3000;display:none;align-items:center;justify-content:center;padding:1.2rem;background:rgba(8,14,24,.6)}
.fet-exit-ov.open{display:flex}
.fet-exit-box{width:100%;max-width:430px;background:var(--bg,#f0ede6);color:var(--ink,#0d1b2e);border:1.5px solid var(--line,rgba(30,60,30,.35));border-radius:18px;padding:1.5rem 1.5rem 1.3rem;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:Arial,Helvetica,sans-serif}
.fet-exit-box[dir=rtl]{font-family:'Vazirmatn','Noto Sans Arabic',Arial,sans-serif}
.fet-exit-box h2{font-size:1.15rem;line-height:1.35;margin:0 0 .6rem}
.fet-exit-box p{font-size:.95rem;line-height:1.6;margin:0 0 1.1rem}
.fet-exit-err{color:#b3261e;font-weight:600;display:none}
.fet-exit-err.on{display:block}
.fet-exit-row{display:flex;flex-wrap:wrap;gap:.6rem}
.fet-exit-row button{flex:1 1 150px;font:700 .86rem/1.2 inherit;font-family:inherit;padding:.75rem .9rem;border-radius:999px;cursor:pointer;border:1.5px solid var(--line,rgba(30,60,30,.35));background:transparent;color:var(--ink,#0d1b2e)}
.fet-exit-row .fet-exit-yes{background:#b3261e;border-color:#b3261e;color:#fff}
.fet-exit-row button:disabled{opacity:.6;cursor:default}
.fet-left{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:3000;width:max-content;max-width:min(92vw,520px);background:#12301f;color:#fff;border:1.5px solid rgba(255,255,255,.4);font:600 .9rem/1.5 Arial,Helvetica,sans-serif;padding:.8rem 1.2rem;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);cursor:pointer;text-align:center}
.fet-left[dir=rtl]{font-family:'Vazirmatn','Noto Sans Arabic',Arial,sans-serif}`;
  function addCss(){
    if(document.getElementById('fetExitCss')) return;
    const st = document.createElement('style'); st.id = 'fetExitCss'; st.textContent = CSS; document.head.appendChild(st);
  }
  function build(){
    if(btn) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'fet-exit'; btn.id = 'fetExitBtn';
    btn.addEventListener('click', open);
    ov = document.createElement('div');
    ov.className = 'fet-exit-ov'; ov.id = 'fetExitModal';
    ov.innerHTML = '<div class="fet-exit-box" role="dialog" aria-modal="true" aria-labelledby="fetExitTitle">' +
      '<h2 id="fetExitTitle"></h2><p id="fetExitBody"></p><p class="fet-exit-err" id="fetExitErr" role="alert"></p>' +
      '<div class="fet-exit-row"><button type="button" class="fet-exit-no" id="fetExitNo"></button><button type="button" class="fet-exit-yes" id="fetExitYes"></button></div></div>';
    ov.addEventListener('click', e=>{ if(e.target === ov) close(); });
    document.addEventListener('keydown', e=>{ if(e.key === 'Escape' && ov.classList.contains('open')) close(); });
    document.body.appendChild(btn); document.body.appendChild(ov);
    ov.querySelector('#fetExitNo').addEventListener('click', close);
    ov.querySelector('#fetExitYes').addEventListener('click', confirmExit);
  }
  function paint(){
    const t = T(), dir = rtl() ? 'rtl' : 'ltr';
    btn.textContent = t.btn; btn.setAttribute('dir', dir);
    const box = ov.querySelector('.fet-exit-box'); box.setAttribute('dir', dir);
    ov.querySelector('#fetExitTitle').textContent = t.title;
    ov.querySelector('#fetExitBody').textContent = t.body;
    ov.querySelector('#fetExitNo').textContent = t.no;
    ov.querySelector('#fetExitYes').textContent = busy ? t.working : t.yes;
  }
  function showErr(msg){
    const e = ov.querySelector('#fetExitErr');
    e.textContent = msg || ''; e.classList.toggle('on', !!msg);
  }
  function open(){ if(busy) return; showErr(''); paint(); ov.classList.add('open'); ov.querySelector('#fetExitNo').focus(); }
  function close(){ if(busy) return; ov.classList.remove('open'); }
  function setBusy(b){
    busy = b;
    ov.querySelector('#fetExitYes').disabled = b; ov.querySelector('#fetExitNo').disabled = b;
    ov.querySelector('#fetExitYes').textContent = b ? T().working : T().yes;
  }
  async function confirmExit(){
    if(busy) return;
    setBusy(true); showErr('');
    const p = getParticipant();
    const pid = sessionPid() || (p && p.participantID) || '';
    if(/^FET-\d{8}-[A-Z0-9]{4}$/.test(pid)){
      let r = null;
      try{ r = await apiPost({ form:'WITHDRAW', participantID:pid, deviceId:getDeviceId() }); }catch(e){ r = null; }
      if(!r || !r.ok){
        setBusy(false);
        showErr(r && r.status === 'submitted' ? T().late : T().fail);
        return;                              // nothing is cleared in the browser unless the sheet was cleared
      }
    }
    fetClearLocal();
    try{ sessionStorage.setItem('fet_left', lang); }catch(e){}
    location.href = 'index.html';
  }
  return {
    // Show the button (call once the page knows its language)
    mount(l){ if(l) lang = l; addCss(); build(); paint(); btn.hidden = false; },
    setLang(l){ lang = l; if(btn) paint(); },
    hide(){ if(btn){ busy = false; ov.classList.remove('open'); btn.hidden = true; } },
    // On the home page: one-time notice after someone left the study
    showLeftNotice(){
      let l = null;
      try{ l = sessionStorage.getItem('fet_left'); sessionStorage.removeItem('fet_left'); }catch(e){}
      if(!l) return;
      addCss();
      const n = document.createElement('div');
      n.className = 'fet-left'; n.id = 'fetLeftNotice'; n.setAttribute('role', 'status');
      n.setAttribute('dir', (l === 'fa' || l === 'ar') ? 'rtl' : 'ltr');
      n.textContent = (FET_EXIT_T[l] || FET_EXIT_T.en).done;
      n.addEventListener('click', ()=> n.remove());
      document.body.appendChild(n);
      setTimeout(()=>{ if(n.parentNode) n.remove(); }, 12000);
    }
  };
})();
