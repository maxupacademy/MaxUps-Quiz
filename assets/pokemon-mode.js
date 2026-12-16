/* Pokémon menu views. Battle outcomes and item effects are handled by index.html. */

/* Rule 6: Event-Driven HUD Bus (No Polling / No Full DOM Re-render) */
const PkGameBus = window.PkGameBus = {
  listeners: new Map(),
  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  },
  emit(event, payload) {
    this.listeners.get(event)?.forEach((fn) => {
      try { fn(payload); } catch (err) { console.error(err); }
    });
  }
};

let leagueHubSubTab = 'leaderboard';

let _pkRivalToastTimer = null;

function setLeagueHubTab(subTab) {
  if (!['leaderboard', 'badges','tasks','settings', 'team'].includes(subTab)) subTab = 'leaderboard';
  leagueHubSubTab = subTab;
  if (window.PkScreenStack) window.PkScreenStack.leagueTab = subTab;
  const trainerPanel = document.getElementById('gbaPanelTrainer');
  const teamPanel = document.getElementById('gbaPanelPokemon');
  if (trainerPanel && teamPanel) {
    trainerPanel.style.display = subTab === 'team' ? 'none' : 'block';
    teamPanel.style.display = subTab === 'team' ? 'block' : 'none';
  }
  const tabMap = {
    leaderboard: 'pkLeagueTabLeaderboard',
    badges: 'pkLeagueTabBadges',
    tasks:'pkLeagueTabTasks',settings:'pkLeagueTabSettings',team:'pkLeagueTabTeam'
  };
  Object.entries(tabMap).forEach(([key, id]) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.classList.toggle('active', key === subTab);
      btn.setAttribute('aria-pressed', String(key === subTab));
    }
  });
  if (subTab === 'team') {
    if (teamPanel && typeof renderPokemonTeam === 'function') renderPokemonTeam(teamPanel);
  } else {
    if (trainerPanel && typeof renderPokemonTrainer === 'function') renderPokemonTrainer(trainerPanel);
  }
}

/* Rule 5: Push/Pop Screen Stack with Inert Layer & Focus Restoration */
const PkScreenStack = window.PkScreenStack = {
  stack: ['BATTLE_QUIZ'],
  focusHistory: [],
  leagueTab: 'leaderboard',
  top() {
    return this.stack[this.stack.length - 1];
  },
  push(screenId, subTab) {
    if (typeof battleState !== 'undefined' && !battleState.starterChosen) return;
    if (screenId === 'LEAGUE_HUB' && subTab) {
      leagueHubSubTab = subTab;
      this.leagueTab = subTab;
    }
    if (this.top() === screenId) {
      if (screenId === 'LEAGUE_HUB') setLeagueHubTab(leagueHubSubTab);
      return;
    }
    this.focusHistory.push(document.activeElement);
    this.stack.push(screenId);
    if (typeof battleState !== 'undefined') {
      battleState.activeTab = screenId === 'BAG' ? 'bag'
        : screenId === 'MART' ? 'mart'
        : (screenId === 'LEAGUE_HUB' && leagueHubSubTab === 'team') ? 'pokemon'
        : 'trainer';
    }
    this.syncDOM();
    if (screenId === 'BAG') {
      renderPokemonItemMenu(document.getElementById('gbaPanelBag'), 'bag');
    } else if (screenId === 'MART') {
      renderPokemonItemMenu(document.getElementById('gbaPanelMart'), 'mart');
    } else if (screenId === 'LEAGUE_HUB') {
      setLeagueHubTab(leagueHubSubTab);
    }
    if (typeof syncPokemonMenuNavigation === 'function') {
      syncPokemonMenuNavigation(document.getElementById('quizBattleArena'));
    }
    const overlayEl = document.querySelector(`[data-pk-screen="${screenId}"]`);
    const initialControl = overlayEl?.querySelector('[data-pk-autofocus], button, [tabindex="0"]');
    if (initialControl && typeof initialControl.focus === 'function') {
      queueMicrotask(() => { if (this.top() === screenId && initialControl.isConnected) initialControl.focus({ preventScroll: true }); });
    }
  },
  pop() {
    if (this.stack.length <= 1) return false;
    this.stack.pop();
    if (this.top() === 'BATTLE_QUIZ' && typeof battleState !== 'undefined') {
      battleState.activeTab = 'fight';
    }
    this.syncDOM();
    if (typeof syncPokemonMenuNavigation === 'function') {
      syncPokemonMenuNavigation(document.getElementById('quizBattleArena'));
    }
    const prevFocus = this.focusHistory.pop();
    if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) {
      prevFocus.focus({ preventScroll: true });
    }
    return true;
  },
  closeAll(silent = false) {
    this.stack = ['BATTLE_QUIZ'];
    if (typeof battleState !== 'undefined') battleState.activeTab = 'fight';
    this.syncDOM();
    if (!silent && typeof syncPokemonMenuNavigation === 'function') {
      syncPokemonMenuNavigation(document.getElementById('quizBattleArena'));
    }
    while (this.focusHistory.length) {
      const f = this.focusHistory.pop();
      if (!silent && f && typeof f.focus === 'function' && document.contains(f) && this.focusHistory.length === 0) {
        f.focus({ preventScroll: true });
      }
    }
  },
  syncDOM() {
    const activeTop = this.top();
    const baseWorkspace = document.querySelector('.pk-main-workspace');
    if (baseWorkspace) {
      baseWorkspace.toggleAttribute('inert', activeTop !== 'BATTLE_QUIZ');
    }
    document.querySelectorAll('[data-pk-screen]').forEach((el) => {
      const isTop = el.getAttribute('data-pk-screen') === activeTop;
      el.hidden = !isTop;
      el.toggleAttribute('inert', !isTop);
    });
  }
};

function updateTopHudFromState() {
  if (typeof battleState === 'undefined' || !battleState.enabled) return;
  const mon = typeof getActiveMon === 'function' ? getActiveMon() : null;
  const avatar = (typeof TRAINER_AVATARS !== 'undefined' && TRAINER_AVATARS.find(a => a.slug === battleState.trainerAvatar)) || (typeof TRAINER_AVATARS !== 'undefined' ? TRAINER_AVATARS[0] : null);
  const avEl = document.getElementById('pkHudAvatar');
  if (avEl && avatar && typeof TRAINER_SPRITE === 'function') {
    const src = TRAINER_SPRITE(avatar.slug);
    if (avEl.getAttribute('src') !== src) avEl.src = src;
  }
  const nameEl = document.getElementById('pkHudTrainerName');
  if (nameEl) {
    const tName = battleState.trainerName || (typeof currentUser !== 'undefined' && currentUser?.displayName) || (typeof getTrainerUsername === 'function' ? getTrainerUsername() : 'Trainer');
    nameEl.textContent = tName || 'Trainer';
  }
  const lvEl = document.getElementById('pkHudPartnerLv');
  if (lvEl && mon) lvEl.textContent = `${mon.name} Lv.${mon.level}`;
  const moneyStr = `₽ ${(battleState.money || 0).toLocaleString('th-TH')}`;
  const moneyEl = document.getElementById('pkHudMoney');
  if (moneyEl) moneyEl.textContent = moneyStr;
  const martWalletEl = document.getElementById('pkMartWallet');
  if (martWalletEl) martWalletEl.textContent = moneyStr;

  const stripEl = document.getElementById('pkPartyStrip');
  if (stripEl && Array.isArray(battleState.party)) {
    const activeIdx = battleState.activePartyIdx || 0;
    const balls = [];
    for (let i = 0; i < 6; i++) {
      const p = battleState.party[i];
      if (!p) {
        balls.push('<span class="pk-party-pip empty" title="ช่องว่าง"></span>');
      } else {
        const fainted = p.hp <= 0;
        const pct = Math.max(0, Math.min(100, Math.round((p.hp / Math.max(1, p.maxHp || 1)) * 100)));
        balls.push(`<span class="pk-party-pip${i === activeIdx ? ' active' : ''}${fainted ? ' fainted' : ''}" title="${escapeHtml(p.name)} Lv.${p.level} (${pct}% HP)"><span class="pk-party-pip-dot"></span></span>`);
      }
    }
    stripEl.innerHTML = balls.join('');
  }
  if (typeof updateOnlineRivalHud === 'function') updateOnlineRivalHud();
}

