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
