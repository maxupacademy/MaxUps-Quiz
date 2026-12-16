// List and grid share the same filtered entries and detail screen.
const pkById = id => document.getElementById(id);
const pkList = pkById('pkDexRows');
function setDexView(view) {
  pokemonDex.view = view;
  renderPokedexGrid();
}

function renderDexBrowser() {
  const list = pokemonDex.view !== 'grid';
  pkById('pkDexBrowser').hidden = !list;
  pkById('pkDexScroll').hidden = list;
  pkById('pkDexListMode').setAttribute('aria-pressed', String(list));
  pkById('pkDexGridMode').setAttribute('aria-pressed', String(!list));
  pkList.replaceChildren();
  if (!list) return false;
  const results = pokemonDex.results;
  const preview = pkById('pkDexFocus');
  preview.replaceChildren();
  preview.classList.remove('pk-foil');
  if (!results.length) {
    pkList.textContent = 'ไม่พบโปเกมอนตามตัวกรองนี้';
    return true;
  }
  // Text rows only. Loading one preview at a time keeps a full region cheap to scroll.
  pkList.innerHTML = results.map(({id,name,status},i) =>
    `<button type="button" class="dex-row is-${status}" tabindex="-1" id="pkDexEntry-${id}" data-index="${i}">
      <i aria-hidden="true"></i><small>#${String(id).padStart(4,'0')}</small>
      <strong>${escapeHtml(name)}</strong><span>${status==='caught'?'จับแล้ว':status==='seen'?'เคยเจอ':'—'}</span>
    </button>`).join('');
  let index = results.findIndex(e => e.id === pokemonDex.previewId);
  if (index < 0) index = results.findIndex(e => e.status === 'caught');
  if (index < 0) index = results.findIndex(e => e.status === 'seen');
  focusDexRow(Math.max(0,index), true);
  return true;
}

function focusDexRow(index, center = false, keyboard = false) {
  const entry = pokemonDex.results[index];
  if (!entry || !pkList.children[index]) return;
  const row = pkList.children[index];
  const old = pkList.querySelector('[aria-current]');
  if (old !== row) {
    if (old) { old.removeAttribute('aria-current'); old.tabIndex = -1; }
    row.tabIndex = 0;
    row.setAttribute('aria-current','true');
    const {id, name, types, status} = entry;
    pokemonDex.previewId = id;
    const known = status !== 'unknown';
    const caught = status === 'caught';
    const mon = [...battleState.party,...battleState.pcBox].find(p=>p.id===id && p.isShiny);
    const focus = pkById('pkDexFocus');
    focus.style.setProperty('--dex-type',known ? pokemonDexPalette[types[0]] || '#bfeaff' : '#b7c9e2');
    focus.innerHTML = `<div class="dex-caption"><small>#${String(id).padStart(4,'0')}</small><strong>${escapeHtml(name)}</strong></div>
      <div class="dex-stage ${known?'':'unknown'}"><img alt=""></div>
      <div class="dex-summary">${known ? types.map(t=>typeIconMarkup(t)).join(' ') : 'ยังไม่พบในเส้นทาง'}
      ${known ? '<button class="pk-button pk-primary" type="button" onclick="openPokemonDexEntry(pokemonDex.previewId)">ดูข้อมูล ›</button>' : ''}</div>`;
    const img = focus.querySelector('.dex-stage img');
    if (known && !pkReduced()) setPokemonSpriteWithFallback(img,id,false,!!mon);
    else img.src = MINI_FALLBACK(id);
    focus.classList.toggle('pk-foil',caught && isFoilMon(mon || {id}));
  }
  if (center) pkList.scrollTop = row.offsetTop - (pkList.clientHeight - row.offsetHeight)/2;
  if (keyboard) row.focus({preventScroll:true});
}
pkList.addEventListener('click',e=>{
  const row=e.target.closest('.dex-row');
  if (row) focusDexRow(Number(row.dataset.index),true);
});
pkList.addEventListener('keydown',e=>{
  const i=Number(pkList.querySelector('[aria-current]')?.dataset.index);
  const last=pokemonDex.results.length-1;
  const target={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:last,PageDown:i+6,PageUp:i-6}[e.key];
  if (target != null) {
    e.preventDefault();
    focusDexRow(Math.min(last,Math.max(0,target)),true,true);
  } else if (e.key==='Enter' && pokemonDex.results[i] && pokemonDex.results[i].status!=='unknown') {
    e.preventDefault();openPokemonDexEntry(pokemonDex.previewId);
  }
});
let dexScrollTimer;
pkList.addEventListener('scroll',()=>{
  clearTimeout(dexScrollTimer);
  dexScrollTimer=setTimeout(()=>{
    const first=pkList.firstElementChild;
    if (!first?.offsetHeight || pkById('pkDexList').hidden || !pkById('battlePokedexModal').open) return;
    const mid=pkList.scrollTop+pkList.clientHeight/2;
    focusDexRow(Math.round((mid-first.offsetTop-first.offsetHeight/2)/first.offsetHeight),false,pkList.contains(document.activeElement));
  },65);
},{passive:true});