function showPkRankUpToast(msg) {
  const toast = document.getElementById('pkRankUpToast');
  if (!toast || !msg) return;
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(_pkRivalToastTimer);
  _pkRivalToastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

PkGameBus.on('hud:sync', updateTopHudFromState);
PkGameBus.on('trainer:wallet_changed', updateTopHudFromState);
PkGameBus.on('party:status_changed', updateTopHudFromState);
PkGameBus.on('league:updated', () => { if (typeof updateOnlineRivalHud === 'function') updateOnlineRivalHud(); });

document.addEventListener('click', (e) => {
  const overlay = e.target?.closest?.('.pk-screen-overlay');
  if (overlay && e.target === overlay && window.PkScreenStack && PkScreenStack.top() !== 'BATTLE_QUIZ') {
    PkScreenStack.pop();
  }
});

const ITEM_SECTIONS = [
  { id: 'all', label: 'ทั้งหมด', icon: 'poke-ball' },
  { id: 'recovery', label: 'ฟื้นฟู', icon: 'potion', items: ['potion', 'freshWater', 'sodaPop', 'superPotion', 'lemonade', 'moomooMilk', 'hyperPotion', 'maxPotion', 'fullRestore', 'revive', 'maxRevive', 'ether', 'maxEther', 'elixir', 'maxElixir'] },
  { id: 'medicine', label: 'รักษาสถานะ', icon: 'antidote', items: ['antidote', 'burnHeal', 'paralyzeHeal', 'awakening', 'iceHeal', 'fullHeal'] },
  { id: 'battle', label: 'ไอเทมต่อสู้', icon: 'x-attack', items: ['xAttack', 'xDefense', 'xSpeed', 'xAccuracy', 'direHit'] },
  { id: 'balls', label: 'Poké Balls', icon: 'great-ball', items: ['pokeball', 'premierball', 'greatball', 'ultraball', 'netball', 'diveball', 'nestball', 'repeatball', 'healball', 'luxuryball', 'quickball', 'duskball', 'timerball', 'masterball'] },
  { id: 'evolution', label: 'วิวัฒนาการ', icon: 'thunder-stone', evolution: true },
  { id: 'berries', label: 'Berries', icon: 'oran-berry', items: ['oranBerry', 'sitrusBerry'] },
  { id: 'held', label: 'ไอเทมถือ', icon: 'leftovers', items: ['leftovers', 'focusSash', 'sootheBell', 'lifeOrb', 'choiceBand', 'choiceSpecs', 'shellBell', 'amuletCoin', 'luckyEgg', 'scopeLens'] },
  { id: 'other', label: 'อื่น ๆ', icon: 'rare-candy', items: ['rareCandy', 'ppUp'] }
];
const itemMenuSelection = {
  bag: { category: 'all', item: 'potion' },
  mart: { category: 'all', item: 'potion' }
};
const BAG_ITEM_SUMMARIES = {
  potion: 'ฟื้น HP +30', freshWater: 'ฟื้น HP +50', sodaPop: 'ฟื้น HP +60', superPotion: 'ฟื้น HP +70',
  lemonade: 'ฟื้น HP +90', moomooMilk: 'ฟื้น HP +120', hyperPotion: 'ฟื้น HP +200', maxPotion: 'ฟื้น HP เต็ม 100%',
  fullRestore: 'HP เต็ม + ล้างสถานะ', revive: 'ชุบชีวิต HP 50%', maxRevive: 'ชุบชีวิต HP 100%',
  antidote: 'แก้พิษ (PSN)', burnHeal: 'แก้ไฟไหม้ (BRN)', paralyzeHeal: 'แก้อัมพาต (PAR)',
  awakening: 'ปลุกหลับ (SLP)', iceHeal: 'ละลายน้ำแข็ง (FRZ)', fullHeal: 'ล้างทุกสถานะ',
  xAttack: 'ATK / Sp.A +1', xDefense: 'DEF / Sp.D +1', xSpeed: 'SPD +2', xAccuracy: 'แม่นยำ +20%', direHit: 'การันตี Critical',
  ether: 'ฟื้น PP +10', maxEther: 'PP เต็ม 1 ท่า', elixir: 'ฟื้น PP +10 ทุกท่า', maxElixir: 'PP เต็มทุกท่า',
  rareCandy: 'เพิ่ม 1 เลเวล', ppUp: 'Max PP +2 ถาวร',
  oranBerry: 'ฟื้น HP 25%', sitrusBerry: 'ฟื้น HP 50%', leftovers: 'ฟื้น HP ทุกเทิร์น', focusSash: 'ป้องกันการ KO',
  sootheBell: 'เพิ่ม Bond +50%', lifeOrb: 'ดาเมจ +30% (-10% HP)', choiceBand: 'Physical +35%', choiceSpecs: 'Special +35%',
  shellBell: 'ดูดเลือด 12%', amuletCoin: 'เงินรางวัล ₽ ×2', luckyEgg: 'EXP +50%', scopeLens: 'คริติคอล +20%',
  pokeball: 'จับโปเกมอนป่า', premierball: 'บอลสะสม 1.0×', greatball: 'อัตราจับ 1.5×', ultraball: 'อัตราจับ 2.0×',
  netball: 'Water/Bug 3.5×', diveball: 'โซนน้ำ 3.5×', nestball: 'มอนเวลต่ำ 3.5×', repeatball: 'ตัวที่เคยจับ 3.5×',
  healball: 'จับแล้วฟื้นเต็ม', luxuryball: 'จับแล้ว Bond สูง',
  quickball: 'เทิร์นแรก 4.0×', duskball: 'ถ้ำ/กลางคืน 3.0×', timerball: 'ยิ่งสู้นานยิ่งแรง', masterball: 'จับติด 100%'
};

function pokemonMenuIcon(slug, css = '') {
  return `<img class="pk-item-sprite ${css}" src="${ITEM_ICON(slug)}" alt="" draggable="false">`;
}

function pokemonTypeIcons(pokemon, css = '') {
  const types = getPokemonTypes(pokemon);
  return (types.length ? types : ['Normal']).map(type => typeIconMarkup(type, css)).join(' ');
}

const pokemonUiPaths = {
  fight: '<path d="m4 3 5 1 11 11-5 5L4 9 4 3Zm13 13 4 4M4 20l4-4m2-9 5-4 5 1-1 5-4 4"/>',
  bag: '<rect x="4" y="7" width="16" height="14" rx="4"/><path d="M9 7V5a3 3 0 0 1 6 0v2M4 13h16m-10 0v3h4v-3"/>',
  pokemon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/><path d="M3 12h6m6 0h6"/>',
  mart: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6c-1 3-4 3-6 1-1 2-5 2-6 0-2 2-5 2-6-1Zm7 10v-5h4"/>',
  trainer: '<path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/><circle cx="12" cy="7" r="4"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0V4Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8"/>',
  dex: '<rect x="5" y="3" width="14" height="18" rx="3"/><rect x="8" y="6" width="8" height="7" rx="1"/><path d="M9 17h6"/>',
  chart: '<path d="M4 20h16M6 16v-4m6 4V7m6 9V3"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="16" cy="17" r="2" fill="white"/>',
  badge: '<path d="m12 3 7 4v8l-7 6-7-6V7l7-4Z"/><path d="m9 12 2 2 4-4"/>',
  hit: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  streak: '<path d="M12 3c0 5-5 6-5 11a5 5 0 0 0 10 0c0-3-2-5-3-6 0 3-1 4-2 4 1-4 1-6 0-9Z"/>',
  heart: '<path d="M12 20S3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-9 11-9 11Z"/>',
  shield: '<path d="m12 3 7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Z"/>',
  bolt: '<path d="m13 3-8 11h6l-1 7 9-11h-6l1-7Z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10m-3-8h4a2 2 0 0 1 0 4H9"/>'
};

function pokemonUiIcon(name) {
  return `<svg class="pk-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pokemonUiPaths[name] || pokemonUiPaths.pokemon}</svg>`;
}

function pokemonSectionTitle(title, icon, extra = '') {
  return `<header class="pk-section-title"><h3><span class="pk-section-icon">${pokemonUiIcon(icon)}</span> ${title}</h3>${extra}</header>`;
}

function pokemonHeldItemIcon(mon) {
  const item = MART_CATALOG.find(entry => entry.id === mon?.heldItem);
  return item ? `<span class="pk-held-item" role="img" aria-label="ไอเทมถือ ${escapeHtml(item.name)}" title="${escapeHtml(item.name)}">${pokemonMenuIcon(item.slug)}</span>` : '';
}

function setItemMenuSelection(category, item) {
  const tab = battleState.activeTab;
  if (tab !== 'bag' && tab !== 'mart') return;
  const selection = itemMenuSelection[tab];
  if (category) selection.category = category;
  if (item) selection.item = item;
  renderPokemonItemMenu(document.getElementById(tab === 'bag' ? 'gbaPanelBag' : 'gbaPanelMart'), tab);
  const key = category ? `category-${category}` : `item-${item}`;
  document.getElementById(`pk-${tab}-${key}`)?.focus({ preventScroll: true });
}

function getItemMenuAction(item, isMart, count, isFull) {
  if (isMart) return {
    label: `ซื้อ ₽${item.price.toLocaleString('th-TH')}`,
    command: `buyMartItem('${item.id}', 1)`,
    reason: count >= 99 ? 'เก็บครบ 99 ชิ้นแล้ว' : battleState.money < item.price ? 'เงินไม่พอ' : ''
  };
  if(targetedItem(item)) return {
    label:'เลือกผู้รับ', command:"chooseRecipient('"+item.id+"')",reason:!count?'ของหมด':''
  };

  const mon = getActiveMon();
  const isBall = ITEM_SECTIONS.find(s => s.id === 'balls').items.includes(item.id);
  let reason = '';
  if (!count) reason = 'ไม่มีไอเทมนี้ในกระเป๋า';
  else if (!mon) reason = 'ยังไม่มีโปเกมอนลงสนาม';
  else if (isBall && battleState.enemy?.kind !== 'wild') reason = 'ใช้จับได้เฉพาะโปเกมอนป่า';
  else if (isBall && _battleCatchInProgress) reason = 'กำลังจับโปเกมอน';
  else if (isBall && (battleState.enemy.hp<=0 || battleState.enemy.captured)) reason='ศัตรูไม่ได้อยู่ในสภาพให้จับ';
  return {
    label: isBall ? 'ปาบอล' : item.held ? 'สวมไอเทม' : 'ใช้ไอเทม',
    command: `${item.held ? 'equipHeldItem' : 'useBagItem'}('${item.id}')`,
    reason
  };
}

function renderPokemonItemMenu(el, tab) {
  const isMart = tab === 'mart';
  const bag = battleState.bag;
  const used = getBagTotalCount();
  const cap = getBagMaxCapacity();
  const selection = itemMenuSelection[tab];
  const previousGrid = el.querySelector('.pk-item-grid[data-category]');
  const scrollTop = previousGrid?.dataset.category === selection.category ? previousGrid.scrollTop : 0;
  const section = ITEM_SECTIONS.find(s => s.id === selection.category) || ITEM_SECTIONS[0];
  const items = MART_CATALOG.filter(item => (section.evolution ? !!item.evolution : (!section.items || section.items.includes(item.id))) &&
    (isMart || (Number(bag[item.id]) || 0) > 0));
  if (!items.length) {
    el.innerHTML = `<section class="pk-scene pk-inventory">
      ${pokemonSectionTitle('Item Bag', 'bag', `<div class="pk-counts"><span>${used} / ${cap}</span></div>`)}
      <div class="pk-inventory-body"><nav class="pk-categories" aria-label="หมวดไอเทม">
        ${ITEM_SECTIONS.map(s => `<button type="button" aria-pressed="${s.id === section.id}" onclick="setItemMenuSelection('${s.id}', null)">${pokemonMenuIcon(s.icon)}<span>${s.label}</span></button>`).join('')}
      </nav><div class="pk-item-grid pk-empty"><p>ไม่มีไอเทมในหมวดนี้</p></div></div>
    </section>`;
    return;
  }
  const current = items.find(item => item.id === selection.item) || items[0];
  selection.item = current.id;
  const ownedCount = Number(bag[current.id]) || 0;
  const action = getItemMenuAction(current, isMart, ownedCount, false);
  const bulkBuyButtons = isMart && !current.held && !current.evolution && current.price <= 2000
    ? `<button type="button" class="pk-button" ${ownedCount + 5 > 99 || battleState.money < current.price * 5 ? 'disabled' : ''} onclick="buyMartItem('${current.id}', 5)">×5</button>
       <button type="button" class="pk-button" ${ownedCount + 10 > 99 || battleState.money < current.price * 10 ? 'disabled' : ''} onclick="buyMartItem('${current.id}', 10)">×10${current.id === 'pokeball' ? ' (+Premier)' : ''}</button>`
    : '';
  const catchRate = !isMart && ITEM_SECTIONS.find(s => s.id === 'balls').items.includes(current.id) && battleState.enemy?.kind === 'wild' && battleState.enemy.hp>0 && !battleState.enemy.captured && !_battleCatchInProgress
    ? ` · โอกาสจับ ${Math.round(getCatchProbability(current.id) * 100)}%` : '';

  const gridKey = JSON.stringify([tab,section.id,used,battleState.money,battleState.centerHealsLeft,
    items.map(item => [item.id,bag[item.id] || 0,item.price])]);
  if (!previousGrid || el._inventoryKey !== gridKey) {
    el._inventoryKey = gridKey;
    el.innerHTML = `<section class="pk-scene pk-inventory">
    ${pokemonSectionTitle(isMart ? 'PokéMart' : 'Item Bag', isMart ? 'mart' : 'bag',
      `<div class="pk-counts">${isMart ? `<span>₽ ${battleState.money.toLocaleString('th-TH')}</span>` : ''}<span title="จำนวนไอเทมในกระเป๋า">รวม ${used} ชิ้น (สูงสุด 99/ชนิด)</span></div>`)}
    ${isMart ? `<section class="pk-panel pk-center"><span>${pokemonMenuIcon('full-heal')} <strong>Pokémon Center</strong> <span>รักษาฟรี ${battleState.centerHealsLeft}/2</span></span><button type="button" class="pk-button" onclick="healPlayerAtPokemonCenter()" ${battleState.centerHealsLeft <= 0 ? 'disabled' : ''}>รักษาทีม</button></section>` : ''}
    <div class="pk-inventory-body">
      <nav class="pk-categories" aria-label="หมวดไอเทม">
        ${ITEM_SECTIONS.map(s => `<button type="button" id="pk-${tab}-category-${s.id}" aria-pressed="${s.id === section.id}" onclick="setItemMenuSelection('${s.id}', null)">${pokemonMenuIcon(s.icon)}<span>${s.label}</span></button>`).join('')}
      </nav>
      <div class="pk-item-grid" data-category="${section.id}">
        ${items.map(item => `<button type="button" id="pk-${tab}-item-${item.id}" class="pk-item-tile" aria-pressed="${item.id === current.id}" onclick="setItemMenuSelection(null, '${item.id}')">
          <span class="pk-item-art">${pokemonMenuIcon(item.slug)}<small>×${bag[item.id] || 0}</small></span>
          <strong>${item.name}</strong><span>${isMart ? `₽ ${item.price.toLocaleString('th-TH')}` : BAG_ITEM_SUMMARIES[item.id] || item.desc}</span>
        </button>`).join('')}
      </div>
    </div>
    <div data-item-detail></div>
  </section>`;
    el.querySelector('.pk-item-grid').scrollTop = scrollTop;
  } else {
    const old = previousGrid.querySelector('[aria-pressed="true"]');
    const next = document.getElementById(`pk-${tab}-item-${current.id}`);
    if (old !== next) {
      old?.setAttribute('aria-pressed','false');
      next?.setAttribute('aria-pressed','true');
    }
  }
  const detailHtml = `    <footer class="pk-panel pk-item-detail" aria-label="ไอเทมที่เลือก">
      ${pokemonMenuIcon(current.slug)}<div><h4>${current.name}</h4><p>${current.desc}${catchRate}</p>${action.reason ? `<small>${action.reason}</small>` : ''}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:flex-end;">
        <button type="button" class="pk-button pk-primary" ${action.reason ? 'disabled' : ''} onclick="${action.command}">${action.label}</button>
        ${!isMart?`<button type="button" class="pk-button quick-pin" onclick="pinQuickItem('${current.id}')" ${current.id===battleState.quickItemId?'disabled':''}>★ ${current.id===battleState.quickItemId?'ปักไว้ที่ Q แล้ว':'ตั้งเป็น Quick Item (Q)'}</button>`:''}
        ${bulkBuyButtons}
      </div>
    </footer>`;
  const detail = el.querySelector('[data-item-detail],.pk-item-detail');
  if (detail && (detail.hasAttribute('data-item-detail') || el._detailHtml !== detailHtml)) {
    detail.outerHTML = detailHtml;
    el._detailHtml = detailHtml;
  }

}

function pokemonMeter(value, max, color, label) {
  const percent = Math.min(100, Math.max(0, Math.round(value / Math.max(1, max) * 100)));
  return `<span class="pk-meter" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="--pk-progress:${percent}%;--pk-meter-color:${color}"></span></span>`;
}

function renderPokemonBondPanel(mon) {
  const value = getPokemonBond(mon);
  const label = value >= 220 ? 'ผูกพันมาก' : value >= 160 ? 'สนิท' : value >= 100 ? 'เริ่มไว้ใจ' : 'กำลังทำความรู้จัก';
  return `<section class="pk-bond-panel" aria-label="ระดับ Bond">
    <div class="pk-bond-copy"><strong>${pokemonUiIcon('heart')} Bond · ${label}</strong><span>${value}/${POKEMON_BOND_MAX}</span></div>
    ${pokemonMeter(value, POKEMON_BOND_MAX, '#e64f86', 'Bond')}
    <small>ตัวลงสนามได้ Bond จากคำตอบถูก ทีมได้เมื่อชนะหรือจับสำเร็จ และทุกตัวที่เลเวลอัปได้เพิ่ม</small>
  </section>`;
}

function renderPokemonEvolutionPanel(mon, partyIdx) {
  const rules = getEvolutionRulesForMon(mon);
  if (!rules.length) return '';
  const ruleRows = rules.map(rule => {
    const status = getEvolutionRuleStatus(mon, rule);
    let action = '';
    if (rule.itemId) {
      const itemId = rule.itemId;
      const stone = EVOLUTION_STONE_CATALOG.find(entry => entry.id === itemId);
      const owned = Number(battleState.bag[itemId]) || 0;
      action = `<button type="button" class="pk-button pk-evo-use" ${!owned || !status.eligible || _battleCatchInProgress ? 'disabled' : ''} onclick="useEvolutionItemForParty(${partyIdx}, '${itemId}')">${owned ? `ใช้ ${escapeHtml(stone.name)} ×${owned}` : `ต้องมี ${escapeHtml(stone.name)}`}</button>`;
    }
    return `<li class="pk-evo-option"><div><strong>${escapeHtml(rule.toName)}</strong><small>${escapeHtml(rule.condition)}</small><span class="pk-evo-state${status.eligible ? ' ready' : ''}">${escapeHtml(status.label)}</span></div>${action}</li>`;
  }).join('');
  return `<details class="pk-panel pk-evolution-panel">
    <summary><span>${pokemonUiIcon('streak')} เส้นทางวิวัฒนาการ (${rules.length})</span>${mon.gender ? `<small>${mon.gender === 'male' ? 'เพศผู้' : 'เพศเมีย'}</small>` : ''}</summary>
    <ul>${ruleRows}</ul>
  </details>`;
}

function renderPokemonTeam(el) {
  const inspected = battleState.party[battleState.inspectedPartyIdx] || battleState.party[0];
  if (!inspected) return;
  const mon = ensureMonStats(inspected);
  const index = battleState.party.indexOf(mon);
  const switchCanDrawAttack = getActiveMon()?.hp > 0 && battleState.enemy?.hp > 0;
  const moves = getMonMoves(mon);
  const upcoming = getUpcomingMovesForMon(mon);
  const relearnMoves = getRelearnableMovesForMon(mon);
  const relearnState = moveRelearnSelection?.partyIdx === index ? moveRelearnSelection : null;
  const ability = ABILITY_META[mon.ability];
  const held = MART_CATALOG.find(item => item.id === mon.heldItem);
  const stats = [
    ['HP', mon.hp, mon.maxHp, '#11a86b', 'heart'], ['ATK', mon.atk, 200, '#377ce3', 'fight'],
    ['Sp. Atk', mon.spAtk, 200, '#d94d9c', 'hit'], ['DEF', mon.def, 200, '#e29428', 'shield'],
    ['Sp. Def', mon.spDef, 200, '#159ea6', 'shield'], ['SPD', mon.spd, 200, '#8b63dc', 'bolt']
  ];
  el.innerHTML = `<section class="pk-scene pk-team">
    ${pokemonSectionTitle(`ทีมปัจจุบัน (${battleState.party.length}/6)`, 'pokemon')}
    <div class="pk-team-line">
      ${battleState.party.map((p, i) => {
        const selected = i === index;
        const active = i === battleState.activePartyIdx;
        const name = escapeHtml(p.name);
        return `<article class="pk-party-slot${isFoilMon(p)?' pk-foil':''}${selected ? ' is-selected' : ''}">
          <button type="button" id="pk-team-choice-${i}" class="pk-party-pick" aria-pressed="${selected}" onclick="inspectPartyMon(${i}, true)">
            ${pokemonHeldItemIcon(p)}<img data-party-sprite="${i}" alt="" draggable="false"><strong title="${name}">${name}</strong>
          </button>
          <span>Lv.${p.level} · ${p.hp}/${p.maxHp} HP</span>
          ${pokemonMeter(p.hp, p.maxHp, '#11a86b', 'HP')}
          ${active ? '<small>กำลังลงสนาม</small>' : p.hp <= 0 ? '<small class="pk-party-fainted">หมดสติ</small>' : '<small class="pk-party-idle">&nbsp;</small>'}
        </article>`;
      }).join('')}
    </div>
    <div class="pk-panel pk-party-action-bar">
      <div class="pk-party-action-info">
        <div class="pk-party-action-head">
          <strong>${escapeHtml(mon.name)}</strong>
          <span>Lv.${mon.level} · ${mon.hp}/${mon.maxHp} HP</span>
        </div>
        <small id="pk-party-send-note" class="pk-party-action-hint">${
          index === battleState.activePartyIdx
            ? 'กำลังลงสนามอยู่'
            : mon.hp <= 0
              ? 'หมดสติ · รักษาด้วย Revive หรือเข้าศูนย์พยาบาลก่อน'
              : switchCanDrawAttack
                ? 'สลับตัวระหว่างสู้: ศัตรูโจมตี 1 เทิร์น'
                : 'พร้อมสลับตัวลงสนามทันที'
        }</small>
      </div>
      ${index !== battleState.activePartyIdx && mon.hp > 0
        ? `<button type="button" class="pk-button pk-primary pk-party-action-btn" aria-label="เอา ${escapeHtml(mon.name)} ลงสนาม" aria-describedby="pk-party-send-note" onclick="switchActiveParty(${index}, true)">เอาลงสนาม</button>`
        : `<button type="button" class="pk-button pk-party-action-btn is-disabled" disabled>${index === battleState.activePartyIdx ? 'กำลังลงสนาม' : 'หมดสติ'}</button>`}
    </div>
    <section class="pk-panel pk-team-inspect">
      ${pokemonSectionTitle(`${escapeHtml(mon.name)} <small>Lv.${mon.level}</small>${mon.isShiny ? ' <span class="battle-shiny-badge">SHINY</span>' : ''}`, 'pokemon', `<span class="pk-type-pair">${pokemonTypeIcons(mon, 'battle-type-icon')}</span>`)}
      <div class="pk-team-main">
        <button type="button" class="pk-pedestal" aria-label="ขยายภาพและข้อมูล ${escapeHtml(mon.name)}" onclick="openMonZoomModal('party', ${index})"><img id="inspMonAnimImg" alt="${escapeHtml(mon.name)}"></button>
        <div class="pk-team-data">
          <div class="pk-team-meta">
            <div><small>Ability</small><strong>${escapeHtml(ability?.name || mon.ability || '—')}</strong><span>${escapeHtml(ability?.desc || '')}</span></div>
            <div><small>EXP</small><strong>${mon.exp}/${getBattleExpNeeded(mon.level)}</strong>${pokemonMeter(mon.exp, getBattleExpNeeded(mon.level), '#377ce3', 'EXP')}</div>
            <div><small>ไอเทมถือ</small><strong>${held ? pokemonMenuIcon(held.slug) + ' ' + held.name : '—'}</strong>${held ? `<button class="pk-button" type="button" onclick="unequipHeldItem(${index})">ถอด</button>` : ''}</div>
            <div><small>Nature</small><strong>${escapeHtml(mon.nature || 'Hardy')}</strong></div>
          </div>
          <div class="pk-stat-grid">${stats.map(([label, value, max, color, icon]) => `<div><span style="--pk-stat-color:${color}">${pokemonUiIcon(icon)} ${label}</span><strong>${label === 'HP' ? `${value}/${max}` : value}</strong>${pokemonMeter(value, max, color, label)}</div>`).join('')}</div>
        </div>
      </div>
      ${renderPokemonBondPanel(mon)}
    </section>
    ${renderPokemonEvolutionPanel(mon, index)}
    <section class="pk-panel pk-moves">
      ${pokemonSectionTitle(`ท่าที่จำได้ (${moves.length}/4)`, 'fight', '<span class="pk-tag">Exp. Share 50%</span>')}
      ${moves.map(move => {
        const info = formatDetailedMoveDesc(move, battleState.enemy);
        return `<details class="pk-move"><summary>${typeIconMarkup(move.type)} <strong>${escapeHtml(move.name)}</strong><span>${info.baseLine}</span></summary><p>${escapeHtml(info.detail)}</p></details>`;
      }).join('')}
      <button type="button" class="pk-button pk-relearn-toggle" onclick="toggleMoveRelearner(${index})">${relearnState ? 'ปิดรายการท่าคืน' : 'เรียนท่าที่ลืม · ₽1,500'}</button>
      ${relearnState ? `<div class="pk-relearn-list" aria-live="polite">
        <strong>เลือกท่าที่จะเรียนคืน</strong>
        ${relearnMoves.length ? relearnMoves.map(move => `<button type="button" class="pk-relearn-move" onclick="selectMoveToRelearn(decodeURIComponent('${encodeURIComponent(move.name).replace(/'/g, '%27')}'))">${typeIconMarkup(move.type)}<span><b>${escapeHtml(move.name)}</b><small>เรียนได้ตั้งแต่ Lv.${move.lv}</small></span></button>`).join('') : '<p>ยังไม่มีท่าที่สามารถเรียนคืนได้</p>'}
        ${relearnState.move ? `<div class="pk-relearn-replace"><b>เลือกท่าที่จะลืมแทนที่ ${escapeHtml(relearnState.move.name)}</b>${moves.map((move, slot) => `<button type="button" class="pk-relearn-move" onclick="confirmMoveRelearn(${index}, ${slot})">${typeIconMarkup(move.type)}<span><b>${escapeHtml(move.name)}</b><small>PP ${move.pp}/${move.maxPp}</small></span></button>`).join('')}</div>` : '' }
        ${!relearnState.move && moves.length < 4 && relearnMoves.length ? '<small>มีช่องว่าง ระบบจะเพิ่มท่าโดยไม่ลบท่าปัจจุบัน</small>' : ''}
      </div>` : ''}
    </section>
    ${upcoming.length ? `<details class="pk-panel pk-team-next"><summary>ท่าที่กำลังจะได้เรียน</summary><ul>${upcoming.map(({ lv, move }) => `<li>Lv.${lv} ${typeIconMarkup(move.type)} <strong>${escapeHtml(move.name)}</strong> · ${escapeHtml(move.desc || '')}</li>`).join('')}</ul></details>` : ''}
    <details id="ccPC" ${pcView.open?"open":""} ontoggle="pcView.open=this.open" class="pk-panel pk-team-next"><summary>PC Box (${battleState.pcBox.length})</summary>
      ${pcControls()}
    </details>
  </section>`;
  drawBox();
  el.querySelectorAll('[data-party-sprite]').forEach(img => {
    const member = battleState.party[Number(img.dataset.partySprite)];
    setPokemonSpriteWithFallback(img, member.evolutionFormData?.pokemonId || member.id, false, !!member.isShiny);
  });
  setPokemonSpriteWithFallback(document.getElementById('inspMonAnimImg'), mon.evolutionFormData?.pokemonId || mon.id, false, !!mon.isShiny);
}

const ACHIEVEMENT_GROUPS = [
  { label: 'ตอบคำถาม', icon: 'exp-share', goals: [
    ['answer-1', 'ก้าวแรก', 'ตอบถูกสะสม 1 ข้อ', 'correct', 1],
    ['answer-100', 'นักเรียนรู้ไว', 'ตอบถูกสะสม 100 ข้อ', 'correct', 100],
    ['answer-500', 'เภสัชมือโปร', 'ตอบถูกสะสม 500 ข้อ', 'correct', 500],
    ['answer-1000', 'ยอดนักติว', 'ตอบถูกสะสม 1,000 ข้อ', 'correct', 1000],
    ['combo-5', 'แม่นต่อเนื่อง', 'ตอบถูกติดต่อกัน 5 ข้อ', 'combo', 5],
    ['combo-10', 'อ่านเกมขาด', 'ตอบถูกติดต่อกัน 10 ข้อ', 'combo', 10],
    ['perfect-10', 'ชุดสมบูรณ์แบบ', 'ตอบข้อที่ไม่ซ้ำถูก 10 ข้อรวดในชุดเดียว', 'perfect', 10],
    ['perfect-25', 'สมบูรณ์แบบ 25', 'ตอบข้อที่ไม่ซ้ำถูก 25 ข้อรวดในชุดเดียว', 'perfect', 25]
  ] },
  { label: 'การต่อสู้', icon: 'vs-seeker', goals: [
    ['win-1', 'ชัยชนะแรก', 'ผ่านการต่อสู้ครั้งแรก', 'wins', 1],
    ['win-10', 'นักสู้สิบศึก', 'ผ่านการต่อสู้สะสม 10 ครั้ง', 'wins', 10],
    ['win-50', 'นักสู้ห้าสิบศึก', 'ผ่านการต่อสู้สะสม 50 ครั้ง', 'wins', 50],
    ['win-100', 'ตำนานสนามประลอง', 'ผ่านการต่อสู้สะสม 100 ครั้ง', 'wins', 100],
    ['win-run-5', 'ชนะรวด 5', 'ชนะ 5 การต่อสู้รวดโดยไม่หมดสติทั้งทีม', 'winRun', 5],
    ['win-run-10', 'ชนะรวด 10', 'ชนะ 10 การต่อสู้รวดโดยไม่หมดสติทั้งทีม', 'winRun', 10],
    ['badge-1', 'Badge แรก', 'ได้เข็มกลัดยิม 1 อัน', 'badges', 1],
    ['league-1', 'แชมป์คนใหม่', 'ชนะ League ครั้งแรก', 'league', 1]
  ] },
  { label: 'Pokédex', icon: 'poke-ball', goals: [
    ['seen-1', 'พบโปเกมอนตัวแรก', 'บันทึก Seen อย่างน้อย 1 ชนิด', 'seen', 1],
    ['capture-1', 'จับตัวแรก', 'ใช้ Poké Ball จับโปเกมอนป่าได้ครั้งแรก', 'captures', 1],
    ['dex-25', 'นักสะสม 25', 'ลงทะเบียน Caught 25 ชนิด', 'dex', 25],
    ['dex-100', 'นักสะสม 100', 'ลงทะเบียน Caught 100 ชนิด', 'dex', 100],
    ['dex-300', 'นักสะสม 300', 'ลงทะเบียน Caught 300 ชนิด', 'dex', 300],
    ['dex-500', 'นักสะสม 500', 'ลงทะเบียน Caught 500 ชนิด', 'dex', 500],
    ['dex-1025', 'Pokédex สมบูรณ์', 'ลงทะเบียน Caught ครบ 1,025 ชนิด', 'dex', 1025],
    ['shiny-1', 'ประกายหายาก', 'จับโปเกมอน Shiny ได้ 1 ตัว', 'shiny', 1]
  ] },
  { label: 'การสำรวจ', icon: 'town-map', goals: [
    ['zone-1', 'ออกเดินทาง', 'ปลดล็อกเมืองแรก', 'zones', 1],
    ['zone-9', 'นักเดินทาง 9 เมือง', 'ปลดล็อก 9 เมือง', 'zones', 9],
    ['zone-27', 'นักเดินทาง 27 เมือง', 'ปลดล็อก 27 เมือง', 'zones', 27],
    ['zone-54', 'นักเดินทาง 54 เมือง', 'ปลดล็อก 54 เมือง', 'zones', 54],
    ['zone-72', 'เดินทางครบทุกเมือง', 'ปลดล็อกครบ 72 เมือง', 'zones', 72],
    ['region-3', 'เที่ยว 3 ภูมิภาค', 'ปลดล็อกเมืองใน 3 ภูมิภาค', 'regions', 3],
    ['region-9', 'เที่ยวครบ 9 ภูมิภาค', 'ปลดล็อกเมืองใน 9 ภูมิภาค', 'regions', 9],
    ['fly-1', 'บินครั้งแรก', 'ใช้ FLY เดินทางครั้งแรก', 'flights', 1]
  ] },
  { label: 'ทีมและการเติบโต', icon: 'rare-candy', goals: [
    ['party-6', 'ทีมพร้อมลุย', 'มีโปเกมอนในทีมครบ 6 ตัว', 'party', 6],
    ['box-10', 'PC เริ่มแน่น', 'ฝากโปเกมอนใน PC Box ครบ 10 ตัว', 'box', 10],
    ['evolve-1', 'เปลี่ยนร่างครั้งแรก', 'วิวัฒนาการโปเกมอน 1 ครั้ง', 'evolutions', 1],
    ['evolve-10', 'นักวิวัฒนาการ', 'วิวัฒนาการสะสม 10 ครั้ง', 'evolutions', 10],
    ['level-10', 'Lv.10', 'มีโปเกมอนถึง Lv.10', 'level', 10],
    ['level-25', 'Lv.25', 'มีโปเกมอนถึง Lv.25', 'level', 25],
    ['level-50', 'Lv.50', 'มีโปเกมอนถึง Lv.50', 'level', 50],
    ['badge-8', 'ผู้พิชิตยิม', 'ได้เข็มกลัดครบ 8 อันในภูมิภาคเดียว', 'badges', 8]
  ] }
];
const ACHIEVEMENTS = ACHIEVEMENT_GROUPS.flatMap(group =>
  group.goals.map(([id, title, description, metric, target]) => ({ id, title, description, metric, target, icon: group.icon, group: group.label }))
);

let achievementQuiz = null;
const achievementQuestions = new Set();
let fullAchievementList = false;
let trainerBadgeRegion = null;

function newPokemonAchievementProgress(saved) {
  const progress = { answers: 0, right: 0, combo: 0, perfect: 0, winRun: 0, bestWinRun: 0, captures: 0, shiny: 0, flights: 0, evolutions: 0, earned: {} };
  if (!saved || typeof saved !== 'object') return progress;
  for (const key of Object.keys(progress)) {
    if (key !== 'earned') progress[key] = Math.max(0, Math.floor(Number(saved[key]) || 0));
  }
  for (const { id } of ACHIEVEMENTS) {
    if (!Object.hasOwn(saved.earned || {}, id)) continue;
    const date = saved.earned[id];
    if (date === null || (typeof date === 'string' && Number.isFinite(Date.parse(date)))) progress.earned[id] = date;
  }
  return progress;
}

function resetPokemonMenuSession() {
  Object.assign(pcView,{query:'',type:'',sort:'',shiny:false,page:0,open:false});
  achievementQuiz = null;
  achievementQuestions.clear();
  fullAchievementList = false;
  trainerBadgeRegion = null;
  for (const selection of Object.values(itemMenuSelection)) {
    selection.category = 'all';
    selection.item = 'potion';
  }
}

function recordPokemonQuizAnswer(isCorrect, question) {
  const progress = battleState.achievements;
  progress.answers++;
  if (achievementQuiz !== activeQuizQuestions) {
    achievementQuiz = activeQuizQuestions;
    achievementQuestions.clear();
  }
  if (!isCorrect) {
    achievementQuestions.clear();
    return;
  }
  progress.right++;
  const key = question?.id ?? currentQuestionIndex;
  achievementQuestions.add(key);
  progress.perfect = Math.max(progress.perfect, achievementQuestions.size);
}

function getPokemonAchievementMetrics() {
  const progress = battleState.achievements;
  const { badges, leagueWins, party, pcBox, seenMap, caughtMap, unlockedZones } = battleState;
  const allMon = [...party, ...pcBox];
  const zones = new Set(unlockedZones);
  return {
    correct: battleState.totalCorrect, combo: Math.max(progress.combo, battleState.streak), perfect: progress.perfect,
    wins: battleState.wins, winRun: progress.bestWinRun,
    badges: Math.max(badges.length, ...battleState.regionProgress.map(region => region?.badges.length || 0)), league: leagueWins,
    seen: Object.keys(seenMap).length, dex: Object.keys(caughtMap).length,
    captures: Math.max(progress.captures, Number(allMon.some(mon => !mon.isStarter))),
    shiny: Math.max(progress.shiny, Number(allMon.some(mon => mon.isShiny && !mon.isStarter))),
    zones: zones.size, regions: new Set([...zones].map(key => key.split(':')[0])).size,
    flights: progress.flights, party: party.length, box: pcBox.length, evolutions: progress.evolutions,
    level: allMon.reduce((best, mon) => Math.max(best, mon.level), 0)
  };
}

function refreshPokemonAchievements(fromSave = false) {
  if (!battleState.starterChosen) return;
  const progress = battleState.achievements;
  progress.combo = Math.max(progress.combo, battleState.streak);
  const metrics = getPokemonAchievementMetrics();
  for (const goal of ACHIEVEMENTS) {
    if (!Object.hasOwn(progress.earned, goal.id) && metrics[goal.metric] >= goal.target) {
      progress.earned[goal.id] = fromSave ? null : new Date().toISOString();
    }
  }
}

function togglePokemonAchievementList() {
  fullAchievementList = !fullAchievementList;
  renderPokemonTrainer(document.getElementById('gbaPanelTrainer'));
  document.getElementById('pk-achievement-toggle')?.focus({ preventScroll: true });
}

function selectPokemonBadgeRegion(value) {
  trainerBadgeRegion = value === 'current' ? null : Number(value);
  renderPokemonTrainer(document.getElementById('gbaPanelTrainer'));
  document.getElementById('pk-badge-region')?.focus({ preventScroll: true });
}

let pokemonLeaderboardData = { status: 'idle', entries: [], myEntry: null, fetchedAt: 0, pending: null };
let pokemonLeaderboardExpanded = false;

function togglePokemonLeaderboard() {
  pokemonLeaderboardExpanded = !pokemonLeaderboardExpanded;
  renderPokemonLeaderboardPanel();
}

function pokemonLeaderboardProgress(entry) {
  if (Number.isInteger(entry.regionsCleared)) {
    const world = entry.worldRounds ? ` · ลีกโลก ${entry.worldRounds} รอบ` : '';
    return `จบ ${entry.regionsCleared}/${BATTLE_REGIONS.length} ภาค · เข็มกลัด ${entry.totalBadges}${world}`;
  }
  const region = BATTLE_REGIONS[entry.regionIdx] || BATTLE_REGIONS[0];
  const city = region.cities[Math.min(entry.cityIdx, region.cities.length - 1)];
  const stageNames = ['ป่าช่วง 1', 'ป่าช่วง 2', 'ป่าช่วง 3', 'Trainer', 'Gym'];
  const stage = entry.badges >= region.cities.length
    ? 'League ' + Math.min(entry.stageStep + 1, region.league.length)
    : (city?.name || region.name) + ' · ' + stageNames[Math.min(entry.stageStep, stageNames.length - 1)];
  return 'รอบ ' + entry.season + ' · ' + region.name + ' · ' + entry.badges + '/' + region.cities.length + ' badges · ' + stage + ' · แชมป์ลีก ' + entry.leagueWins;
}

function pokemonLeaderboardEntryMarkup(entry, isCurrent = false) {
  const avatarSlug = TRAINER_AVATARS.some(a => a.slug === entry.trainerAvatar) ? entry.trainerAvatar : 'red';
  const avatar = TRAINER_AVATARS.find(a => a.slug === avatarSlug) || TRAINER_AVATARS[0];
  const rank = Math.max(1, Number(entry.rank) || 1);
  const team = Array.from({ length: 6 }, (_, index) => {
    const mon = entry.party?.[index];
    if (!mon) return '<span class="pk-lb-mon is-empty" aria-label="ช่องทีมว่าง"><span>＋</span></span>';
    const id = Math.max(1, Math.min(1025, Number(mon.id) || 1));
    const dexName = _pokedexStatsDb?.[String(id)]?.n || ('#' + id);
    const title = dexName + ' Lv.' + mon.level + (mon.shiny ? ' · Shiny' : '');
    return '<span class="pk-lb-mon' + (mon.shiny ? ' is-shiny' : '') + '" title="' + escapeHtml(title) + '">' +
      '<img src="' + MINI_ICON(id) + '" data-fallback="' + MINI_FALLBACK(id) + '" onerror="this.onerror=null;this.src=this.dataset.fallback" alt="' + escapeHtml(dexName) + '" loading="lazy">' +
      '<small>Lv.' + Math.max(1, Math.min(100, Number(mon.level) || 1)) + (mon.shiny ? ' ✦' : '') + '</small></span>';
  }).join('');
  const rankLabel = rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : '#' + rank;
  return '<article class="pk-lb-row' + (isCurrent ? ' is-current' : '') + '">' +
    '<span class="pk-lb-rank rank-' + Math.min(rank, 4) + '">' + rankLabel + '</span>' +
    '<img class="pk-lb-avatar" src="' + TRAINER_SPRITE(avatarSlug) + '" alt="' + escapeHtml(avatar.name) + '" loading="lazy">' +
    '<div class="pk-lb-identity"><div class="pk-lb-name-line"><strong>' + escapeHtml(entry.trainerName || 'Trainer') + (isCurrent ? ' <small>คุณ</small>' : '') + '</strong></div>' +
    '<span>' + escapeHtml(pokemonLeaderboardProgress(entry)) + '</span></div>' +
    '<div class="pk-lb-team" aria-label="ทีม Pokémon 6 ช่อง">' + team + '</div></article>';
}

function updateOnlineRivalHud() {
  const textEl = document.getElementById('pkRivalTrackerText');
  const trackerBtn = document.getElementById('pkRivalTracker');
  if (!textEl) return;
  const data = typeof pokemonLeaderboardData !== 'undefined' ? pokemonLeaderboardData : null;
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  const myEntry = data?.owner===leagueOwner() ? data.myEntry : null;
  const connected = navigator.onLine && data?.status === 'ready';
  trackerBtn.dataset.live = String(connected);
  if (!connected) {
    textEl.textContent = !navigator.onLine || data?.status === 'error' ? 'League · ออฟไลน์' : 'League · กำลังเชื่อมต่อ';
    trackerBtn.classList.remove('is-rank-one');
    return;
  }
  if (!myEntry || !myEntry.rank) {
    if (entries.length) {
      const top1 = entries[0];
      textEl.textContent = `League Online · #1 ${top1.trainerName || 'Champion'}`;
    } else {
      textEl.textContent = 'Trainer League Online';
    }
    trackerBtn?.classList.remove('is-rank-one');
    return;
  }
  const myRank = Number(myEntry.rank);

  if (myRank === 1) {
    textEl.textContent = `Rank #1 · ผู้นำลีก (${myEntry.totalCorrect || battleState.totalCorrect || 0} ข้อ)`;
    trackerBtn?.classList.add('is-rank-one');
    return;
  }
  trackerBtn?.classList.remove('is-rank-one');
  textEl.textContent = "Rank #"+myRank+" · Trainer League";

}

function renderPokemonLeaderboardPanel() {
  updateOnlineRivalHud();
  const list = document.getElementById('pk-leaderboard-rows');
  const statusEl = document.getElementById('pk-leaderboard-status');
  const countEl = document.getElementById('pk-leaderboard-count');
  if (!list || PkScreenStack.top() !== 'LEAGUE_HUB' || leagueHubSubTab !== 'leaderboard') return;
  const data = pokemonLeaderboardData;
  const entries = Array.isArray(data.entries) ? data.entries : [];

  const visibleEntries = pokemonLeaderboardExpanded ? entries : entries.slice(0, 5);
  const shown = visibleEntries.map(entry => pokemonLeaderboardEntryMarkup(entry, entry.rank === data.myEntry?.rank));

  list.innerHTML = shown.join('') || (data.status === 'error'
    ? '<p class="pk-empty">โหลด Leaderboard ไม่สำเร็จ · ลองเปิดหน้า Trainer ใหม่</p>'
    : data.status === 'loading'
      ? '<p class="pk-empty" role="status">กำลังโหลดอันดับ Trainer…</p>'
      : '<p class="pk-empty">ยังไม่มีอันดับ</p>');
  const podium=document.getElementById('ccPodium');
  if(podium) podium.innerHTML=entries.length?leaguePodium(entries):'';
  list.querySelectorAll('.pk-lb-row').forEach((row,i)=>{
    row.tabIndex=0; row.setAttribute('role','button');
    const rival=visibleEntries[i];
    if(rival.party?.length&&rival.rank!==data.myEntry?.rank&&rival.duelId){
      const btn=document.createElement('button');
      btn.type='button';btn.className='pk-button tower-challenge';btn.textContent='⚔ ท้าดวล';
      btn.onclick=e=>{e.stopPropagation();PokemonPvP.openHub(rival.duelId)};
      btn.onkeydown=e=>e.stopPropagation();
      btn.setAttribute('aria-label', btn.textContent + ' ' + (rival.trainerName || 'Trainer'));
      row.querySelector('.pk-lb-name-line').append(btn);
    }
    row.onclick=()=>viewRival(visibleEntries[i].rank);
    row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}};
  });
  const mine=document.getElementById('ccMine');
  if(mine){
    mine.hidden=!data.myEntry;
    mine.textContent=data.myEntry?'อันดับของคุณ   #'+data.myEntry.rank+' · '+(data.myEntry.trainerName||'Trainer'):'';
    mine.onclick=()=>viewRival(data.myEntry.rank);
  }
  if (countEl) {
    const shownCount = shown.length;
    countEl.textContent = shownCount && !pokemonLeaderboardExpanded ? 'Top ' + shownCount : '';
  }
  const moreButton = document.getElementById('pk-leaderboard-toggle');
  if (moreButton) {
    moreButton.hidden = entries.length <= 5;
    moreButton.textContent = pokemonLeaderboardExpanded ? 'ย่ออันดับ' : 'ดูทั้งหมด';
    moreButton.setAttribute('aria-expanded', String(pokemonLeaderboardExpanded));
  }
  list.classList.toggle('is-expanded', pokemonLeaderboardExpanded);
  list.tabIndex = pokemonLeaderboardExpanded ? 0 : -1;
  if (statusEl) {
    if (entries.length && data.status === 'error') statusEl.textContent = 'อัปเดตอันดับไม่สำเร็จ';
    else if (typeof pokemonCloud !== 'undefined' && pokemonCloud?.status === 'offline') statusEl.textContent = 'กำลังรอการเชื่อมต่อ';
    else statusEl.textContent = '';
  }
}

