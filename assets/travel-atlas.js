// Paint a seeded pixel landscape at map resolution. Panning and zooming only
// transform the finished image, leaving the interactive destinations in HTML.
function paintAtlas(canvas, points, region) {
  const world = region === -1;
  let seed = 863 + (region+1)*349;
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
  const ctx = canvas.getContext('2d');
  const W=480, H=320;
  const noise = Float32Array.from({length:256*256},()=>random()-.5);
  function sample(x,y,scale) {
    x/=scale; y/=scale;
    const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
    const i=256*v+u;
    return (noise[i]*(1-a)+noise[i+1]*a)*(1-b)+(noise[i+256]*(1-a)+noise[i+257]*a)*b;
  }
  const hills=points.map(([x,y])=>[x/2,y/2,world?50+random()*13:79+random()*20]);
  if (!world) {
    for (let i=1;i<points.length;i++) {
      const a=hills[i-1],b=hills[i];
      hills.push([(a[0]+b[0])/2,(a[1]+b[1])/2,54+random()*21]);
    }
  }
  const woods=[], peaks=[], ships=[];
  const palette = [
    ['#c6e584','#9fd96c','#86ca66','#63b762'],
    ['#e8dd8e','#c6d468','#a7c760','#88b759'],
    ['#afeb99','#80d982','#64c677','#4bb26a'],
    ['#e1f4da','#bedcc3','#9ccbb1','#77aca1']
  ][[0,1,2,3,0,1,2,0,1][region] || 0];
  const dot=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h)};
  const height=new Float32Array(W*H);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    let d=-200;
    for(const [a,b,r] of hills) d=Math.max(d,r-Math.sqrt((x-a)**2+((y-b)*1.2)**2));
    const f=sample(x,y,28)*38+sample(x,y,11)*17+sample(x,y,4)*7;
    d=Math.min(d+f,Math.min(x,y,W-x,H-y)-9+f*.52);
    height[y*W+x]=d;
    const h=sample(x,y,19)+sample(x,y,6)*.29;
    let c=d<-47?'#2485c4':d<-32?'#309ad4':d<-19?'#34aedc':d<-9?'#48c9e7':
      d<-4?'#79dfeb':d<-2?'#e2fffb':d<0?'#bf9161':d<4?'#f8dc91':d<6?'#f9edac':
      palette[Math.max(0,Math.min(3,Math.floor(1.6+h*4+random()*.3)))];
    if(y>4&&d<0&&height[(y-4)*W+x]>=0) c=d<-2?'#866352':'#ae8058';
    dot(x,y,1,1,c);
    if(d<-9&&random()<.005) ships.push([x,y]);
    if(d>10&&h>.07&&random()<.04) woods.push([x,y]);
    if(d>18&&h<-.16&&random()<.0038) peaks.push([x,y]);
    if(d>9&&random()<.032) dot(x,y,2,1,random()<.5?'#ffffff40':'#387f6633');
  }
  for(const [x,y] of ships) {
    dot(x,y,4,1,'#c2f7ff99');dot(x+3,y-1,3,1,'#d0ffff88');
    if(random()<.055 && x>12 && y>20) {
      dot(x-2,y-3,10,2,'#27436c');dot(x,y-1,6,1,'#153b5a');
      dot(x+2,y-12,1,10,'#293c5c');
      for(let i=0;i<7;i++) dot(x+1-Math.floor(i/2),y-11+i,1+Math.floor(i/2),1,'#fff7de');
      dot(x+3,y-11,4,2,'#ff6656');
    }
  }
  const clear=(x,y)=>hills.slice(0,points.length).every(([a,b])=>(x-a)**2+(y-b)**2>460);
  for(const [x,y] of peaks) {
    if(!clear(x,y))continue;
    const n=11+Math.floor(random()*15);
    for(let j=0;j<n;j++){
      const w=Math.floor(j*.82),l=x-w;
      dot(l,y-n+j,2*w+2,2,'#615773');
      dot(l+1,y-n+j,w+1,1,j<6?'#fffdf2':'#c79a71');
      dot(x+1,y-n+j,w,1,j<5?'#cadce8':'#90717a');
      if(j>7)dot(l+3,y-n+j,Math.floor(j*.24),1,'#ebbb82');
    }
  }
  for(const [x,y] of woods){
    if(!clear(x,y))continue;
    const pine=region===3||region===7;
    dot(x-3,y,9,2,'#387b6588');dot(x-1,y-3,3,4,'#624b43');
    for(let j=0;j<9;j++){
      const w=pine?Math.floor(j/2):[1,3,3,4,4,4,4,3,2][j];
      dot(x-w,y-10+j,2*w+1,1,'#216650');
      if(j>0&&j<8)dot(x-w+1,y-10+j,w+1,1,j<3?'#9dde69':'#46a857');
    }
  }
  function house(x,y,roof) {
    dot(x-1,y-1,14,3,'#547552');dot(x-1,y-8,12,9,'#563e4a');dot(x,y-7,10,7,'#fff0ba');
    dot(x+4,y-4,3,5,'#664653');dot(x+1,y-5,2,2,'#50b0cd');dot(x+8,y-5,2,2,'#50b0cd');
    for(let i=0;i<6;i++){
      dot(x-i+2,y-13+i,6+i*2,2,'#553f54');
      dot(x-i+3,y-13+i,4+i*2,1,i===0?'#ffdaa4':roof);
    }
  }
  hills.slice(0,points.length).forEach(([x,y],i)=>{
    const color=['#e85f42','#5074cd','#eb9b36','#a96ec4'][(i+region+1)%4];
    house(x-19,y+2,color);house(x+4,y-6,color);house(x+12,y+5,color);
  });
}