// Presentation effects never change the battle state or scoring timers.
const pkMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pkReduced = () => pkMotion.matches || pkById('pkReduceMotion').checked;
function setPkMotion() {
  document.documentElement.classList.toggle('pk-still',pkReduced());
  localStorage.setItem('pkMotionOff',String(pkById('pkReduceMotion').checked));
  localStorage.setItem('pkShake',pkById('pkShake').value);
}
pkById('pkReduceMotion').checked = localStorage.getItem('pkMotionOff') === 'true';
pkById('pkShake').value = localStorage.getItem('pkShake') ?? '65';
pkMotion.addEventListener('change',setPkMotion);
setPkMotion();

function isFoilMon(mon) {
  return mon.isShiny || mon.rarity==='legendary' || RARITY_POOLS.legendary.includes(mon.id) ||
    (_pokedexStatsDb?.[mon.id]?.s?.reduce((sum,n)=>sum+n,0) || 0)>=580;
}
function shineCard(card,x,y) {
  if (!card || pkReduced()) return;
  card.style.setProperty('--fx',Math.min(100,Math.max(0,x))+'%');
  card.style.setProperty('--fy',Math.min(100,Math.max(0,y))+'%');
}
document.addEventListener('pointermove',e=>{
  const card=e.target.closest?.('.pk-foil');
  if (!card) return;
  const rect=card.getBoundingClientRect();
  shineCard(card,100*(e.clientX-rect.left)/rect.width,100*(e.clientY-rect.top)/rect.height);
},{passive:true});
function foilTilt(event) {
  if (pkReduced() || event.gamma==null || event.beta==null) return;
  document.querySelectorAll('.pk-foil').forEach(card=>{
    if (card.offsetWidth) shineCard(card,50+2*event.gamma,50+(event.beta-45)*1.5);
  });
}
async function enableFoilTilt(button) {
  try {
    if (typeof DeviceOrientationEvent.requestPermission==='function' &&
        await DeviceOrientationEvent.requestPermission()!=='granted') throw Error();
    window.addEventListener('deviceorientation',foilTilt,{passive:true});
    button.textContent='เปิดแสงตามการเอียงแล้ว';
    button.disabled=true;
  } catch { button.textContent='ใช้การสัมผัสแทนการเอียง'; }
}
if (window.DeviceOrientationEvent) {
  const tilt=pkById('pkTilt');
  if (typeof DeviceOrientationEvent.requestPermission==='function') tilt.hidden=false;
  else window.addEventListener('deviceorientation',foilTilt,{passive:true});
}