function refreshPokemonLeaderboard(force = false, afterSave=false) {
  const owner=leagueOwner();
  if(owner!==pokemonLeaderboardData.owner) pokemonLeaderboardData={owner,status:'idle',entries:[],myEntry:null,fetchedAt:0,pending:null};
  const request=pokemonLeaderboardData, previous={...request};
  if (pokemonLeaderboardData.pending) {
    renderPokemonLeaderboardPanel();
    return pokemonLeaderboardData.pending;
  }
  if (!force && pokemonLeaderboardData.fetchedAt && Date.now() - pokemonLeaderboardData.fetchedAt < 60000) {
    renderPokemonLeaderboardPanel();
    return Promise.resolve(pokemonLeaderboardData);
  }
  if (typeof pokemonCloudLeaderboardGet !== 'function') {
    pokemonLeaderboardData.status = 'error';
    renderPokemonLeaderboardPanel();
    return Promise.resolve(pokemonLeaderboardData);
  }
  pokemonLeaderboardData.status = 'loading';
  renderPokemonLeaderboardPanel();
  pokemonLeaderboardData.pending = pokemonCloudLeaderboardGet().then(result => {
    if(request!==pokemonLeaderboardData||owner!==leagueOwner()){request.pending=null;return pokemonLeaderboardData}
    if (!result?.ok || !Array.isArray(result.entries)) throw new Error('Leaderboard unavailable');
    pokemonLeaderboardData = {
      owner,status: 'ready', entries: result.entries, myEntry: result.myEntry || null,
      fetchedAt: Date.now(), pending: null
    };
    checkPromotion(previous,pokemonLeaderboardData,afterSave);
    renderPokemonLeaderboardPanel();
    return pokemonLeaderboardData;
  }).catch(() => {
    if(request!==pokemonLeaderboardData) return pokemonLeaderboardData;
    pokemonLeaderboardData = { ...pokemonLeaderboardData, status: 'error', fetchedAt: 0, pending: null };
    renderPokemonLeaderboardPanel();
    return pokemonLeaderboardData;
  });
  return pokemonLeaderboardData.pending;
}

