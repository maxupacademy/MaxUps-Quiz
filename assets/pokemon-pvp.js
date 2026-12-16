/* Battle Tower. Server-authoritative, separate from the practice and exam state. */
window.PokemonPvP=(()=>{
const api=TowerCloud, esc=v=>escapeHtml(String(v??'')), $=s=>dlg?.querySelector(s);
let dlg,room,profile,shop,epoch=0,busy=false,poll,tick,offset=0,answer=0,move=0,swap=-1,tab='play',owner='',shown='',peeked='';

// Live games use Supabase. The legacy Ghost league keeps its own wallet and receipts.
const edge='https://vaeobhcaqhzjedlqcidy.supabase.co/functions/v1/pvp-phases';
const publicKey='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZhZW9iaGNhcWh6amVkbHFjaWR5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxNjY4NDgsImV4cCI6MjExMjc0Mjg0OH0.tweZLaczqFS-ATc99xcMDJlEHyy7gdv3PZwwtuta39s';
let live=true,listing,watch=0,playing=false,leaving=false,sentOutCode='',finishedSoundCode='';
async function liveCall(action,data={}){
  if(!owner||owner!==pokemonCloudLogin()?.owner)throw Error(msg.sign_in);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ple-live:'+owner));
  const ownerId='live_'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  const r=await fetch(edge,{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+publicKey,'Content-Type':'application/json'},
    body:JSON.stringify({action,ownerId,build:catalog?.base||window.QUIZ_BUILD_TIMESTAMP||'',trainerName:battleState.trainerName||'Trainer',trainerAvatar:battleState.trainerAvatar,...data}),
    signal:AbortSignal.timeout(12000)});
  return r.json();
}
function roster(){
  return battleState.party.filter(Boolean).slice(0,6).map(m=>{
    const stats=_pokedexStatsDb?.[m.id]?.s||[];
    return {id:m.id,name:m.name,level:m.level,maxHp:m.maxHp,atk:m.atk||stats[1],def:m.def||stats[2],spd:m.spd||stats[5],shiny:!!m.isShiny,types:getPokemonTypes(m),item:m.heldItem,
      moves:getMonMoves(structuredClone(m)).slice(0,4).map(v=>[v.name,v.type,v.power])};
  });
}
let selection=['CC','ALL','ALL','ALL'], catalog, catalogPromise, pendingRival;
function loadCatalog(){
  if(!catalogPromise)catalogPromise=Promise.all([
    window.StudyHub?.ensureManifest?.(),
    fetch('data/pvp.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('bank');return r.json()})
  ]).then(([,data])=>{
    catalog=data;
    catalog.questions=Object.entries(data.rows).map(([id,row])=>({id,row}));
  }).catch(err=>{catalogPromise=null;throw err});
  return catalogPromise;
}
function battleQuestion(id){
  const r=catalog?.rows[id];
  return r && {question:r[0],choices:r[1],track:r[2]==='CC'?r[3]:r[2]==='CLASSROOM'?'ปี '+r[3].slice(1):r[2]+'1',category:r[6]};
}
function matching(level=4){
  return catalog.questions.filter(({row})=>selection.slice(0,level).every((x,i)=>x==='ALL'||x===row[i+2]));
}
const scopeIds=['twTopTag','twTrack','twCourse','twTopic'];
function pvpScopeMarkup(){
  return '<div class="tw-pvp-scope-bar">'+scopeIds.map((id,i)=>
    '<label id="'+id+'Wrap"><span></span><select id="'+id+'"></select></label>').join('')+
    '<div class="tw-pvp-scope-hint" id="twScopeHint" role="status"></div></div>';
}
function bindPvpScope(){
  const tags=window.StudyHub.getTopTags();
  function render(){
    const tag=tags.find(t=>t.id===selection[0])||tags[0];
    selection[0]=tag.id;
    const cc=tag.id==='CC', years=tag.id==='CLASSROOM';
    const cats=years?[1,2,3,4,5].map(n=>({id:'Y'+n,name:'ปี '+n,courses:tag.categories.flatMap(c=>c.courses).filter(c=>c.year==='Y'+n)})):tag.categories;
    const put=(i,title,list,all,show=true)=>{
      const el=$('#'+scopeIds[i]);
      el.parentElement.hidden=!show;
      el.previousElementSibling.textContent=(i+1)+'. '+title;
      if(all)list=[['ALL',all],...list];
      el.replaceChildren(...list.map(([value,name])=>new Option(name,value)));
      if(!list.some(([v])=>v===selection[i]))selection[i]=list[0][0];
      el.value=selection[i];
      el.onchange=()=>{selection[i]=el.value;selection.fill('ALL',i+1);render()};
    };
    put(0,'คลังข้อสอบ (Top Tag)',tags.map(t=>[t.id,t.label]));
    put(1,years?'ชั้นปี':'หมวดย่อย',cats.map(c=>[c.id,cc?c.id:c.name]),years?'ทุกปี':'ทุกหมวด');
    const cat=cats.find(c=>c.id===selection[1]);
    const unique=(n,col)=>[...new Set(matching(n).map(x=>x.row[col]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'th',{numeric:true})).map(x=>[x,x]);
    const courses=cc?unique(2,4):(cat?.courses||[]).map(c=>[c.code,c.short+' · '+c.code]);
    put(2,cc?'เรื่อง (เลือกได้)':'วิชา (เลือกได้)',courses,cc?'ทุกเรื่อง':'ทุกวิชา',!!cat&&courses.length>0);
    const topics=unique(3,5);
    put(3,'หัวข้อย่อย (เลือกได้)',topics,'ทุกหัวข้อ',selection[2]!=='ALL'&&topics.length>0);
    const count=matching().length;
    const hint=$('#twScopeHint');
    hint.textContent=count?'สุ่มจาก '+count.toLocaleString('th-TH')+' ข้อ · เลือกทั้งหมดได้ทุกขั้นหลังเลือกคลัง':'ยังไม่มีข้อที่ใช้ดวลได้ในกลุ่มนี้';
    hint.classList.toggle('warn',!count);
  }
  render();
}
function scopeRequest(){
  const [topTag,track,course,topic]=selection;
  return {topTag,track,course,topic,build:topTag==='CC'&&course==='ALL'?catalog.base:catalog.build};
}
function scopeText(scope,track){
  if(!scope)return track;
  return scope.map((v,i)=>i===0?({CC:'CC1',IP:'IP1',PC:'PC1',CLASSROOM:'RxCU POI'}[v]||v):v).filter(x=>x!=='ALL').join(' · ');
}
function listRows(data){
  listing=data;
  const rooms=data.openRooms.filter(x=>x.mode==='lobby'&&!x.isMine);
  const html=rooms.map(x=>`<div class="live-row"><img src="${esc(TRAINER_SPRITE(x.hostAvatar))}" alt=""><div><b>${esc(x.hostName)} · ${Number(x.hostElo)} ELO</b><small>${esc(scopeText(x.scope,x.track))} · ${+x.teamSize}v${+x.teamSize} · ${x.flatLv50?'Lv.50':'เลเวลจริง'}</small></div><button data-act="join" data-val="${esc(x.code)}">เข้าร่วมดวล</button></div>`).join('')||'<small>ยังไม่มีห้องเปิด สร้างห้องแล้วรอเพื่อนเข้าร่วมได้เลย</small>';
  if($('#openRooms').innerHTML!==html)$('#openRooms').innerHTML=html;
  $('#resumeLive').hidden=!data.activeRoomCode;
}
function monitor(){
  const id=++watch;
  poll=setTimeout(async()=>{
    if(id!==watch||!dlg?.open||!live||room||busy)return;
    try{
      const data=await liveCall('lobby_list');
      if(id!==watch||busy||!$('#openRooms'))return;
      if(!data.ok)throw Error();
      listRows(data);notice('');
    }catch{if(id===watch)notice('กำลังเชื่อมต่อรายชื่อห้องอีกครั้ง…')}
    if(id===watch)monitor();
  },2800);
}
function lobby(data){
  stop();live=true;room=null;
  const p=data.rating;
  frame(`<div class="tw-score"><div><small>LIVE</small><strong>${rank(p.elo)}</strong></div><div><small>ELO</small><strong>${+p.elo}</strong></div><div><small>ชนะ / แพ้</small><strong>${+p.wins} / ${+p.losses}</strong></div><div><small>คะแนนสด</small><strong>${+p.bp} BP</strong></div></div>
  <button id="resumeLive" data-act="resumeLive" class="tw-primary" hidden>กลับเข้าห้องที่เล่นอยู่</button>
  ${pvpScopeMarkup()}<div class="live-options"><select id="twSize" aria-label="ขนาดทีม"><option value="3">3 vs 3 · Draft</option><option value="6">6 vs 6</option></select><label><input id="twFlat" type="checkbox" checked> Lv.50</label></div>
  <div class="tw-pair"><article class="tw-ranked"><small>ทีมลงสนาม</small><div class="tower-party">${battleState.party.filter(Boolean).slice(0,6).map(m=>icon({id:m.id,shiny:m.isShiny})).join('')}</div><p><span id="draftHint"></span></p><button class="tw-primary" data-act="auto">ค้นหาคู่แข่งอัตโนมัติ</button></article>
  <article><h3>ดวลกับเพื่อน</h3><div class="tw-line"><input id="twCode" aria-label="รหัสห้อง" maxlength="6" placeholder="รหัส 6 ตัว"><button data-act="join">เข้าร่วม</button></div><button data-act="private">＋ สร้างห้องส่วนตัว</button></article></div>
  <article><div class="tw-line"><h3>ห้องเปิด</h3><button data-act="lobby">＋ สร้างห้องเปิด</button></div><div id="openRooms"></div></article>
<button data-act="legacy">Ghost AI · ประวัติและร้าน BP แยกจากดวลสด</button>`,'LIVE ARENA');
  const size=$('#twSize');
  size.onchange=()=>$('#draftHint').textContent=+size.value===3?'จัดทีมที่ PC Box ได้ถึง 6 ตัว · จับคู่แล้วผลัดกันเลือก 3 ตัว ตาละ 15 วิ':'ใช้ทีมปัจจุบันสูงสุด 6 ตัว · เข้าสู้ทันที';
  bindPvpScope();size.onchange();listRows(data);monitor();
}
function refresh(){live=true;stop();run(()=>liveCall('lobby_list'))}
function enter(mode,val){
  if(listing?.activeRoomCode)return notice('กลับเข้าห้องเดิมแล้วออกก่อนเริ่มเกมใหม่');
  const code=val||$('#twCode').value.trim().toUpperCase();
  if(mode==='join'&&!/^[A-Z0-9]{6}$/.test(code))return notice('กรอกรหัสห้อง 6 ตัว');
  const scope=scopeRequest();
  if(mode!=='join'&&!matching().length)return notice('ยังไม่มีข้อสอบสำหรับการดวลในกลุ่มนี้');
  const team=roster();
  if(mode!=='join'&&+$('#twSize').value===3&&team.length<3)return notice('จัดทีมอย่างน้อย 3 ตัวใน PC Box ก่อนดราฟต์');
  if(!team.length)return notice('ทีมผู้เล่นหรือคลังข้อสอบยังไม่พร้อม');
  stop();notice('กำลังเชื่อมต่อสนาม…');
  run(()=>liveCall(mode==='auto'?'matchmaking_join':mode==='join'?'room_join':'room_create',
    {mode,code,team,...(mode==='join'?{scopeBuild:catalog.build}:scope),draft:mode==='join'||+$('#twSize').value===3,teamSize:+$('#twSize').value,flatLv50:$('#twFlat').checked}));
}

const msg={not_your_turn:'เปลี่ยนตาเลือกแล้ว กำลังอัปเดต…',invalid:'เลือกตัวนี้ไม่ได้',sign_in:'กรุณาเข้าสู่ระบบด้วยบัญชีผู้เล่น',busy:'กรุณาลองอีกครั้ง',room:'ไม่พบห้องหรือห้องหมดอายุ',full:'ห้องหรือกระเป๋าเต็มแล้ว',active:'มีห้องค้างอยู่ กดเล่นต่อก่อน',team:'บันทึกทีมขึ้น Cloud ก่อนดวล',bank:'คลังข้อสอบต่างรุ่น กรุณาอัปเดตเกม',points:'BP ไม่พอ',opponent:'ยังไม่พบคู่แข่ง',invalid:'คำสั่งไม่ถูกต้อง',early:'รอเริ่มเทิร์นก่อน'};
function stop(){watch++;clearTimeout(poll);clearInterval(tick)}
function notice(t){if($('.tw-message'))$('.tw-message').textContent=t}
function isActiveMatch(){return !!(dlg?.open&&room&&room.status!=='finished')}
function close(){playing=false;leaving=false;sentOutCode='';finishedSoundCode='';stop();epoch++;room=null;busy=false;dlg?.close();dlg?.remove();dlg=null}
function rank(n){return n<1100?'Bronze':n<1300?'Silver':n<1500?'Gold':n<1700?'Platinum':'Master'}
function icon(m){return `<img src="${MINI_FALLBACK(m.id).replace('/pokemon/',m.shiny?'/pokemon/shiny/':'/pokemon/')}" alt="">`}
function species(m){return esc(_pokedexStatsDb?.[m.id]?.n||'#'+m.id)}
function frame(html,subtitle='ONLINE ARENA'){
  dlg.className='pk-pvp-hub tower-lobby';
  dlg.innerHTML=`<header><div><small>PLE · ${esc(subtitle)}</small><h2>Battle Tower</h2></div><button data-act="exit">${isActiveMatch()?(room.status==='waiting'?'ยกเลิกห้อง':'ยอมแพ้'):'ปิด ✕'}</button></header><section class="tw-body">${html}</section><div class="tw-message" role="status"></div>`;
  dlg.scrollTop=0;
}
function dot(p,seen=false){
  const id=pokemonCloudLogin()?.owner;
  if(!id)return;
  const k='tower.seen.'+id,at=p.logs?.[0]?.at||0;
  if(seen&&at)localStorage.setItem(k,String(at));
  document.getElementById('towerHub')?.classList.toggle('cc-ready',at>Number(localStorage.getItem(k)||0));
}
function peek(){
  const id=pokemonCloudLogin()?.owner;
  if(!id||id===peeked||!battleState.starterChosen)return;
  peeked=id;
  api.profile().then(r=>{if(r.ok&&id===pokemonCloudLogin()?.owner)dot(r.profile)});
}
PkGameBus.on('hud:sync',peek);
window.addEventListener('focus',()=>{if(!dlg?.open&&battleState.enabled){peeked='';peek()}});
function hub(){
  live=false;stop();room=null;
  const p=profile;
  frame(`<div class="tw-score">${[['ระดับ',rank(p.elo)],['ELO',p.elo],['ชนะ / แพ้',p.wins+' / '+p.losses],['เหรียญ',p.bp+' BP']].map(([a,b])=>`<div><small>${a}</small><strong>${b}</strong></div>`).join('')}</div>
  <button data-act="refresh">← กลับดวลสด · Live Lobby</button><nav>${[['play','สนามประลอง'],['logs','ป้องกันทีม'],['shop','ร้าน BP']].map(([k,t])=>`<button data-act="${k}" aria-pressed="${tab===k}">${t}${k==='logs'&&p.logs.length?' · '+p.logs.length:''}</button>`).join('')}</nav>
  ${p.resume?`<button class="tw-primary" data-act="resume">กลับเข้าห้อง ${esc(p.resume)}</button>`:''}
  ${tab==='play'?`${pvpScopeMarkup()}
  <div class="tw-pair"><article class="tw-ranked"><small>Ghost AI</small><h3>สู้กับทีมเพื่อน</h3><p>AI คุมทีมเพื่อนที่มี ELO ใกล้กัน ท้าดวลได้ตลอดวัน</p><b>สูงสุด 6 ตัว · Lv.50</b><button class="tw-primary" data-act="match">เริ่มดวล Ghost AI</button></article>
  <article><h3>ดวลสดกับผู้เล่น</h3><button data-act="refresh">เข้าล็อบบี้</button></article></div>
  <p>ใช้ตัวแรกตามลำดับทีม · เลือกท่า 15 วิ · ตอบโจทย์ไม่เกิน 30 วิ · ชนะ +25 BP แพ้เมื่อเล่นจนจบ +8 BP · ไม่เสีย HP ในด่านปกติ</p>`:
  tab==='logs'?p.logs.map(v=>`<article><b>${esc(v.name)}</b> · ${esc(v.result)} +${v.bp} BP <button data-act="match" data-val="${esc(v.id)}">ล้างตา</button></article>`).join('')||'<p>ยังไม่มีใครมาท้าทีมของคุณ</p>':
  `<div class="tw-shop">${Object.entries(shop).map(([id,price])=>{
    const item=MART_CATALOG.find(x=>x.id===id);if(!item)return '';
    return `<article>${pokemonMenuIcon(item.slug)}<b>${esc(item.name)}</b><small>มี ${battleState.bag[id]||0} ชิ้น</small><button data-act="buy" data-val="${id}" ${p.bp<price||battleState.bag[id]>=99||p.pending?'disabled':''}>แลก ${price} BP</button></article>`;
  }).join('')}</div>`}
  ${p.pending?'<button data-act="deliver">รับของที่ค้างส่งเข้ากระเป๋า</button>':''}`);
  if(tab==='play')bindPvpScope();
  if(tab==='logs')dot(p,true);
}
async function run(fn){
  if(busy||!dlg?.open)return;
  const session=epoch;
  if(pokemonCloudLogin()?.owner!==owner){close();return}
  busy=true;dlg.setAttribute('aria-busy','true');
  try{
    const res=await fn();
    if(session!==epoch||!dlg?.open)return;
    if(!owner||owner!==pokemonCloudLogin()?.owner){close();return}
    if(!res?.ok)throw Error(msg[res?.code]||'ติดต่อสนามไม่ได้ ลองเชื่อมต่ออีกครั้ง');
    notice('');
    if(res.rating)lobby(res);
    else if(res.cancelled)lobby(await liveCall('lobby_list'));
    else if(res.room)accept(res.room);
    else if(res.profile){profile={...res.profile,resume:res.resume};shop=res.shop;dot(profile);hub();if(res.note)notice(res.note)}
    else close();
  }catch(e){
    if(session!==epoch)return;
    if(!room||e.message===msg.room||e.message===msg.sign_in){stop();room=null;frame('<button data-act="refresh">โหลดสนามใหม่</button>')}
    else if(room.status==='finished'){room=null;frame('<button data-act="refresh">กลับสนาม</button>')}
    else {if(room.status==='battling'&&!playing){clearInterval(tick);tick=setInterval(clock,160)}schedule()}
    notice(e.message||'เชื่อมต่อไม่สำเร็จ');
  }finally{if(session===epoch){busy=false;dlg?.removeAttribute('aria-busy')}}
}
async function openHub(rival){
  if(dlg?.open||_battleCatchInProgress||_pendingEvolution)return;
  owner=pokemonCloudLogin()?.owner;tab='play';shown='';
  dlg=document.createElement('dialog');dlg.className='pk-pvp-hub';dlg.setAttribute('aria-label','Battle Tower');
  document.body.append(dlg);dlg.oncancel=e=>{e.preventDefault();exit()};
  dlg.onclose=()=>{if(dlg&&!dlg.open)close()};
  dlg.onkeydown=e=>{e.stopPropagation();
    if(isActiveMatch()&&!busy&&!playing&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      const k=['KeyT','KeyW','KeyE','KeyR'].indexOf(e.code);
      const b=room.phase==='plan'?(k>=0?$('[data-act=move][data-val="'+k+'"]'):e.code==='KeyA'?$('[data-act=best]'):null):/^[1-5]$/.test(e.key)?$('[data-act=answer][data-val="'+e.key+'"]'):null;
      if(b){e.preventDefault();b.click();return}
    }
    if(e.key==='Enter'&&e.target.id==='twCode')$('#twCode')?.nextElementSibling.click()};
  dlg.onclick=action;dlg.showModal();
  unlockAudio();
  const opened=dlg;
  frame('<p>กำลังโหลดหมวดข้อสอบ…</p>');
  try{await loadCatalog()}catch(_){if(dlg===opened)frame('<p>โหลดคลัง PvP ไม่สำเร็จ กรุณาเปิดใหม่</p>');return}
  if(dlg!==opened||!dlg.open)return;
  selection=[window.StudyHub.getActiveTopTag()||'CC','ALL','ALL','ALL'];
  if(!owner||!navigator.onLine){
    frame(pvpScopeMarkup()+'<p>ดูหมวดได้ก่อนเข้าสู่ระบบ · เข้าสู่ระบบและเชื่อมต่ออินเทอร์เน็ตเพื่อดวล</p>');
    bindPvpScope();return;
  }
  live=!rival;
  if(rival)return chooseRival(rival);
  refresh();
}
function chooseRival(rival){
  pendingRival=rival;
  frame(pvpScopeMarkup()+'<button class="tw-primary" data-act="confirmRival">เริ่มดวลกับทีมเพื่อน</button>');
  bindPvpScope();
}

async function ready(){
  const s=pokemonCloud;
  if(s?.working){
    notice('กำลังรอเซฟล่าสุด…');
    const until=Date.now()+9500;
    while(s.working&&dlg?.open&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,160));
  }
  if(!dlg?.open||!s||!pokemonCloudIsCurrent(s)||s.working||s.status!=='ready')throw Error('กรุณาลองอีกครั้ง');
  saveBattleState();
  if(!s.revision||pokemonCloudMeta(s.key)?.dirty){
    notice('กำลังบันทึกทีมล่าสุด…');
    const saved=await savePokemonCloudNow();
    if(!saved?.ok||saved.cloudLoaded||!pokemonCloudIsCurrent(s))throw Error('ตรวจสอบทีมและเซฟ Cloud แล้วลองอีกครั้ง');
  }
}
function start(op,rival){
  live=false;stop();
  notice('กำลังตรวจทีมก่อนดวล…');
  const scope=scopeRequest(),session=epoch;
  if(!matching().length)return notice('ยังไม่มีข้อสอบสำหรับการดวลในกลุ่มนี้');
  run(async()=>{await ready();if(epoch===session){notice('กำลังโหลดทีมคู่แข่ง…');return api.ranked(rival,scope.track,scope)}});
}
async function purchase(item){
  await ready();
  const res=item?await api.shop(item):await api.profile(),pending=res?.profile?.pending;
  if(!res?.ok||!pending||pokemonCloudLogin()?.owner!==owner)return res;
  if(battleState.towerReceipt!==pending.receipt){
    if((battleState.bag[pending.item]||0)>=99)return {...res,note:'กระเป๋าเต็ม โปรดใช้ของก่อนรับ'};
    battleState.bag[pending.item]=(battleState.bag[pending.item]||0)+1;
    battleState.towerReceipt=pending.receipt;
    saveBattleState();syncBattleModeUI();
  }
  const saved=await savePokemonCloudNow();
  if(!saved?.ok||saved.cloudLoaded)return {...res,note:'ตรวจสอบเซฟแล้วกดรับของค้างส่งอีกครั้ง'};
  return {...await api.profile(),note:'เพิ่มไอเทมเข้ากระเป๋าแล้ว'};
}
function exit(){
  if(!isActiveMatch())return close();
  if(busy||playing)return;
  if(room.status==='battling'&&!leaving){
    leaving=true;
    $('.tw-message').innerHTML=drafting(room)?'ยกเลิกห้องนี้ทั้งสองฝ่าย? <button data-act="quit">ออกจากห้อง</button> <button data-act="stay">อยู่ต่อ</button>':'ยอมแพ้และจบการดวล? <button data-act="quit">ยอมแพ้</button> <button data-act="stay">สู้ต่อ</button>';
    return;
  }
  leaving=false;
  const code=room.code;
  stop();notice('กำลังออกจากห้อง…');run(()=>live?liveCall('leave_room',{code}):api.leave(code));
}
function action(e){
  unlockAudio();
  const b=e.target.closest('[data-act]');if(!b)return;
  const {act,val}=b.dataset;
  if(act==='mute'){if(typeof toggleBattleMute==='function')toggleBattleMute();syncMuteBtn();return}
  if(act==='exit'){leaving=false;return exit()}
  if(playing)return;
  if(act==='quit')return exit();
  if(act==='stay'){leaving=false;notice('');return}
  if(busy)return;
  if(['play','shop','logs'].includes(act)){tab=act;hub();return}
  if(act==='pick')return pickDraft(+val);
  if(act==='refresh')return refresh();
  if(act==='legacy'){stop();notice('กำลังโหลดลีก…');live=false;tab='play';return run(api.profile)}
  if(act==='resumeLive'){stop();notice('กำลังกลับเข้าสนาม…');return run(()=>liveCall('room_state',{code:listing.activeRoomCode}))}
  if(['auto','private','join','lobby'].includes(act))return enter(act,val);
  if(act==='resume')return run(()=>api.pvpGetRoomState(profile.resume));
  if(act==='copy')return navigator.clipboard.writeText(room.code).then(()=>notice('คัดลอกรหัสแล้ว')).catch(()=>notice('รหัส '+room.code));
  if(act==='buy'||act==='deliver'){
    if(act==='buy'&&!confirm('แลก '+MART_CATALOG.find(x=>x.id===val).name+' ด้วย '+shop[val]+' BP?'))return;
    return run(()=>purchase(val));
  }
  if(act==='confirmRival')return start('match',pendingRival);
  if(act==='match')return $('#twTopTag')?start(act,val):chooseRival(val);
  if(!isActiveMatch()||room.locked[room.me])return;
  if(act==='lock')return lockPlan();
  if(act==='best')return best();
  if(act==='answer')answer=+val;
  if(act==='move'){move=+val;swap=-1}
  if(act==='swap')swap=+val;
  if(act==='submit')return onQuizAnswered({questionId:room.question,selection:answer});
  selections();
}

// Ranked rooms have one 45 s deadline. Keep the local lock across polls.
let rankedQuizEnd=0;
function limit(){return room.phase==='plan'?15:30}
function remaining(){return Math.ceil((room.start+45000-Date.now()-offset)/1000)}
function rankedQuiz(){
  rankedQuizEnd=Math.min(room.start+45000,Date.now()+offset+30000);
  room.phase='quiz';answer=0;stop();duel();schedule();
}
function seconds(){if(!live)return room.phase==="plan"?remaining()-30:Math.ceil((rankedQuizEnd-Date.now()-offset)/1000);return Math.ceil((room.start+limit()*1000-Date.now()-offset)/1000)}
function schedule(){
  clearTimeout(poll);
  if(!isActiveMatch()||playing)return;
  const id=++watch,code=room.code;
  poll=setTimeout(async()=>{
    if(id!==watch||!isActiveMatch())return;
    if(busy)return schedule();
    try{
      const res=live?await liveCall('room_state',{code}):await api.pvpGetRoomState(code);
      if(id!==watch||busy)return;if(owner!==pokemonCloudLogin()?.owner)return close();
      if(!res.ok||res.cancelled||res.room?.status==='cancelled'){
        if(res.cancelled||res.code==='room'||res.room?.status==='cancelled')return refresh();
        throw Error();
      }
      if(!leaving)notice('');accept(res.room);
    }catch{if(id===watch){notice('กำลังเชื่อมต่อใหม่…');schedule()}}
  },drafting(room)?Math.max(160,Math.min(850,draftLeft()+30)):live?1250:room.locked[room.me]||seconds()<=0?1900:Math.max(500,seconds()*1000));
}
function selections(){
  dlg.querySelectorAll('.tw-duel [data-val]').forEach(b=>{
    const n=+b.dataset.val,a=b.dataset.act;
    const selected=a==='swap'?swap===n:a==='answer'?answer===n:swap<0&&move===n;
    if(b.getAttribute('aria-pressed')!==String(selected))b.setAttribute('aria-pressed',String(selected));
    if(a==='move'||a==='answer')b.classList.toggle(a==='move'?'active':'selected',selected);
  });
  const lock=$('[data-act=lock]');
  if(lock){
    lock.disabled=seconds()<=0||seconds()>15;
    const me=room.sides[room.me];
    lock.textContent=swap>=0?'สลับเป็น '+me.team[swap].name:'ล็อกท่า · '+me.team[me.slot].moves[move][0];
  }
  const button=$('[data-act=submit]');
  if(button)button.disabled=playing||!answer||room.locked[room.me]||seconds()<=0||seconds()>limit();
}
function clock(){
  if(drafting(room))return draftClock();
  const el=$('#twTime');if(!el)return;
  const n=seconds();
  if(!live&&room.phase==='plan'&&n<=0){move=0;swap=-1;return rankedQuiz()}
  if(!live&&n<=0&&$('.phase-shade')){
    $('.phase-controls').innerHTML='<div class="phase-info">หมดเวลา · รอผลเทิร์นจากสนาม</div>';
  }
  const fuse=$('.tw-timer');
  const left=(!live&&room.phase!=='plan'?rankedQuizEnd:room.start+limit()*1000)-Date.now()-offset;
  const width=Math.min(100,Math.max(0,left/(10*limit())))+'%';
  if(!room.locked[room.me])fuse.firstElementChild.style.width=width;
  // The fuse moves continuously. Text and controls only change on a second or lock boundary.
  const state=[n,...room.locked].join(':');
  if(el._clockState===state)return;
  el._clockState=state;
  el.textContent=n>limit()?'เตรียมตัว':Math.max(0,n)+' วิ';
  el.classList.toggle('urgent',n<=10);
  fuse.classList.toggle('urgent',n<=5);
  fuse.classList.toggle('spent',n<=0||room.locked[room.me]||n>limit());
  if($('.quiz-seconds')){
    $('.quiz-seconds').textContent=el.textContent;
    $('.pk-question-deck').classList.toggle('danger',n<=5);
    $('.gba-deck').inert=n>30||n<=0;
    $('.gba-deck').style.visibility=n>30?'hidden':'';
  }
  $('.tw-signal').textContent=room.ghost?'Ghost AI':live&&room.phase==='plan'?(room.locked[1-room.me]?'คู่แข่งพร้อมแล้ว':'คู่แข่งเลือกท่า…'):room.locked[1-room.me]?'● คู่แข่งล็อกคำตอบแล้ว':'คู่แข่งกำลังคิดโจทย์…';
  selections();
}
function onQuizAnswered({questionId,selection}){
  if((!live&&room?.phase!=='quiz')||!isActiveMatch()||playing||busy||room.locked[room.me]||!selection||room.question!==questionId||seconds()>limit()||seconds()<=0)return;
  const cmd={code:room.code,turn:room.turn,question:questionId,choice:selection,move,swap};
  stop();notice('กำลังล็อกคำตอบ…');
  run(()=>live?liveCall('submit_turn',cmd):room.ghost?api.pvpReportRanked(cmd):api.pvpSubmitTurn(cmd));
}
const hues={Fire:'#ff8267',Water:'#76bbff',Grass:'#92eb87',Electric:'#ffdc58',Fairy:'#ffa2db',Ice:'#7cffff',Dragon:'#b091ff',Flying:'#b5caff',Rock:'#d6c272',Ground:'#efb070',Ghost:'#b59cfa',Fighting:'#ff9479',Poison:'#e590f8',Steel:'#b7d2ec',Bug:'#b3e55d',Dark:'#b6adca',Psychic:'#ff78b3'};
function paint(side,k,hp){
  const m=side.team[k],pct=Math.max(0,Math.min(100,hp*100/m.max));
  const i=room.sides.indexOf(side),hud=$('#hud'+i);
  hud.querySelector('.battle-poke-name').textContent=m.name;
  hud.querySelector('.battle-poke-lv').textContent='Lv.'+m.lv;
  hud.querySelector('.pk-hud-tags').innerHTML=pokemonTypeIcons(m,'battle-type-icon');
  hud.querySelector('.battle-hp-nums').textContent=hp+' / '+m.max;
  const bar=hud.querySelector('.battle-hp-fill');bar.style.width=pct+'%';
  bar.style.background=pct>50?'#53dc9c':pct>=20?'#ffd050':'#fb526d';
  hud.querySelector('.tw-dots').innerHTML=side.team.map((v,j)=>'<i class="'+((k===j?hp:v.hp)?'up':'out')+'"></i>').join('');
}
function unlockAudio(){
  try{if(typeof getBattleAudioContext==='function'){const c=getBattleAudioContext();if(c?.state==='suspended')c.resume().catch(()=>{})}}catch{}
  try{if(typeof preloadBattleSfx==='function')preloadBattleSfx()}catch{}
  try{if(typeof loadMoveAnimations==='function')loadMoveAnimations()}catch{}
}
function sfx(type){try{if(typeof playBattleSfx==='function')playBattleSfx(type)}catch{}}
function cry(id){try{if(id&&typeof playPokemonCry==='function')playPokemonCry(id)}catch{}}
function preloadTeamCries(r){
  if(!r?.sides)return;
  const ids=new Set();
  for(const s of r.sides){
    for(const m of (s.team||[]))if(m?.id)ids.add(m.id);
    for(const m of (s.roster||[]))if(m?.id)ids.add(m.id);
  }
  for(const id of ids){try{if(typeof preloadPokemonCry==='function')preloadPokemonCry(id)}catch{}}
}
function syncMuteBtn(){
  const b=$('#pvpMuteBtn');
  if(!b)return;
  const m=!!battleState?.muted;
  b.textContent=m?'🔇':'🔊';
  b.setAttribute('aria-pressed',String(!m));
  b.title=m?'เปิดเสียงต่อสู้':'ปิดเสียงต่อสู้';
}
function moveStyleFor(type,moveName){
  const dex=typeof MOVE_DEX!=='undefined'?MOVE_DEX[moveName]:null;
  if(dex?.style)return dex.style;
  const t=String(type||'Normal').toLowerCase();
  if(t==='fire')return 'fire';
  if(t==='electric')return 'bolt';
  if(['water','ice','psychic','dragon','fairy'].includes(t))return 'beam';
  if(['ghost','dark','poison'].includes(t))return 'shadow';
  return 'slash';
}
function actorCoords(sideIdx){
  const stage=$('.battle-stage'),actor=$('#actor'+sideIdx),img=actor?.querySelector('img');
  const isHome=sideIdx===room?.me;
  const fallback=isHome?{x:28,y:26}:{x:73,y:56};
  if(!stage)return fallback;
  const sr=stage.getBoundingClientRect();
  if(!sr.width||!sr.height)return fallback;
  const tr=(img&&img.getBoundingClientRect().width>4?img:actor)?.getBoundingClientRect();
  if(!tr||!tr.width||!tr.height)return fallback;
  const x=Math.max(8,Math.min(92,((tr.left+tr.width/2-sr.left)/sr.width)*100));
  const y=Math.max(8,Math.min(88,((sr.bottom-(tr.top+tr.height*0.55))/sr.height)*100));
  return {x:+x.toFixed(1),y:+y.toFixed(1)};
}
function spawnSwitchRingAt(sideIdx,kind){
  const layer=$('#pvpVfxLayer');if(!layer)return;
  const {x,y}=actorCoords(sideIdx);
  const ring=document.createElement('div');
  ring.className='switch-vfx-ring '+kind;
  ring.style.left=x+'%';
  ring.style.bottom=y+'%';
  layer.appendChild(ring);
  setTimeout(()=>ring.remove(),560);
  if(kind==='sendout'){
    [0,60,120,180,240,300].forEach(deg=>{
      const rad=deg*Math.PI/180;
      const sp=document.createElement('div');
      sp.className='catch-sparkle';
      sp.style.left=x+'%';
      sp.style.bottom=y+'%';
      sp.style.setProperty('--spark-glow',sideIdx===room?.me?'#7dd3fc':'#fda4af');
      sp.style.setProperty('--tx',Math.round(Math.cos(rad)*32)+'px');
      sp.style.setProperty('--ty',Math.round(Math.sin(rad)*32)+'px');
      sp.style.setProperty('--tx2',Math.round(Math.cos(rad)*54)+'px');
      sp.style.setProperty('--ty2',Math.round(Math.sin(rad)*54)+'px');
      layer.appendChild(sp);
      setTimeout(()=>sp.remove(),760);
    });
  }
}
function spawnSwitchBallAt(sideIdx){
  const layer=$('#pvpVfxLayer');if(!layer)return;
  const {x,y}=actorCoords(sideIdx);
  const ball=document.createElement('img');
  ball.className='switch-ball-fx'+(sideIdx===room?.me?'':' enemy');
  ball.src=typeof ITEM_ICON==='function'?ITEM_ICON('poke-ball'):'./assets/chaos_purple/items/poke-ball.png';
  ball.alt='';
  ball.style.setProperty('--ball-x',x+'%');
  ball.style.setProperty('--ball-y',y+'%');
  layer.appendChild(ball);
  setTimeout(()=>ball.remove(),400);
}
function popSendOut(sideIdx,monId,reduced){
  const img=$('#actor'+sideIdx+' img');
  if(img&&!reduced){
    img.classList.remove('recalling','anim-faint-drop','sendout-pop');
    void img.offsetWidth;
    img.classList.add('sendout-pop');
    setTimeout(()=>img.classList.remove('sendout-pop'),480);
  }
  if(!reduced)spawnSwitchRingAt(sideIdx,'sendout');
  sfx('heal');
  cry(monId);
}
function playSendOutEntry(r){
  const meIdx=r.me,foeIdx=1-r.me;
  const myMon=r.sides[meIdx]?.team[r.sides[meIdx].slot];
  const foeMon=r.sides[foeIdx]?.team[r.sides[foeIdx].slot];
  const reduced=pkReduced();
  const myImg=$('#actor'+meIdx+' img'),foeImg=$('#actor'+foeIdx+' img');
  if(!reduced){
    if(myImg)myImg.style.opacity='0';
    if(foeImg)foeImg.style.opacity='0';
    spawnSwitchBallAt(meIdx);
    sfx('launch');
    setTimeout(()=>{
      if(!dlg?.open||room?.code!==r.code)return;
      if(myImg)myImg.style.opacity='';
      popSendOut(meIdx,myMon?.id,false);
    },340);
    setTimeout(()=>{
      if(!dlg?.open||room?.code!==r.code)return;
      spawnSwitchBallAt(foeIdx);
      sfx('launch');
    },260);
    setTimeout(()=>{
      if(!dlg?.open||room?.code!==r.code)return;
      if(foeImg)foeImg.style.opacity='';
      popSendOut(foeIdx,foeMon?.id,false);
    },600);
  }else{
    sfx('launch');
    cry(myMon?.id);
    setTimeout(()=>{if(dlg?.open&&room?.code===r.code)cry(foeMon?.id)},420);
  }
}
function mount(i,k){
  const s=room.sides[i],m=s.team[k],actor=$('#actor'+i),img=actor?.querySelector('img');
  if(!actor||!img||!m)return;
  actor.getAnimations?.().forEach(an=>an.cancel());
  img.getAnimations?.().forEach(an=>an.cancel());
  img.classList.remove('anim-faint-drop','anim-hit-shake','anim-lunge-right','anim-lunge-left','recalling','sendout-pop');
  paint(s,k,m.hp);
  img.alt=m.name||species(m);
  setPokemonSpriteWithFallback(img,m.id,i===room.me,!!m.shiny,m.hp>0);
  img.hidden=!m.hp;
}
const wait=ms=>new Promise(done=>setTimeout(done,ms));
// Older ranked replies contain the actual move names and damage in ordered notes.
function rankedEvents(prev,next){
  const events=[],used=new Set(),slots=prev.sides.map(s=>s.slot);
  const notes=next.last.notes||[];
  for(const [side,s] of prev.sides.entries()){
    if(!notes.some(n=>n.startsWith(s.name+' สลับตัว')))continue;
    const slot=side===prev.me&&swap>=0?swap:next.sides[side].slot;
    if(slot!==s.slot&&s.team[slot]){
      slots[side]=slot;
      events.push({kind:'swap',side,slot,actorName:s.team[slot].name});
    }
  }
  for(const note of notes){
    for(const [side,s] of prev.sides.entries()){
      if(used.has(side)||!next.last.correct?.[side])continue;
      const mon=s.team[slots[side]],prefix=s.name+' · ';
      if(!note.startsWith(prefix))continue;
      const label=note.slice(prefix.length);
      const mv=mon.moves.find(([name])=>label===name||label.startsWith(name+' −')||label.startsWith(name+' -'));
      if(!mv)continue;
      const amount=label.slice(mv[0].length).match(/[−-](\d+) HP/);
      const targetSide=!amount&&mv[3]!=='status'?side:1-side;
      const targetHp=next.sides[targetSide].team[slots[targetSide]].hp;
      events.push({kind:amount?'attack':'support',side,targetSide,actorName:mon.name,moveName:mv[0],moveType:mv[1],
        damage:Number(amount?.[1]||0),targetHp});
      if(amount&&targetHp<=0){
        events.push({kind:'faint',side:targetSide,actorName:prev.sides[targetSide].team[slots[targetSide]].name});
        const nextSlot=next.sides[targetSide].slot;
        if(nextSlot!==slots[targetSide]&&next.sides[targetSide].team[nextSlot]?.hp>0){
          slots[targetSide]=nextSlot;
          events.push({kind:'swap',side:targetSide,slot:nextSlot,actorName:next.sides[targetSide].team[nextSlot].name});
        }
      }
      used.add(side);break;
    }
  }
  return events;
}
function pvpSprites(){
  return {battlePlayerSprite:$('.tw-actor.home img'),battleEnemySprite:$('.tw-actor.away img')};
}
function castMove(e,mon,duration){
  const layer=$('#pvpVfxLayer')||$('.battle-stage');
  if(!layer)return;
  const canvas=document.createElement('canvas');
  canvas.className='duel-fx';layer.append(canvas);
  const side=j=>j===room.me?'player':'enemy';
  const sprites=pvpSprites();
  const mv=mon?.moves?.find(m=>m[0]===e.moveName);
  const type=e.moveType||mv?.[1]||'Normal';
  const style=moveStyleFor(type,e.moveName);
  if(typeof spawnBattleVfx==='function'){
    spawnBattleVfx(side(e.targetSide),style,'',false,e.kind==='support',e.moveName,{layer,canvas,sprites,type,sourceSide:side(e.side),duration});
  }else if(typeof playShowdownCanvasAnim==='function'){
    const ok=playShowdownCanvasAnim(e.moveName,side(e.targetSide),style,{canvas,sprites,type,sourceSide:side(e.side),duration});
    if(!ok)canvas.remove();
  }
  setTimeout(()=>{if(canvas.isConnected)canvas.remove()},duration+220);
}
function spawnDamageFloat(targetSideIdx,text,isCrit,isHeal){
  const layer=$('#pvpVfxLayer');
  if(!layer||!text)return;
  const side=j=>j===room.me?'player':'enemy';
  if(typeof spawnBattleVfx==='function'){
    spawnBattleVfx(side(targetSideIdx),'slash',text,isCrit,isHeal,'',{layer,sprites:pvpSprites(),noVisual:true});
  }
}
async function replay(next,received){
  const prev=room,id=epoch,valid=()=>epoch===id&&room===prev;
  playing=true;
  preloadTeamCries(next);
  const slots=prev.sides.map(s=>s.slot);
  const fainted=[false,false];
  $('.tw-duel').inert=true;
  $('.tw-timer').classList.add('spent');
  const events=next.last.events?.length?next.last.events:rankedEvents(prev,next);
  verdict(next);
  const reduced=pkReduced();
  await wait(live?1650:1200);
  if(!valid())return;
  $('.phase-reveal').replaceChildren();
  const log=$('.tw-dialogue');
  const stage=$('.battle-stage');
  for(const e of events){
    if(!valid())return;
    const a=$('#actor'+e.side),aImg=a?.querySelector('img'),mon=prev.sides[e.side]?.team[slots[e.side]];
    if(!a||!mon)continue;
    const who=e.actorName||mon.name;
    if(e.kind==='swap'){
      const nextMon=prev.sides[e.side].team[e.slot]||next.sides[e.side].team[e.slot];
      if(!nextMon)continue;
      const wasAlive=!fainted[e.side]&&mon.hp>0&&slots[e.side]!==e.slot;
      if(wasAlive){
        log.textContent=e.side===prev.me?'กลับมาพักก่อนนะ '+mon.name+'!':prev.sides[e.side].name+' เรียก '+mon.name+' กลับ!';
        sfx('ball_absorb');
        if(!reduced){
          aImg?.classList.add('recalling');
          spawnSwitchRingAt(e.side,'recall');
        }
        await wait(reduced?140:320);if(!valid())return;
      }
      log.textContent=e.side===prev.me?'ไปเลย '+nextMon.name+'!':prev.sides[e.side].name+' ส่ง '+nextMon.name+' ลงสนาม!';
      sfx('launch');
      if(!reduced){
        if(aImg)aImg.style.opacity='0';
        spawnSwitchBallAt(e.side);
      }
      await wait(reduced?140:350);if(!valid())return;
      fainted[e.side]=false;
      slots[e.side]=e.slot;
      mount(e.side,e.slot);
      const freshImg=$('#actor'+e.side+' img');
      if(freshImg)freshImg.style.opacity='';
      popSendOut(e.side,nextMon.id,reduced);
      await wait(reduced?200:480);continue;
    }
    if(e.kind==='faint'){
      fainted[e.side]=true;
      log.textContent=who+' หมดสติ!';
      sfx('faint');
      if(!reduced&&aImg&&typeof triggerBattleAnim==='function')triggerBattleAnim(aImg,'anim-faint-drop',480);
      else if(aImg)aImg.hidden=true;
      await wait(reduced?220:520);continue;
    }
    if(e.kind==='miss'){
      const targetSide=e.targetSide??1-e.side;
      log.textContent=who+' ใช้ '+(e.moveName||'ท่าโจมตี')+' แต่โจมตีพลาด!';
      sfx('launch');
      cry(mon.id);
      if(!reduced&&aImg&&typeof triggerBattleAnim==='function')triggerBattleAnim(aImg,e.side===prev.me?'anim-lunge-right':'anim-lunge-left',380);
      await wait(200);if(!valid())return;
      spawnDamageFloat(targetSide,'MISSED!',false,false);
      await wait(340);continue;
    }
    if(!['attack','support'].includes(e.kind))continue;
    const hit={...e,targetSide:e.targetSide??(e.kind==='support'?e.side:1-e.side),moveName:e.moveName||mon.moves[e.move??0]?.[0]};
    const t=$('#actor'+hit.targetSide),tImg=t?.querySelector('img');
    if(!t)continue;
    const duration=live?860:720;
    log.textContent=who+' ใช้ '+hit.moveName+'!';
    const banner=document.createElement('span');banner.className='duel-cast';banner.textContent=hit.moveName;
    banner.style.setProperty('--element',hues[hit.moveType]||'#ffdc72');
    stage?.append(banner);
    // 0ms: Lunge + Launch/Heal SFX + Pokémon Cry + Normal-mode Move VFX
    sfx(e.kind==='support'?'heal':'launch');
    cry(mon.id);
    if(!reduced){
      if(aImg&&typeof triggerBattleAnim==='function')triggerBattleAnim(aImg,e.side===prev.me?'anim-lunge-right':'anim-lunge-left',420);
      try{castMove(hit,mon,duration)}catch(error){console.warn('Move effect',error)}
    }
    await wait(reduced?180:Math.round(duration*0.42));if(!valid())return;
    if(e.kind==='attack'){
      const strong=(e.effectiveness||1)>1;
      const isCrit=!!e.crit;
      const dmgLabel='-'+e.damage+(strong?' (2×)':e.effectiveness>0&&e.effectiveness<1?' (0.5×)':'')+(isCrit?' CRIT!':'');
      const logTail=' −'+e.damage+' HP'+(strong?' · แพ้ทาง!':'')+(isCrit?' · CRITICAL!':'')+(e.quick?' · QUICK!':'');
      log.textContent+=logTail;
      sfx(isCrit?'crit':'hit');
      if(!reduced){
        if(tImg&&typeof triggerBattleAnim==='function')triggerBattleAnim(tImg,'anim-hit-shake',440);
        if(e.damage>0&&typeof pkImpact==='function')pkImpact(isCrit,strong,stage,stage);
        const flash=document.createElement('i');flash.className='phase-hit';flash.style.setProperty('--hit',hues[hit.moveType]||'#ffe498');t.append(flash);setTimeout(()=>flash.remove(),490);
      }
      spawnDamageFloat(hit.targetSide,dmgLabel,isCrit||strong,false);
      const k=slots[hit.targetSide];
      const nextHp=e.targetHp??next.sides[hit.targetSide].team[k].hp;
      prev.sides[hit.targetSide].team[k].hp=nextHp;
      paint(prev.sides[hit.targetSide],k,nextHp);
    }else{
      const k=slots[hit.targetSide];
      const prevHp=prev.sides[hit.targetSide].team[k].hp;
      const nextHp=e.targetHp??next.sides[hit.targetSide].team[k].hp;
      const diff=nextHp-prevHp;
      sfx('heal');
      spawnDamageFloat(hit.targetSide,diff>0?'+'+diff+' HP':'BUFF!',false,true);
      prev.sides[hit.targetSide].team[k].hp=nextHp;
      paint(prev.sides[hit.targetSide],k,nextHp);
    }
    await wait(reduced?200:Math.round(duration*0.58)+180);banner.remove();
  }
  if(!valid())return;
  if(!events.length||!live){
    next.sides.forEach((side,j)=>paint(prev.sides[j],slots[j],side.team[slots[j]].hp));
    if(!events.length){log.textContent=next.last.notes?.join(' · ')||'ไม่มีท่าโจมตีในเทิร์นนี้';await wait(660)}
  }
  if(valid()){playing=false;next.now+=Date.now()-received;accept(next,true)}
}

// Use the story mode's move deck, type icons, quiz controls and HUD classes.
function planPanel(mon,me,foe){
  const buttons=mon.moves.map(([name,type,power],i)=>{
    const st=Object.hasOwn(TYPE_STYLE_MAP,type)?TYPE_STYLE_MAP[type]:TYPE_STYLE_MAP.Normal;
    const eff=getTypeMultiplier(type,foe);
    return `<button class="gba-move-pill" data-act="move" data-val="${i}" style="--mv-bg:${st.bg};--mv-text:${st.text};--mv-border:${st.border};--mv-active:${st.active}">
      <kbd class="pk-kbd pk-kbd-move">${'TWER'[i]}</kbd>
      <span class="pk-move-info"><span class="gba-move-pill-name">${esc(name)}</span>
      <span class="pk-move-type">${esc(type)}</span>${eff===1?'':`<span class="pk-effect">${+eff}×</span>`}</span>
      <span class="gba-move-pill-meta">พลัง<b>${+power}</b></span></button>`;
  });
  while(buttons.length<4)buttons.push('<span class="pk-free-slot" aria-hidden="true"></span>');
  const team=me.team.map((m,k)=>`<button class="pk-party-pip ${k===me.slot?'active':''} ${!m.hp?'fainted':''}" data-act="swap" data-val="${k}" ${k===me.slot||!m.hp?'disabled':''} aria-label="${esc(m.name)} HP ${+m.hp}/${+m.max}">${icon(m)}</button>`).join('');
  return `<div class="plan-dock"><div class="pk-battle-move-deck"><div class="pk-move-grid">${buttons.join('')}</div><button class="pk-auto-btn" data-act="best">เลือกท่าแรงสุด (A)</button></div>
    <div class="pk-stage-subbar">${team}</div><button class="gba-confirm-btn" data-act="lock"></button></div>`;
}
function paper(q){
  if(!q)return '<div class="phase-info">กำลังโหลดโจทย์…</div>';
  return `<div class="phase-shade"><section class="pk-question-deck">
    <header class="gba-q-meta"><div class="pk-question-title"><span class="pk-orb"></span>${esc(q.track)} · ${esc(q.category)}</div><strong class="quiz-seconds"></strong></header>
    <div class="gba-deck"><div class="gba-question-box"><div class="gba-q-text">${formatQuestionText(q.question)}</div></div>
    <div class="gba-action-panel"><div class="gba-moves-grid">${q.choices.map((c,k)=>`<button class="gba-move-btn" data-act="answer" data-val="${k+1}"><span class="gba-move-letter">${'กขคงจ'[k]}</span><span class="pk-choice-text">${formatChoiceText(c)}</span><kbd class="pk-kbd pk-kbd-choice">${k+1}</kbd></button>`).join('')}</div></div></div>
    <footer class="gba-confirm-row"><span>${live?'ถูก 100% · เร็วใน 8 วิ 120% · ผิด 50%':'ตอบถูกเพื่อออกท่า'}</span><button class="gba-confirm-btn" data-act="submit" disabled>ส่งคำตอบ</button></footer>
  </section></div>`;
}
function phaseView(r,me,q,result){
  const done=r.status==='finished',plan=r.phase==='plan',locked=r.locked[r.me];
  const foe=r.sides[1-r.me],mon=me.team[me.slot];
  const panels=done?`<div class="phase-end">${result}</div>`:locked?`<div class="phase-info">✓ ${plan?'ล็อกท่า':'ส่งคำตอบ'}แล้ว · รอคู่แข่ง…</div>`:plan?planPanel(mon,me,foe.team[foe.slot]):paper(q);
  dlg.className='phase-arena';
  dlg.innerHTML=`<div class="pk-game-shell tw-duel">
    <header class="pk-top-hud"><b>${done?'ผลการดวล':plan?'01 · เลือกท่า':'02 · ตอบโจทย์'} · เทิร์น ${+r.turn}</b><span class="tw-signal"></span><strong id="twTime"></strong><button class="pk-hud-btn pk-pvp-mute" id="pvpMuteBtn" data-act="mute" type="button"></button><button class="pk-hud-btn" data-act="exit">${done?'ปิด':'ยอมแพ้'}</button></header>
    <div class="tw-timer ${done?'spent':''}" aria-hidden="true"><i></i></div>
    <div class="pk-battle-column"><div class="battle-stage">
      ${r.sides.map((s,j)=>`<div class="battle-hud ${j===r.me?'player':'enemy'}" id="hud${j}">
       <div class="battle-hud-top"><span class="battle-poke-name"></span><span class="battle-poke-lv"></span></div>
       <div class="battle-hp-row"><span class="battle-hp-label">HP</span><div class="battle-hp-track"><div class="battle-hp-fill"></div></div></div>
       <div class="pk-hud-data"><div class="pk-hud-tags"></div><span class="battle-hp-nums"></span></div>
       <div class="side-name">${esc(s.name)}<div class="tw-dots"></div></div></div>
       <div id="actor${j}" class="tw-actor ${j===r.me?'home':'away'}"><img alt=""></div>`).join('')}
      <div class="battle-vfx-layer" id="pvpVfxLayer"></div>
      <div class="phase-reveal" aria-live="polite"></div></div>
      <footer class="duel-footer"><div class="duel-log tw-dialogue">${esc(done?r.last?.notes?.join(' · '):plan?'เลือกท่าแล้วกดล็อก · หมดเวลาใช้ท่าแรก':'ตอบก่อนหมดเวลาเพื่อออกท่า')}</div></footer></div>
    <div class="phase-controls">${panels}</div></div><div class="tw-message" role="status"></div>`;
  syncMuteBtn();
  preloadTeamCries(r);
  mount(0,r.sides[0].slot);mount(1,r.sides[1].slot);
  if(!done&&r.turn===1&&sentOutCode!==r.code){
    sentOutCode=r.code;
    playSendOutEntry(r);
  }
  if(done){
    resultSparks($('.tw-result:not(.draw)'));
    if(finishedSoundCode!==r.code){
      finishedSoundCode=r.code;
      sfx(r.winner===r.me?'victory':'faint');
    }
  }
  else{clock();tick=setInterval(clock,160)}
}
function lockPlan(){
  if(room.phase!=='plan'||seconds()>15||seconds()<=0||busy||playing||room.locked[room.me])return;
  if(!live)return rankedQuiz();
  stop();notice('กำลังส่งท่า…');run(()=>liveCall('lock_move',{code:room.code,turn:room.turn,move,swap}));
}
function best(){
  const me=room.sides[room.me],foe=room.sides[1-room.me];
  const powers=me.team[me.slot].moves.map(([,type,power])=>power*getTypeMultiplier(type,foe.team[foe.slot]));
  move=powers.indexOf(Math.max(...powers));swap=-1;selections();
}
function resultSparks(el){
  if(!el||pkReduced())return;
  const win=el.matches('.pass,.won');
  for(let i=0;i<(win?22:10);i++){
    const p=document.createElement('i'),angle=i*2.4;
    const x=Math.cos(angle)*(48+i%4*14),y=Math.sin(angle)*(38+i%5*10);
    p.className='duel-spark';
    p.style.background=(win?['#fff6b8','#ffca3e','#68ffd6']:['#ff8c68','#fa546d'])[i%(win?3:2)];
    el.append(p);
    p.animate([{opacity:0,transform:'scale(.3)'},{opacity:1,offset:.22},{opacity:0,transform:`translate(${x}px,${win?y:y+72}px) rotate(${i*63}deg) scale(.6)`}],
      {duration:win?980:690,delay:190+i%4*48,easing:'ease-out'}).onfinish=()=>p.remove();
  }
}
function verdict(next){
  const last=next.last,box=$('.phase-reveal');
  $('.phase-controls').replaceChildren();
  $('.pk-top-hud b').textContent='03 · เปิดผลการดวล';
  $('.tw-signal').textContent='';$('#twTime').textContent='';
  $('.tw-dialogue').textContent=last.answer?'เฉลย '+('กขคงจ'[last.answer-1]||'')+'  '+(battleQuestion(room.question)?.choices?.[last.answer-1]||''):'ผลการดวล';
  const myV=last.verdicts?.[room.me],myOk=myV?.correct??last.correct?.[room.me];
  sfx(myOk?'heal':'wrong');
  box.innerHTML=[room.me,1-room.me].map(j=>{
    const x=last.verdicts?.[j],ok=x?.correct??last.correct?.[j],timeout=x&&!x.choice;
    const label=timeout?'หมดเวลา':ok?'ตอบถูก':ok===false?'ตอบผิด':'จบเทิร์น';
    const detail=x?.swap?'สลับตัว':x?.power!=null?(x.power===120?'ตอบไว · ':'')+Number(x.power)+'%':x?.choice?'ข้อ '+('กขคงจ'[x.choice-1]||''):'';
    return `<div class="${ok?'pass':'fail'}"><small>${j===room.me?'คุณ':esc(room.sides[j].name)}</small><em>${timeout?'⌛':ok?'✓':'×'}</em><b>${label}</b><strong>${detail}</strong></div>`;
  }).join('');
  box.querySelectorAll('.pass,.fail').forEach(resultSparks);
}

function duel(){
  const r=room,i=r.me,me=r.sides[i],locked=r.locked[i],q=battleQuestion(r.question),done=r.status==='finished';
  const score=r.last?.scoreSummary;
  const points=score?{delta:score.deltas[i],reward:score.rewards[i],elo:score.elos?.[i],bp:score.bps?.[i]}:r.score;
  const result=done?`<article class="tw-result ${r.winner<0?'draw':r.winner===i?'won':'lost'}" ><small>${r.forfeit?'ยุติการแข่งขัน':'จบการแข่งขัน'}</small><h3>${r.winner<0?'เสมอ':r.winner===i?'ชนะการดวล':'พ่ายแพ้'}</h3>${points?`<div><strong>${points.delta>0?'+':''}${+points.delta}</strong> ELO · <strong>+${+points.reward}</strong> BP</div><p>${+points.elo} ELO · ${+points.bp} BP</p>`:''}<button data-act="${live?'refresh':'legacy'}" class="tw-primary">กลับสนาม</button></article>`:'';
  return phaseView(r,me,q,result);
}
// Draft state and deadlines come from pvp-phases. In versus, start is the future battle start.
function drafting(r){
  return live && r?.status==='battling' && +r.size===3 && r.draft && ['draft','versus'].includes(r.phase);
}
function draftLeft(){
  return room.start+(room.phase==='draft'?room.draft.pickMs:0)-Date.now()-offset;
}
function draftClock(){
  const left=draftLeft(), timer=$('#draftTime');
  if(timer){
    const label=String(Math.max(0,Math.ceil(left/1000)));
    if(timer.textContent!==label)timer.textContent=label;
    if(left<=0)dlg.querySelectorAll('[data-act=pick]').forEach(b=>b.disabled=true);
  }
  if(room.phase==='versus' && $('.draft-board') && (performance.now()>=Number(dlg.dataset.revealAt)||left<950))versusScene();
}
function pickDraft(idx){
  if(!drafting(room)||room.phase!=='draft'||leaving||room.me!==room.draft.activeSide||draftLeft()<=0||
     !room.sides[room.me].roster[idx]||room.draft.picks.some(p=>p.side===room.me&&p.rosterIdx===idx))return;
  stop();notice('กำลังยืนยันตัวเลือก…');
  run(()=>liveCall('draft_pick',{code:room.code,rosterIdx:idx}));
}
function draftName(m){return esc(m.name||_pokedexStatsDb?.[m.id]?.n||'#'+m.id)}
function versusScene(){
  const row=i=>`<div class="vs-row"><strong>${esc(room.sides[i].name)}<small>${+room.sides[i].elo} ELO</small></strong>
    ${room.sides[i].team.map(m=>`<div class="vs-card">${icon(m)}<b>${draftName(m)}</b></div>`).join('')}</div>`;
  $('.draft-board').outerHTML=`<div class="vs-scene">${row(room.me)}<em>VS</em>${row(1-room.me)}</div>`;
  sfx('victory');
  cry(room.sides[room.me]?.team?.[0]?.id);
}
function draftView(previous){
  const {me,sides,draft:d}=room, mine=d.activeSide===me;
  const side=i=>{
    const s=sides[i],next=d.activeSide===i;
    return `<section class="draft-side ${next?'picking':''}">
      <header>${esc(s.name)} <small>${i===me?'คุณ':'คู่แข่ง'} · ${+s.elo} ELO</small></header>
      <div class="draft-slots">${[0,1,2].map(k=>{
        const m=s.team[k],fresh=m&&k>=(previous?.sides[i].team.length??Math.max(0,s.team.length-1));
        return `<div class="draft-slot ${fresh?'land':''} ${next&&k===s.team.length?'target':''}">
          <div class="draft-pad">${m?icon(m):k+1}</div>${fresh?'<i></i>':''}
          <b>${m?draftName(m):k===0?'ตัวนำ':'ช่อง '+(k+1)}</b><small>${m?esc(m.types?.join(' / ')):''}</small></div>`;
      }).join('')}</div></section>`;
  };
  const choices=sides[me].roster.map((m,i)=>{
    const p=d.picks.find(p=>p.side===me&&p.rosterIdx===i);
    return `<button data-act="pick" data-val="${i}" ${p||!mine?'disabled':''}>${icon(m)}
      <b>${draftName(m)}</b><small>${p?'✓ ช่อง '+(p.slotIdx+1):esc(m.types?.join(' / '))}</small></button>`;
  }).join('');
  dlg.className='phase-arena draft-arena';
  dlg.dataset.revealAt=String(performance.now()+(previous?870:0));
  dlg.innerHTML=`<div class="draft-board">
    <header><b>3v3 <span>· DRAFT</span></b><strong role="status">${d.done?'ทีมพร้อมแล้ว':mine?'ตาคุณเลือก':'รอคู่แข่งเลือก'} <time id="draftTime"></time></strong><button data-act="exit">ออก</button></header>
    <div class="draft-stage">${side(me)}<em>VS</em>${side(1-me)}</div>
    <footer>เลือกทีละตัว · ตัวแรกลงก่อน · หมดเวลาเลือกให้อัตโนมัติ<div class="draft-deck">${choices}</div></footer>
    </div><div class="tw-message" role="status"></div>`;
  preloadTeamCries(room);
  const landed=[];
  for(const i of [0,1]){
    const prevLen=previous?.sides?.[i]?.team?.length??Math.max(0,sides[i].team.length-1);
    for(let k=prevLen;k<sides[i].team.length;k++)if(sides[i].team[k])landed.push(sides[i].team[k]);
  }
  if(landed.length){
    const code=room.code,step=d.step;
    sfx('launch');
    setTimeout(()=>{
      if(!dlg?.open||room?.code!==code||room?.draft?.step!==step)return;
      sfx('heal');
      cry(landed[landed.length-1].id);
    },490);
  }
  draftClock();tick=setInterval(clock,120);
}
function accept(next,replayed=false){
  if(drafting(next)){
    const prev=drafting(room)&&room.code===next.code?room:null;
    room=next;offset=next.now-Date.now();
    if(prev&&prev.phase===next.phase&&prev.draft.step===next.draft.step&&prev.draft.activeSide===next.draft.activeSide)draftClock();
    else {stop();leaving=false;draftView(prev)}
    schedule();return;
  }
  if(!live&&next.status==='battling'){
    const continuing=room?.code===next.code&&room.turn===next.turn&&room.status==='battling';
    next.phase=continuing?room.phase:next.start+15000>next.now?'plan':'quiz';
    if(!continuing&&next.phase==='quiz')rankedQuizEnd=next.start+45000;
    for(const side of next.sides)for(const m of side.team)m.name ||= _pokedexStatsDb?.[m.id]?.n||'#'+m.id;
  }
  const same=room?.code===next.code&&room.status===next.status&&room.turn===next.turn&&room.phase===next.phase;
  if(same&&(next.status==='waiting'||next.locked[next.me]===room.locked[room.me])){
    room=next;offset=next.now-Date.now();clock();schedule();return;
  }
  stop();
  if(!replayed&&room?.status==='battling'&&room.code===next.code&&next.last?.turn===room.turn&&((!live&&next.last.correct)||next.last.verdicts||next.last.events?.length)){
    const received=Date.now();replay(next,received).catch(err=>{console.warn("Battle replay",err);if(dlg?.open&&room?.code===next.code){playing=false;next.now+=Date.now()-received;accept(next,true)}});return;
  }
  leaving=false;room=next;offset=next.now-Date.now();answer=0;move=0;swap=-1;
  if(room.status==='waiting'){
    const auto=room.mode==='matchmaking';
    frame(`<article class="tw-wait" id="twWaiting"><small>${auto?'AUTO MATCH':room.mode==='lobby'?'ห้องเปิดใน Lobby':'ส่งรหัสนี้ให้เพื่อน'}</small>${auto?'':`<h3>${esc(room.code)}</h3><button data-act="copy">คัดลอกรหัส</button>`}<p>${+room.size} vs ${+room.size} · ${room.flat?'Lv.50':'เลเวลจริง'} · ${esc(scopeText(room.scope,room.track))}</p>${auto?'กำลังหาคู่แข่ง…':'รอผู้เล่นเข้าห้อง…'}</article>`);
  }else{
    duel();
    if(live&&room.status==='finished'&&!room.last?.scoreSummary){
      const pending=room;
      setTimeout(async()=>{try{const res=await liveCall('room_state',{code:pending.code});if(room===pending&&res.room?.last?.scoreSummary){room=res.room;duel()}}catch{}},1600)
    }
  }
  schedule();
}
return {openHub,isActiveMatch,onQuizAnswered};
})();
