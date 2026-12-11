const Se={A:{id:"A",friend:"Alice",city:"Porto",x:175,y:620,color:"#58a6ff"},B:{id:"B",friend:"Bob",city:"Kyoto",x:390,y:300,color:"#3fb950"},C:{id:"C",friend:"Carol",city:"Denver",x:610,y:600,color:"#d2a8ff"}},he={numbering:[{id:"none",label:"No number",cost:0,note:"Cheapest. Nothing can be matched to anything."},{id:"date",label:"Date stamp",cost:.1,note:"One stamp for the whole day — not unique."},{id:"serial",label:"Sender + serial",cost:.3,note:"A-01, A-02… unique per letter."}],receipts:[{id:"none",label:"No receipt",cost:0,note:"The sender never learns what happened."},{id:"sign",label:"Signature back",cost:.4,note:"The receiver signs; the slip returns."}],retry:[{id:"never",label:"Never resend",cost:0,note:"One attempt, whatever happens."},{id:"tuned",label:"Round-trip timeout",cost:.6,note:"Resend once, but only after the route could have delivered and returned."},{id:"quick",label:"Fixed 6.5-day retry",cost:.2,note:"Cheap and fixed. Right for a 2-day route; wrong when the route grows."}],ledger:[{id:"off",label:"No ledger",cost:0,note:"Every copy that arrives is delivered."},{id:"on",label:"Ledger of numbers",cost:.3,note:"Drops a copy whose number is already delivered."}]},Q=[{day:1,title:"A calm day",blurb:"Three letters, three direct routes, nothing goes wrong. Learn what the rules cost.",deadline:5,remote:!1,lostBags:[],lostReceipts:[]},{day:2,title:"A sack goes missing",blurb:"One courier bag never arrives. The letter inside is gone — not delayed, gone.",deadline:12,remote:!1,lostBags:[{letter:1,attempt:1}],lostReceipts:[]},{day:3,title:"The receipt never arrives",blurb:"The letter arrived. The signed slip did not. The sender cannot tell the difference.",deadline:12,remote:!1,lostBags:[],lostReceipts:[{letter:1}]},{day:4,title:"Bob moves to the mountains",blurb:"Bob is four days away now. Every slip takes the slow road back.",deadline:14,remote:!0,lostBags:[],lostReceipts:[]}],W=10,ge=[60,75,105,150],Te=[{sack:0,slip:0,storm:0},{sack:.07,slip:0,storm:0},{sack:.05,slip:.2,storm:.05},{sack:.05,slip:.1,storm:.25}];function Be(M){let A=M>>>0;return function(){A=A+1831565813>>>0;let c=A;return c=Math.imul(c^c>>>15,1|c),c=c+Math.imul(c^c>>>7,61|c)^c,((c^c>>>14)>>>0)/4294967296}}function oe(M,A){const c=Te[M],d=A*2,p=Be((M+1)*7919+d*104729+17),z=[],N=[];for(let R=1;R<=3;R++)p()<c.sack&&z.push({letter:R,attempt:1}),p()<c.slip&&N.push({letter:R});const P=p()<c.storm?2:0;return{lostBags:z,lostReceipts:N,delay:P}}const $e=[.1,.25,.4],de=.4,ce=.2,me=.6;function xe(M,A,c,d){return!M.remote||c!=="B"&&d!=="B"?2:A==="relay"?3:4}function re(M,A){const c=he[M].find(d=>d.id===A);return c?c.cost:0}function ie(M={}){const A=Q[M.scenario??0],c={numbering:"none",receipts:"none",retry:"never",ledger:"off",route:"direct",...M.rules||{}},d=c.ledger==="on"&&c.numbering!=="none",p=M.plan??null,z=p?p.lostBags:A.lostBags,N=p?p.lostReceipts:A.lostReceipts,P=p?.delay??0,S=(Math.max(2,Math.min(3,M.people??3))===2?[{id:"L1",seq:1,from:"A",to:"B",label:"Alice → Bob"},{id:"L2",seq:2,from:"B",to:"A",label:"Bob → Alice"}]:[{id:"L1",seq:1,from:"A",to:"B",label:"Alice → Bob"},{id:"L2",seq:2,from:"B",to:"C",label:"Bob → Carol"},{id:"L3",seq:3,from:"C",to:"A",label:"Carol → Alice"}]).map(l=>({...l,number:c.numbering==="serial"?`${l.from}-${String(l.seq).padStart(2,"0")}`:c.numbering==="date"?"DAY-"+A.day:null,attempts:[],acked:!1,ackAt:null,slipLost:N.some(u=>u.letter===l.seq)})),q=[],H=[],O=[],V=new Set;let L=0,t=0,F=!1;const E=(l,u,v={})=>{O.push({t:L,kind:l,text:u,...v})};function X(l,u){const v=xe(A,c.route,l.from,l.to)+P,T={id:"a"+ ++t,letterId:l.id,number:l.number,from:l.from,to:l.to,attempt:u,start:L,delivered:!1,status:"moving",deliverAt:L+de+ce+v+ce+de,lost:z.some(I=>I.letter===l.seq&&I.attempt===u),lostAt:L+de+ce+v*.55,flightDays:v};return l.attempts.push(T),q.push(T),E("sent",`${l.label} left the desk${T.number?" ["+T.number+"]":""}`,{letter:l.id,attempt:T.id}),T}function ae(l){const u=S.find(I=>I.id===l.letterId);if(d&&l.number&&V.has(l.number)){l.status="dropped",l.endedAt=L,E("dropped",`${l.number} already in the ledger — the copy is dropped`,{letter:l.letterId,attempt:l.id}),c.receipts==="sign"&&(u.ackAt=L+l.flightDays+me);return}d&&l.number&&V.add(l.number),l.status="delivered",l.delivered=!0,l.endedAt=L;const v=H.filter(I=>I.letterId===l.letterId).length,T=u.to==="A"?"Alice":u.to==="B"?"Bob":"Carol";H.push({letterId:l.letterId,number:l.number,at:L,attempt:l.id,duplicate:v>0}),E(v>0?"duplicate":"delivered",v>0?`${T} received ${l.number||"a letter"} again — duplicate copy`:`${T} received ${l.number||"a letter"}`,{letter:l.letterId,attempt:l.id}),c.receipts==="sign"&&(u.ackAt=L+l.flightDays+me)}function D(l){if(!F){L+=l;for(const u of q)if(u.status==="moving"){if(u.lost&&L>=u.lostAt){u.status="lost",u.endedAt=L,E("lost",`the bag carrying ${u.number||"a letter"} is gone`,{letter:u.letterId,attempt:u.id});continue}L>=u.deliverAt&&ae(u)}for(const u of S)!u.acked&&u.ackAt&&L>=u.ackAt&&(u.slipLost?(u.slipLost=!1,u.ackAt=null,E("lost",`the signed slip for ${u.number||u.label} never arrived`,{letter:u.id})):(u.acked=!0,E("ack",`the signed slip for ${u.number||u.label} reached the sender`,{letter:u.id})));if(c.retry!=="never"&&L>.01){const u=c.retry==="tuned"?2:3;for(const v of S){if(v.acked||v.attempts.length>=u)continue;const T=v.attempts[v.attempts.length-1];if(!T)continue;const I=c.retry==="tuned"?2*T.flightDays+2.6:6.5;L>=T.start+I&&(E("retry",`no slip from ${v.label} — sending again`,{letter:v.id}),X(v,v.attempts.length+1))}}}}function K(){const l=S.map(B=>{const G=H.filter(j=>j.letterId===B.id),J=G.length?Math.min(...G.map(j=>j.at)):null;return{id:B.id,label:B.label,number:B.number,delivered:G.length,first:J,onTime:J!==null&&J<=A.deadline,acked:B.acked,lost:B.attempts.length>0&&B.attempts.every(j=>j.status==="lost")}}),u=l.filter(B=>B.delivered===1).length,v=l.filter(B=>B.delivered===1&&B.onTime).length,T=l.reduce((B,G)=>B+Math.max(0,G.delivered-1),0),I=l.filter(B=>B.delivered===0).length,Y=l.filter(B=>B.acked).length,Z=S.length*1+S.length*re("numbering",c.numbering)+S.length*re("receipts",c.receipts)+(d?S.length*re("ledger",c.ledger):0)+(c.retry!=="never"?S.length*re("retry",c.retry):0)+(A.remote&&c.route==="direct"?S.length*.5:0)+(q.length-S.length)*1;return{rows:l,exact:u,onTime:v,dupes:T,lost:I,total:S.length,cost:Math.round(Z*10)/10,attempts:q.length,promise:v===S.length&&T===0,signed:Y,proof:Y===S.length}}function _(){for(;L<A.deadline+3;)D(.05);return F=!0,K()}return S.forEach((l,u)=>{L=$e[u],X(l,1)}),L=0,{scenario:A,rules:c,letters:S,attempts:q,deliveries:H,events:O,plan:{lostBags:z,lostReceipts:N,delay:p?.delay??0},get now(){return L},tick:D,summary:K,runAll:_,get done(){return F}}}const be=new Map;function Ce(M){const A=be.get(M);if(A!==void 0)return A;let c=1/0;const d=["none","date","serial"],p=["never","tuned","quick"];for(const N of d)for(const P of p)for(const R of["off","on"]){if(R==="on"&&N==="none")continue;const i={numbering:N,receipts:"sign",retry:P,ledger:R,route:"direct"};let S=0,q=!0;for(let H=0;H<W;H++){const O=ie({scenario:M,rules:i,plan:oe(M,H)}).runAll();if(!O.promise||!O.proof){q=!1;break}S+=O.cost}q&&(c=Math.min(c,S))}const z=Number.isFinite(c)?Math.round(c*10)/10:null;return be.set(M,z),z}const ze=`
:host { display: block; }
* { box-sizing: border-box; }
.wrap {
  --line: #242a34; --panel: #12151b; --panel2: #171b22;
  --text: #e6e9ef; --dim: #a0a9b8; --dimmer: #7f8999;
  --blue: #58a6ff; --green: #3fb950; --red: #f85149; --amber: #d29922;
  --violet: #a371f7; --teal: #39c5cf; --gold: #e3b341;
  color: var(--text);
  font: 13.5px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
  border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: #0e1116;
}
.mono { font-family: "SF Mono", ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
button { font: inherit; color: var(--text); background: var(--panel2); border: 1px solid var(--line); border-radius: 7px; padding: 5px 9px; cursor: pointer; font-size: 12px; }
button:hover:not(:disabled) { border-color: #3a4350; }
button.primary { background: #2a2413; border-color: #5a4a1c; color: #f0d78a; }
button.primary:hover:not(:disabled) { border-color: var(--gold); background: #352d17; }
button:disabled { opacity: .4; cursor: default; }
button.primary:disabled { opacity: .6; cursor: default; }
button:active:not(:disabled) { transform: translateY(1px); }
button:focus-visible, .opt:focus-visible, .sitchips .sip:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }

.bar { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-bottom: 1px solid var(--line); background: #0f1319; flex-wrap: wrap; }
.bar .title { font-size: 13px; font-weight: 560; }
.bar .title span { color: var(--dimmer); font-weight: 400; }
.bar .spacer { flex: 1; }
.days { display: flex; gap: 3px; }
.days button { padding: 4px 7px; font-size: 11px; }
.days button.on { border-color: var(--gold); color: var(--gold); }
.clock { font-size: 11.5px; color: var(--dim); }
.clock b { color: var(--text); font-weight: 500; }
.rail { display: flex; align-items: center; gap: 9px; padding: 8px 12px; border-top: 1px solid var(--line); background: #0f1319; flex-wrap: wrap; }
.rail .rail-label { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--dimmer); }
.rail .rail-hint { font-size: 11px; color: var(--dimmer); }
.sitchips { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.sitchips .sip { width: 30px; height: 24px; padding: 0; border-radius: 6px; background: #1a2029; border: 1px solid #333d4b; color: var(--dim); font-size: 11px; font-weight: 600; cursor: pointer; display: grid; place-items: center; }
.sitchips .sip:hover { border-color: var(--text); color: var(--text); }
.sitchips .sip.ok { background: #102219; border-color: #2b5d3b; color: #7ee2a8; }
.sitchips .sip.bad { background: #2a1316; border-color: #6e2b31; color: #ff9b9b; }
.sitchips .sip.warn { background: #221d10; border-color: #5a4a1c; color: #e3c37a; }
.sitchips .sip.bad:hover { border-color: var(--red); }
.sitchips .sip.sel { box-shadow: 0 0 0 1px var(--gold); }

.mapwrap { position: relative; height: 420px; background: radial-gradient(120% 100% at 50% 0%, #10151d 0%, #0b0d10 70%); }
svg { width: 100%; height: 100%; display: block; }
.route { fill: none; stroke: #36405a; stroke-width: 1.5; stroke-dasharray: 3 6; }
.routelabel { fill: var(--dimmer); font-size: 13px; letter-spacing: .06em; text-transform: uppercase; }
.city text.name { fill: var(--text); font-size: 16px; font-weight: 560; }
.city text.place { fill: var(--dimmer); font-size: 13px; }
.office { fill: #1a2029; stroke: #2f3a49; stroke-width: 1; }
.office.flag { fill: var(--gold); }
.letter rect { fill: #f2e6c8; stroke: #b99a52; }
.letter path { stroke: #b99a52; fill: none; }
.letter text { fill: #f0e6c8; font-size: 11px; font-weight: 700; }
.letter { filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)); }
.letter.focus rect { stroke: var(--gold); stroke-width: 2.2; }
.stack text { fill: #f0e6c8; font-size: 10px; font-weight: 700; }
.lostmark { fill: none; stroke: var(--red); stroke-width: 2; }

.panels { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid var(--line); }
.panels > div { padding: 12px; min-width: 0; }
.panels > div + div { border-left: 1px solid var(--line); }
h3.grp { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--dimmer); margin: 0 0 6px; font-weight: 600; }
.rulegrid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; }
.opt { display: block; width: 100%; text-align: left; background: var(--panel); border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; margin-bottom: 5px; cursor: pointer; font: inherit; color: var(--text); }
.opt:hover:not(:disabled) { border-color: #3a4350; }
.opt.on { border-color: var(--gold); background: #1c1a12; }
.opt .row { display: flex; justify-content: space-between; gap: 6px; align-items: baseline; }
.opt .nm { font-size: 12px; font-weight: 520; }
.opt .pr { font-size: 11px; color: var(--gold); }
.opt .note { font-size: 11px; color: var(--dimmer); line-height: 1.35; margin-top: 2px; display: none; }
.opt.on .note { display: block; }
.opt.off { opacity: .38; cursor: not-allowed; }

.brief { padding: 10px 14px 9px; border-bottom: 1px solid var(--line); background: linear-gradient(180deg, #11161d, #0d1116); }
.brief-title { font-size: 12.5px; font-weight: 600; letter-spacing: .01em; }
.brief-copy { font-size: 11.5px; color: var(--dim); line-height: 1.5; margin-top: 3px; max-width: 760px; }
.brief-goal { font-size: 11px; color: var(--dimmer); margin-top: 5px; }
.brief-goal b { color: var(--gold); font-weight: 600; letter-spacing: .04em; }
.score-rank { display: flex; align-items: center; gap: 9px; margin-bottom: 4px; }
.rank { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; font-size: 17px; font-weight: 650; border: 1px solid var(--line); background: #141922; color: var(--dim); flex: none; }
.rank.s { background: var(--gold); border-color: var(--gold); color: #0d1117; }
.rank.a { background: #102219; border-color: #2b5d3b; color: #7ee2a8; }
.rank.b { background: #221d10; border-color: #5a4a1c; color: var(--amber); }
.rank.c { background: #2a1316; border-color: #6e2b31; color: #ff9b9b; }
.rank-body { flex: 1; min-width: 0; }
.rank-title { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--dimmer); }
.rank-body .big { font-size: 16px; }
.best { text-align: right; font-size: 10.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--dimmer); line-height: 1.45; flex: none; }
.best b { display: block; font-size: 11.5px; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--text); }
.budget-line { display: flex; justify-content: space-between; font-size: 11px; letter-spacing: .1em; color: var(--dimmer); }
.budget-track { height: 4px; border-radius: 999px; background: #1b222c; overflow: hidden; margin: 3px 0 5px; }
.budget-track i { display: block; height: 100%; width: 0; background: var(--green); transition: width .3s; }
.budget-track i.over { background: var(--red); }
.starget { font-size: 11px; color: var(--dimmer); margin: 0 0 4px; line-height: 1.35; }
.score .head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; }
.score .big { font-size: 15px; font-weight: 560; }
.ok { color: var(--green); } .bad { color: var(--red); }
.srow { display: grid; grid-template-columns: 1fr 76px 46px; gap: 6px; font-size: 12px; padding: 4px 0; border-bottom: 1px solid #171d26; align-items: center; }
.srow .l { color: var(--dim); }
.srow .l b { color: var(--text); font-weight: 500; }
.srow .c { text-align: right; }
.srow .t { text-align: right; color: var(--dimmer); font-size: 11px; }

.log { margin-top: 10px; height: 200px; overflow-y: auto; font-size: 11.5px; border-top: 1px solid var(--line); padding-top: 6px; }
.log .lrow { display: grid; grid-template-columns: 38px 1fr; gap: 6px; padding: 2px 0; border-bottom: 1px solid #141a22; }
.log .lt { color: var(--dimmer); font-size: 11px; }
.log .lx { color: #b6bec9; }
.log .sent .lx { color: var(--blue); }
.log .delivered .lx { color: var(--green); }
.log .dropped .lx { color: var(--violet); }
.log .lost .lx { color: var(--red); }
.log .retry .lx { color: var(--amber); }
.log .duplicate .lx { color: var(--red); }
.log .ack .lx { color: var(--teal); }

.verdict { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); background: #12151bee; border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; width: min(420px, 90%); box-shadow: 0 12px 40px rgba(0,0,0,.5); display: none; }
.verdict.show { display: block; }
.verdict .vt { font-size: 13px; font-weight: 560; margin-bottom: 3px; }
.verdict .vs { font-size: 12px; color: var(--dim); margin-bottom: 8px; }
.verdict .va { display: flex; gap: 6px; }

@media (max-width: 640px) {
  .panels { grid-template-columns: 1fr; }
  .panels > div + div { border-left: none; border-top: 1px solid var(--line); }
  .mapwrap { height: 250px; }
}
@media (prefers-reduced-motion: reduce) {
  .budget-track i { transition: none; }
}
.wrap.campaign .days, .wrap.campaign #next { display: none; }
.wrap.campaign .brief { display: none; }
.wrap.campaign .brief-goal { display: none; }
.wrap.solo .rail { display: none; }
.wrap.one-rule .rulegrid { grid-template-columns: 1fr; }
.wrap.no-rules .panels { grid-template-columns: 1fr; }
.wrap.no-rules .panels > div:first-child { display: none; }
.wrap.no-rules .panels > div + div { border-left: none; }
.wrap.campaign .best, .wrap.campaign .starget { display: none; }
.wrap.campaign .rank { display: none; }
#run { display: none; }
.wrap.campaign #run { display: inline-block; }
`,Re=`
<div class="wrap">
  <div class="bar">
    <span class="title" id="title">A calm day <span>· day 1</span></span>
    <span class="spacer"></span>
    <button id="run" class="primary" title="Watch this stop play out">Run route →</button>
    <div class="days" id="days"></div>
    <button id="reset" title="Reset route" aria-label="Reset route">↺</button>
    <span class="clock mono"><b id="clock">situation 1/10 · day 0.0</b></span>
  </div>

  <div class="brief">
    <div class="brief-title">Your job: keep the promise</div>
    <div class="brief-copy">Deliver every letter once, on time — across ten independent weather worlds. Pick the post-office add-ons; postage comes out of a fixed budget. Signed slips are proof: they cost extra and earn the S. Click a red result to replay its failure.</div>
    <div class="brief-goal"><b>PASS</b> 9 / 10 delivered within budget · <b>PERFECT</b> all slips at the efficient price earns an S · best saved per day (<span id="briefBudget">60</span> coins)</div>
  </div>

  <div class="mapwrap">
    <svg id="map" viewBox="0 0 800 430" preserveAspectRatio="xMidYMid meet">
      <defs><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#1b2230"/></pattern></defs>
      <rect x="0" y="0" width="800" height="430" fill="url(#dots)" opacity="0.65" />
      <g id="map-static"></g>
      <g id="map-dynamic"></g>
    </svg>
    <div class="verdict" id="verdict">
      <div class="vt" id="vt"></div>
      <div class="vs" id="vs"></div>
      <div class="va"><button id="next" class="primary">Next day →</button><button id="again">Run again</button></div>
    </div>
  </div>

  <div class="rail">
    <span class="rail-label">Results</span>
    <div class="sitchips" id="sitchips"></div>
    <span class="rail-hint">click any result to replay · amber = delivered, unsigned · red = broken</span>
  </div>

  <div class="panels">
    <div>
      <h3 class="grp" style="margin-bottom:8px">Post office add-ons</h3>
      <div class="rulegrid" id="rules"></div>
      <div style="font-size:11px;color:var(--dimmer);margin-top:6px;line-height:1.4">Add-ons apply to every office. Priced per letter, in postage.</div>
    </div>
    <div>
      <div class="score">
        <div class="score-rank">
          <span class="rank" id="rank" title="S = perfect · A = pass · B = close · C = fail">—</span>
          <div class="rank-body">
            <div class="rank-title">Scoreboard</div>
            <div class="big" id="promiseState">in progress</div>
          </div>
          <div class="best"><span>BEST</span><b id="best">—</b></div>
        </div>
        <div class="budget-line"><span>POSTAGE</span><span class="mono" id="cost" style="font-size:11.5px;color:var(--dim)"></span></div>
        <div class="budget-track"><i id="budgetBar"></i></div>
        <div class="starget" id="starget"></div>
        <div id="promise" style="font-size:11px;color:var(--dimmer);line-height:1.4;margin:2px 0 3px"></div>
        <div id="sitnote" style="font-size:11px;color:var(--dimmer);line-height:1.4;margin:0 0 3px"></div>
        <div id="why" style="font-size:11px;line-height:1.4;margin:0 0 5px;color:var(--dimmer)"></div>
        <div id="rows"></div>
      </div>
      <div class="log" id="log"></div>
    </div>
  </div>
</div>
`,Ee=(M,A)=>{const c=M.shadowRoot??M.attachShadow({mode:"open"});c.innerHTML="<style>"+ze+"</style>"+Re;const d=A.campaign,p=Math.max(1,Math.min(W,d?.situations??W)),z=d?.people===2?2:3,N=d?.ruleGroups??["numbering","receipts","retry","ledger"],P=c.querySelector(".wrap");d&&P.classList.add("campaign"),p===1&&P.classList.add("solo"),d?.ruleGroups?.length===1&&P.classList.add("one-rule"),N.length||P.classList.add("no-rules");const R=e=>d?Math.min(W-1,(d.morning??0)+e):e,i=e=>c.querySelector("#"+e),S=c.querySelector("#map"),q=c.querySelector("#map-static"),H=c.querySelector("#map-dynamic");let O="";const V={A:{x:150,y:300},B:{x:415,y:120},C:{x:660,y:320}},L={x:470,y:62},t={day:d?.scenario??0,rules:{numbering:"serial",receipts:"sign",retry:"never",ledger:"off",route:"direct",...d?.initialRules??{},...d?.fixedRules??{}},sim:null,days:[],index:0,results:[],playing:!1,single:!1,speed:1,drawnLog:0,focus:null,ended:!1,started:!1,best:null,sTarget:null};let F=0,E=0,X=0;const ae={A:{x:210,y:220},B:{x:590,y:220}};function D(e){return t.sim?.letters.length===2?ae[e]??V[e]:t.sim?.scenario.remote&&e==="B"?L:V[e]}function K(e,s){const n=D(e),a=D(s),f=a.x-n.x,w=a.y-n.y,x=Math.hypot(f,w)||1,r=e==="A"&&s==="C"?-54:42;return{p1:n,p2:a,c:{x:(n.x+a.x)/2-w/x*r,y:(n.y+a.y)/2+f/x*r}}}function _(e,s,n,a){const f=1-a;return{x:f*f*e.x+2*f*a*s.x+a*a*n.x,y:f*f*e.y+2*f*a*s.y+a*a*n.y}}function l(){const e=i("run");e.disabled=!1,e.textContent="Run route →"}function u(){t.playing=!1,cancelAnimationFrame(F),l()}function v(){u(),X=0,t.ended=!0,t.started=!1,t.single=!1,l(),t.drawnLog=0,t.focus=null,t.index=0,t.days=Array.from({length:p},(e,s)=>ie({scenario:t.day,rules:t.rules,plan:oe(t.day,R(s)),people:z})),t.results=t.days.map((e,s)=>ie({scenario:t.day,rules:t.rules,plan:oe(t.day,R(s)),people:z}).runAll()),t.sTarget=Ce(t.day),t.best=B(),t.best&&(t.sTarget===null||t.best.cost>t.sTarget+.05)&&(t.best=null),G(),t.sim=t.days[0],i("verdict").classList.remove("show"),i("log").innerHTML="",U()}function T(e=!1){t.ended&&v();const s=i("run");if(s.disabled=!0,s.textContent="Running…",d&&(t.started=!0),t.sim&&t.sim.now>=t.sim.scenario.deadline+2&&!e){let n=t.index+1;for(;n<p&&t.results[n];)n++;n<p&&(t.index=n,t.sim=t.days[n],i("log").innerHTML="",t.drawnLog=0,U())}t.playing=!0,t.single=e,E=performance.now(),cancelAnimationFrame(F),F=requestAnimationFrame(Y)}function I(e){u(),i("verdict").classList.remove("show"),t.ended=!1,t.single=!1,t.playing=!1,t.index=e,t.days[e]=ie({scenario:t.day,rules:t.rules,plan:oe(t.day,R(e)),people:z}),t.sim=t.days[e],i("log").innerHTML="",t.drawnLog=0,U(),T(!0)}function Y(e){if(!t.playing||!t.sim)return;if(e<X){F=requestAnimationFrame(Y);return}const s=Math.min(.06,(e-E)/1e3);E=e;const n=t.single||t.index===0?2.2:4.2;if(t.sim.tick(s*t.speed*n),t.sim.now>=t.sim.scenario.deadline+2){if(t.results[t.index]=t.sim.summary(),t.single){u(),t.single=!1,t.ended=!0,G(),U();return}if(t.index++,t.results.every(Boolean)||t.index>=p){j();return}for(;t.index<p&&t.results[t.index];)t.index++;if(t.index>=p){j();return}t.sim=t.days[t.index],i("log").innerHTML="",t.drawnLog=0,U(),E=e,X=e+220,F=requestAnimationFrame(Y);return}U(),F=requestAnimationFrame(Y)}function Z(){return"letters:best:"+t.day}function B(){if(d)return null;try{const e=localStorage.getItem(Z());if(!e)return null;const s=JSON.parse(e);if(s&&typeof s.kept=="number"&&typeof s.cost=="number")return{kept:s.kept,signed:typeof s.signed=="number"?s.signed:0,cost:s.cost}}catch{}return null}function G(){if(d)return;const e=J();if(t.sTarget===null||e.kept<p||e.signed<p*e.letters||e.cost>t.sTarget+.05)return;const s=t.best;if(!s||e.kept>s.kept||e.kept===s.kept&&e.signed>s.signed||e.kept===s.kept&&e.signed===s.signed&&e.cost<s.cost){t.best={kept:e.kept,signed:e.signed,cost:e.cost};try{localStorage.setItem(Z(),JSON.stringify(t.best))}catch{}}}function J(){const e=t.results.filter(o=>!!o),s=e.filter(o=>o.promise).length,n=e.reduce((o,m)=>o+m.signed,0),a=Math.round(e.reduce((o,m)=>o+m.cost,0)*10)/10,f=ge[t.day],x=(t.days[0]?.letters.map(o=>o.id)??["L1","L2","L3"]).map(o=>{const m=t.days[0]?.letters.find(k=>k.id===o)?.label??o;let h=0,b=0;for(const k of e){const y=k.rows.find($=>$.id===o);y&&y.delivered===1&&h++,y&&(b+=Math.max(0,y.delivered-1))}return{id:o,label:m,ok:h,dup:b}}),r=t.days[0]?.letters.length??3,g=x.reduce((o,m)=>o+m.dup,0);return{kept:s,signed:n,cost:a,budget:f,per:x,n:e.length,letters:r,dupes:g}}function j(){u(),t.playing=!1,l(),t.single=!1,t.ended=!0;const e=J(),s=ee,n=e.cost>e.budget,a=p*e.letters,f=d?.pass==="proof"&&e.kept>=s&&e.dupes===0&&!n&&e.signed<a,w=d?e.kept>=p&&!n&&(d.pass!=="proof"||e.signed>=a):e.kept>=s&&!n;i("verdict").classList.add("show"),i("vt").innerHTML=w?'<span class="ok">'+(d?"Objective met":"Good enough")+": "+e.kept+" / "+p+" situations.</span>":e.dupes>0?'<span class="bad">Not yet: '+e.dupes+" duplicate deliveries.</span>":n?'<span class="bad">Over budget: '+e.cost+" / "+e.budget+" coins.</span>":f?'<span class="bad">Not yet: missing signed slips ('+e.signed+"/"+a+").</span>":'<span class="bad">Not yet: '+e.kept+" / "+p+" situations.</span>";let x=-1,r=99;t.results.forEach((y,$)=>{if(!y)return;const C=y.exact*2-y.dupes;C<r&&(r=C,x=$)});const g=x>=0?t.results[x]:null,o=g?g.rows.slice().sort((y,$)=>$.delivered-y.delivered)[0]:null,m=o&&o.delivered>1?" · worst: situation "+(x+1)+", "+o.delivered+" copies for "+o.label:g&&g.lost>0?" · worst: situation "+(x+1)+", a letter never arrived":" · every letter at most once",h=f?" · "+(a-e.signed)+" unsigned":"",b=p<W?e.cost.toFixed(1)+" coins":e.cost+" / "+e.budget+" coins";i("vs").textContent=b+m+h;const k=i("next");if(k.disabled=t.day>=Q.length-1,k.textContent=t.day>=Q.length-1?"That is the whole slice":"Next day →",U(),d){const y=d.pass==="proof"?e.signed>=a&&w:w,$=e.letters===2?"Both":"All "+e.letters,C=e.letters===2?"both":"all "+e.letters;d.onComplete?.({passed:y,detail:y?d.pass==="proof"?$+" letters delivered; "+C+" signed slips returned.":$+" letters delivered once and on time.":n?"Postage exceeded the office budget. Adjust an add-on and run again.":d.pass==="proof"?"The delivery is not proven yet. Return receipts from every letter are still missing.":"The promise is still broken. Check lost, late, or duplicate letters and run again."})}}const ee=d?p:Math.ceil(W*.85);function ye(){u(),t.results=t.days.map(e=>e.runAll()),t.index=t.days.length,t.sim=t.days[t.days.length-1],j()}function U(){if(!t.sim)return;ve(),Le(),Me();const e=Math.min(t.index+1,p),s=Math.min(t.sim.now,t.sim.scenario.deadline).toFixed(1);i("clock").textContent=d&&p===1?"day "+s+" / "+t.sim.scenario.deadline:"situation "+e+"/"+p+" · day "+s+" / "+t.sim.scenario.deadline}function ve(){const e=t.sim;if(!e)return;const s=[],n=[],a=e.letters.length===2?["A","B"]:["A","B","C"],f=e.letters.length===2?[["A","B"]]:[["A","B"],["B","C"],["A","C"]];for(const[r,g]of f){const o=K(r,g);s.push(`<path class="route" d="M ${o.p1.x} ${o.p1.y} Q ${o.c.x} ${o.c.y} ${o.p2.x} ${o.p2.y}" />`);const m=_(o.p1,o.c,o.p2,.5),h=xe(e.scenario,e.rules.route,r,g);s.push(`<text class="routelabel" x="${m.x}" y="${m.y-14}" text-anchor="middle">${h} days one-way</text>`)}for(const r of a){const g=D(r),o=Se[r],m=e.deliveries.filter(b=>e.letters.find(k=>k.id===b.letterId).to===r),h=e.scenario.remote&&r==="B";s.push(`<g class="city">
        <circle cx="${g.x}" cy="${g.y}" r="28" fill="#0f141b" stroke="${o.color}" stroke-width="2" />
        <text class="name" x="${g.x}" y="${g.y+46}" text-anchor="middle">${o.friend}</text>
        <text class="place" x="${g.x}" y="${g.y+63}" text-anchor="middle">${h?"the mountains":o.city}</text>
        <g transform="translate(${g.x+30},${g.y-32})">
          <rect class="office" x="0" y="0" width="17" height="13" rx="2" />
          <rect class="office flag" x="4" y="-7" width="2" height="7" />
          <rect class="office flag" x="6" y="-7" width="6" height="4" />
        </g>
      </g>`),m.slice(0,4).forEach((b,k)=>{const y=b.duplicate?"#f7d9d6":"#f2e6c8",$=b.duplicate?"#d9534f":"#b99a52";n.push(`<g class="stack" transform="translate(${g.x+38+k*18},${g.y-10})">
          <rect x="0" y="0" width="14" height="9" rx="1.5" fill="${y}" stroke="${$}" />
          <path d="M 0 0 L 7 5 L 14 0" fill="none" stroke="${$}" />
          ${b.number?`<text x="7" y="-5" text-anchor="middle">${b.number}</text>`:""}
        </g>`)}),m.some(b=>b.duplicate)&&n.push('<text x="'+g.x+'" y="'+(g.y+81)+'" text-anchor="middle" fill="#f85149" font-size="12" font-weight="700">×2 duplicate</text>')}let w=0;for(const r of e.attempts){if(r.status!=="moving")continue;const g=1.2+r.flightDays,o=Math.max(0,Math.min(1,(e.now-r.start)/g)),m=.6/g,h=(.6+r.flightDays)/g;let b,k=0;if(o<=m)b=D(r.from),b={x:b.x-40-w++%3*7,y:b.y-2};else if(o>=h)b=D(r.to),b={x:b.x+12,y:b.y+34};else{const $=(o-m)/(h-m),C=K(r.from,r.to);b=_(C.p1,C.c,C.p2,$);const ue=_(C.p1,C.c,C.p2,Math.min(1,$+.015));k=Math.max(-20,Math.min(20,Math.atan2(ue.y-b.y,ue.x-b.x)*180/Math.PI)),b.y-=8;for(let ne=1;ne<=2;ne++){const fe=_(C.p1,C.c,C.p2,Math.max(0,$-ne*.03));n.push('<rect x="'+(fe.x-8)+'" y="'+(fe.y-13)+'" width="16" height="11" rx="2" fill="#f2e6c8" opacity="'+.18/ne+'" />')}}const y=t.focus===r.letterId;n.push('<g class="letter '+(y?"focus":"")+'" data-letter="'+r.letterId+'" style="cursor:pointer" transform="translate('+b.x+" "+b.y+") rotate("+k+')"><rect x="-11" y="-7.5" width="22" height="15" rx="2" /><path d="M -11 -7.5 L 0 2 L 11 -7.5" /><circle cx="0" cy="0.5" r="1.7" fill="#b4453a" stroke="none" opacity="0.85" />'+(r.number?'<text x="0" y="-12" text-anchor="middle" transform="rotate('+-k+' 0 -12)">'+r.number+"</text>":"")+"</g>")}for(const r of e.attempts){if(r.status!=="lost"||e.now<r.lostAt)continue;const g=1.2+r.flightDays,o=Math.max(0,Math.min(1,(r.lostAt-r.start)/g)),m=.6/g,h=(.6+r.flightDays)/g,b=Math.max(0,Math.min(1,(o-m)/(h-m))),k=K(r.from,r.to),y=_(k.p1,k.c,k.p2,b);n.push('<g class="lostmark" transform="translate('+y.x+" "+(y.y-8)+')"><circle r="11" fill="#2a1316" stroke="#f85149" stroke-width="1.8" /><path d="M -4.5 -4.5 L 4.5 4.5 M 4.5 -4.5 L -4.5 4.5" stroke="#f85149" stroke-width="2" stroke-linecap="round" /><text x="0" y="23" text-anchor="middle" fill="#ff9b9b" stroke="none" font-size="11" font-weight="700">lost'+(r.number?" · "+r.number:"")+"</text></g>")}for(const r of e.letters){const g=e.deliveries.find(y=>y.letterId===r.id);if(!g||e.rules.receipts!=="sign"||!r.ackAt||e.now<g.at||e.now>r.ackAt)continue;const o=(e.now-g.at)/(r.ackAt-g.at),m=e.plan.lostReceipts.some(y=>y.letter===r.seq);if(m&&o>.55)continue;const h=K(r.to,r.from),b=_(h.p1,h.c,h.p2,o),k=m?Math.max(.15,1-Math.max(0,o-.3)/.25):1;n.push('<g transform="translate('+b.x+" "+(b.y-7)+')" opacity="'+k+'"><rect x="-7" y="-5" width="14" height="10" rx="1.5" fill="#e8eef7" stroke="#9fb0c8" /><path d="M -7 -5 L 0 0 L 7 -5" fill="none" stroke="#9fb0c8" /><circle cx="0" cy="2.4" r="1.5" fill="#b4453a" /></g>')}for(const r of e.deliveries){const g=e.now-r.at;if(g<0||g>1.1)continue;const o=e.letters.find(k=>k.id===r.letterId);if(!o)continue;const m=D(o.to),h=g/1.1,b=r.duplicate?"#f85149":"#3fb950";n.push('<circle cx="'+m.x+'" cy="'+m.y+'" r="'+(28+36*h)+'" fill="none" stroke="'+b+'" stroke-width="'+2.2*(1-h)+'" opacity="'+.5*(1-h)+'" />');for(let k=0;k<6;k++){const y=Math.PI*2*k/6,$=26+30*h;n.push('<circle cx="'+(m.x+Math.cos(y)*$)+'" cy="'+(m.y+Math.sin(y)*$)+'" r="1.7" fill="'+b+'" opacity="'+.75*(1-h)+'" />')}r.duplicate&&n.push('<text x="'+m.x+'" y="'+(m.y-40)+'" text-anchor="middle" fill="#f85149" font-size="12" font-weight="700" opacity="'+(1-h)+'">×2 duplicate</text>')}for(const r of e.attempts){if(r.status!=="moving")continue;const g=1.2+r.flightDays,o=(e.now-r.start)/g,m=.6/g,h=.8/g;if(o<m||o>h+.08)continue;const b=D(r.from),y=.75+.25*Math.min(1,(o-m)/(h-m)),$=o>h?Math.max(0,1-(o-h)/.08):1;n.push('<g transform="translate('+(b.x-26)+" "+(b.y+24)+") scale("+y+')" opacity="'+.9*$+'"><circle r="9" fill="none" stroke="#b4453a" stroke-width="1.4" /><path d="M -4 0 L -1 3 L 5 -3" fill="none" stroke="#b4453a" stroke-width="1.6" /></g>')}const x=e.scenario.day+"|"+e.scenario.remote+"|"+e.rules.route+"|"+e.letters.length;x!==O&&(q.innerHTML=s.join(""),O=x),H.innerHTML=n.join("")}function pe(){const e=i("sitchips");e.children.length!==p&&(e.innerHTML=Array.from({length:p},(n,a)=>'<button class="sip" data-i="'+a+'" title="Situation '+(a+1)+'">'+(a+1)+"</button>").join(""));const s=t.ended?-1:t.index;e.querySelectorAll(".sip").forEach((n,a)=>{const f=t.results[a],w=f?f.promise?f.proof?"ok":"warn":"bad":"";n.className="sip "+[w,a===s?"sel":""].filter(Boolean).join(" "),n.title="Situation "+(a+1)+" — "+ke(f)})}function ke(e){if(!e)return"not run";if(e.promise&&e.proof)return"delivered · all slips back";if(e.promise)return"delivered · "+e.signed+"/"+e.total+" signed";const s=[];e.lost&&s.push(e.lost+" lost"),e.dupes&&s.push(e.dupes+" duplicate"+(e.dupes>1?"s":""));const n=e.rows.filter(f=>f.delivered===1&&!f.onTime).length;n&&s.push(n+" late");const a=e.rows.filter(f=>!f.acked).length;return a&&s.push(a+" unsigned"),s.length?s.join(" · "):"promise broken"}function we(e){const s=t.results.filter(o=>!!o),n=t.days[0]?.letters.length??3,a=s.reduce((o,m)=>o+m.lost,0),f=s.reduce((o,m)=>o+m.dupes,0),w=s.reduce((o,m)=>o+m.rows.filter(h=>h.delivered===1&&!h.onTime).length,0),x=s.reduce((o,m)=>o+m.rows.filter(h=>h.delivered>0&&!h.acked).length,0),r=[];e.cost>e.budget&&r.push("over budget by "+(e.cost-e.budget).toFixed(1)+" coins"),a&&r.push(a+" never arrived"),f&&r.push(f+" duplicate"+(f>1?"s":"")),w&&r.push(w+" late"),(!d||d.pass==="proof")&&x&&r.push(x+" without a signed slip");const g=e.kept>=ee&&e.cost<=e.budget;return r.length?g&&r.length===1&&x?d?"All delivered, but "+x+" without a signed slip.":"All delivered; "+x+" without a signed slip — no S rank.":"Why: "+r.join(" · "):d?s.length!==p?"":d.pass==="proof"?"All delivered; every signed slip returned.":"All delivered once and on time.":s.length===p&&e.signed===p*n&&t.sTarget!==null&&e.cost>t.sTarget+.05?"All delivered and signed; S needs the efficient book at ≤ "+t.sTarget+" coins.":s.length===p&&e.signed===p*n&&t.sTarget===null?"All delivered and signed; no all-proof book fits this day.":s.length===p?"All delivered; every slip made it back.":""}function Ae(){const e=t.sim;if(!e)return"";const s=e.plan,n=[];return s.lostBags.length&&n.push(s.lostBags.length+(s.lostBags.length>1?" bags":" bag")+" lost"),s.lostReceipts.length&&n.push(s.lostReceipts.length+(s.lostReceipts.length>1?" slips":" slip")+" lost"),s.delay&&n.push("storm +"+s.delay+" days"),d&&p===1?n.length?n.join(" · "):e.rules.retry!=="never"?"Late first bag triggers a resend":"Calm route · no bags lost":"Situation "+Math.min(t.index+1,p)+": "+(n.length?n.join(" · "):"nothing goes wrong")}function Le(){const e=t.sim;if(!e)return;const s=J();if(d&&!t.started){i("rank").textContent="—",i("rank").className="rank",i("promiseState").innerHTML='<span style="color:var(--dim);font-size:12px">ready to run</span>',i("best").textContent="—",i("budgetBar").style.width="0%",i("budgetBar").className="",i("starget").textContent="",i("cost").textContent=p<W?"— coins":"— / "+s.budget+" coins",i("cost").className="mono",i("promise").innerHTML="",i("sitnote").textContent="",i("why").textContent="Press “Run route” to watch this stop.",i("why").style.color="var(--dimmer)",i("rows").innerHTML="",pe();return}const n=p*s.letters,a=d?s.kept>=p&&s.cost<=s.budget&&(d.pass!=="proof"||s.signed>=n):s.kept>=ee&&s.cost<=s.budget,f=s.kept===p&&s.signed===n&&t.sTarget!==null&&s.cost<=t.sTarget+.05,w=f?"S":a?"A":s.kept>=ee-2?"B":"C";if(i("rank").textContent=w,i("rank").className="rank "+w.toLowerCase(),i("best").textContent=t.best?t.best.kept+"/"+p+" · "+t.best.signed+"s · "+t.best.cost+"c":"—",i("budgetBar").style.width=Math.min(100,s.cost/s.budget*100)+"%",i("budgetBar").className=s.cost>s.budget?"over":"",i("starget").textContent=t.sTarget===null?"S: no all-proof book fits this day":"S: all slips at ≤ "+t.sTarget+" coins",i("starget").style.color=f?"var(--gold)":"var(--dimmer)",s.n===p){const x=d?.pass==="proof"&&s.kept>=p&&s.dupes===0&&s.cost<=s.budget&&s.signed<n,r=s.cost>s.budget?"Over budget":x?s.signed+"/"+n+" signed":s.kept+" / "+p;i("promiseState").innerHTML='<span class="'+(a?"ok":"bad")+'">'+r+"</span>"}else s.n===0?i("promiseState").innerHTML='<span style="color:var(--dim);font-size:12px">in progress</span>':i("promiseState").innerHTML='<span style="color:var(--dim);font-size:12px">'+s.kept+" / "+s.n+" so far</span>";i("cost").textContent=p<W?(s.n?s.cost.toFixed(1):"—")+" coins":(s.n?s.cost:"—")+" / "+s.budget+" coins",i("cost").className="mono"+(s.cost>s.budget?" bad":""),i("promise").innerHTML=d?d.pass==="proof"?"Proof: every letter arrives once, and every signed slip returns within "+e.scenario.deadline+" days.":"Promise: every letter arrives once, within "+e.scenario.deadline+" days.":"Promise: every letter once, within "+e.scenario.deadline+" days. Signed slips are proof; all of them at the efficient price earn an S.",i("sitnote").textContent=Ae(),i("why").textContent=we(s),i("why").style.color=(d?a:f)?"var(--green)":a?"var(--amber)":"var(--red)",pe(),i("rows").innerHTML=s.per.map(x=>'<div class="srow"><div class="l"><b>'+x.label+'</b></div><div class="c">'+(s.n?x.ok+"/"+s.n:"—")+'</div><div class="t mono">'+(x.dup?x.dup+" dup":"")+"</div></div>").join("")}function Me(){const e=t.sim;if(!e)return;const s=e.events.filter(a=>a.t<=e.now+.001&&(!t.focus||a.letter===t.focus)),n=i("log");for(let a=t.drawnLog;a<s.length;a++){const f=s[a],w=document.createElement("div");w.className="lrow "+f.kind,w.innerHTML='<span class="lt mono">'+f.t.toFixed(1)+'</span><span class="lx">'+f.text+"</span>",n.appendChild(w)}t.drawnLog=s.length,n.scrollTop=n.scrollHeight}function le(){const e=i("rules");e.innerHTML=[["numbering","Registered post"],["receipts","Return receipt"],["retry","Automatic resend"],["ledger","Delivery ledger"]].filter(([s])=>N.includes(s)).map(([s,n])=>{const a=he[s].map(f=>{const w=s==="ledger"&&t.rules.numbering==="none",x=t.rules[s]===f.id;return`<button class="opt ${x?"on":""} ${w?"off":""}" data-g="${s}" data-o="${f.id}" aria-pressed="${x?"true":"false"}" ${w?"disabled":""} title="${f.note}">
              <div class="row"><span class="nm">${f.label}</span><span class="pr mono">+${f.cost.toFixed(1)}</span></div>
              <div class="note">${w?"Needs a number on the envelope.":f.note}</div>
            </button>`}).join("");return`<div><h3 class="grp">${n}</h3>${a}</div>`}).join(""),e.querySelectorAll(".opt").forEach(s=>{s.addEventListener("click",()=>{const n=s.dataset.g,a=s.dataset.o;t.rules[n]=a,n==="numbering"&&t.rules.numbering==="none"&&(t.rules.ledger="off"),le(),v(),e.querySelector('[data-g="'+n+'"][data-o="'+a+'"]')?.focus()})})}function te(e){t.day=e;const s=Q[e];i("title").innerHTML=d?(d.title??s.title)+" <span>· deadline "+s.deadline+" days</span>":s.title+" <span>· day "+s.day+"  ·  "+p+" situation"+(p===1?"":"s")+"</span>",i("briefBudget").textContent=String(ge[e]),i("days").innerHTML=Q.map((n,a)=>'<button data-d="'+a+'" class="'+(a===e?"on":"")+'">'+n.day+"</button>").join(""),i("days").querySelectorAll("button").forEach(n=>{n.addEventListener("click",()=>te(Number(n.dataset.d)))}),le(),v()}i("sitchips").addEventListener("click",e=>{const s=e.target?.closest?.(".sip");if(!s)return;const n=Number(s.getAttribute("data-i"));Number.isInteger(n)&&I(n)}),i("reset").addEventListener("click",()=>v()),i("run").addEventListener("click",()=>{t.playing||T()}),i("again").addEventListener("click",()=>{d?T():v()}),i("next").addEventListener("click",()=>{t.day<Q.length-1&&te(t.day+1)}),S.addEventListener("click",e=>{const s=e.target?.closest?.(".letter");if(!s)return;const n=s.getAttribute("data-letter");t.focus=t.focus===n?null:n,i("log").innerHTML="",t.drawnLog=0,U()}),te(d?.scenario??0);const se=new URLSearchParams(location.search);if(se.has("tlauto")){const e=Math.max(0,Math.min(Q.length-1,Number(se.get("tlauto"))||0)),s=(se.get("tl")||"").split(",");te(e),s.length===4&&(t.rules={numbering:s[0],receipts:s[1],retry:s[2],ledger:s[3],route:"direct"},le(),v());const n=Number(se.get("tlat"));if(n>0){for(;t.sim&&t.sim.now<n;)t.sim.tick(.05);U()}else ye()}return{destroy(){u(),c.innerHTML=""}}};export{Ee as default};