window.addEventListener('pokemon-cloud-save', async event => {
  if (pokemonLeaderboardData.pending) await pokemonLeaderboardData.pending;
  pokemonLeaderboardData.fetchedAt = 0;
  if ((typeof battleState !== 'undefined' && battleState.enabled) || battleState.activeTab === 'trainer') {
    refreshPokemonLeaderboard(true,event.detail?.leaderboardSynced===true);
  }
});

function savePokemonTrainerName(value) {
  const cleanName = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const name = Array.from(cleanName).slice(0, 24).join('');
  if (!name || name === battleState.trainerName) return;
  battleState.trainerName = name;
  saveBattleState();
  const heading = document.querySelector('.pk-trainer-main h4');
  if (heading) heading.textContent = name;
}

function renderPokemonTrainer(el) {
  const currentRegion = battleState.regionIdx % BATTLE_REGIONS.length;
  const region = BATTLE_REGIONS[currentRegion];
  const selectedRegion = BATTLE_REGIONS[trainerBadgeRegion] ? trainerBadgeRegion : currentRegion;
  const badgeRegion = BATTLE_REGIONS[selectedRegion];
  const badgeProgress = getPokemonRegionProgress(selectedRegion);
  const earnedBadges = badgeProgress?.badges.length || 0;
  const clearedRegions = countClearedPokemonRegions();
  const worldUnlocked = clearedRegions === BATTLE_REGIONS.length;
  const stars = Math.min(5,clearedRegions);
  const avatar = TRAINER_AVATARS.find(a => a.slug === battleState.trainerAvatar) || TRAINER_AVATARS[0];
  const progress = battleState.achievements;
  const metrics = getPokemonAchievementMetrics();
  const achieved = ACHIEVEMENTS.filter(goal => Object.hasOwn(progress.earned, goal.id))
    .sort((a, b) => (progress.earned[b.id] || '').localeCompare(progress.earned[a.id] || ''));
  const visibleGoals = fullAchievementList ? ACHIEVEMENTS : achieved.slice(0, 3);
  const accuracy = progress.answers ? `${(100 * progress.right / progress.answers).toFixed(1)}%` : '—';
  const trainerName = battleState.trainerName || currentUser?.displayName || getTrainerUsername();
  const trainerLeagueMarkup = '<section class="pk-panel pk-trainer-leaderboard">' +
    pokemonSectionTitle('Trainer League', 'trophy', '<span class="pk-tag" id="pk-leaderboard-count"></span>') +
    '<div class="pk-lb-share"><label>ชื่อ Trainer <input id="pk-trainer-public-name" maxlength="24" autocomplete="nickname" value="' + escapeHtml(trainerName) + '"></label></div>' +
    '<p id="pk-leaderboard-status" class="pk-lb-status" aria-live="polite"></p><div id="ccPodium"></div><div id="pk-leaderboard-rows" class="pk-lb-list" role="region" aria-label="อันดับ Trainer"></div>' +
    '<button type="button" id="ccMine" hidden></button><button id="pk-leaderboard-toggle" type="button" class="pk-button pk-lb-toggle" aria-controls="pk-leaderboard-rows" aria-expanded="false" hidden>ดูทั้งหมด</button></section>';
  const showLb = leagueHubSubTab === 'leaderboard';
  const showBadges = leagueHubSubTab === 'badges';
  el.innerHTML = `<section class="pk-scene pk-profile">
    <div class="pk-profile-top" ${showBadges ? '' : 'hidden'}>
      <section class="pk-panel pk-trainer-card${stars===5?' pk-foil':''}">
        ${pokemonSectionTitle('Trainer Profile','trainer',`<span class="pk-stars" title="ผ่าน 1 ภูมิภาคต่อ 1 ดาว" aria-label="${stars} ดาว">${'★'.repeat(stars)}${'☆'.repeat(5-stars)}</span>`)}
        <div class="pk-trainer-main">
          <div class="pk-pedestal"><img src="${TRAINER_SPRITE(avatar.slug)}" alt="${escapeHtml(avatar.name)}"></div>
          <div><h4>${escapeHtml(battleState.trainerName || currentUser?.displayName || getTrainerUsername())}</h4><span class="pk-tag">${region.name} Trainer</span>${avatarSelect()}
            <p>${escapeHtml(getCurrentStageMeta().chip)}</p><p>ขีดจำกัด Lv.${getCurrentLevelCap()} · จบ ${clearedRegions}/${BATTLE_REGIONS.length} ภูมิภาค</p>
          </div>
        </div>
      </section>
      <section class="pk-panel pk-quick">
        ${pokemonSectionTitle('Quiz Stats', 'chart')}
        <dl><div><dt>${pokemonUiIcon('badge')} ตอบถูกสะสม</dt><dd>${battleState.totalCorrect}</dd></div><div><dt title="คำนวณจากคำตอบที่บันทึกใน Pokémon MODE ตั้งแต่อัปเดตนี้">${pokemonUiIcon('hit')} ความแม่นยำ</dt><dd>${accuracy}</dd></div><div><dt>${pokemonUiIcon('streak')} ตอบถูกรวดสูงสุด</dt><dd>${metrics.combo} ข้อ</dd></div></dl>
      </section>
    </div>
    <section class="pk-panel pk-badges" ${showBadges ? '' : 'hidden'}>
      ${pokemonSectionTitle('Badge Collection', 'badge', `<div class="pk-badge-tools">
        <select id="pk-badge-region" aria-label="เลือกภูมิภาคเข็มกลัด" onchange="selectPokemonBadgeRegion(this.value)">
          <option value="current">ปัจจุบัน · ${region.name}</option>
          ${BATTLE_REGIONS.map((r, i) => `<option value="${i}"${trainerBadgeRegion === i ? ' selected' : ''}>${r.name}</option>`).join('')}
        </select><span class="pk-tag">${earnedBadges} / ${badgeRegion.cities.length}</span></div>`)}
      <div class="pk-badge-grid">${badgeRegion.cities.map(({ gym }, index) => {
        const earned = !!badgeProgress?.badges.includes(gym.badge);
        return `<article class="${earned ? 'is-earned' : ''}" aria-label="${escapeHtml(gym.badge)} ${earned ? 'ได้รับแล้ว' : 'ยังไม่ได้รับ'}"><img class="pk-medal" src="images/gym_badges/${badgeRegion.name.toLowerCase()}-${index + 1}.webp" alt="" loading="lazy"><strong>${escapeHtml(gym.badge)}</strong><span>${escapeHtml(gym.leader)}</span></article>`;
      }).join('')}</div>
    </section>
    <div ${showLb ? '' : 'hidden'}>${trainerLeagueMarkup}</div>
    <div ${showLb?"hidden":""} class="pk-profile-bottom cc-bottom">
      <div class="pk-profile-column" ${leagueHubSubTab==="settings"?"hidden":""}>${leagueHubSubTab==="tasks"?taskPanel():""}
        <section class="pk-panel" ${showBadges ? '' : 'hidden'}>
          ${pokemonSectionTitle('Pokémon Team', 'pokemon', '<button type="button" class="pk-button" onclick="setLeagueHubTab(\'team\')">จัดทีม 6 ตัว</button>')}
          <div class="pk-trainer-team">${battleState.party.map(mon => `<div><img src="${MINI_ICON(mon.id)}" onerror="this.onerror=null;this.src='${MINI_FALLBACK(mon.id)}';" alt="${escapeHtml(mon.name)}"><strong>Lv.${mon.level}</strong>${pokemonMeter(mon.hp, mon.maxHp, '#11a86b', 'HP')}</div>`).join('')}</div>
        </section>
        <section class="pk-panel pk-achievements" ${leagueHubSubTab==="tasks" ? '' : 'hidden'}>
          ${pokemonSectionTitle('Achievements', 'trophy', `<button type="button" id="pk-achievement-toggle" class="pk-button" aria-expanded="${fullAchievementList}" aria-controls="pk-achievement-list" onclick="togglePokemonAchievementList()">${fullAchievementList ? 'แสดงล่าสุด' : 'ดูทั้งหมด'} · ${achieved.length}/${ACHIEVEMENTS.length}</button>`)}
          <div id="pk-achievement-list">${visibleGoals.length ? visibleGoals.map((goal, index) => {
            const earned = Object.hasOwn(progress.earned, goal.id);
            const date = progress.earned[goal.id];
            const recent = date && Date.now() - Date.parse(date) < 7 * 86400000;
            const showHeading = fullAchievementList && visibleGoals[index - 1]?.group !== goal.group;
            return `${showHeading ? `<h4 class="pk-achievement-group">${goal.group}</h4>` : ''}<article class="pk-achievement${earned ? ' is-earned' : ''}">${pokemonMenuIcon(goal.icon)}<div><strong>${goal.title}</strong><p>${goal.description}</p></div>
              <small>${earned ? (date ? `<time datetime="${escapeHtml(date)}">${new Date(date).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' })}</time>` : 'สำเร็จแล้ว · ไม่มีวันที่บันทึก') : `${metrics[goal.metric]} / ${goal.target}`}${recent ? '<span class="pk-new">ใหม่</span>' : ''}</small></article>`;
          }).join('') : '<p class="pk-empty">เริ่มตอบคำถามและออกสำรวจเพื่อปลดล็อกความสำเร็จ</p>'}</div>
        </section>
      </div>
      <div class="pk-profile-column" ${leagueHubSubTab==="settings"?"":"hidden"}>
        <section class="pk-panel pk-quick">
          ${pokemonSectionTitle('Quick Info', 'dex')}
          <dl><div><dt>${pokemonUiIcon('dex')} Pokédex</dt><dd>${metrics.dex}/1,025</dd></div><div><dt>${pokemonUiIcon('pokemon')} เคยพบ</dt><dd>${metrics.seen}</dd></div><div><dt>${pokemonUiIcon('coin')} เงิน</dt><dd>₽${battleState.money.toLocaleString('th-TH')}</dd></div></dl>
          <button type="button" class="pk-button" onclick="openBattlePokedexModal()">เปิด Pokédex</button>
        </section>
        <section class="pk-panel pk-quick">
          ${pokemonSectionTitle('จตุรเทพลีกโลก', 'trophy')}
          <p>${worldUnlocked ? `ผ่านลีกโลกแล้ว ${battleState.worldLeague.roundsCleared} รอบ` : `ชนะ League ครบ ${BATTLE_REGIONS.length} ภูมิภาคเพื่อปลดล็อก · ${clearedRegions}/${BATTLE_REGIONS.length}`}</p>
          ${worldUnlocked ? `<button type="button" class="pk-button" onclick="startPokemonWorldLeague()">${battleState.worldLeague.run ? 'เล่นลีกโลกต่อ' : 'เริ่มรอบใหม่'}</button>` : ''}
        </section>
        <section class="pk-panel">
          ${pokemonSectionTitle('Auto save', 'dex')}
          <div id="pokemonCloudStatus" class="pk-cloud-status" aria-live="polite">${pokemonCloudPanelContent()}</div>
        </section>
        <section class="pk-panel pk-settings">
          ${pokemonSectionTitle('ตั้งค่าเกม', 'settings')}
          <div><span>เสียงเอฟเฟกต์</span><button type="button" class="pk-button" aria-pressed="${!battleState.muted}" onclick="toggleBattleMute()">${battleState.muted ? 'ปิด' : 'เปิด'}</button></div>
          <div><span>เพลงประกอบ</span><button type="button" class="pk-button" aria-pressed="${battleState.bgmEnabled}" onclick="toggleBattleBgm()">${battleState.bgmEnabled ? 'เปิด' : 'ปิด'}</button></div>
          <div><span>คัตซีนยิม</span><button type="button" class="pk-button" aria-pressed="${!battleState.skipCutscenes}" onclick="toggleBattleCutscenes()">${battleState.skipCutscenes ? 'ปิด' : 'เปิด'}</button></div>
          <label>เลือกเพลง <select onchange="setBattleBgmTrackMode(this.value)"><option value="auto">สุ่มตามเมืองและการต่อสู้</option>${Object.entries(BATTLE_BGM_TRACKS).map(([key, track]) => `<option value="${key}"${battleState.bgmTrackMode === key ? ' selected' : ''}>${track.label}</option>`).join('')}</select></label>
          <div><button type="button" class="pk-button pk-danger" onclick="resetBattleAccountSave()">เริ่มเล่นใหม่</button></div>
        </section>
      </div>
    </div>
  </section>`;
  const trainerNameInput = el.querySelector('#pk-trainer-public-name');
  trainerNameInput.addEventListener('change', () => savePokemonTrainerName(trainerNameInput.value));
  trainerNameInput.addEventListener('blur', () => {
    trainerNameInput.value = battleState.trainerName || trainerName;
  });
  trainerNameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) trainerNameInput.blur();
  });
  el.querySelector('#pk-leaderboard-toggle').addEventListener('click', togglePokemonLeaderboard);
  dailyDot(); if(showLb) refreshPokemonLeaderboard();
}

