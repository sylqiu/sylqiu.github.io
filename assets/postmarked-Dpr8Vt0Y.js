import Y from"./the-letters-niNfUeCa.js";import U from"./the-registry-BV4leouq.js";const u=[{title:"The First Route",objective:"Deliver both letters once, on time.",focus:"BASELINE · a plain delivery with no extras.",situation:"Two letters, two offices, one calm morning. Nothing goes wrong.",stake:"Someone is waiting. A late letter breaks the promise.",call:"Press Run and watch the route. Dots are offices; dashed lines are days.",trap:"Nothing is retried here, so the clock is the only pressure.",lesson:"A promise is a deadline, not a hope.",tutorial:!0,terms:["route","deadline"],scene:"letters",campaign:{title:"Calm morning",scenario:0,morning:0,situations:1,people:2,ruleGroups:[],initialRules:{numbering:"serial",receipts:"none",retry:"never",ledger:"off"},pass:"promise"}},{title:"Signed for the Record",objective:"Deliver both letters and bring both signed slips home.",focus:"NEW · Receipts — a signed slip proves the letter arrived. It costs 0.4 coins per letter.",situation:"The same two letters, but now you must prove each one arrived.",stake:"Without proof, a customer can ask for a resend — and you pay for it twice.",call:"Choose no receipt or a signature, then run.",trap:"A letter can arrive and still be unprovable. “Sent” is not “delivered”.",lesson:"If you cannot prove delivery, you may have to deliver again.",terms:["receipt","proof"],scene:"letters",campaign:{title:"Calm morning · proof",scenario:0,morning:0,situations:1,people:2,ruleGroups:["receipts"],initialRules:{numbering:"serial",receipts:"none",retry:"never",ledger:"off"},pass:"proof"}},{title:"One Copy Only",objective:"Use the ledger to deliver each letter once, even after a resend.",focus:"NEW · The ledger — the receiving office’s list of letter numbers. It lets a repeat be dropped.",situation:"Alice’s letter to Bob is late, so the office sends it again. The first bag may still arrive.",stake:"Two copies means Alice acts twice — pays twice, signs twice.",call:"Turn the ledger on or off, run, and count the copies.",trap:"Without the list, the second copy looks like a brand-new letter.",lesson:"A resend is safe only if the receiver can spot the same letter twice.",terms:["ledger","duplicate"],scene:"letters",campaign:{title:"Late bag · resend",scenario:1,morning:0,situations:1,people:2,ruleGroups:["ledger"],initialRules:{numbering:"serial",receipts:"none",retry:"quick",ledger:"off"},pass:"promise"}},{title:"The Stale Page",objective:"Stop a stale deed write from disappearing without a trace.",focus:"NEW · Conflict policy — when two clerks write at once, this decides what happens to the losing write.",situation:"One deed, three offices. Two clerks write it at the same moment; one page is out of date.",stake:"A write that vanishes can sell a house that still belongs to someone else.",call:"Two clerks wrote the same deed. Choose what happens to the losing write: Silent, Notify, or Clerk.",trap:"Silent means the loser disappears and nobody is told.",lesson:"Letting the last write win is a choice — usually the costly one.",terms:["stale read","conflict"],scene:"registry",campaign:{records:["deed"],worlds:[0],controls:["conflict"],initialPolicies:{deed:{quorum:2,conflict:"silent"}},goal:{kind:"no-silent",record:"deed"}}},{title:"Majority Rules",objective:"Keep the deed accepted while Kyoto's road is cut.",focus:"NEW · Quorum — how many offices must agree before a write counts.",situation:"The road to Kyoto is cut. The deed must still be accepted.",stake:"If too many offices must agree, honest customers are turned away.",call:"Set how many offices must agree. One is fast; three is safe but refuses during a cut.",trap:"Most offices agreeing is not the same as the office being available.",lesson:"Safety and availability trade off. Pick what you can afford.",terms:["quorum","turned away"],scene:"registry",campaign:{records:["deed"],worlds:[3],controls:["quorum"],initialPolicies:{deed:{quorum:2,conflict:"notify"}},goal:{kind:"no-refused"}}},{title:"The Split Road",objective:"Keep parcel and deed damage at 13.0 or less through two cuts.",focus:"NEW · Damage is a budget — lost letters, turned-away customers, and slow days all add to one bill.",situation:"Parcel and deed share the roads, and the same damage bill.",stake:"Fixing one record’s policy can quietly hurt the other.",call:"Set both policies and keep total damage at 13.0 or less.",trap:"Tuning each record alone and ignoring the total.",lesson:"Availability is a budget, not a per-record setting.",terms:["availability","policy"],scene:"registry",campaign:{records:["parcel","deed"],worlds:[2,4],controls:["quorum","conflict"],initialPolicies:{parcel:{quorum:2,conflict:"notify"},deed:{quorum:2,conflict:"notify"}},goal:{kind:"damage",max:13}}},{title:"The Damage Bill",objective:"Bring the whole office under 70.0 damage.",focus:"NEW · The bill is global — three records share one office’s reputation.",situation:"Three records, ten scenarios, one bill.",stake:"Lost letters, turned-away customers, and slow days all land on the same bill.",call:"Set all three policies and bring the office under 70.0.",trap:"A local fix can just move the damage to another record.",lesson:"When records share a system, the repair has to be shared too.",terms:["damage","stakes"],scene:"registry",campaign:{records:["signup","parcel","deed"],worlds:[0,1,2,3,4,5,6,7,8,9],controls:["quorum","conflict"],goal:{kind:"damage",max:70}}},{title:"Repair the Sack",objective:"Resend the lost sack and deliver every letter once.",focus:"NEW · Retry — resend a lost sack without creating a second letter.",situation:"A sack is lost on the road. The customer still expects one letter.",stake:"No resend leaves the letter lost; a blind resend delivers it twice.",call:"Choose how the office retries, then run the route.",trap:"A fixed retry is a guess: too early or too late, you pay.",lesson:"A timeout is a guess; the ledger is what makes a retry safe.",terms:["retry","timeout"],scene:"letters",campaign:{title:"Lost sack",scenario:1,morning:7,situations:1,ruleGroups:["retry"],initialRules:{numbering:"serial",receipts:"none",retry:"never",ledger:"on"},pass:"promise"}},{title:"The Whole Office",objective:"Tune all three records together and keep total damage under 62.0.",focus:"FINAL · One policy book for the whole office.",situation:"Three records, ten scenarios, one shared office bill. Tune each record to its stakes.",stake:"The office’s reputation is the sum of all three records.",call:"Set each record’s policy — signup, parcel, and deed — to finish under 62.0.",trap:"Making one record cheap while the other two pay for it.",lesson:"A good policy is one the whole office can live with.",terms:[],scene:"registry",campaign:{records:["signup","parcel","deed"],worlds:[0,1,2,3,4,5,6,7,8,9],controls:["quorum","conflict"],goal:{kind:"damage",max:62}}}],I="postmarked:campaign:v2",V="postmarked:campaign:v1",R="postmarked:brief:v1",_=`
:host { display: block; }
* { box-sizing: border-box; }
.game {
  --ink:#e6e9ef; --dim:#a0a9b8; --dimmer:#7f8999; --line:#2a303a;
  --gold:#e3b341; --green:#3fb950; --red:#f85149; --paper:#0e1116;
  color:var(--ink); border:1px solid var(--line); border-radius:14px; overflow:hidden;
  background:
    radial-gradient(90% 80% at 10% -10%, rgba(227,179,65,.10), transparent 55%),
    radial-gradient(80% 70% at 110% 0%, rgba(88,166,255,.08), transparent 50%),
    #0e1116;
  font:13.5px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;
}
button { font:inherit; }
button:focus-visible, .briefbtn:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
[hidden] { display:none !important; }
.masthead { display:flex; align-items:center; gap:12px; padding:14px 16px 10px; border-bottom:1px solid var(--line); }
.seal { width:38px; height:38px; border-radius:10px; display:grid; place-items:center; background:linear-gradient(145deg,#f0c75a,#b8871e); color:#191307; font-size:19px; transform:rotate(-4deg); box-shadow:0 6px 18px rgba(227,179,65,.18); animation:stampIn .6s ease-out both; flex:none; }
@keyframes stampIn { from { transform:rotate(-12deg) scale(.7); opacity:0; } to { transform:rotate(-4deg) scale(1); opacity:1; } }
.brand { font-size:18px; font-weight:700; letter-spacing:.14em; }
.tagline { font-size:11px; color:var(--dimmer); letter-spacing:.02em; margin-top:1px; }
.campaign { margin-left:auto; text-align:right; font-size:10px; letter-spacing:.13em; color:var(--dimmer); line-height:1.5; }
.campaign b { display:block; font-size:11px; letter-spacing:.04em; color:var(--gold); font-weight:600; }
.trailwrap { padding:9px 12px 0; border-bottom:1px solid var(--line); background:rgba(15,19,25,.58); }
.trail { display:flex; gap:4px; overflow-x:auto; padding:0 0 9px; scrollbar-width:thin; }
.stop {
  position:relative; flex:1 0 66px; min-width:66px; height:52px; padding:6px 7px;
  text-align:left; color:var(--ink); cursor:pointer; border:1px solid var(--line); border-radius:8px;
  background:linear-gradient(180deg,#151a22,#11151b); transition:border-color .15s, background .15s, transform .15s;
}
.stop:hover { border-color:#4a5362; transform:translateY(-1px); }
.stop:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
.stop .n { display:block; font-size:10px; letter-spacing:.12em; color:var(--dimmer); font-weight:700; }
.stop .t { display:block; margin-top:1px; padding-right:12px; font-size:10.5px; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.stop .state { position:absolute; right:6px; top:5px; font-size:10px; color:var(--dimmer); }
.stop.done { border-color:#2b5d3b; background:linear-gradient(180deg,#12241a,#101a14); }
.stop.done .state { color:var(--green); }
.stop.current { border-color:var(--gold); background:linear-gradient(180deg,#241f11,#17140d); box-shadow:0 0 0 1px rgba(227,179,65,.15) inset; }
.stop.current .n, .stop.current .state { color:var(--gold); }
.stop.locked { opacity:.42; cursor:not-allowed; }
.stop.locked:hover { border-color:var(--line); transform:none; }
.mission { display:flex; align-items:center; gap:16px; padding:10px 14px; border-bottom:1px solid var(--line); background:linear-gradient(180deg,#11161d,#0d1116); }
.mission-main { min-width:0; flex:1; }
.kicker { font-size:10px; letter-spacing:.14em; color:var(--gold); font-weight:600; }
.level-title { font-size:15.5px; font-weight:650; margin-top:1px; outline:none; }
.objective { font-size:12px; color:var(--dim); margin-top:2px; }
.situation { font-size:12px; color:#c5ccd8; margin-top:3px; }
.focus { font-size:11.5px; color:#d8c48a; margin-top:3px; letter-spacing:.01em; }
.stakes { display:grid; grid-template-columns:1fr 1fr; gap:1px; border-bottom:1px solid var(--line); background:var(--line); }
.stake { padding:7px 14px; background:#0f1319; }
.stake span { display:block; font-size:10px; letter-spacing:.13em; color:var(--dimmer); font-weight:700; }
.stake p { margin:2px 0 0; font-size:12px; line-height:1.4; color:var(--dim); }
.stake.call p { color:#dcc98f; }
.trap { display:flex; gap:8px; padding:6px 14px; font-size:11.5px; line-height:1.4; color:#c9a0a0; background:#160f11; border-bottom:1px solid #2a1b1e; }
.trap b { color:#f0a0a0; font-size:10px; letter-spacing:.13em; flex:none; padding-top:2px; }
.intro { margin:9px 12px 0; padding:9px 12px; border:1px solid #3b3320; border-radius:10px; background:linear-gradient(180deg,#1c1810,#12110c); }
.intro-k { font-size:10px; letter-spacing:.15em; color:var(--gold); font-weight:700; }
.intro p { margin:4px 0 0; font-size:12px; color:#c7c0b2; line-height:1.45; }
.intro .chips { display:flex; gap:5px; flex-wrap:wrap; margin-top:6px; }
.intro .chips span { border:1px solid #3a3322; border-radius:99px; padding:2px 7px; font-size:10px; color:#b8a982; }
.intro-actions { display:flex; gap:8px; align-items:center; margin-top:6px; }
.briefbtn { border:1px solid var(--line); border-radius:7px; background:#151a22; color:var(--dim); padding:4px 9px; font-size:11.5px; cursor:pointer; white-space:nowrap; }
.briefbtn:hover { border-color:#4a5362; color:var(--ink); }
.mission-side { display:flex; align-items:center; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
.terms { display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end; }
.terms:empty { display:none; }
.term { border:1px solid var(--line); border-radius:99px; padding:2px 7px; font-size:10px; color:var(--dim); }
.term b { color:var(--ink); font-weight:600; }
.next { border:1px solid #5a4a1c; border-radius:7px; background:#2a2413; color:#f0d78a; padding:5px 10px; font-size:12px; cursor:pointer; white-space:nowrap; }
.next:hover { border-color:var(--gold); }
.next:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
.notice { padding:7px 14px; font-size:12px; color:var(--green); border-bottom:1px solid #21402d; background:#0f1b14; }
.notice.fail { color:#f0a0a0; border-bottom-color:#3a1b1e; background:#1b0f12; }
#stage { padding:12px; }
.scene { border-radius:11px; overflow:hidden; }
.footer { padding:0 14px 11px; font-size:10px; color:var(--dimmer); letter-spacing:.02em; }
@media (max-width:760px) {
  .masthead { padding:12px; }
  .brand { font-size:15px; }
  .tagline { font-size:10px; }
  .campaign { display:none; }
  .trailwrap { padding:8px 8px 0; }
  .stop { flex-basis:76px; }
  .mission { align-items:flex-start; flex-direction:column; gap:7px; padding:9px 10px; }
  .stakes { grid-template-columns:1fr; }
  .intro { margin:8px 8px 0; }
  .mission-side { justify-content:flex-start; width:100%; }
  .terms { justify-content:flex-start; }
  #stage { padding:8px; }
}
@media (prefers-reduced-motion: reduce) {
  .seal { animation:none; }
  .stop { transition:none; }
  .stop:hover { transform:none; }
}
`,J=`
<div class="game">
  <div class="masthead">
    <div class="seal">✉</div>
    <div>
      <div class="brand">POSTMARKED</div>
      <div class="tagline">A postal game of delivery, proof, and shared state</div>
    </div>
    <div class="campaign">CAMPAIGN<b>9 STOPS · ONE TRAIL</b></div>
  </div>
  <div class="intro" id="intro" hidden>
    <div class="intro-k">HOW THIS WORKS</div>
    <p>Think of the post office as several offices that must agree. A letter is a message. A signed slip proves it arrived. A ledger is the receiver’s list of letters it has already seen. The registry is the one shared record.</p>
    <p>Nine short stops. Each adds one tool for a different failure: lost letters, duplicates, out-of-date records, turned-away customers, and slow days. Keep the promise.</p>
    <div class="chips"><span>letter = message</span><span>signed slip = proof</span><span>ledger = seen letters</span><span>registry = shared record</span><span>damage = the bill</span></div>
    <div class="intro-actions"><button class="next" id="briefClose" type="button">Got it — start the route</button></div>
  </div>
  <div class="trailwrap">
    <nav class="trail" id="trail" aria-label="Postmarked campaign trail"></nav>
  </div>
  <section class="mission" aria-labelledby="levelTitle">
    <div class="mission-main">
      <div class="kicker" id="levelNo"></div>
      <div class="level-title" id="levelTitle" tabindex="-1"></div>
      <div class="objective" id="objective"></div>
      <div class="situation" id="situation"></div>
      <div class="focus" id="focus"></div>
    </div>
    <div class="mission-side">
      <div class="terms" id="terms"></div>
      <button class="briefbtn" id="briefBtn" type="button" aria-controls="intro" aria-expanded="false">Intro</button>
      <button class="next" id="nextLevel" type="button" hidden>Next level →</button>
    </div>
  </section>
  <div class="stakes">
    <div class="stake"><span>WHAT YOU LOSE</span><p id="stake"></p></div>
    <div class="stake call"><span>WHAT TO DO</span><p id="call"></p></div>
  </div>
  <div class="trap"><b>WHAT GOES WRONG</b><span id="trapText"></span></div>
  <div class="notice" id="notice" role="status" aria-live="polite" hidden></div>
  <div id="stage"></div>
  <div class="footer">A bad day at the post office is a distributed systems lesson.</div>
</div>
`,X=A=>{const i=A.shadowRoot??A.attachShadow({mode:"open"});i.innerHTML="<style>"+_+"</style>"+J;const v=i.querySelector("#trail"),N=i.querySelector("#stage"),L=i.querySelector("#levelNo"),z=i.querySelector("#levelTitle"),W=i.querySelector("#objective"),P=i.querySelector("#situation"),M=i.querySelector("#focus"),B=i.querySelector("#stake"),G=i.querySelector("#call"),K=i.querySelector("#trapText"),H=i.querySelector("#terms"),y=i.querySelector("#nextLevel"),p=i.querySelector("#notice"),f=i.querySelector("#intro"),E=i.querySelector("#briefBtn"),D=i.querySelector("#briefClose"),w=()=>{E.setAttribute("aria-expanded",String(!f.hidden))};try{f.hidden=localStorage.getItem(R)==="seen"}catch{f.hidden=!0}w(),D.addEventListener("click",()=>{f.hidden=!0,w();try{localStorage.setItem(R,"seen")}catch{}}),E.addEventListener("click",()=>{f.hidden=!f.hidden,w()});let b=null,c=new Set,h={},r=0,k=null;function F(){try{const e=localStorage.getItem(I),a=!e,o=e??localStorage.getItem(V);if(!o)return;const t=JSON.parse(o),s=d=>a?d<3?d:d-1:d,n=new Set;if(Array.isArray(t.completed))for(const d of t.completed){if(a&&d===3)continue;const g=s(d);g>=0&&g<u.length&&n.add(g)}if(c=n,t.details&&typeof t.details=="object")for(const[d,g]of Object.entries(t.details)){if(typeof g!="string")continue;const m=Number(d);if(a&&m===3)continue;const C=s(m);C>=0&&C<u.length&&(h[String(C)]=g)}const l=typeof t.current=="number"?a?t.current<3?t.current:t.current===3?3:t.current-1:t.current:c.size;r=Math.max(0,Math.min(c.size,u.length-1,l)),a&&x()}catch{c=new Set,h={},r=0}}function x(){try{localStorage.setItem(I,JSON.stringify({completed:[...c],current:r,details:h}))}catch{}}function q(e){return e<=c.size}function S(e=!1){v.replaceChildren(),u.forEach((a,o)=>{const t=c.has(o),s=o===r,n=q(o),l=document.createElement("button");l.type="button",l.className="stop"+(t?" done":"")+(s?" current":"")+(n?"":" locked"),l.setAttribute("aria-label","Stop "+(o+1)+": "+a.title+" — "+(t?"completed":n?s?"current":"available":"locked")),s&&l.setAttribute("aria-current","step"),n||l.setAttribute("aria-disabled","true");const d=document.createElement("span");d.className="n",d.textContent=String(o+1).padStart(2,"0");const g=document.createElement("span");g.className="t",g.textContent=a.title;const m=document.createElement("span");m.className="state",m.textContent=t?"✓":n?s?"●":"·":"◇",l.append(d,m,g),l.addEventListener("click",()=>{n&&o!==r&&j(o)}),v.append(l)}),e&&v.querySelector(".stop.current")?.scrollIntoView({inline:"nearest",block:"nearest"})}function T(){const e=u[r];L.textContent="STOP "+String(r+1).padStart(2,"0")+" OF "+String(u.length).padStart(2,"0")+(e.tutorial?" · TUTORIAL":""),z.textContent=e.title,W.textContent=e.objective,P.textContent=e.situation,M.textContent=e.focus,B.textContent=e.stake,G.textContent=e.call,K.textContent=e.trap,H.replaceChildren();const a=c.has(r),o=r<u.length-1,t=k,s=t?t.passed:a;if(y.hidden=!s||!o,y.textContent=o?"Next level →":"Trail complete",t)if(p.hidden=!1,p.className="notice "+(t.passed?"ok":"fail"),t.passed){const n=" · Remember: "+e.lesson;p.textContent=(o?"✓ Stop complete · ":"✓ Campaign complete · ")+t.detail+n}else p.textContent="✗ Not met · "+t.detail;else if(a){const n=h[String(r)]??"Objective met.",l=" · Remember: "+e.lesson;p.hidden=!1,p.className="notice ok",p.textContent=o?"✓ Stop complete · "+n+l:"✓ Campaign complete · "+n+l}else p.hidden=!0,p.className="notice",p.textContent=""}function O(e){b?.destroy(),N.replaceChildren();const a=u[e],o=document.createElement("div");o.className="scene",N.appendChild(o);const t=s=>{k=s,s.passed&&(e===c.size&&c.add(e),h[String(e)]=s.detail,x()),S(),T()};a.scene==="letters"?b=Y(o,{campaign:{...a.campaign,onComplete:t}}):b=U(o,{campaign:{...a.campaign,onComplete:t}})}function j(e){q(e)&&(r=e,k=null,x(),S(!0),T(),O(e),z.focus({preventScroll:!0}))}return y.addEventListener("click",()=>{c.has(r)&&r<u.length-1&&j(r+1)}),F(),S(),T(),O(r),x(),{destroy(){b?.destroy(),i.innerHTML=""}}};export{X as default};
