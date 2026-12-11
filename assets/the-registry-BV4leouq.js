const O=[{id:"signup",label:"Signup list",stakes:.5,refundable:!0},{id:"parcel",label:"Parcel order",stakes:3,refundable:!0},{id:"deed",label:"Land deed",stakes:5,refundable:!1}],E=[{id:0,cut:"none",two:!0,origin:null,seed:1},{id:1,cut:"none",two:!1,origin:"A",seed:2},{id:2,cut:"A",two:!0,origin:null,seed:3},{id:3,cut:"B",two:!1,origin:"B",seed:4},{id:4,cut:"C",two:!0,origin:null,seed:5},{id:5,cut:"all",two:!0,origin:null,seed:6},{id:6,cut:"B",two:!1,origin:"A",seed:7},{id:7,cut:"none",two:!0,origin:null,seed:8},{id:8,cut:"A",two:!1,origin:"C",seed:9},{id:9,cut:"C",two:!0,origin:null,seed:10}],D={A:0,B:6,C:2},I=["A","B","C"],P=1.8,re=6.4,H=.3;function se(s,i){return i==="all"||i===s?[s]:i==="none"?[...I]:I.filter(n=>n!==i)}function ae(s,i,n){const o=se(s,n);if(o.length<i)return null;const d=o.filter(m=>m!==s).sort((m,u)=>D[m]-D[u]).slice(0,i-1);return Math.max(...[s,...d].map(m=>D[m]))}function ne(s,i){switch(s){case"ok":return 0;case"refused":return P;case"lostSilent":return i.stakes*2;case"lostNotified":return i.refundable?1.5+.2*i.stakes:.8*i.stakes;case"clerk":return re;default:throw new Error(s)}}function q(s,i,n,o){if(i==="refused"){s.refused+=P;return}if(i==="ok"){s.slow+=H*o;return}s.lost+=ne(i,n),s.slow+=H*o}function K(s,i,n){const o={lost:0,refused:0,slow:0},m=(n.two?["A","C"]:[n.origin??"A"]).map(a=>ae(a,i.quorum,n.cut));let u="ok";if(!n.two)m[0]===null?(q(o,"refused",s,0),u="refused"):(q(o,"ok",s,m[0]),u="ok");else{const[a,p]=m;if(a===null&&p===null)q(o,"refused",s,0),q(o,"refused",s,0),u="both refused";else if(a!==null&&p!==null){const x=Math.max(a,p),v=i.conflict==="silent"?"lostSilent":i.conflict==="notify"?"lostNotified":"clerk";q(o,v,s,x),u=v}else{const x=a??p;q(o,"refused",s,0),q(o,"ok",s,x),u="one refused"}}return{outcome:u,damage:Math.round((o.lost+o.refused+o.slow)*10)/10,lost:Math.round(o.lost*10)/10,refused:Math.round(o.refused*10)/10,slow:Math.round(o.slow*10)/10,days:Math.max(...m.filter(a=>a!==null),0)}}function W(s){const i={signup:0,parcel:0,deed:0},n=E.map(a=>{const p={};let x=0,v=0,z=0,L=0;for(const f of O){const k=K(f,s[f.id],a);p[f.id]=k,x+=k.damage,v+=k.lost,z+=k.refused,L+=k.slow,i[f.id]+=k.damage}return{world:a,cells:p,total:Math.round(x*10)/10,lost:v,refused:z,slow:L}}),o=Math.round(n.reduce((a,p)=>a+p.total,0)*10)/10,d=Math.round(n.reduce((a,p)=>a+p.lost,0)*10)/10,m=Math.round(n.reduce((a,p)=>a+p.refused,0)*10)/10,u=Math.round(n.reduce((a,p)=>a+p.slow,0)*10)/10;for(const a of Object.keys(i))i[a]=Math.round(i[a]*10)/10;return{worlds:n,total:o,lost:d,refused:m,slow:u,perRecord:i}}const Y=[];for(const s of[1,2,3])for(const i of["silent","notify","clerk"])Y.push({quorum:s,conflict:i});let R=null;function G(){if(R!==null)return R;let s=0;for(const i of O){let n=1/0;for(const o of Y){const m=W({signup:o,parcel:o,deed:o}).perRecord[i.id];m<n&&(n=m)}s+=n}return R=Math.round(s*10)/10,R}function le(s){const i=G(),n=i>0?(s-i)/i:0;return n<=.1?"S":n<=.3?"A":n<=.5?"B":"C"}function de(){return{signup:{quorum:2,conflict:"notify"},parcel:{quorum:2,conflict:"notify"},deed:{quorum:2,conflict:"notify"}}}const ce=`
:host { display: block; }
* { box-sizing: border-box; }
.wrap { --line:#242a34; --panel:#12151b; --panel2:#171b22; --text:#e6e9ef; --dim:#a0a9b8; --dimmer:#7f8999; --blue:#58a6ff; --green:#3fb950; --red:#f85149; --amber:#d29922; --violet:#a371f7; --gold:#e3b341; color:var(--text); font:13.5px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif; border:1px solid var(--line); border-radius:12px; overflow:hidden; background:#0e1116; }
.mono { font-family:"SF Mono",ui-monospace,Menlo,monospace; font-variant-numeric:tabular-nums; }
button { font:inherit; color:var(--text); background:var(--panel2); border:1px solid var(--line); border-radius:6px; padding:4px 7px; cursor:pointer; font-size:11.5px; }
button:hover { border-color:#3a4350; }
button:focus-visible, .tile:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
button.on { border-color:var(--gold); background:#211d12; color:var(--gold); }
.bar { display:flex; align-items:center; gap:8px; padding:9px 12px; border-bottom:1px solid var(--line); background:#0f1319; flex-wrap:wrap; }
.bar .title { font-size:13px; font-weight:560; }
.bar .title span { color:var(--dimmer); font-weight:400; }
.bar .spacer { flex:1; }
.clock { font-size:11.5px; color:var(--dim); }
.brief { padding:10px 14px 9px; border-bottom:1px solid var(--line); background:linear-gradient(180deg,#11161d,#0d1116); }
.brief-title { font-size:12.5px; font-weight:600; }
.brief-copy { font-size:11.5px; color:var(--dim); line-height:1.5; margin-top:3px; max-width:800px; }
.brief-goal { font-size:11px; color:var(--dimmer); margin-top:5px; }
.brief-goal b { color:var(--gold); font-weight:600; letter-spacing:.04em; }
.guide { display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-top:8px; }
.gstep { border:1px solid var(--line); border-radius:7px; background:#10151d; padding:6px 8px; }
.gstep b { display:block; font-size:11px; color:var(--gold); font-weight:600; }
.gstep span { display:block; font-size:11px; color:var(--dim); line-height:1.4; margin-top:2px; }
.terms { display:flex; gap:6px; flex-wrap:wrap; margin-top:7px; }
.term { font-size:10.5px; color:var(--dim); border:1px solid var(--line); border-radius:99px; padding:2px 7px; }
.term b { color:var(--text); font-weight:600; }
.hintline { font-size:11px; color:var(--dimmer); line-height:1.4; margin-top:6px; }
.policy-line { font-size:11px; color:var(--dim); line-height:1.4; margin-top:6px; min-height:28px; }
.legend { font-size:10.5px; color:var(--dimmer); flex-basis:100%; margin-top:1px; }
@media (max-width:800px) { .guide { grid-template-columns:1fr; } }
.body { display:grid; grid-template-columns:1fr 250px; }
.main { min-width:0; border-right:1px solid var(--line); }
.side { min-width:0; }
.records { display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; padding:12px 12px 8px; }
.rec { border:1px solid var(--line); border-radius:9px; background:var(--panel); padding:9px 9px 7px; min-width:0; }
.rec-head { display:flex; justify-content:space-between; gap:6px; align-items:baseline; }
.rec-head b { font-size:12.5px; font-weight:560; }
.rec-head span { font-size:10.5px; color:var(--dimmer); text-align:right; }
.grp { font-size:10.5px; letter-spacing:.1em; text-transform:uppercase; color:var(--dimmer); margin:7px 0 4px; font-weight:600; }
.seg, .opts { display:flex; gap:3px; flex-wrap:wrap; }
.chip { flex:1; min-width:0; text-align:center; font-size:11.5px; padding:4px 5px; }
.rec-dmg { display:flex; justify-content:space-between; margin-top:7px; border-top:1px solid #171d26; padding-top:5px; font-size:11px; color:var(--dim); }
.rec-dmg b { color:var(--text); font-weight:500; }
.rail { display:flex; align-items:center; gap:8px; padding:8px 12px; border-top:1px solid var(--line); border-bottom:1px solid var(--line); background:#0f1319; flex-wrap:wrap; }
.rail-label { font-size:10.5px; letter-spacing:.12em; text-transform:uppercase; color:var(--dimmer); }
.hint { font-size:11px; color:var(--dimmer); }
.tiles { display:flex; gap:4px; flex-wrap:wrap; }
.tile { width:42px; height:30px; padding:0; border-radius:6px; background:#1a2029; border:1px solid #333d4b; color:var(--dim); font-size:11px; font-weight:600; display:grid; place-items:center; }
.tile:hover { filter:brightness(1.15); border-color:var(--text); }
.tile.ok { background:#102219; border-color:#2b5d3b; color:#7ee2a8; }
.tile.warn { background:#221d10; border-color:#5a4a1c; color:#e3c37a; }
.tile.bad { background:#2a1316; border-color:#6e2b31; color:#ff9b9b; }
.tile.sel { box-shadow:0 0 0 1px var(--gold); }
.detail { margin:0 12px 12px; border:1px solid var(--line); border-radius:9px; background:#10151d; padding:9px 11px; font-size:11.5px; color:var(--dim); line-height:1.45; }
.detail b { color:var(--text); font-weight:560; }
.drow { display:grid; grid-template-columns:82px 1fr 58px; gap:7px; padding:3px 0; border-top:1px solid #171d26; }
.drow .x { color:var(--text); }
.drow .d { text-align:right; color:var(--text); }
.score { padding:12px; }
.score-rank { display:flex; align-items:center; gap:9px; margin-bottom:6px; }
.rank { width:34px; height:34px; border-radius:9px; display:grid; place-items:center; font-size:17px; font-weight:650; border:1px solid var(--line); background:#141922; color:var(--dim); flex:none; }
.rank.s { background:var(--gold); border-color:var(--gold); color:#0d1117; }
.rank.a { background:#102219; border-color:#2b5d3b; color:#7ee2a8; }
.rank.b { background:#221d10; border-color:#5a4a1c; color:var(--amber); }
.rank.c { background:#2a1316; border-color:#6e2b31; color:#ff9b9b; }
.kicker { font-size:10.5px; letter-spacing:.12em; text-transform:uppercase; color:var(--dimmer); }
.big { font-size:20px; font-weight:600; }
.best { margin-left:auto; text-align:right; font-size:10.5px; letter-spacing:.1em; text-transform:uppercase; color:var(--dimmer); line-height:1.45; flex:none; }
.best b { display:block; font-size:11px; font-weight:500; letter-spacing:0; text-transform:none; color:var(--text); }
.stat { display:flex; justify-content:space-between; gap:8px; font-size:11px; color:var(--dim); padding:2px 0; border-bottom:1px solid #171d26; }
.stat b { color:var(--text); font-weight:500; }
.target { font-size:11px; color:var(--dimmer); margin:6px 0 2px; line-height:1.35; }
.bars { margin-top:8px; }
.brow { display:grid; grid-template-columns:78px 1fr 42px; gap:6px; align-items:center; font-size:11px; color:var(--dim); margin:4px 0; }
.track { height:5px; border-radius:999px; background:#1b222c; overflow:hidden; }
.track i { display:block; height:100%; width:0; }
.track i.lost { background:var(--red); }
.track i.refused { background:var(--amber); }
.track i.slow { background:var(--blue); }
.per { margin-top:8px; border-top:1px solid var(--line); padding-top:5px; }
.per .row { display:flex; justify-content:space-between; font-size:11px; color:var(--dim); padding:2px 0; }
.per .row b { color:var(--text); font-weight:500; }
@media (max-width:800px) { .body { grid-template-columns:1fr; } .main { border-right:none; border-bottom:1px solid var(--line); } .records { grid-template-columns:1fr; } }
.wrap.campaign .brief { display:none; }
.wrap.campaign .records { grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); }
.wrap.campaign .best { display:none; }
.wrap.campaign .stat, .wrap.campaign .rank { display:none; }
.wrap.focus .detail { display:none; }
.wrap.inspect .body { grid-template-columns:1fr; }
.wrap.inspect .main { border-right:none; }
.wrap.inspect .side, .wrap.inspect .rec-dmg, .wrap.inspect .legend { display:none; }
.conflict-strip { display:none; margin:12px 12px 0; border:1px solid var(--line); border-radius:8px; background:#10151c; padding:8px 10px; }
.wrap.focus .conflict-strip { display:block; }
.wrap.focus .body { grid-template-columns:1fr; }
.wrap.focus .main { border-right:none; }
.wrap.focus .side { display:none; }
.wrap.focus .rail { display:none; }
.wrap.focus .legend { display:none; }
.write { display:flex; gap:8px; align-items:baseline; padding:3px 0; font-size:11.5px; color:var(--dim); }
.write .who { color:var(--text); font-weight:600; min-width:94px; }
.write .what { flex:1; }
.write .tag { font-size:10px; letter-spacing:.08em; text-transform:uppercase; }
.write .tag.ok { color:var(--green); }
.write .tag.bad { color:var(--red); }
.conflict-q { margin-top:6px; padding-top:6px; border-top:1px solid #1b2230; font-size:11px; color:var(--dimmer); }
`,pe=`
<div class="wrap">
  <div class="bar"><span class="title">The Registry <span>· three records, one damage bill</span></span><span class="spacer"></span><span class="clock mono">10 worlds</span></div>
  <div class="brief">
    <div class="brief-title">Your job: run Porto's record office. Lower the damage bill.</div>
    <div class="brief-copy">Every world tries a write for all three records. Three decisions explain the whole game:</div>
    <div class="guide">
      <div class="gstep"><b>1 · Quorum</b><span>How many offices must confirm before a write counts. 1 is fast and brittle; 3 is safe but slow and often unavailable.</span></div>
      <div class="gstep"><b>2 · Conflict</b><span>What happens when two writes collide: silent last-writer-wins, refund the loser, or send both to a human clerk.</span></div>
      <div class="gstep"><b>3 · Damage</b><span>Lost + turned away + slow. Lower is better. S is within 10% of the best possible policy set.</span></div>
    </div>
    <div class="terms"><span class="term"><b>Silent</b> cheapest; a lost write is invisible.</span><span class="term"><b>Notify</b> refund the losing buyer; safe, costs more.</span><span class="term"><b>Clerk</b> keep both; a human resolves; fee + delay.</span></div>
    <div class="hintline">The signup list can tolerate a silent loss. The land deed cannot. That is why one policy does not fit all three records.</div>
  </div>
  <div class="body">
    <div class="main">
      <div class="conflict-strip" id="conflictStrip" hidden></div>
      <div class="records" id="records"></div>
      <div class="rail"><span class="rail-label">Worlds</span><div class="tiles" id="tiles"></div><span class="hint">click a world to inspect</span><span class="legend">tile = total damage · green clean · amber turned away · red lost</span></div>
      <div class="detail" id="detail"></div>
    </div>
    <div class="side">
      <div class="score">
        <div class="score-rank"><span class="rank" id="rank">—</span><div><div class="kicker">Damage</div><div class="big" id="total">—</div></div><div class="best"><span>BEST</span><b id="best">—</b></div></div>
        <div class="stat"><span>Best possible</span><b id="optimum">—</b></div>
        <div class="stat"><span>S target</span><b id="target">—</b></div>
        <div class="target" id="note"></div>
        <div class="bars">
          <div class="brow"><span>Lost</span><div class="track"><i class="lost" id="barLost"></i></div><span class="mono" id="lost">0</span></div>
          <div class="brow"><span>Turned away</span><div class="track"><i class="refused" id="barRefused"></i></div><span class="mono" id="refused">0</span></div>
          <div class="brow"><span>Slow</span><div class="track"><i class="slow" id="barSlow"></i></div><span class="mono" id="slow">0</span></div>
        </div>
        <div class="per" id="perRecord"></div>
      </div>
    </div>
  </div>
</div>
`,ue=(s,i)=>{const n=s.shadowRoot??s.attachShadow({mode:"open"});n.innerHTML="<style>"+ce+"</style>"+pe;const o=e=>n.querySelector("#"+e),d=i.campaign,m=d?.records?.length?d.records:O.map(e=>e.id),u=O.filter(e=>m.includes(e.id)),a=(d?.worlds?.length?d.worlds:E.map(e=>e.id)).map(e=>E[e]).filter(e=>!!e),p=new Set(d?.controls??["quorum","conflict"]),x=d?.goal?.kind==="audit",v=!!d&&!x&&u.length===1&&a.length===1&&p.size===1&&p.has("conflict"),z=n.querySelector(".wrap");if(d&&z.classList.add("campaign"),x&&z.classList.add("inspect"),v&&z.classList.add("focus"),d){const e=n.querySelector(".bar .title");e&&(e.innerHTML="The Registry <span>· "+u.length+(u.length===1?" record":" records")+" · "+a.length+(a.length===1?" write":" writes")+"</span>");const t=n.querySelector(".clock");t&&(t.textContent=a.length+(a.length===1?" scenario":" scenarios"));const r=n.querySelector(".rail-label");r&&(r.textContent=x||v?"The write":"Scenarios");const c=n.querySelector(".hint");c&&(c.textContent=x?"Click the deed write below to open the record.":v?"Click the write to see both versions.":"click a scenario to inspect")}const L=de();if(d?.initialPolicies)for(const e of u)L[e.id]={...L[e.id],...d.initialPolicies[e.id]??{}};const f={policies:L,selected:a[0]?.id??0,best:null},k="registry:v2:best";function Q(){if(d)return null;try{const e=localStorage.getItem(k);if(e===null)return null;const t=Number(e);return Number.isFinite(t)&&t>=0?t:null}catch{return null}}function U(e){if(!d&&!(f.best!==null&&e>=f.best)){f.best=e;try{localStorage.setItem(k,String(e))}catch{}}}const V=e=>e==="none"?"no roads cut":e==="A"?"Porto isolated":e==="B"?"Kyoto isolated":e==="C"?"Denver isolated":"all roads cut",_=(e,t)=>e==="lostSilent"?"both accepted; one lost silently":e==="lostNotified"?t==="deed"?"both accepted; loser notified":"both accepted; loser refunded":e==="clerk"?"both accepted; sent to a clerk":e==="one refused"?"one accepted; one turned away":e==="both refused"?"no quorum; both turned away":e==="refused"?"no quorum; turned away":"committed";function $(e,t){const r=[];return p.has("quorum")&&r.push(e.quorum===1?"One office can accept alone.":e.quorum===2?"Two offices must agree.":"All three offices must agree."),p.has("conflict")&&r.push(e.conflict==="silent"?"A collision can vanish without telling the buyer.":e.conflict==="notify"?t==="deed"?"The losing write is refused and the buyer is notified.":"A collision is refused and the buyer is refunded.":"A collision goes to a human clerk (slow, fee)."),r.join(" ")}function J(e){o("records").innerHTML=u.map(t=>{const r=f.policies[t.id],c={1:"Fast; one office can accept alone.",2:"Majority; may refuse during a cut.",3:"All three; slow and often refuses."},w={silent:"Cheapest; a lost write is silent.",notify:t.id==="deed"?"Refuse and notify the losing buyer.":"Refund the losing buyer (cheaper).",clerk:"Keep both; a human resolves (higher fee)."},h=[1,2,3].map(g=>'<button class="chip'+(r.quorum===g?" on":"")+'" title="'+c[g]+'" data-q="'+g+'" data-rec="'+t.id+'" aria-pressed="'+(r.quorum===g?"true":"false")+'">'+g+"</button>").join(""),y=["silent","notify","clerk"].map(g=>'<button class="chip'+(r.conflict===g?" on":"")+'" title="'+w[g]+'" data-c="'+g+'" data-rec="'+t.id+'" aria-pressed="'+(r.conflict===g?"true":"false")+'">'+(g==="silent"?"Silent":g==="notify"?"Notify":"Clerk")+"</button>").join(""),l=p.has("quorum")?'<div class="grp">Quorum · offices that must agree</div><div class="seg">'+h+"</div>":"",b=p.has("conflict")?'<div class="grp">Conflict · what happens to the loser</div><div class="opts">'+y+"</div>":"",S=p.size?$(r,t.id):"One record, one owner. This stop only inspects the write.";return'<div class="rec"><div class="rec-head"><b>'+t.label+"</b><span>stakes "+t.stakes+(t.refundable?" · refundable":" · no refund")+"</span></div>"+l+b+'<div class="policy-line">'+S+'</div><div class="rec-dmg"><span>damage</span><b class="mono">'+e[t.id].toFixed(1)+"</b></div></div>"}).join(""),o("records").querySelectorAll("[data-q]").forEach(t=>t.addEventListener("click",()=>{const r=t.dataset.rec,c=t.dataset.q;A=!0,f.policies[r].quorum=Number(c),B(),o("records").querySelector('[data-rec="'+r+'"][data-q="'+c+'"]')?.focus()})),o("records").querySelectorAll("[data-c]").forEach(t=>t.addEventListener("click",()=>{const r=t.dataset.rec,c=t.dataset.c;A=!0,f.policies[r].conflict=c,B(),o("records").querySelector('[data-rec="'+r+'"][data-c="'+c+'"]')?.focus()}))}function X(e,t){const r=E[t],c=d?a.findIndex(h=>h.id===t)+1:r.id+1,w=u.map(h=>{const y=e[h.id];return'<div class="drow"><span>'+h.label+'</span><span class="x">'+_(y.outcome,h.id)+(y.days?" · "+y.days+"d":"")+"</span>"+(x?"":'<span class="d mono">'+y.damage.toFixed(1)+"</span>")+"</div>"}).join("");o("detail").innerHTML="<b>Scenario "+c+" · "+V(r.cut)+" · "+(r.two?"two writes collide":"one write from "+(r.origin==="A"?"Alice":r.origin==="B"?"Bob":r.origin==="C"?"Carol":"an office"))+".</b>"+w}const N=[];for(const e of[1,2,3])for(const t of["silent","notify","clerk"])N.push({quorum:e,conflict:t});function Z(){const e=W(f.policies),t={signup:0,parcel:0,deed:0};let r=0,c=0,w=0,h=0;const y=a.map(l=>{const b=e.worlds[l.id],S={};let g=0,C=0,M=0,F=0;for(const j of u){const T=b.cells[j.id];S[j.id]=T,g+=T.damage,C+=T.lost,M+=T.refused,F+=T.slow,t[j.id]+=T.damage}return r+=g,c+=C,w+=M,h+=F,{world:l,cells:S,total:Math.round(g*10)/10,lost:C,refused:M,slow:F}});for(const l of Object.keys(t))t[l]=Math.round(t[l]*10)/10;return{worlds:y,total:Math.round(r*10)/10,lost:Math.round(c*10)/10,refused:Math.round(w*10)/10,slow:Math.round(h*10)/10,perRecord:t}}function ee(){let e=0;for(const t of u){let r=1/0;for(const c of N){let w=0;for(const h of a)w+=K(t,c,h).damage;w<r&&(r=w)}e+=r}return Math.round(e*10)/10}const te=ee();function oe(){const e=d?.goal;return e?e.kind==="audit"?"Goal · inspect the write":e.kind==="damage"?"Goal · ≤ "+e.max.toFixed(1)+" damage":e.kind==="no-silent"?"Goal · no silent conflict":"Goal · 0 turned away":"S target"}function ie(e){const t=d?.goal;return!t||t.kind==="audit"?!1:t.kind==="damage"?e.total<=t.max+.05:t.kind==="no-silent"?f.policies[t.record].conflict!=="silent":e.refused<=.05}let A=!1;function B(){const e=Z(),t=d?te:G(),r=t>0?(e.total-t)/t:0,c=ie(e),w=d?d.goal?.kind==="damage"?r<=.1?"S":r<=.3?"A":r<=.5?"B":"C":c?"✓":"—":le(e.total);U(e.total),o("rank").textContent=w,o("rank").className="rank "+(w==="✓"?"s":w.toLowerCase()),o("total").textContent=e.total.toFixed(1),o("optimum").textContent=t.toFixed(1),o("target").textContent=d?oe():"≤ "+(t*1.1).toFixed(1);const h=e.total-t;if(o("note").textContent=d?u.length+(u.length===1?" record":" records")+" · "+a.length+(a.length===1?" scenario":" scenarios")+". Lost hides a vanished write; turned away is an unserved buyer; slow is delay.":"Your bill "+e.total.toFixed(1)+". Best possible "+t.toFixed(1)+". S is ≤ "+(t*1.1).toFixed(1)+". Lost costs the most; turned away is an unserved customer; slow is delay."+(h>.05?" You are "+h.toFixed(1)+" above the optimum.":""),o("lost").textContent=e.lost.toFixed(1),o("refused").textContent=e.refused.toFixed(1),o("slow").textContent=e.slow.toFixed(1),o("barLost").style.width=Math.min(100,e.lost/Math.max(e.total,1)*100)+"%",o("barRefused").style.width=Math.min(100,e.refused/Math.max(e.total,1)*100)+"%",o("barSlow").style.width=Math.min(100,e.slow/Math.max(e.total,1)*100)+"%",o("best").textContent=f.best===null?"—":f.best.toFixed(1),o("perRecord").innerHTML=u.map(l=>'<div class="row"><span>'+l.label+'</span><b class="mono">'+e.perRecord[l.id].toFixed(1)+"</b></div>").join(""),J(e.perRecord),v){const l=o("conflictStrip");l.hidden=!1;const b=f.policies.deed,g=(e.worlds.find(M=>M.world.id===f.selected)??e.worlds[0]).cells.deed.damage.toFixed(1),C=b.conflict==="silent"?"The stale write vanishes. Bob is never told. Damage "+g+".":b.conflict==="notify"?"Bob is notified of the losing write. Damage "+g+".":"Both writes are kept for a clerk; the fee is higher. Damage "+g+".";l.innerHTML='<div class="write"><span class="who">Alice’s office</span><span class="what">writes “owner: Alice” at 12:00</span><span class="tag ok">accepted</span></div><div class="write stale"><span class="who">Bob’s office</span><span class="what">writes “owner: Bob” at 12:01</span><span class="tag bad">stale</span></div><div class="conflict-q">'+C+"</div>"}o("tiles").innerHTML=e.worlds.map((l,b)=>{const S=l.lost>0?"bad":l.refused>0?"warn":"ok",g=x?"Open deed":v?"Inspect":l.total.toFixed(1),C=d?b+1:l.world.id+1,M=x?"Deed write · single owner · click to open":v?"Two conflicting writes · click to inspect":"Scenario "+C+" · damage "+l.total.toFixed(1)+" · click to inspect",F=l.world.id===f.selected;return'<button class="tile '+S+(F?" sel":"")+'" data-i="'+l.world.id+'" aria-pressed="'+(F?"true":"false")+'" title="'+M+'">'+g+"</button>"}).join(""),o("tiles").querySelectorAll("[data-i]").forEach(l=>l.addEventListener("click",()=>{const b=l.dataset.i;A=!0,f.selected=Number(b),x&&d?.onComplete?.({passed:!0,detail:"The deed write is committed once, with one owner recorded."}),B(),o("tiles").querySelector('[data-i="'+b+'"]')?.focus()}));const y=e.worlds.find(l=>l.world.id===f.selected)??e.worlds[0];if(X(y.cells,y.world.id),d&&!x&&A){const l=d.goal;let b;l?.kind==="no-silent"?b=c?"Losing writes are no longer dropped silently ("+(f.policies[l.record].conflict==="notify"?"Notify":"Clerk")+").":"Silent still drops the losing write without a trace.":l?.kind==="no-refused"?b=c?"0.0 turned away — the deed is accepted despite Kyoto’s cut.":e.refused.toFixed(1)+" turned away — lower the quorum so the cut doesn’t block writes.":l?.kind==="damage"?b=c?"Office damage is "+e.total.toFixed(1)+" (goal ≤ "+l.max.toFixed(1)+").":"Office damage is "+e.total.toFixed(1)+" — still above "+l.max.toFixed(1)+".":b=c?"Office damage is "+e.total.toFixed(1)+" with "+e.refused.toFixed(1)+" turned away.":"Office damage is "+e.total.toFixed(1)+" — still above the goal.",d.onComplete?.({passed:c,detail:b})}}return f.best=Q(),B(),{destroy(){n.innerHTML=""}}};export{ue as default};