const POKEDEX_GEN_RANGES = {
  1: [1, 151], 2: [152, 251], 3: [252, 386], 4: [387, 493], 5: [494, 649],
  6: [650, 721], 7: [722, 809], 8: [810, 905], 9: [906, 1025]
};
const POKEDEX_BATCH_SIZE = 24;
const pokemonDexPalette = {
  Normal: '#d2dcdc', Fighting: '#fac9b2', Flying: '#d3e7ff', Poison: '#e6d0ff',
  Ground: '#f1d4ae', Rock: '#e8dbb7', Bug: '#d9eab2', Ghost: '#dcd3fb',
  Steel: '#cedfee', Fire: '#ffcda7', Water: '#bce2ff', Grass: '#c1ebc2',
  Electric: '#ffea9f', Psychic: '#f8c8e0', Ice: '#c1f1f5', Dragon: '#c5ccfa',
  Dark: '#d3c9df', Fairy: '#f8cde2'
};
const pokemonDex = {
  filter: 'all', gen: 'all', results: [], rendered: 0, selectedId: null,
  scrollTop: 0, trigger: null, paging: null, sprites: null
};

function openBattlePokedexModal() {
  const dialog = document.getElementById('battlePokedexModal');
  if (!dialog || dialog.open) return;
  pokemonDex.trigger = document.activeElement;
  dialog.showModal();
  buildPokemonDexObservers();
  renderPokedexGrid();
  document.getElementById('pkDexClose').focus({ preventScroll: true });
}

