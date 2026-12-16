/* Evolution routes curated against the Complete Pokédex Dataset; see POKEMON_EVOLUTION_ATTRIBUTION.md. */
const POKEMON_BOND_MAX = 255;
const POKEMON_BOND_GAIN = { correct: 1, victory: 2, sharedVictory: 1, level: 3 };

const BATTLE_EVOLUTION_STONES = [
  { id: 'fireStone', name: 'Fire Stone', slug: 'fire-stone', price: 1200, type: 'Fire', routes: [
    [37, 38, 'Ninetales'], [58, 59, 'Arcanine'], [133, 136, 'Flareon'],
    [513, 514, 'Simisear'], [951, 952, 'Scovillain', 'Grass']
  ] },
  { id: 'waterStone', name: 'Water Stone', slug: 'water-stone', price: 1200, type: 'Water', routes: [
    [61, 62, 'Poliwrath'], [90, 91, 'Cloyster'], [120, 121, 'Starmie'],
    [133, 134, 'Vaporeon'], [271, 272, 'Ludicolo'], [515, 516, 'Simipour']
  ] },
  { id: 'thunderStone', name: 'Thunder Stone', slug: 'thunder-stone', price: 1200, type: 'Electric', routes: [
    [25, 26, 'Raichu'], [82, 462, 'Magnezone'], [133, 135, 'Jolteon'],
    [299, 476, 'Probopass', 'Rock'], [603, 604, 'Eelektross'], [737, 738, 'Vikavolt', 'Bug'],
    [938, 939, 'Bellibolt']
  ] },
  { id: 'leafStone', name: 'Leaf Stone', slug: 'leaf-stone', price: 1200, type: 'Grass', routes: [
    [44, 45, 'Vileplume'], [70, 71, 'Victreebel'], [102, 103, 'Exeggutor'],
    [133, 470, 'Leafeon'], [274, 275, 'Shiftry'], [511, 512, 'Simisage']
  ] },
  { id: 'moonStone', name: 'Moon Stone', slug: 'moon-stone', price: 1500, routes: [
    [30, 31, 'Nidoqueen'], [33, 34, 'Nidoking'], [35, 36, 'Clefable'],
    [39, 40, 'Wigglytuff'], [300, 301, 'Delcatty'], [517, 518, 'Musharna']
  ] },
  { id: 'sunStone', name: 'Sun Stone', slug: 'sun-stone', price: 1500, routes: [
    [44, 182, 'Bellossom'], [191, 192, 'Sunflora'], [546, 547, 'Whimsicott'],
    [548, 549, 'Lilligant'], [694, 695, 'Heliolisk']
  ] },
  { id: 'shinyStone', name: 'Shiny Stone', slug: 'shiny-stone', price: 1800, routes: [
    [176, 468, 'Togekiss'], [315, 407, 'Roserade'], [572, 573, 'Cinccino'], [670, 671, 'Florges']
  ] },
  { id: 'duskStone', name: 'Dusk Stone', slug: 'dusk-stone', price: 1800, routes: [
    [198, 430, 'Honchkrow'], [200, 429, 'Mismagius'], [608, 609, 'Chandelure'], [680, 681, 'Aegislash']
  ] },
  { id: 'dawnStone', name: 'Dawn Stone', slug: 'dawn-stone', price: 1800, routes: [
    [281, 475, 'Gallade', 'Psychic', 'male'], [361, 478, 'Froslass', 'Ice', 'female']
  ] },
  { id: 'iceStone', name: 'Ice Stone', slug: 'ice-stone', price: 1500, type: 'Ice', routes: [
    [133, 471, 'Glaceon'], [739, 740, 'Crabominable', 'Fighting'], [974, 975, 'Cetitan']
  ] }
];