const travelAtlas = (() => {
  const el=id=>document.getElementById(id);
  const dialog=el('battleFlyModal'), surface=el('atlasSurface'), plane=el('atlasPlane');
  const pins=el('atlasPins'), info=el('atlasInfo'), select=el('atlasRegion');
  const worldPoints=[[143,478],[375,505],[621,485],[817,380],[528,300],[230,293],[116,125],[445,112],[768,123]];
  const routePoints=[[150,474],[372,489],[612,493],[813,354],[569,299],[276,301],[190,114],[587,116]];
  const state={region:0,selected:0,zoom:1,x:0,y:0,points:[],stops:[]};
  let current, latest, unlocked;
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

  function open() {
    if(dialog.open)return;
    recordCurrentZoneUnlocked();
    const r=battleState.regionIdx%BATTLE_REGIONS.length;
    latest=r+':'+Math.min(battleState.cityIdx,BATTLE_REGIONS[r].cities.length-1);
    current=battleState.worldLeague.playing?null:battleState.flyZoneId||latest;
    unlocked=new Set(getBattleFlyDestinations());
    el('btnFlyReturnLatest').hidden=!battleState.flyZoneId&&!battleState.worldLeague.playing;
    el('btnFlyWorldLeague').hidden=!battleState.starterChosen||countClearedPokemonRegions()!==BATTLE_REGIONS.length;
    el('btnFlyWorldLeague').textContent=battleState.worldLeague.run?'เล่นลีกโลกต่อ':'ลีกโลก';
    select.innerHTML='<option value="-1">ทุกภูมิภาค</option>'+BATTLE_REGIONS.map((r,i)=>`<option value="${i}">${r.name}</option>`).join('');
    el('atlasMissing').checked=false;
    dialog.showModal();
    locate();
  }
  function locate() {
    const [r,c]=(current||latest).split(':').map(Number);
    draw(r,c);
  }
  function stop(r,c) {
    const reg=BATTLE_REGIONS[r],city=reg.cities[c],key=r+':'+c;
    const progress=getPokemonRegionProgress(r);
    const pool=getZoneWildPool(r,city.biome);
    const caught=pool.filter(p=>battleState.caughtMap[p.id]).length;
    return {reg,city,key,r,c,progress,pool,caught,canFly:unlocked.has(key),
      cleared:progress?.badges?.includes(city.gym.badge)||progress?.cleared,here:key===current};
  }
  function draw(region,chosen) {
    const world=region===-1;
    state.region=region;
    const progress=getPokemonRegionProgress(region);
    state.stops=world?BATTLE_REGIONS.map((reg,r)=>{
      const c=current?.startsWith(r+':')?Number(current.split(':')[1]):Math.min(getPokemonRegionProgress(r)?.cityIdx||0,reg.cities.length-1);
      const node=stop(r,c);
      node.cleared=node.progress?.cleared;
      return node;
    }):BATTLE_REGIONS[region].cities.map((_,i)=>stop(region,i));
    state.points=world?worldPoints:routePoints.map(([x,y],i)=>{
      const dx=region?Math.round(Math.sin(i*17+region)*41):0;
      return [region%2?960-x+dx:x+dx, y+(region?Math.round(Math.cos(i*9+region)*33):0)];
    });
    const first=chosen??(world?Number((current||latest).split(':')[0]):Math.min(progress?.cityIdx||0,state.stops.length-1));
    el('battleFlySubtitle').textContent=world?'แผนที่โลก · 9 ภูมิภาค':
      BATTLE_REGIONS[region].name+' · เข็มกลัด '+(progress?.badges?.length||0)+' / '+state.stops.length;
    el('atlasWorld').setAttribute('aria-pressed',String(world));
    select.value=region;
    paintAtlas(el('atlasTerrain'),state.points,region);
    el('atlasRoads').innerHTML=state.points.slice(1).map(([x,y],i)=>{
      const [a,b]=state.points[i],bow=i%2?45:-45;
      const d=`M${a} ${b} Q${(x+a)/2} ${(y+b)/2+bow} ${x} ${y}`;
      const done=state.stops[i+1].canFly;
      return `<g class="${world?'sea-route':done?'open-route':'future-route'}"><path d="${d}"/><path d="${d}"/></g>`;
    }).join('');
    pins.innerHTML=state.stops.map((s,i)=>{
      const [x,y]=state.points[i];
      const label=world?s.reg.name:s.city.name;
      const status=s.here?'อยู่ที่นี่':s.cleared?'ผ่านแล้ว':s.canFly?'เดินทางได้':'ยังล็อก';
      const icon=s.canFly?(s.cleared?'✓':world?'◆':i+1):'<svg viewBox="0 0 20 20"><rect x="3" y="8" width="14" height="11" rx="3" fill="currentColor"/><path d="M6 9V6a4 4 0 0 1 8 0v3" stroke="currentColor" fill="none" stroke-width="2.5"/></svg>';
      return `<button class="atlas-pin ${s.here?'here':s.cleared?'cleared':s.canFly?'open':'locked'}" data-stop="${i}" type="button"
        style="left:${x/9.6}%;top:${y/6.4}%" aria-label="${label} · ${status}">
        ${s.here?'<em>คุณอยู่ที่นี่</em>':''}<i>${icon}</i><b>${label}</b></button>`;
    }).join('');
    filterStops();
    fit();
    choose(first,false);
  }
  function filterStops(){
    const missing=el('atlasMissing').checked;
    let matches=0;
    state.stops.forEach((s,i)=>{
      const match=state.region===-1?s.reg.cities.some((city,c)=>unlocked.has(s.r+':'+c)&&getZoneWildPool(s.r,city.biome).some(p=>!battleState.caughtMap[p.id])):
        s.canFly&&s.caught<s.pool.length;
      if(match)matches++;
      pins.children[i].hidden=missing&&!match;
    });
    el('atlasNotice').hidden=!missing||matches>0;
  }
  function choose(index,recenter=true) {
    if(!pins.children[index]||pins.children[index].hidden)index=[...pins.children].findIndex(b=>!b.hidden);
    state.selected=index;
    for(const b of pins.children)b.setAttribute('aria-pressed',String(Number(b.dataset.stop)===index));
    if(index<0){
      info.innerHTML='<div class="atlas-empty">ไม่มีจุดหมายที่ตรงกับตัวกรอง<button type="button" id="atlasReset">แสดงทุกเมือง</button></div>';
      el('atlasReset').onclick=()=>{el('atlasMissing').checked=false;filterStops();choose(0)};
      return;
    }
    if(recenter&&state.zoom>1)center(index);
    const s=state.stops[index], world=state.region===-1;
    const {reg,city,r,c,key,progress,pool,caught,canFly}=s;
    const mainHere=r===battleState.regionIdx&&!battleState.flyZoneId&&!battleState.worldLeague.playing;
    const resume=Math.min(progress?.cityIdx||0,reg.cities.length-1);
    const canResume=c===resume||c===0;
    const story=mainHere?'เส้นทางปัจจุบัน':progress?.cleared?'กลับภูมิภาคนี้':progress?'เล่นเส้นทางต่อ':'เริ่มเส้นทาง';
    const artwork=getBattleFlyArtwork(city,r,c);
    const tag=world?'ภูมิภาค '+(r+1):s.here?'อยู่ที่นี่':s.cleared?'ผ่านยิมแล้ว':canFly?'เปิดให้สำรวจ':'ยังไม่ปลดล็อก';
    const preview=pool.slice(0,5).map(({id})=>`<img src="${MINI_FALLBACK(id)}" alt="" title="${escapeHtml(_pokedexStatsDb?.[id]?.n||'#'+id)}">`).join('');
    info.innerHTML=`<div class="atlas-photo" style="background-image:linear-gradient(transparent 35%,#071b39ed),url('./images/battle_bg/${artwork}')">
      <span>${tag}</span><strong>${world?reg.name:city.name}</strong></div>
      <div class="atlas-details">
        <div class="atlas-gym"><img src="images/gym_badges/${reg.name.toLowerCase()}-${c+1}.webp" alt="">
          <div><b>${world?city.name:city.gym.badge}</b><small>${world?'เข็มกลัด '+(progress?.badges?.length||0)+' / '+reg.cities.length:'ยิม '+city.gym.leader+' · '+city.gym.type}</small></div></div>
        ${canFly?`<div class="atlas-count">จับแล้ว <b>${caught} / ${pool.length}</b></div>
          <progress max="${pool.length||1}" value="${caught}"></progress>
          <div class="atlas-preview">${preview}</div>
          <small>${(BIOME_TYPES_MAP[city.biome]||['Normal']).slice(0,3).join(' · ')}</small>`:
          `<p>ผ่านยิมที่ ${reg.cities[c-1]?.name||reg.name} เพื่อปลดล็อกเมืองนี้</p>`}
      </div>
      <div class="atlas-actions">
        ${world?'<button type="button" class="gold" id="atlasEnter">ดูเส้นทางในภูมิภาค →</button>':''}
        ${canFly&&canResume&&!mainHere?`<button type="button" class="${world?'':'gold'}" onclick="flyToZone('${key}')">${story}${resume!==c?' · '+reg.cities[resume].name:''}</button>`:''}
        ${canFly?`<button type="button" class="${world||canResume&&!mainHere?'':'gold'}" ${battleState.flyZoneId===key?'disabled':''} onclick="flyToZone('${key}',true)">${battleState.flyZoneId===key?'กำลังสำรวจ':'✈ บินไปสำรวจ'}</button>
          <button type="button" onclick="openFlyPokemonModal('${key}')">ดู Pokémon (${pool.length})</button>`:''}
      </div>`;
    if(world)el('atlasEnter').onclick=()=>draw(r,c);
  }
  function position(){
    const xLimit=Math.max(0,(plane.offsetWidth*state.zoom-surface.clientWidth)/2);
    const yLimit=Math.max(0,(plane.offsetHeight*state.zoom-surface.clientHeight)/2);
    state.x=clamp(state.x,-xLimit,xLimit);
    state.y=clamp(state.y,-yLimit,yLimit);
    plane.style.transform=`translate(${state.x}px,${state.y}px) scale(${state.zoom})`;
    plane.style.setProperty('--pin-scale',Math.max(.6,1/Math.sqrt(state.zoom)));
    el('atlasMinus').disabled=state.zoom<=1;
    el('atlasPlus').disabled=state.zoom>=3;
  }
  function center(i){
    const [x,y]=state.points[i];
    state.x=(.5-x/960)*plane.offsetWidth*state.zoom;
    state.y=(.5-y/640)*plane.offsetHeight*state.zoom;
    position();
  }
  function fit(){
    const width=Math.min(surface.clientWidth,surface.clientHeight*1.5);
    plane.style.width=width+'px';
    plane.style.height=width/1.5+'px';
    state.zoom=1;state.x=state.y=0;position();
  }
  function zoom(value,x=0,y=0){
    const next=clamp(value,1,3);
    state.x=x-(x-state.x)*next/state.zoom;
    state.y=y-(y-state.y)*next/state.zoom;
    state.zoom=next;
    position();
  }
  const pointers=new Map();
  let dragged=false;
  const distance=()=>{
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  surface.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('.atlas-zoom'))return;
    dragged=pointers.size>0;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  });
  surface.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(!dragged&&Math.hypot(dx,dy)<5)return;
    dragged=true;
    surface.setPointerCapture(e.pointerId);
    const before=pointers.size===2?distance():0;
    p.x=e.clientX;p.y=e.clientY;
    if(before){
      const [a,b]=pointers.values(),rect=surface.getBoundingClientRect();
      zoom(state.zoom*distance()/before,(a.x+b.x-rect.width)/2-rect.left,(a.y+b.y-rect.height)/2-rect.top);
    }else{state.x+=dx;state.y+=dy;position();}
  });
  for(const name of ['pointerup','pointercancel'])window.addEventListener(name,e=>pointers.delete(e.pointerId));
  surface.addEventListener('wheel',e=>{
    e.preventDefault();
    const rect=surface.getBoundingClientRect();
    zoom(state.zoom*Math.exp(-e.deltaY*.0018),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
  },{passive:false});
  pins.onclick=e=>{
    const b=e.target.closest('[data-stop]');
    if(b&&(!dragged||e.detail===0))choose(Number(b.dataset.stop));
  };
  el('atlasPlus').onclick=()=>{zoom(state.zoom+.4);if(state.selected>=0)center(state.selected)};
  el('atlasMinus').onclick=()=>zoom(state.zoom-.4);
  el('atlasFit').onclick=fit;
  el('atlasWorld').onclick=()=>draw(-1,state.region<0?undefined:state.region);
  el('atlasHere').onclick=()=>{el('atlasMissing').checked=false;locate()};
  select.onchange=()=>draw(Number(select.value));
  el('atlasMissing').onchange=()=>{filterStops();choose(state.selected)};
  dialog.addEventListener('close',()=>{pointers.clear();el('btnBattleFly').focus({preventScroll:true})});
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.target===select)return;
    if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();
      const delta=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1;
      for(let i=state.selected+delta;i>=0&&i<state.stops.length;i+=delta){
        if(!pins.children[i].hidden){choose(i);pins.children[i].focus({preventScroll:true});break;}
      }
    }
  });
  pins.addEventListener('focusin',e=>{
    if(e.target.matches(':focus-visible')&&state.zoom>1)center(Number(e.target.dataset.stop));
  });
  new ResizeObserver(()=>{if(dialog.open)fit()}).observe(surface);
  return {open};
})();
function openBattleFlyModal(){ travelAtlas.open(); }
function closeBattleFlyModal(){ document.getElementById('battleFlyModal').close(); }