const metricRuns=new WeakMap();
function countMetric(el,value,prefix='',suffix='',delay=0) {
  const run={};
  metricRuns.set(el,run);
  const end=Number(value);
  const start=performance.now()+delay;
  function draw(now) {
    if (metricRuns.get(el)!==run || !el.isConnected) return;
    const t=pkReduced()?1:Math.max(0,Math.min(1,(now-start)/780));
    el.textContent=prefix+Math.round(end*(1-(1-t)**3)).toLocaleString('en-US')+suffix;
    if (t<1) requestAnimationFrame(draw);
  }
  draw(performance.now());
}
function showLeagueMetrics(el,rank,score,money) {
  el.innerHTML='<span></span><span></span><span></span>';
  countMetric(el.children[0],score,'',' ข้อ');
  countMetric(el.children[1],money,'₽ ','',100);
  if (rank) countMetric(el.children[2],rank,'อันดับ #','',200);
  else el.children[2].textContent='ยังไม่มีอันดับ';
}
function battleResults(active,score,total,pct) {
  const panel=pkById('pkResultMetrics');
  panel.hidden=!active;
  pkById('resultView').classList.toggle('pk-results',active);
  if (!active) return;
  countMetric(pkById('rsScoreNum'),score,'','/'+total);
  countMetric(pkById('rsPctNum'),pct,'','%',80);
  showLeagueMetrics(panel,pokemonLeaderboardData.myEntry?.rank,battleState.totalCorrect,battleState.money);
  panel.children[0].setAttribute('title','ตอบถูกสะสม');
  panel.children[1].setAttribute('title','เงินคงเหลือ');
}
function syncCombo(level) {
  pkById('battleStage').dataset.combo=level>=10?10:level>=5?5:level>=3?3:0;
}
function comboFeedback(n) {
  syncCombo(n);
  if (![3,5,10].includes(n)) return;
  const pop=pkById('pkComboPop');
  pop.textContent='COMBO ×'+n;
  pop.hidden=false;
  clearTimeout(comboFeedback.timer);
  comboFeedback.timer=setTimeout(()=>pop.hidden=true,1550);
  if (!pkReduced()) pop.animate([{scale:'.4',opacity:0},{scale:'1.25',opacity:1,offset:.38},{scale:'.91',offset:.6},{scale:'1.04',offset:.8},{scale:'1'}],{duration:460});
  if (battleState.muted) return;
  try {
    const ctx=getBattleAudioContext();
    if (!ctx) return;
    if (ctx.state==='suspended') ctx.resume().catch(()=>{});
    const notes=n===3?[523,659]:n===5?[523,659,784]:[523,659,784,1047];
    notes.forEach((hz,i)=>{
      const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+i*.085;
      osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(.065,t+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t); osc.stop(t+.25);
    });
  } catch { /* Sound is optional on devices that block Web Audio. */ }
}
function pkImpact(critical,strong,stageEl,fieldEl) {
  if (pkReduced()) return;
  const stage=stageEl||pkById('battleStage');
  const field=fieldEl||pkById('battleField');
  if (strong && stage) {
    stage.classList.add('pk-hit-stop');
    clearTimeout(pkImpact.timer);
    pkImpact.timer=setTimeout(()=>stage.classList.remove('pk-hit-stop'),critical?110:75);
  }
  const a=Number(pkById('pkShake')?.value ?? 65)/100;
  if (critical && a && field) {
    const centered = !fieldEl;
    pkImpact.shake?.cancel();
    pkImpact.shake=field.animate([0,-6,5,-3,2,-1,0].map(x=>({translate:centered?`calc(-50% + ${x*a}px) ${x*a*.5}px`:`${x*a}px ${x*a*.5}px`})),{duration:235,delay:strong?80:0});
  }
}
window.addEventListener('online',()=>{
  if (battleState.enabled) refreshPokemonLeaderboard(true);
});
window.addEventListener('offline',updateOnlineRivalHud);