function closeBattlePokedexModal() {
  document.getElementById('battlePokedexModal')?.close();
}

function finishPokemonDexClose() {
  pokemonDex.paging?.disconnect();
  pokemonDex.sprites?.disconnect();
  document.getElementById('battlePokedexGrid').replaceChildren();
  pkList.replaceChildren();
  pkById('pkDexFocus').replaceChildren();
  document.getElementById('pkDexDetail').replaceChildren();
  document.getElementById('pkDexDetail').hidden = true;
  document.getElementById('pkDexList').hidden = false;
  pokemonDex.selectedId = null;
  if (pokemonDex.trigger?.isConnected) pokemonDex.trigger.focus({ preventScroll: true });
  pokemonDex.trigger = null;
}

function setPokedexFilter(filter) {
  pokemonDex.filter = filter;
  renderPokedexGrid();
}

function setPokedexGenFilter(gen) {
  pokemonDex.gen = gen;
  renderPokedexGrid();
}

function getPokemonDexEntry(id) {
  const data = _pokedexStatsDb?.[id];
  const caught = battleState.caughtMap[id];
  const seen = battleState.seenMap[id];
  const types = data?.t?.length ? data.t : [caught?.type || seen?.type || 'Normal'];
  return {
    id, data, types, status: caught ? 'caught' : seen ? 'seen' : 'unknown',
    name: caught || seen ? data?.n || caught?.name || seen?.name || `#${id}` : 'ยังไม่พบ'
  };
}