const DATASET_EVOLUTION_USE_ITEMS = [
  'Galarica Cuff', 'Galarica Wreath', 'Black Augurite', 'Peat Block', 'Tart Apple', 'Sweet Apple',
  'Syrupy Apple', 'Cracked Pot', 'Chipped Pot', 'Metal Alloy', 'Scroll of Darkness', 'Scroll of Waters',
  'Auspicious Armor', 'Malicious Armor', 'Unremarkable Teacup', 'Masterpiece Teacup', 'Linking Cord'
];
const DATASET_EVOLUTION_HELD_ITEMS = [
  'Strawberry Sweet', 'Berry Sweet', 'Love Sweet', 'Star Sweet', 'Clover Sweet', 'Flower Sweet', 'Ribbon Sweet',
  "King's Rock", 'Metal Coat', 'Razor Claw', 'Protector', 'Oval Stone', 'Dragon Scale', 'Electirizer',
  'Magmarizer', 'Upgrade', 'Dubious Disc', 'Razor Fang', 'Prism Scale', 'Reaper Cloth', 'Deep Sea Tooth',
  'Deep Sea Scale', 'Sachet', 'Whipped Dream', 'Meteorite'
];
function evolutionItemSlug(name) {
  return String(name || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function evolutionItemId(name) {
  const catalogItem = EVOLUTION_STONE_CATALOG?.find(item => item.name.toLowerCase() === String(name || '').toLowerCase());
  if (catalogItem) return catalogItem.id;
  return evolutionItemSlug(name).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

const DATASET_EVOLUTION_ITEM_CATALOG = [
  ...DATASET_EVOLUTION_USE_ITEMS.map(name => ({ name, held: false, price: name === 'Linking Cord' ? 2200 : 1800 })),
  ...DATASET_EVOLUTION_HELD_ITEMS.map(name => ({ name, held: true, price: 1400 }))
].map(item => ({
  id: evolutionItemSlug(item.name).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()),
  name: item.name,
  slug: evolutionItemSlug(item.name),
  desc: item.held ? '[ถือ] ใช้เป็นเงื่อนไขวิวัฒนาการบางเส้นทาง' : 'ไอเทมวิวัฒนาการสำหรับโปเกมอนที่เข้ากันได้',
  price: item.price,
  held: item.held,
  evolution: true
}));

// All other stone routes keep the familiar primary type, or are read from the Pokédex on evolution.
const POKEMON_EVOLUTION_RULES = new Map();
const EVOLUTION_STONE_CATALOG = [
  ...BATTLE_EVOLUTION_STONES.map(({ id, name, slug, price }) => ({
    id, name, slug, price, evolution: true, desc: 'ใช้วิวัฒนาการโปเกมอนที่เข้ากันได้'
  })),
  ...DATASET_EVOLUTION_ITEM_CATALOG.filter(item => !BATTLE_EVOLUTION_STONES.some(stone => stone.name.toLowerCase() === item.name.toLowerCase()))
];
const POKEMON_EVOLUTION_ITEMS = new Set(EVOLUTION_STONE_CATALOG.filter(item => !item.held).map(item => item.id));

function addPokemonEvolutionRule(fromId, rule) {
  if (!POKEMON_EVOLUTION_RULES.has(fromId)) POKEMON_EVOLUTION_RULES.set(fromId, []);
  POKEMON_EVOLUTION_RULES.get(fromId).push(rule);
}

for (const stone of BATTLE_EVOLUTION_STONES) {
  for (const [fromId, toId, toName, toType, gender] of stone.routes) {
    addPokemonEvolutionRule(fromId, {
      toId, toName, toType: toType || stone.type,
      gender, itemId: stone.id, condition: 'ใช้ ' + stone.name,
      regionExclude: fromId === 25 && toId === 26 ? 'Alola' : null
    });
  }
}

const BATTLE_FRIENDSHIP_ROUTES = [
  [172, 25, 'Pikachu', 220], [173, 35, 'Clefairy', 160], [174, 39, 'Jigglypuff', 160],
  [42, 169, 'Crobat', 160], [113, 242, 'Blissey', 160], [175, 176, 'Togetic', 160],
  [298, 183, 'Marill', 160, { toType: 'Water' }], [406, 315, 'Roselia', 160, { time: 'day' }],
  [433, 358, 'Chimecho', 220, { time: 'night' }], [427, 428, 'Lopunny', 160],
  [446, 143, 'Snorlax', 160], [447, 448, 'Lucario', 160, { time: 'day' }],
  [527, 528, 'Swoobat', 160], [541, 542, 'Leavanny', 220], [772, 773, 'Silvally', 160],
  [872, 873, 'Frosmoth', 160, { time: 'night' }],
  [133, 700, 'Sylveon', 160, { fairyMove: true, toType: 'Fairy' }],
  [133, 196, 'Espeon', 160, { time: 'day', fairyMove: false, toType: 'Psychic' }],
  [133, 197, 'Umbreon', 160, { time: 'night', fairyMove: false, toType: 'Dark' }]
];

for (const [fromId, toId, toName, minBond, conditions] of BATTLE_FRIENDSHIP_ROUTES) {
  const time = conditions?.time === 'day' ? 'ช่วงกลางวัน' : conditions?.time === 'night' ? 'ช่วงกลางคืน' : '';
  const fairyMove = conditions?.fairyMove === true ? 'มีท่าธาตุ Fairy' : conditions?.fairyMove === false ? 'ไม่มีท่าธาตุ Fairy' : '';
  const condition = ['เลเวลอัป', 'Bond ' + minBond + '+', time, fairyMove].filter(Boolean).join(' · ');
  addPokemonEvolutionRule(fromId, { toId, toName, minBond, condition, ...conditions });
}
addPokemonEvolutionRule(281, { toId: 282, toName: 'Gardevoir', minLevel: 30, condition: 'เลเวล 30' });
addPokemonEvolutionRule(361, { toId: 362, toName: 'Glalie', minLevel: 42, condition: 'เลเวล 42' });
addPokemonEvolutionRule(54, { toId: 55, toName: 'Golduck', minLevel: 33, condition: 'เลเวล 33' });
addPokemonEvolutionRule(52, { toId: 53, toName: 'Persian', minLevel: 28, condition: 'เลเวล 28' });
addPokemonEvolutionRule(744, { toId: 745, toName: 'Lycanroc (Midday)', minLevel: 25, time: 'day', condition: 'เลเวล 25 · กลางวัน' });
addPokemonEvolutionRule(744, {
  toId: 745, toName: 'Lycanroc (Midnight)', minLevel: 25, time: 'night', condition: 'เลเวล 25 · กลางคืน',
  formData: { name: 'Midnight Lycanroc', pokemonId: 10126, types: ['Rock'], stats: [85, 115, 75, 55, 75, 82], ability: 'Keen Eye', category: 'alternate' }
});
addPokemonEvolutionRule(744, {
  toId: 745, toName: 'Lycanroc (Dusk)', minLevel: 25, time: 'dusk', requiresAbility: 'OwnTempo', condition: 'เลเวล 25 · ช่วงพลบค่ำ · Ability Own Tempo',
  formData: { name: 'Dusk Lycanroc', pokemonId: 10152, types: ['Rock'], stats: [75, 117, 65, 55, 65, 110], ability: 'Tough Claws', category: 'alternate' }
});

const POKEMON_EVOLUTION_DATASET_RULES = new Map();
const POKEMON_EVOLUTION_SPECIES = new Map();
let POKEMON_EVOLUTION_DATASET_STATUS = 'loading';
function normalizeDatasetEvolution(entry) {
  const isLevelTrigger = entry.trigger === 'Level up' || entry.trigger === 'Level up in battle';
  const isItemTrigger = entry.trigger === 'Use item';
  const isTradeTrigger = entry.trigger === 'Trade or Linking Cord';
  const isMoveCountTrigger = entry.trigger === 'Use move' && !!entry.usedMove && Number(entry.minMoveCount) > 0;
  const isCriticalHitTrigger = entry.trigger === 'Land three critical hits in a battle';
  const itemId = isItemTrigger ? evolutionItemId(entry.item) : (isTradeTrigger ? evolutionItemId('Linking Cord') : null);
  const formData = entry.targetFormData || null;
  const isEeveeDayNightRoute = Number(entry.fromId) === 133 && [196, 197].includes(Number(entry.toId));
  const fairyMove = String(entry.knownMoveType || '').toLowerCase() === 'fairy' ? true : (isEeveeDayNightRoute ? false : null);
  const requiresAbility = /own tempo/i.test(String(entry.fromForm || '')) ? 'OwnTempo' : null;
  return {
    toId: Number(entry.toId),
    toName: formData?.name || entry.toName,
    toType: formData?.types?.[0],
    itemId,
    minLevel: entry.minLevel,
    minBond: entry.minBond,
    minAffection: entry.minAffection,
    minBeauty: entry.minBeauty,
    time: entry.time,
    gender: entry.gender,
    location: entry.location,
    region: entry.region,
    regionExclude: Number(entry.fromId) === 25 && Number(entry.toId) === 26 && !entry.region ? 'Alola' : null,
    fromForm: requiresAbility ? null : entry.fromForm,
    toForm: entry.toForm,
    partySpecies: entry.partySpecies,
    partyType: entry.partyType,
    tradeSpecies: entry.tradeSpecies,
    relativeStats: entry.relativeStats,
    rain: entry.rain,
    upsideDown: entry.upsideDown,
    knownMove: entry.knownMove,
    knownMoveType: entry.knownMoveType,
    fairyMove,
    heldItemId: entry.heldItem ? evolutionItemId(entry.heldItem) : null,
    usedMove: entry.usedMove,
    minMoveCount: entry.minMoveCount,
    minSteps: entry.minSteps,
    minDamageTaken: entry.minDamageTaken,
    chancePercent: entry.chancePercent,
    formData,
    requiresAbility,
    trigger: entry.trigger,
    supportedTrigger: isLevelTrigger || isItemTrigger || isTradeTrigger || isMoveCountTrigger || isCriticalHitTrigger,
    autoLevelUp: isLevelTrigger || isMoveCountTrigger,
    requiresLevelUp: isLevelTrigger || isMoveCountTrigger,
    battleWinTrigger: isCriticalHitTrigger,
    condition: (entry.conditions?.length ? entry.conditions.join(' / ') : entry.condition) + (entry.games ? ` · ${entry.games}` : ''),
    _datasetRuleId: entry.id
  };
}

const POKEMON_EVOLUTION_DATA_READY = typeof document !== 'undefined' && typeof fetch === 'function'
  ? fetch(new URL('./pokemon-evolution-data.json', document.currentScript?.src || location.href), { cache: 'force-cache' })
    .then(response => { if (!response.ok) throw new Error('Evolution data unavailable'); return response.json(); })
    .then(data => {
      for (const entry of data.evolutions || []) {
        const rule = normalizeDatasetEvolution(entry);
        if (!Number.isFinite(rule.toId)) continue;
        if (!POKEMON_EVOLUTION_DATASET_RULES.has(Number(entry.fromId))) POKEMON_EVOLUTION_DATASET_RULES.set(Number(entry.fromId), []);
        POKEMON_EVOLUTION_DATASET_RULES.get(Number(entry.fromId)).push(rule);
      }
      for (const [id, species] of Object.entries(data.species || {})) POKEMON_EVOLUTION_SPECIES.set(Number(id), species);
      POKEMON_EVOLUTION_DATASET_STATUS = 'ready';
      if (typeof syncBattleModeUI === 'function' && typeof battleState !== 'undefined' && battleState.starterChosen) syncBattleModeUI();
      return true;
    })
    .catch(() => { POKEMON_EVOLUTION_DATASET_STATUS = 'fallback'; return false; })
  : Promise.resolve(false);

function sameEvolutionRoute(a, b) {
  const key = rule => JSON.stringify([
    Number(rule.toId), rule.itemId || '', rule.heldItemId || '', rule.minLevel ?? null,
    rule.minBond ?? rule.minAffection ?? null, rule.minBeauty ?? null, rule.time || '', rule.gender || '',
    rule.region || '', rule.regionExclude || '', rule.location || '', rule.fromForm || '', rule.partySpecies || '', rule.partyType || '',
    rule.tradeSpecies || '', rule.knownMove || '', rule.knownMoveType || (rule.fairyMove ? 'fairy' : ''),
    rule.usedMove || '', rule.minMoveCount ?? null, rule.minSteps ?? null, rule.minDamageTaken ?? null,
    rule.relativeStats ?? null, !!rule.rain, !!rule.upsideDown, rule.requiresAbility || '', rule.formData?.name || '',
    rule.chancePercent ?? null, rule.toForm || '', !!rule.fairyMove
  ]);
  return key(a) === key(b);
}

function getPokemonBond(mon) {
  const value = Number(mon?.friendship);
  if (Number.isFinite(value)) return Math.max(0, Math.min(POKEMON_BOND_MAX, Math.round(value)));
  const speciesBond = Number(POKEMON_EVOLUTION_SPECIES.get(Number(mon?.id))?.friendship);
  return Number.isFinite(speciesBond) ? Math.max(0, Math.min(POKEMON_BOND_MAX, Math.round(speciesBond))) : 0;
}

function increasePokemonBond(mon, amount) {
  const gain = mon.heldItem === 'sootheBell' ? Math.ceil(amount * 1.5) : amount;
  mon.friendship = Math.min(POKEMON_BOND_MAX, getPokemonBond(mon) + gain);
}

function getEvolutionRulesForMon(mon) {
  const id = Number(mon?.id);
  const manual = POKEMON_EVOLUTION_RULES.get(id) || [];
  const dataset = POKEMON_EVOLUTION_DATASET_RULES.get(id) || [];
  return [...manual, ...dataset.filter(rule => !manual.some(existing => sameEvolutionRoute(existing, rule)))];
}

function isPersonalityEvolutionSelected(mon, selectedRule) {
  if (selectedRule.chancePercent == null) return true;
  const signature = rule => JSON.stringify([
    rule.trigger || '', rule.minLevel ?? null, rule.minBond ?? null, rule.minAffection ?? null, rule.time || '', rule.gender || '',
    rule.location || '', rule.region || '', rule.fromForm || '', rule.itemId || '', rule.heldItemId || '',
    rule.knownMove || '', rule.knownMoveType || '', rule.partySpecies || '', rule.partyType || '',
    rule.usedMove || '', rule.minMoveCount ?? null
  ]);
  const selectedSignature = signature(selectedRule);
  const branchRules = getEvolutionRulesForMon(mon)
    .filter(rule => rule.chancePercent != null && signature(rule) === selectedSignature)
    .sort((a, b) => Number(a._datasetRuleId || 0) - Number(b._datasetRuleId || 0));
  const roll = ((Number(mon.personalityValue) % 100) + 100) % 100;
  let cumulativeChance = 0;
  for (const rule of branchRules) {
    cumulativeChance += Math.max(0, Math.min(100, Number(rule.chancePercent) || 0));
    if (roll < cumulativeChance) return sameEvolutionRoute(rule, selectedRule);
  }
  return false;
}

function getEvolutionRuleStatus(mon, rule) {
  if (rule.supportedTrigger === false) return { eligible: false, label: `เงื่อนไข ${rule.trigger || 'พิเศษ'} ยังไม่รองรับ` };
  const hour = new Date().getHours();
  const isNight = hour >= 18 || hour < 6;
  const isDusk = hour >= 17 && hour < 18;
  const isDay = !isNight && !isDusk;
  if (rule.time === 'day' && !isDay) return { eligible: false, label: 'รอกลางวัน' };
  if (rule.time === 'night' && !isNight) return { eligible: false, label: 'รอกลางคืน' };
  if (rule.time === 'dusk' && !isDusk) return { eligible: false, label: 'รอช่วงพลบค่ำ' };
  if (rule.time === 'full-moon') return { eligible: false, label: 'ต้องมีคืนพระจันทร์เต็มดวง' };
  if (rule.fromForm && !String(mon.evolutionFormData?.name || mon.formName || '').toLowerCase().includes(String(rule.fromForm).toLowerCase())) {
    return { eligible: false, label: `ต้องเป็นร่าง ${rule.fromForm}` };
  }
  if (rule.region) {
    const currentRegion = typeof BATTLE_REGIONS !== 'undefined' ? BATTLE_REGIONS[battleState.regionIdx]?.name : '';
    if (String(currentRegion || '').toLowerCase() !== String(rule.region).toLowerCase()) return { eligible: false, label: `ต้องอยู่ภูมิภาค ${rule.region}` };
  }
  if (rule.regionExclude) {
    const currentRegion = typeof BATTLE_REGIONS !== 'undefined' ? BATTLE_REGIONS[battleState.regionIdx]?.name : '';
    if (String(currentRegion || '').toLowerCase() === String(rule.regionExclude).toLowerCase()) {
      return { eligible: false, label: `ใช้เส้นทางร่างภูมิภาค ${rule.regionExclude} แทน` };
    }
  }
  if (rule.location) {
    const currentRegion = typeof BATTLE_REGIONS !== 'undefined' ? BATTLE_REGIONS[battleState.regionIdx] : null;
    const currentCity = currentRegion?.cities?.[battleState.cityIdx]?.name;
    if (String(currentCity || '').toLowerCase() !== String(rule.location).toLowerCase()) return { eligible: false, label: `ต้องอยู่ที่ ${rule.location}` };
  }
  if (rule.heldItemId && mon.heldItem !== rule.heldItemId) {
    const item = EVOLUTION_STONE_CATALOG.find(entry => entry.id === rule.heldItemId);
    return { eligible: false, label: `ต้องถือ ${item?.name || rule.heldItemId}` };
  }
  if (rule.knownMove && !(mon.moves || []).some(move => String(move.name).toLowerCase() === String(rule.knownMove).toLowerCase())) {
    return { eligible: false, label: `ต้องรู้ท่า ${rule.knownMove}` };
  }
  if (rule.knownMoveType && !(mon.moves || []).some(move => String(move.type).toLowerCase() === String(rule.knownMoveType).toLowerCase())) {
    return { eligible: false, label: `ต้องรู้ท่าธาตุ ${rule.knownMoveType}` };
  }
  if (rule.partySpecies && !battleState.party.some(member => member !== mon && String(member.name).toLowerCase() === String(rule.partySpecies).toLowerCase())) {
    return { eligible: false, label: `ต้องมี ${rule.partySpecies} อยู่ในทีม` };
  }
  if (rule.partyType && !battleState.party.some(member => member !== mon &&
    [member.type, ...(Array.isArray(member.types) ? member.types : [])].filter(Boolean).some(type => String(type).toLowerCase() === String(rule.partyType).toLowerCase()))) {
    return { eligible: false, label: `ต้องมีโปเกมอนธาตุ ${rule.partyType} อยู่ในทีม` };
  }
  if (rule.tradeSpecies && !battleState.party.some(member => member !== mon && String(member.name).toLowerCase() === String(rule.tradeSpecies).toLowerCase())) {
    return { eligible: false, label: `ต้องมี ${rule.tradeSpecies} อยู่ในทีมพร้อม Linking Cord` };
  }
  if (rule.minBeauty != null) return { eligible: false, label: `ต้องมี Beauty ${rule.minBeauty} (ยังไม่มีค่าสถานะนี้)` };
  if (rule.rain) return { eligible: false, label: 'ต้องมีสภาพอากาศฝน (ยังไม่เปิดระบบอากาศ)' };
  if (rule.upsideDown) return { eligible: false, label: 'เงื่อนไขกลับหัวไม่รองรับในเว็บเกม' };
  if (rule.minSteps != null) return { eligible: false, label: `ต้องเดิน ${rule.minSteps} ก้าว (ยังไม่มีระบบเดิน)` };
  if (rule.minDamageTaken != null) return { eligible: false, label: `ต้องได้รับความเสียหาย ${rule.minDamageTaken} หน่วย` };
  if (rule.chancePercent != null) {
    if (!Number.isFinite(Number(mon.personalityValue))) return { eligible: false, label: 'กำลังอ่านค่า personality' };
    if (!isPersonalityEvolutionSelected(mon, rule)) return { eligible: false, label: `ค่า personality กำหนดรูปแบบวิวัฒนาการไว้อีกร่าง (โอกาส ${rule.chancePercent}%)` };
  }
  if (rule.minMoveCount != null) {
    const count = Number(mon.moveUseCount?.[rule.usedMove] || 0);
    if (count < rule.minMoveCount) return { eligible: false, label: `ต้องใช้ ${rule.usedMove} อีก ${rule.minMoveCount - count} ครั้ง` };
  }
  if (rule.battleWinTrigger) {
    const crits = Number(mon.criticalHitsThisBattle) || 0;
    if (crits < 3) return { eligible: false, label: `ต้องทำ Critical อีก ${3 - crits} ครั้งในแบตเทิลนี้` };
  }
  if (rule.requiresAbility && mon.ability !== rule.requiresAbility) return { eligible: false, label: 'ต้องมี Ability ' + rule.requiresAbility };
  if (rule.gender && !mon.gender) {
    const species = POKEMON_EVOLUTION_SPECIES.get(Number(mon.id));
    if (species && Number.isFinite(species.percentMale) && Number.isFinite(species.percentFemale)) {
      mon.gender = Math.random() * 100 < species.percentMale ? 'male' : 'female';
      if (typeof saveBattleState === 'function' && typeof battleState !== 'undefined') saveBattleState();
    }
  }
  if (rule.gender && mon.gender !== rule.gender) {
    return { eligible: false, label: rule.gender === 'male' ? 'ต้องเป็นเพศผู้' : 'ต้องเป็นเพศเมีย' };
  }
  if (rule.minLevel && mon.level < rule.minLevel) {
    return { eligible: false, label: 'ต้องถึง Lv.' + rule.minLevel };
  }
  const minBond = rule.minBond ?? rule.minAffection;
  if (minBond != null) {
    if (getPokemonBond(mon) < minBond) return { eligible: false, label: 'Bond ยังไม่ถึง ' + minBond };
    const knowsFairyMove = (mon.moves || []).some(move => move.type === 'Fairy');
    if (rule.fairyMove === true && !knowsFairyMove) return { eligible: false, label: 'ต้องมีท่าธาตุ Fairy' };
    if (rule.fairyMove === false && knowsFairyMove) return { eligible: false, label: 'ท่าธาตุ Fairy จะนำไปสู่ Sylveon' };
  }
  if (rule.relativeStats != null) {
    const difference = Math.sign((Number(mon.atk) || 0) - (Number(mon.def) || 0));
    if (difference !== Number(rule.relativeStats)) return { eligible: false, label: 'ต้องมีค่าสถานะ ATK/DEF ตามเงื่อนไข' };
  }
  return { eligible: true, label: rule.itemId ? 'ใช้ไอเทมได้' : (rule.minBond != null || rule.minAffection != null) ? 'พร้อมเมื่อเลเวลอัป' : 'ถึงเงื่อนไขแล้ว' };
}

function getEvolutionItemTargets(itemId) {
  return battleState.party.flatMap((mon, partyIdx) => getEvolutionRulesForMon(mon)
    .filter(rule => rule.itemId === itemId && getEvolutionRuleStatus(mon, rule).eligible)
    .map(rule => ({ mon, partyIdx, rule })));
}

function useEvolutionItemForParty(partyIdx, itemId) {
  if (!POKEMON_EVOLUTION_ITEMS.has(itemId) || !(Number(battleState.bag[itemId]) > 0) || _pendingEvolution || _battleCatchInProgress) return;
  const match = getEvolutionItemTargets(itemId).find(entry => entry.partyIdx === partyIdx);
  if (!match) {
    setBattleDialog('โปเกมอนที่เลือกใช้หินนี้ไม่ได้');
    return;
  }
  const stone = EVOLUTION_STONE_CATALOG.find(item => item.id === itemId);
  if(showEvolutionPrompt(partyIdx, match.mon, {
    id: match.rule.toId, name: match.rule.toName, type: match.rule.toType,
    rule: match.rule, itemId, itemName: stone.name
  })) returnToBattleAfterBagAction();
}