// Compare base stats without changing the owned Pokémon or the caught/seen flags.
function dexDataPanel(id, member) {
  const db = _pokedexStatsDb || {};
  const species = db[id];
  const stats = species?.s;
  const labels = ['HP','Attack','Defense','Sp. Atk','Sp. Def','Speed'];
  const colors = ['#48cc85','#ff6563','#ffab36','#db75bd','#9b83ff','#489bff'];
  const baseTotal = s => s?.length === 6 ? s.reduce((a,b)=>a+b,0) : null;
  const total = baseTotal(stats);
  const routes = getEvolutionRulesForMon({id});
  const parents = new Set();
  for (const map of [POKEMON_EVOLUTION_RULES, POKEMON_EVOLUTION_DATASET_RULES]) {
    for (const [from,rules] of map) if (rules.some(r=>r.toId===id)) parents.add(from);
  }
  function groupRoutes(rules) {
    const groups = new Map();
    for (const rule of rules) {
      const key = rule.toId + ':' + (rule.formData?.name || '');
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(rule);
    }
    return [...groups.values()];
  }
  function step(from,group) {
    const rule = group[0];

    const to = rule.toId;
    const conditions = [...new Set(group.map(option=>{
      const condition = (option.condition || 'เงื่อนไขพิเศษ').replace(/^Level (\d+)/,'เลเวล $1');
      let status = '';
      if (member && from===id) {
        const state = getEvolutionRuleStatus(member,option);
        status = state.eligible && option.itemId && !battleState.bag[option.itemId] ? 'ยังไม่มีไอเทมในกระเป๋า' : state.label;
      }
      return `<p>${escapeHtml(condition)}${status?`<small>${escapeHtml(status)}</small>`:''}</p>`;
    }))];
    const target = baseTotal(db[to]?.s);
    const source = baseTotal(db[from]?.s);
    const delta = target!=null && source!=null ? target-source : null;
    function tile(num,name) {
      const current = num===id;
      return `<button class="pk-form" type="button" ${current?'disabled':`onclick="previewDexForm(${num})"`}>
        <img src="${MINI_FALLBACK(num)}" alt="" loading="lazy">
        <strong>${escapeHtml(name || db[num]?.n || '#'+num)}</strong>
        <small>BST ${baseTotal(db[num]?.s) ?? '—'}</small></button>`;
    }
    return `<article class="pk-route">${tile(from)}<div><b>→</b>
      ${delta!=null?`<small>${delta>=0?'+':''}${delta} BST</small>`:''}</div>${tile(to,rule.toName)}
      ${conditions[0]}
      ${conditions.length>1?`<details><summary>เงื่อนไขอื่นอีก ${conditions.length-1} แบบ</summary>${conditions.slice(1).join('')}</details>`:''}</article>`;
  }
  const prev = [...parents].flatMap(from=>groupRoutes(getEvolutionRulesForMon({id:from}).filter(r=>r.toId===id)).map(group=>step(from,group)));
  const reference = pokemonDex.selectedId!==id ? db[pokemonDex.selectedId] : null;
  function difference(i) {
    if (!reference?.s) return '';
    const change=stats[i]-reference.s[i];
    return `<small class="stat-diff" data-sign="${Math.sign(change)}">${change>0?'+':''}${change}</small>`;
  }
  return `<div class="pk-data-grid">
    <section><h3>ค่าพลังพื้นฐาน <b>BST ${total ?? '—'}</b></h3>
      ${total!=null?labels.map((name,i)=>`<div class="pk-stat-row"><span>${name}</span><i><em style="width:${Math.min(stats[i]/255*100,100)}%;background:${colors[i]}"></em></i><b>${stats[i]}</b>${difference(i)}</div>`).join(''):'ยังไม่มีข้อมูลค่าพลัง'}
      ${reference?.s?`<p>ส่วนต่างเทียบกับ ${escapeHtml(reference.n)}</p>`:''}
      <p>BST คือผลรวมค่าพลังพื้นฐานทั้ง 6 ด้าน</p>
      ${member?`<p>Lv.${member.level} · HP ${member.hp}/${member.maxHp} · ความสนิท ${getPokemonBond(member)}</p>`:''}
      ${member?.ability?`<p>Ability · ${escapeHtml(String(member.ability))}</p>`:''}
    </section>
    <section><h3>วิวัฒนาการ</h3>${prev.length?'<h4>ร่างก่อนหน้า</h4>'+prev.join(''):''}
      ${routes.length?'<h4>ร่างถัดไป</h4>'+groupRoutes(routes).map(group=>step(id,group)).join(''):POKEMON_EVOLUTION_DATASET_STATUS==='ready'?'<p>ไม่มีร่างถัดไป</p>':'<p>ข้อมูลวิวัฒนาการยังไม่ครบ</p>'}
    </section></div>`;
}
function previewDexForm(id) {
  pokemonDex.formId=id;
  renderPokemonDexEntry('data');
  pkById('pkDexDetail').scrollTop=0;
}