function renderPokedexGrid() {
  const dialog = document.getElementById('battlePokedexModal');
  if (!dialog?.open) return;
  const seenCount = new Set([...Object.keys(battleState.seenMap), ...Object.keys(battleState.caughtMap)]).size;
  document.getElementById('battlePokedexSummary').textContent = `เคยพบ ${seenCount} · จับแล้ว ${Object.keys(battleState.caughtMap).length} / 1,025`;
  for (const filter of ['all', 'seen', 'caught']) {
    document.getElementById(`pdxFilter${capWord(filter)}`).setAttribute('aria-pressed', String(filter === pokemonDex.filter));
  }
  const query = document.getElementById('pdxSearchInput').value.trim().toLowerCase().replace(/^#/, '');
  const [first, last] = POKEDEX_GEN_RANGES[pokemonDex.gen] || [1, 1025];
  pokemonDex.results = [];
  for (let id = first; id <= last; id++) {
    const entry = getPokemonDexEntry(id);
    if (pokemonDex.filter === 'caught' && entry.status !== 'caught') continue;
    if (pokemonDex.filter === 'seen' && entry.status === 'unknown') continue;
    const matchesName = entry.status !== 'unknown' && entry.name.toLowerCase().includes(query);
    if (query && !String(id).includes(query) && !String(id).padStart(4, '0').includes(query) && !matchesName) continue;
    pokemonDex.results.push(entry);
  }
  pokemonDex.rendered = 0;
  pokemonDex.sprites?.disconnect();
  pokemonDex.paging?.disconnect();
  const grid = document.getElementById('battlePokedexGrid');
  grid.replaceChildren();
  document.getElementById('pkDexScroll').scrollTop = 0;
  if (renderDexBrowser()) return;
  if (!pokemonDex.results.length) grid.innerHTML = '<p class="pk-dex-empty">ไม่พบโปเกมอนตามตัวกรองนี้</p>';
  appendPokemonDexEntries();
  pokemonDex.paging?.observe(document.getElementById('pkDexSentinel'));
}

function buildPokemonDexObservers() {
  if (!('IntersectionObserver' in window)) return;
  const root = document.getElementById('pkDexScroll');
  pokemonDex.paging = new IntersectionObserver(items => {
    if (items.some(item => item.isIntersecting)) appendPokemonDexEntries();
  }, { root, rootMargin: '0px 0px 120px' });
  pokemonDex.sprites = new IntersectionObserver(items => {
    const animate = !pkReduced();
    for (const { target, isIntersecting } of items) {
      target.classList.toggle('is-visible', isIntersecting);
      const animated = target.querySelector('.pk-dex-animated');
      if (!animate || !animated) continue;
      if (isIntersecting && !animated.hasAttribute('src')) {
        setPokemonSpriteWithFallback(animated, Number(target.dataset.dexEntry), false, false);
      } else if (!isIntersecting && animated.hasAttribute('src')) {
        animated.onerror = null;
        animated.removeAttribute('src');
        animated.removeAttribute('data-loaded-id');
        animated.hidden = true;
      }
    }
  }, { root });
}

function appendPokemonDexEntries() {
  if (pokemonDex.view !== 'grid' || !pkById('battlePokedexModal').open) return;
  const grid = document.getElementById('battlePokedexGrid');
  const batch = pokemonDex.results.slice(pokemonDex.rendered, pokemonDex.rendered + POKEDEX_BATCH_SIZE);
  const template = document.createElement('template');
  template.innerHTML = batch.map(({ id, name, status, types }) => {
    const isCaught = status === 'caught';
    const tag = status !== 'unknown' ? 'button' : 'article';
    const button = status !== 'unknown' ? ` type="button" onclick="openPokemonDexEntry(${id})"` : '';
    const color = status !== 'unknown' ? (pokemonDexPalette[types[0]] || pokemonDexPalette.Normal) : '#e0e8f3';
    return `<${tag}${button} class="pk-dex-card is-${status}${isCaught && isFoilMon([...battleState.party,...battleState.pcBox].find(p=>p.id===id && p.isShiny)||{id})?' pk-foil':''}" id="pkDexEntry-${id}" data-dex-entry="${id}">
      <span class="pk-dex-art" style="--pk-dex-color:${color}">
        <span class="pk-dex-number">#${String(id).padStart(4, '0')}</span>
        <img src="${MINI_FALLBACK(id)}" alt="" loading="lazy" decoding="async">
        ${isCaught ? '<img class="pk-dex-animated" alt="" hidden onload="this.hidden=false">' : ''}
      </span>
      <span class="pk-dex-card-info"><strong>${escapeHtml(name)}</strong>
        <span>${isCaught ? types.map(type => typeIconMarkup(type)).join(' ') : status === 'seen' ? 'เคยเจอ' : '???'}</span>
      </span>
    </${tag}>`;
  }).join('');
  const newCards = Array.from(template.content.children);
  grid.append(template.content);
  newCards.forEach(card => pokemonDex.sprites?.observe(card));
  pokemonDex.rendered += batch.length;
  document.getElementById('pkDexSentinel').hidden = pokemonDex.rendered >= pokemonDex.results.length;
}

function openPokemonDexEntry(id) {
  if (getPokemonDexEntry(id).status==='unknown') return;
  pokemonDex.formId = null;
  pokemonDex.selectedId = id;
  pokemonDex.previewId = id;
  pokemonDex.scrollTop = document.getElementById('pkDexScroll').scrollTop;
  document.getElementById('pkDexList').hidden = true;
  document.getElementById('pkDexDetail').hidden = false;
  renderPokemonDexEntry('data');
  document.getElementById('pkDexDetail').scrollTop = 0;
  document.getElementById('pkDexBack').focus({ preventScroll: true });
}

function backToPokemonDexList() {
  const id = pokemonDex.selectedId;
  pokemonDex.selectedId = null;
  const detail = document.getElementById('pkDexDetail');
  detail.hidden = true;
  detail.replaceChildren();
  document.getElementById('pkDexList').hidden = false;
  document.getElementById('pkDexScroll').scrollTop = pokemonDex.scrollTop;
  if (pokemonDex.view !== 'grid') focusDexRow(pokemonDex.results.findIndex(e=>e.id===id),true);
  document.getElementById(`pkDexEntry-${id}`)?.focus({ preventScroll: true });
}

function renderPokemonDexEntry(tab, restoreFocus = false) {
  const entry = getPokemonDexEntry(pokemonDex.formId || pokemonDex.selectedId);
  if (entry.status === 'unknown') entry.name = entry.data?.n || '#'+entry.id;
  const { id, name, data, types } = entry;
  const member = [...battleState.party, ...battleState.pcBox].find(mon => mon.id === id);
  let content;
  if (tab === 'data') {
    content = dexDataPanel(id,member);
  } else if (tab === 'moves') {
    const moves = member?.moves?.length ? member.moves.map(move => [move.name, move.type]) : (_pokeMovesCache[id] || []).slice(0, 12).map(move => [move.name, null]);
    content = moves.length ? `<ul class="pk-dex-moves">${moves.map(([move, type]) => `<li>${type ? typeIconMarkup(type) : ''} ${escapeHtml(move)}</li>`).join('')}</ul>` : '<p>ยังไม่มีข้อมูลท่าของตัวนี้ในสมุด</p>';
  } else {
    const gen = Object.keys(POKEDEX_GEN_RANGES).find(key => id >= POKEDEX_GEN_RANGES[key][0] && id <= POKEDEX_GEN_RANGES[key][1]);
    content = `<dl class="pk-dex-about"><div><dt>สถานะ</dt><dd>${entry.status==='caught'?'จับแล้ว':entry.status==='seen'?'เคยเจอ':'ยังไม่พบ'}</dd></div><div><dt>ภูมิภาคแรกที่พบ</dt><dd>${BATTLE_REGIONS[Number(gen) - 1]?.name || '—'}</dd></div><div><dt>ธาตุ</dt><dd>${types.map(type => typeIconMarkup(type)).join(' ')}</dd></div></dl>`;
  }
  const detail = document.getElementById('pkDexDetail');
  detail.innerHTML = `
    <button type="button" class="pk-button" id="pkDexBack" onclick="backToPokemonDexList()">← กลับหน้ารายการ</button>
    <div class="pk-form-banner${member && isFoilMon(member) ? ' pk-foil' : ''}">
    <div class="pk-dex-art pk-dex-hero" style="--pk-dex-color:${pokemonDexPalette[types[0]] || pokemonDexPalette.Normal}">
      <span class="pk-dex-number">#${String(id).padStart(4, '0')}</span><img id="pkDexHeroSprite" src="${MINI_FALLBACK(id)}" alt="${escapeHtml(name)}">
    </div>
    <div><h3>${escapeHtml(name)}</h3>${types.map(t=>typeIconMarkup(t)).join(' ')}
    ${pokemonDex.formId && pokemonDex.formId!==pokemonDex.selectedId?'<button type="button" class="pk-button" onclick="previewDexForm(pokemonDex.selectedId)">กลับร่างที่เลือก</button>':''}</div>
    <div class="pk-form-facts"><small>สถานะ</small><b>${entry.status==='caught'?'จับแล้ว':entry.status==='seen'?'เคยเจอ':'ยังไม่พบ'}</b>
    <small>ร่างถัดไป</small><b>${POKEMON_EVOLUTION_DATASET_STATUS==='ready'?new Set(getEvolutionRulesForMon({id}).map(rule=>rule.toId)).size+' ร่าง':'—'}</b></div></div>
    <div class="pk-dex-filter-choice" aria-label="ข้อมูลโปเกมอน">${[['data','DATA'], ['about', 'ข้อมูล'], ['moves', 'ท่า']].map(([key, label]) => `<button type="button" id="pkDexTab-${key}" class="pk-button" aria-pressed="${key === tab}" onclick="renderPokemonDexEntry('${key}', true)">${label}</button>`).join('')}</div>
    <div class="pk-dex-entry-data">${content}</div>`;
  if (!pkReduced()) {
    setPokemonSpriteWithFallback(document.getElementById('pkDexHeroSprite'), member?.evolutionFormData?.pokemonId || id, false, !!member?.isShiny);
  }
  if (restoreFocus) document.getElementById(`pkDexTab-${tab}`).focus({ preventScroll: true });
}

function targetReason(item,i){
  const p=battleState.party[i], id=item.id;
  if(!p) return 'ช่องว่าง';
  if(!battleState.bag[id]) return 'ของหมด';
  if(_battleCatchInProgress) return 'กำลังจับ';
  if(item.held) return p.heldItem===id?'สวมอยู่แล้ว':p.heldItem && battleState.bag[p.heldItem]>=99?'เก็บของเดิมไม่ได้':'';
  if(item.evolution) return getEvolutionItemTargets(id).some(t=>t.partyIdx===i)?'':'ใช้หินนี้ไม่ได้';
  if(['revive','maxRevive'].includes(id)) return p.hp>0?'ยังไม่หมดสติ':'';
  if(p.hp<=0) return 'ต้องชุบชีวิตก่อน';
  if(id==='rareCandy') return p.level>=getCurrentLevelCap()?'ถึงเพดานเลเวล':'';
  const status={antidote:'PSN',burnHeal:'BRN',paralyzeHeal:'PAR',awakening:'SLP',iceHeal:'FRZ'}[id];
  if(status) return p.status===status?'':'ไม่มี '+status;
  if(id==='fullHeal') return p.status||p.confused?'':'ปกติ';
  if(id==='fullRestore' && (p.status||p.confused)) return '';
  return p.hp>=p.maxHp?'HP เต็ม':'';
}
function targetedItem(item){
  return item && (item.held||item.evolution||'potion freshWater sodaPop superPotion lemonade moomooMilk hyperPotion maxPotion fullRestore antidote burnHeal paralyzeHeal awakening iceHeal fullHeal revive maxRevive rareCandy'.split(' ').includes(item.id));
}
function gameDialog(title,html){
  const dialog=document.createElement('dialog');
  dialog.className='cc-dialog';
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML=`<header><strong>${escapeHtml(title)}</strong><button type="button" aria-label="ปิด" onclick="this.closest('dialog').close()">✕</button></header>${html}`;
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.onclick=e=>{if(e.target===dialog) dialog.close()};
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.showModal();
  return dialog;
}
function chooseRecipient(id){
  const item=MART_CATALOG.find(x=>x.id===id);
  if(!targetedItem(item)||document.querySelector('dialog.cc-dialog[open]')) return;
  const team=battleState.party.slice();
  const dialog=gameDialog(item.name+' · เลือกผู้รับ',`<div class="cc-targets">${Array.from({length:6},(_,i)=>{
    const p=team[i],reason=targetReason(item,i);
    const held=MART_CATALOG.find(x=>x.id===p?.heldItem)?.name;
    return `<button type="button" data-pos="${i}" ${reason?'disabled':''}>${p?`<img src="${MINI_FALLBACK(p.id)}" alt=""><b>${escapeHtml(p.name)} · Lv.${p.level}</b><small>HP ${p.hp}/${p.maxHp} · ${escapeHtml(p.status|| (p.hp?'ปกติ':'หมดสติ'))}</small><small>ถือ ${escapeHtml(held||'—')}</small>`:''}<em>${reason||'เลือกตัวนี้'}</em></button>`;
  }).join('')}</div>`);
  dialog.querySelectorAll('[data-pos]').forEach(btn=>btn.onclick=()=>{
    const i=Number(btn.dataset.pos);
    if(!dialog.open) return;
    dialog.close();
    if(team[i]!==battleState.party[i]||targetReason(item,i)) return;
    if(item.held) equipHeldItem(id,i);
    else if(item.evolution) useEvolutionItemForParty(i,id);
    else useBagItem(id,i);
  });
}

const pcView={query:'',type:'',sort:'',shiny:false,page:0,open:false};
function pcRows(){
  const q=pcView.query.trim().toLowerCase().replace(/^#/,'');
  return battleState.pcBox.map((p,i)=>{
    const db=_pokedexStatsDb?.[p.id];
    return {p,i,types:db?.t||p.types||[p.type],bst:db?.s?.reduce((a,b)=>a+b,0)||0};
  }).filter(({p,types})=>(!q||String(p.name).toLowerCase().includes(q)||Number(q)===Number(p.id))&&(!pcView.type||types.includes(pcView.type))&&(!pcView.shiny||p.isShiny))
    .sort((a,b)=>(pcView.sort==='level'?b.p.level-a.p.level:pcView.sort==='bst'?b.bst-a.bst:0)||a.i-b.i);
}
function pcControls(){
  const types=[...new Set(battleState.pcBox.flatMap(p=>_pokedexStatsDb?.[p.id]?.t||p.types||[p.type]))].filter(Boolean).sort();
  if(!types.includes(pcView.type)) pcView.type='';
  return `<div class="cc-filters"><input type="search" placeholder="ชื่อ / #เลข" aria-label="ค้นหาในคลัง" oninput="pcView.query=this.value;drawBox(0)" value="${escapeHtml(pcView.query)}">
    <select aria-label="ธาตุ" onchange="pcView.type=this.value;drawBox(0)"><option value="">ทุกธาตุ</option>${types.map(t=>`<option ${pcView.type===t?'selected':''}>${escapeHtml(t)}</option>`).join('')}</select>
    <select aria-label="เรียงตาม" onchange="pcView.sort=this.value;drawBox(0)">${[['','ลำดับเดิม'],['level','Lv. มากก่อน'],['bst','BST มากก่อน']].map(([k,v])=>`<option value="${k}" ${pcView.sort===k?'selected':''}>${v}</option>`).join('')}</select>
    <label><input type="checkbox" ${pcView.shiny?'checked':''} onchange="pcView.shiny=this.checked;drawBox(0)"> ✦ Shiny</label></div><div id="ccBox"></div>`;
}
function drawBox(page=pcView.page){
  const area=document.getElementById('ccBox');
  if(!area) return;
  const rows=pcRows(), pages=Math.max(1,Math.ceil(rows.length/30));
  pcView.page=Math.min(pages-1,Math.max(0,page));
  const start=pcView.page*30;
  area.innerHTML=`<div class="cc-pages"><button class="pk-button" ${!start?'disabled':''} onclick="drawBox(${pcView.page-1})">‹ ก่อนหน้า</button><span>${rows.length} ตัว · ${pcView.page+1}/${pages}</span><button class="pk-button" ${pcView.page+1===pages?'disabled':''} onclick="drawBox(${pcView.page+1})">ถัดไป ›</button></div>
  <div class="pk-box-grid">${rows.slice(start,start+30).map(({p,i,bst})=>`<article class="pk-party-slot${isFoilMon(p)?' pk-foil':''}"><img loading="lazy" src="${p.isShiny?MINI_FALLBACK(p.id).replace('/pokemon/','/pokemon/shiny/'):MINI_FALLBACK(p.id)}" onerror="this.onerror=null;this.src='${MINI_FALLBACK(p.id)}'" alt=""><strong>${p.isShiny?'✦ ':''}${escapeHtml(p.name)}</strong><small>Lv.${p.level} · BST ${bst||'—'}</small><button type="button" class="pk-button" onclick="openMonZoomModal('box',${i})">ดูข้อมูล</button><button type="button" class="pk-button" onclick="swapBoxWithParty(${i})">เข้าทีม</button></article>`).join('')||'ไม่พบตัวที่ตรงกัน'}</div>`;
}

const dailyPool=[
  ['right','ตอบถูกสะสม',8,400],['combo','ตอบถูกติดต่อกัน',4,350],
  ['catch','จับสำเร็จ',1,300],['win','ชนะการต่อสู้',3,450],['study','ตอบคำถาม',12,300]
];
function thaiDay(ms=Date.now()){return new Date(ms+7*3600000).toISOString().slice(0,10)}
function dailySet(day){
  const pool=dailyPool.slice();
  let seed=Number(day.replaceAll('-',''));
  for(let i=pool.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=seed%(i+1);
    [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  return pool.slice(0,3);
}
function dailyState(old=battleState.dailyBounty){
  const day=thaiDay();
  if(old?.day!==day) old={};
  return {day,run:Math.max(0,Math.min(4,Number(old.run)||0)),tasks:dailySet(day).map(([id,label,goal,reward])=>{
    const saved=Array.isArray(old.tasks)&&old.tasks.find(t=>t?.id===id);
    return {id,label,goal,reward,count:Math.min(goal,Math.max(0,Math.floor(Number(saved?.count)||0))),claimed:saved?.claimed===true};
  })};
}
function dailyProgress(event,correct){
  const d=battleState.dailyBounty=dailyState();
  if(event==='study') d.run=correct?Math.min(4,d.run+1):0;
  for(const t of d.tasks){
    if(t.id===event || (t.id==='right'&&event==='study'&&correct)) t.count=Math.min(t.goal,t.count+1);
    if(t.id==='combo') t.count=Math.max(t.count,d.run);
  }
  dailyDot();
}
function dailyDot(){
  const ready=dailyState().tasks.some(t=>!t.claimed&&t.count===t.goal);
  for(const id of ['pkRivalTracker','pkLeagueTabTasks']) document.getElementById(id)?.classList.toggle('cc-ready',ready);
}
PkGameBus.on('hud:sync',dailyDot);
function taskPanel(){
  const d=dailyState();
  return `<section class="pk-panel cc-tasks"><h3>ภารกิจประจำวัน</h3><small>${d.day} · เริ่มชุดใหม่ 00:00 น. เวลาไทย</small>${d.tasks.map(t=>`<article><div><b>${t.label} · ${t.count}/${t.goal}</b><progress value="${t.count}" max="${t.goal}"></progress></div><button type="button" class="pk-button pk-primary" onclick="claimDaily('${t.id}','${d.day}')" ${t.claimed||t.count<t.goal?'disabled':''}>${t.claimed?'รับแล้ว':'รับ ₽'+t.reward}</button></article>`).join('')}<small role="status" id="ccClaimInfo">รับรางวัลเมื่อเข้าสู่ระบบและเชื่อมต่อ Cloud</small></section>`;
}
async function claimDaily(id,day){
  const s=pokemonCloud, d=dailyState(), task=d.tasks.find(t=>t.id===id);
  const info=msg=>{const el=document.getElementById('ccClaimInfo');if(el)el.textContent=msg};
  if(day!==d.day) return setLeagueHubTab('tasks');
  if(!task||task.claimed||task.count!==task.goal) return;
  if(!navigator.onLine||!s||!pokemonCloudIsCurrent(s)||pokemonCloudLogin()?.owner!==s.owner) return info('กรุณาเข้าสู่ระบบและเชื่อมต่ออินเทอร์เน็ต');
  const meta=pokemonCloudMeta(s.key);
  if(s.working||s.status!=='ready'||!Number.isInteger(s.revision)||meta?.owner!==s.owner||meta.revision!==s.revision) return info('กรุณาลองอีกครั้ง');
  // The reward and claimed flag share one revision-checked Apps Script write.
  // Do not credit the local wallet before the server accepts that revision.
  const raw=saveBattleState(true);
  if(!raw) return info('อ่านเซฟไม่ได้');
  task.claimed=true;
  const next=JSON.parse(raw);
  next.dailyBounty=d;
  next.money+=task.reward;
  const save=JSON.stringify(next);
  const pending=gameDialog('กำลังยืนยันรางวัล','<p>กำลังบันทึกกับ Cloud…</p>');
  pending.querySelector('button').hidden=true;
  pending.onclick=null;
  pending.oncancel=e=>e.preventDefault();
  clearTimeout(s.timer);
  s.working=true;
  s.status='saving';
  try{
    const result=await pokemonCloudRequest('Write',{token:s.token,expectedRevision:s.revision,save});
    if(!pokemonCloudIsCurrent(s)) return;
    s.working=false;
    s.status='ready';
    if(result.code==='conflict' && result.save){
      applyPokemonCloudSnapshot(s,result);
      info('โหลดเซฟล่าสุดจาก Cloud แล้ว โปรดตรวจรางวัลอีกครั้ง');
      return;
    }
    if(!result.ok){
      info('ยังไม่ได้ยืนยันรางวัล ลองใหม่เมื่อเชื่อมต่อได้');
      if(pokemonCloudMeta(s.key)?.dirty) schedulePokemonCloudWrite(s);
      return;
    }
    s.revision=result.revision;
    s.savedAt=result.savedAt;
    battleState.dailyBounty=d;
    battleState.money+=task.reward;
    localStorage.setItem(s.key,save);
    setPokemonCloudMeta(s,false);
    saveBattleState();
    syncBattleModeUI();
    dailyDot();
    info('รับ ₽'+task.reward+' แล้ว');
    window.dispatchEvent(new CustomEvent('pokemon-cloud-save',{detail:{leaderboardSynced:true}}));
  }catch(_){s.status='local_storage';info('ตรวจสอบเซฟ Cloud ก่อนรับอีกครั้ง')}
  finally{s.working=false;pending.close()}
}
function avatarSelect(){
  return `<label class="cc-avatar">รูปเทรนเนอร์ <select onchange="changeAvatar(this.value)">${TRAINER_AVATARS.map(a=>`<option value="${a.slug}" ${a.slug===battleState.trainerAvatar?'selected':''}>${escapeHtml(a.name)}</option>`).join('')}</select></label>`;
}
function changeAvatar(slug){
  if(!TRAINER_AVATARS.some(a=>a.slug===slug))return;
  battleState.trainerAvatar=slug;
  saveBattleState();syncBattleModeUI();
}
function leaguePodium(entries){
  return `<div class="cc-podium">${[2,1,3].map(r=>{
    const p=entries.find(e=>e.rank===r);
    if(!p) return '<span></span>';
    const a=TRAINER_AVATARS.find(a=>a.slug===p.trainerAvatar)||TRAINER_AVATARS[0];
    const id=Number(p.party?.[0]?.id);
    return `<button type="button" onclick="viewRival(${r})"><b>#${r}</b><div class="league-duo"><img src="${TRAINER_SPRITE(a.slug)}" alt="">${id>0&&id<=1025?`<img src="${MINI_FALLBACK(id)}" alt="">`:''}</div><strong>${escapeHtml(p.trainerName||'Trainer')}</strong></button>`;
  }).join('')}</div>`;
}
function viewRival(rank){
  const p=pokemonLeaderboardData.entries.find(e=>e.rank===rank)|| (pokemonLeaderboardData.myEntry?.rank===rank?pokemonLeaderboardData.myEntry:null);
  if(!p)return;
  const a=TRAINER_AVATARS.find(a=>a.slug===p.trainerAvatar)||TRAINER_AVATARS[0];
  gameDialog('#'+rank+' · '+(p.trainerName||'Trainer'),`<div class="cc-bio"><img src="${TRAINER_SPRITE(a.slug)}" alt=""><div>${escapeHtml(pokemonLeaderboardProgress(p))}<br>เข็มกลัดรวม ${Number(p.totalBadges??p.badges)||0} · รอบโลก ${Number(p.worldRounds)||0}</div></div><div class="cc-targets">${Array.from({length:6},(_,i)=>{
    const m=p.party?.[i],id=Number(m?.id);
    return id>0&&id<=1025?`<div><img src="${MINI_FALLBACK(id)}" alt=""><b>${escapeHtml(_pokedexStatsDb?.[id]?.n||'#'+id)}</b><small>Lv.${Number(m.level)||1}${m.shiny?' ✦ Shiny':''}</small></div>`:'<div>ว่าง</div>';
  }).join('')}</div>`);
}
function leagueOwner(){return pokemonCloudLogin()?.owner||''}
function checkPromotion(previous,data,afterSave){
  const p=previous.myEntry,q=data.myEntry;
  if(!navigator.onLine||!afterSave||!data.owner||previous.owner!==data.owner||previous.status==='error'||!p||!q||!(q.rank>0&&q.rank<p.rank)) return;
  const first=['regionsCleared','totalBadges','worldRounds','season','regionIdx','cityIdx','stageStep'].find(k=>Number(q[k]||0)!==Number(p[k]||0));
  if(!first||Number(q[first])<=Number(p[first]))return;
  showPkRankUpToast('RANK UP · #'+p.rank+' → #'+q.rank);
  if(!battleState.muted)playBattleSfx('victory');
}



function returnToBattleAfterBagAction(){
  if(PkScreenStack.top()==='BAG') PkScreenStack.closeAll();
  updateQuickItem();
}
function quickInfo(){
  const item=MART_CATALOG.find(x=>x.id===battleState.quickItemId)||MART_CATALOG.find(x=>x.id==='pokeball');
  const count=Number(battleState.bag?.[item.id])||0;
  const ball=ITEM_SECTIONS.find(s=>s.id==='balls').items.includes(item.id);
  const reason=!count?item.name+' หมดแล้ว · เปลี่ยนไอเทมหรือซื้อเพิ่มที่ร้านค้า':
    _battleCatchInProgress?'กำลังจับอยู่':ball?getItemMenuAction(item,false,count,false).reason:'';
  return {item,count,reason,ball};
}
function updateQuickItem(){
  const btn=document.getElementById('btnQuickItem');
  if(!btn)return;
  const bar=btn.closest('.tower-tools');
  bar.hidden=!battleState.starterChosen;
  if(bar.hidden)return;
  const {item,count,reason,ball}=quickInfo();
  const rate=ball&&!reason?' · '+Math.round(getCatchProbability(item.id)*100)+'%':'';
  btn.title=item.name+rate+' (Q) · '+(reason||'เปลี่ยนได้ในกระเป๋า');
  btn.setAttribute('aria-label',item.name+' ×'+count+rate+(reason?' · '+reason:''));
  btn.classList.toggle('blocked',!!reason);
  const stamp=[item.id,count,rate].join(':');
  if(btn.dataset.stamp!==stamp){
    btn.dataset.stamp=stamp;
    btn.innerHTML=`${pokemonMenuIcon(item.slug)}<b>×${count}</b>`;
  }
}
function pinQuickItem(id){
  if(!MART_CATALOG.some(x=>x.id===id))return;
  battleState.quickItemId=id;
  saveBattleState();updateQuickItem();
  if(PkScreenStack.top()==='BAG')renderPokemonItemMenu(document.getElementById('gbaPanelBag'),'bag');
}
function triggerQuickItem(){
  if(!battleState.enabled||!battleState.starterChosen||PkScreenStack.top()!=='BATTLE_QUIZ'||document.querySelector('dialog[open],.modal-overlay.show,.modal-backdrop.show')||_pendingEvolution||_pendingEnemyReplacement)return;
  const {item,reason}=quickInfo();
  if(reason){setBattleDialog(reason);return}
  if(targetedItem(item)&&(item.held||item.evolution||['revive','maxRevive','rareCandy'].includes(item.id)||targetReason(item,battleState.activePartyIdx)))return chooseRecipient(item.id);
  useBagItem(item.id);
}
PkGameBus.on('hud:sync',updateQuickItem);

