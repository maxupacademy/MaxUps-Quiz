const POKEMON_CLOUD_SESSION = 'maxups_pokemon_cloud_login_v1';
const POKEMON_CLOUD_DELAY = 1800;
let pokemonCloud = null;
let quizCloudSync = null;

function canUsePokemonCloud(username) {
  return /^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username) && username !== 'anonymous';
}

async function pokemonCloudRequest(action, fields) {
  const tower=action.startsWith('pvp_');
  const endpoint = window.QUIZ_GAS_WEBAPP_URL;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(endpoint || '')) {
    return { ok: false, code: 'unavailable' };
  }
  const body = JSON.stringify({ action: tower?action:'pokemonCloud' + action, ...fields });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), tower?18000:9000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      credentials: 'omit',
      cache: 'no-store',
      body,
      signal: controller.signal,
      keepalive: /Write$/.test(action) && new Blob([body]).size < 60000
    });
    if (response.status===403) return {ok:false,code:'forbidden'};
    if (!response.ok) return { ok: false, code: 'unavailable' };
    const result = await response.json();
    return typeof result?.ok === 'boolean' ? result : { ok: false, code: 'unavailable' };
  } catch (_) {
    return { ok: false, code: 'unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}

async function pokemonCloudLeaderboardGet() {
  const login = pokemonCloudLogin();
  return pokemonCloudRequest('LeaderboardGet', login ? { token: login.token } : {});
}

async function authenticatePokemonCloud(username, password, createIfMissing, allowLegacyProfileLink = false) {
  if (!canUsePokemonCloud(username)) return { ok: false, code: 'username' };
  if (!window.crypto?.subtle || !navigator.onLine) return { ok: false, code: 'unavailable' };
  const fields = {
    username,
    verifier: await derivePokemonCloudVerifier(username, password),
    legacyProfileLink: allowLegacyProfileLink === true
  };
  let result = await pokemonCloudRequest('SignIn', fields);
  if (createIfMissing && ['account_missing', 'legacy_profile_found'].includes(result.code)) {
    result = await pokemonCloudRequest('Create', fields);
    if (result.code === 'already_registered') result = await pokemonCloudRequest('SignIn', fields);
  }
  return result;
}

async function derivePokemonCloudVerifier(username, password) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode('ple-cc-pokemon-cloud-v1:' + username), iterations: 600000
  }, key, 256);
  return Array.from(new Uint8Array(bits), n => n.toString(16).padStart(2, '0')).join('');
}

function setPokemonCloudLogin(username, result) {
  const entry = JSON.stringify({
    username,
    token: result.token,
    owner: result.owner,
    expires: result.expires,
    isAdmin: !!result.isAdmin
  });
  try {
    localStorage.setItem(POKEMON_CLOUD_SESSION, entry);
    sessionStorage.removeItem(POKEMON_CLOUD_SESSION);
  } catch (_) {
    try { sessionStorage.setItem(POKEMON_CLOUD_SESSION, entry); } catch (_) {}
  }
}

async function syncCloudSessionAdminStatus() {
  const login = pokemonCloudLogin();
  if (!login || !currentUser || currentUser.username === 'anonymous' || !navigator.onLine) return login;
  const res = await pokemonCloudRequest('SessionCheck', { username: login.username, token: login.token });
  if (res && res.ok) {
    setPokemonCloudLogin(login.username, { ...login, isAdmin: !!res.isAdmin });
    if (typeof updateLobbyAdminUI === 'function') updateLobbyAdminUI();
    return pokemonCloudLogin();
  }
  return login;
}

function stopPokemonCloudSync() {
  clearTimeout(pokemonCloud?.timer);
  pokemonCloud = null;
  try { localStorage.removeItem(POKEMON_CLOUD_SESSION); } catch (_) {}
  try { sessionStorage.removeItem(POKEMON_CLOUD_SESSION); } catch (_) {}
}

function stopQuizCloudSync() {
  clearTimeout(quizCloudSync?.timer);
  quizCloudSync = null;
}

function pokemonCloudLogin() {
  if (!currentUser || currentUser.username === 'anonymous') return null;
  for (const key of ['localStorage', 'sessionStorage']) {
    try {
      const storage = window[key];
      const raw = storage.getItem(POKEMON_CLOUD_SESSION);
      if (!raw) continue;
      const login = JSON.parse(raw);
      if (!login?.token || !login.owner || !(login.expires > Date.now())) {
        storage.removeItem(POKEMON_CLOUD_SESSION);
        continue;
      }
      if (login.username !== currentUser.username) continue;
      if (key === 'sessionStorage') setPokemonCloudLogin(login.username, login);
      return login;
    } catch (_) {}
  }
  return null;
}

function pokemonCloudMeta(key) {
  try { return JSON.parse(localStorage.getItem(key + '__cloud_v1')); } catch (_) { return null; }
}

function setPokemonCloudMeta(state, dirty) {
  localStorage.setItem(state.key + '__cloud_v1', JSON.stringify({
    owner: state.owner, revision: state.revision, savedAt: state.savedAt, dirty
  }));
}

function pokemonCloudIsCurrent(state) {
  return pokemonCloud === state && currentUser?.username === state.username && getBattleStorageKey() === state.key;
}

function startPokemonCloudSync() {
  const login = pokemonCloudLogin();
  if (!login) return;
  if (pokemonCloud && pokemonCloud.token === login.token && pokemonCloudIsCurrent(pokemonCloud)) {
    return pokemonCloud.initialRead;
  }
  clearTimeout(pokemonCloud?.timer);
  const state = { ...login, key: getBattleStorageKey(), status: 'loading', working: false };
  pokemonCloud = state;
  state.initialRead = readPokemonCloud(state);
  return state.initialRead;
}

let pokemonCloudAutoLinkPromise = null;
async function autoLinkLocalPokemonSaveToCloud() {
  if (pokemonCloudLogin()) return { ok: true, existing: true };
  const username = currentUser?.username;
  if (!username || username === 'anonymous' || !navigator.onLine) return { ok: false, code: 'local_only' };
  const users = getLocalUsers();
  const local = Object.hasOwn(users, username) ? users[username] : null;
  if (!local?.pass || local.cloud) return { ok: false, code: 'local_only' };
  if (pokemonCloudAutoLinkPromise) return pokemonCloudAutoLinkPromise;

  pokemonCloudAutoLinkPromise = (async () => {
    const result = await authenticatePokemonCloud(username, local.pass, true, true);
    if (currentUser?.username !== username) return { ok: false, code: 'sign_in' };
    if (!result.ok) {
      const messages = {
        credentials: 'บัญชี Cloud ชื่อนี้มีอยู่แล้ว แต่รหัสผ่านไม่ตรงกับบัญชี local · เซฟเดิมยังอยู่ในเครื่อง',
        short_password: 'รหัสผ่านบัญชี local สั้นเกินไปสำหรับ Cloud (ต้องมีอย่างน้อย 10 ตัว) · เซฟยังอยู่ในเครื่อง',
        legacy_profile_found: 'พบโปรไฟล์ Quiz เดิม · เข้าสู่ระบบจากเบราว์เซอร์เดิมด้วยรหัสเดิมเพื่อเชื่อม Cloud อัตโนมัติ',
        quiz_link_conflict: 'โปรไฟล์ Quiz นี้ผูกกับบัญชี Cloud อื่นอยู่ · กรุณาติดต่อผู้ดูแล',
        quiz_link_unavailable: 'ผู้ดูแลยังไม่ได้เชื่อมไฟล์ Google Sheets Quiz กับ Cloud · เซฟในเครื่องยังอยู่',
        username: 'ชื่อบัญชีนี้ใช้กับ Cloud ไม่ได้ · เซฟเดิมยังอยู่ในเครื่อง',
        retry_later: 'Cloud ขอให้รอสักครู่ก่อนเชื่อมบัญชี · เซฟยังอยู่ในเครื่อง',
        unavailable: 'ยังเชื่อม Cloud ไม่ได้ · เกมจะใช้เซฟในเครื่องต่อไป'
      };
      if (messages[result.code]) setBattleDialog(messages[result.code]);
      refreshPokemonCloudPanel();
      return result;
    }

    const latestUsers = getLocalUsers();
    const latestLocal = latestUsers[username] || local;
    const { pass, ...profile } = latestLocal;
    saveLocalUsers({ ...latestUsers, [username]: { ...profile, username, cloud: true } });
    setPokemonCloudLogin(username, result);
    startPokemonCloudSync();
    startQuizCloudSync();
    setBattleDialog('กำลังเชื่อมและสำรองเซฟ Pokémon ขึ้น Cloud…');
    refreshPokemonCloudPanel();
    return { ...result, linked: true };
  })();

  try { return await pokemonCloudAutoLinkPromise; }
  finally { pokemonCloudAutoLinkPromise = null; }
}

function pokemonCloudHasProgress(raw) {
  try {
    const save = JSON.parse(raw);
    return !!(save?.starterChosen || save?.party?.length || save?.pcBox?.length || save?.wins);
  } catch (_) {
    return !!raw;
  }
}

async function readPokemonCloud(state) {
  if (!pokemonCloudIsCurrent(state) || state.working) return;
  const revisionBeforeRead = state.revision;
  const saveBeforeRead = localStorage.getItem(state.key);
  state.working = true;
  state.status = 'loading';
  refreshPokemonCloudPanel();
  const remote = await pokemonCloudRequest('Read', { token: state.token });
  if (!pokemonCloudIsCurrent(state)) return;
  state.working = false;
  if (!remote.ok) {
    setPokemonCloudError(state, remote);
    return;
  }

  const local = localStorage.getItem(state.key);
  if (remote.save && local !== remote.save) {
    const meta = pokemonCloudMeta(state.key);
    if (revisionBeforeRead === remote.revision && local !== saveBeforeRead &&
        meta?.owner === state.owner && meta.dirty) {
      state.savedAt = remote.savedAt;
      state.status = 'ready';
      refreshPokemonCloudPanel();
      schedulePokemonCloudWrite(state);
      return;
    }
    applyPokemonCloudSnapshot(state, remote);
    return;
  }
  state.revision = remote.revision;
  state.savedAt = remote.savedAt;
  state.status = 'ready';
  const autoUploadLocalSave = !remote.save && pokemonCloudHasProgress(local);
  setPokemonCloudMeta(state, autoUploadLocalSave);
  refreshPokemonCloudPanel();
  if (autoUploadLocalSave) writePokemonCloud(state);
}

function applyPokemonCloudSnapshot(state, remote) {
  const wasEnabled = battleState.enabled;
  clearTimeout(state.timer);
  try {
    const snapshot = JSON.parse(remote.save);
    if (typeof snapshot?.starterChosen !== 'boolean' || !Array.isArray(snapshot.party)) {
      throw new Error('Invalid Cloud save');
    }
  } catch (_) {
    setPokemonCloudError(state, { code: 'invalid_save' });
    return false;
  }
  try {
    const raw = localStorage.getItem(state.key);
    if (raw !== remote.save && pokemonCloudHasProgress(raw)) localStorage.setItem(state.key + '__previous_local', raw);
    localStorage.setItem(state.key, remote.save);
    state.revision = remote.revision;
    state.savedAt = remote.savedAt;
    setPokemonCloudMeta(state, false);
  } catch (_) {
    state.status = 'local_storage';
    refreshPokemonCloudPanel();
    return false;
  }
  state.status = 'ready';
  loadBattleState();
  battleState.enabled = wasEnabled;
  syncBattleModeUI();
  refreshPokemonCloudPanel();
  return true;
}

function notePokemonCloudSave(raw) {
  const key = getBattleStorageKey();
  const meta = pokemonCloudMeta(key);
  if (meta && !meta.dirty) {
    localStorage.setItem(key + '__cloud_v1', JSON.stringify({ ...meta, dirty: true }));
  }
  const state = pokemonCloud;
  if (!state || !pokemonCloudIsCurrent(state) || !Number.isInteger(state.revision)) return;
  if (['sign_in', 'invalid', 'local_storage'].includes(state.status) || (!pokemonCloudHasProgress(raw) && !state.revision)) return;
  if (!meta || meta.owner !== state.owner) return;
  schedulePokemonCloudWrite(state);
  refreshPokemonCloudPanel();
}

function schedulePokemonCloudWrite(state, delay = POKEMON_CLOUD_DELAY) {
  clearTimeout(state.timer);
  state.timer = setTimeout(() => writePokemonCloud(state), delay);
}

function flushPokemonCloudSave() {
  const state = pokemonCloud;
  if (!state) return;
  if (state.status === 'saving') {
    state.flushAfterWrite = true;
    return;
  }
  writePokemonCloud(state);
}

async function savePokemonCloudNow() {
  const state = pokemonCloud;
  if (!state || !pokemonCloudLogin() || !pokemonCloudIsCurrent(state)) return { ok: false, code: 'sign_in' };
  if (state.working) return { ok: false, code: state.status === 'loading' ? 'loading' : 'saving' };
  if (['invalid', 'local_storage'].includes(state.status)) return { ok: false, code: state.status };
  if (!Number.isInteger(state.revision)) return { ok: false, code: 'loading' };
  const meta = pokemonCloudMeta(state.key);
  if (!meta || meta.owner !== state.owner) return { ok: false, code: 'sign_in' };
  setPokemonCloudMeta(state, true);
  clearTimeout(state.timer);
  return writePokemonCloud(state);
}

async function writePokemonCloud(state) {
  if (!pokemonCloudIsCurrent(state)) return { ok: false, code: 'sign_in' };
  if (state.working) return { ok: false, code: 'saving' };
  if (!Number.isInteger(state.revision)) return { ok: false, code: 'loading' };
  if (state.status === 'sign_in') return { ok: false, code: 'sign_in' };
  if (['invalid', 'local_storage'].includes(state.status)) return { ok: false, code: state.status };
  const meta = pokemonCloudMeta(state.key);
  if (meta?.owner !== state.owner || !meta.dirty) return { ok: false, code: 'unchanged' };
  const save = localStorage.getItem(state.key);
  if (!save || (!state.revision && !pokemonCloudHasProgress(save))) return;
  clearTimeout(state.timer);
  state.working = true;
  state.status = 'saving';
  refreshPokemonCloudPanel();
  // Send a compact public preview. The arena reconstructs stats from the persisted save.
  let partySnapshot=[];
  try {
    const party=JSON.parse(save)?.party;
    if(Array.isArray(party))partySnapshot=party.filter(Boolean).slice(0,6).map(m=>({
      id:m.id,lv:m.level,shiny:!!m.isShiny,item:String(m.heldItem||'').slice(0,24),
      moves:(Array.isArray(m.moves)?m.moves:[]).slice(0,4).map(v=>String(v?.name||v).slice(0,28))
    }));
  } catch (_) { /* The original save still goes through server validation. */ }
  const result = await pokemonCloudRequest('Write', {
    partySnapshot,
    token: state.token, expectedRevision: state.revision, save
  });
  if (!pokemonCloudIsCurrent(state)) return;
  state.working = false;
  const flushAfterWrite = state.flushAfterWrite;
  state.flushAfterWrite = false;
  const saveAccepted = result.ok || (result.code === 'conflict' && result.save === save);
  if (saveAccepted) {
    const changed = localStorage.getItem(state.key) !== save;
    state.revision = result.revision;
    state.savedAt = result.savedAt;
    setPokemonCloudMeta(state, changed);
    state.status = 'ready';
    if (changed) schedulePokemonCloudWrite(state, flushAfterWrite ? 0 : POKEMON_CLOUD_DELAY);
    window.dispatchEvent(new CustomEvent('pokemon-cloud-save', {
      detail: { leaderboardSynced: result.leaderboardSynced !== false, leaderboardAutoShare: result.leaderboardAutoShare === true }
    }));
  } else if (result.code === 'conflict' && result.save) {
    const loaded = applyPokemonCloudSnapshot(state, result);
    return loaded ? { ok: true, cloudLoaded: true } : { ok: false, code: state.status };
  } else {
    setPokemonCloudError(state, result);
    return { ok: false, code: result.code || 'unavailable' };
  }
  refreshPokemonCloudPanel();
  return { ok: true, leaderboardSynced: result.leaderboardSynced !== false, leaderboardAutoShare: result.leaderboardAutoShare === true };
}

function setPokemonCloudError(state, result) {
  state.status = result.code === 'sign_in' ? 'sign_in' : result.code === 'invalid_save' ? 'invalid' : 'offline';
  if (state.status === 'offline' && navigator.onLine) {
    clearTimeout(state.timer);
    state.timer = setTimeout(retryPokemonCloudSync, 20000);
  }
  refreshPokemonCloudPanel();
}

function retryPokemonCloudSync() {
  const state = pokemonCloud;
  if (!state || state.status === 'invalid' || state.status === 'sign_in') return;
  if (state.status !== 'local_storage' && Number.isInteger(state.revision) && pokemonCloudMeta(state.key)?.dirty) {
    writePokemonCloud(state);
  } else {
    readPokemonCloud(state);
  }
}

function pokemonCloudPanelContent() {
  const state = pokemonCloud;
  if (!state || state.status === 'sign_in' || state.expires <= Date.now()) {
    return '<p>เซฟในเครื่อง · ยังไม่ได้เชื่อม Cloud</p>';
  }
  const saved = state.savedAt ? new Date(state.savedAt).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'medium'
  }) : '';
  if (state.status === 'offline') return saved ? '<p>บันทึกออนไลน์ล่าสุด ' + saved + '</p>' : '';
  if (state.status === 'loading') return '<p>กำลังโหลดเซฟออนไลน์…</p>';
  if (state.status === 'invalid') return '<p>ซิงก์เซฟไม่ได้ · เก็บเซฟในเครื่องไว้แล้ว</p>';
  if (state.status === 'local_storage') return '<p>โหลดเซฟออนไลน์ลงเครื่องไม่สำเร็จ</p>';
  if (state.status === 'saving' || pokemonCloudMeta(state.key)?.dirty) return '<p>กำลังบันทึกเซฟออนไลน์…</p>';
  return '<p>' + (saved ? 'บันทึกออนไลน์ล่าสุด ' + saved : 'ยังไม่มีเซฟออนไลน์') + '</p>';
}

function refreshPokemonCloudPanel() {
  const panel = document.getElementById('pokemonCloudStatus');
  if (panel) panel.innerHTML = pokemonCloudPanelContent();
}

function quizCloudCurrent(state) {
  return quizCloudSync === state && currentUser?.username === state.username &&
    pokemonCloudLogin()?.token === state.token;
}

function readDismissedAnnouncementsMap() {
  try {
    const raw = JSON.parse(localStorage.getItem('PLE_DISMISSED_ANNOUNCEMENTS') || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch (_) {}
  return {};
}

function writeDismissedAnnouncementsMap(map) {
  try {
    localStorage.setItem('PLE_DISMISSED_ANNOUNCEMENTS', JSON.stringify(map || {}));
  } catch (_) {}
}

function quizCloudLocalSnapshot() {
  const progress = getQuizProgress();
  const exams = getExamHistory();
  let deletedExams = [];
  try { deletedExams = JSON.parse(localStorage.getItem(EXAM_HISTORY_KEY + '__deleted__' + currentUser.username.toLowerCase()) || '[]'); } catch (_) {}
  return JSON.stringify({
    progress: progress && typeof progress === 'object' ? progress : {},
    exams: Array.isArray(exams) ? exams.slice(0, 3000) : [],
    deletedExams: Array.isArray(deletedExams) ? deletedExams : [],
    dismissedAnnouncements: readDismissedAnnouncementsMap()
  });
}

function quizCloudMergeSnapshots(first, second) {
  const merged = {
    progress: { ...(first?.progress || {}) },
    exams: [...(Array.isArray(first?.exams) ? first.exams : [])],
    deletedExams: [...new Set([...(first?.deletedExams || []), ...(second?.deletedExams || [])].map(String))].slice(-5000),
    profileBaseline: first?.profileBaseline || second?.profileBaseline || null,
    dismissedAnnouncements: { ...(first?.dismissedAnnouncements || {}) }
  };
  for (const [annId, ver] of Object.entries(second?.dismissedAnnouncements || {})) {
    const cleanVer = Number(ver) || 0;
    if (cleanVer > (Number(merged.dismissedAnnouncements[annId]) || 0)) {
      merged.dismissedAnnouncements[annId] = cleanVer;
    }
  }
  for (const [id, next] of Object.entries(second?.progress || {})) {
    const old = merged.progress[id];
    if (!old || String(next?.timestamp || '') > String(old?.timestamp || '')) merged.progress[id] = next;
    else if (old) merged.progress[id] = {
      ...old,
      attempts: Math.max(Number(old.attempts) || 0, Number(next?.attempts) || 0),
      wrongCount: Math.max(Number(old.wrongCount) || 0, Number(next?.wrongCount) || 0),
      lastWrongAt: [old.lastWrongAt || '', next?.lastWrongAt || ''].sort()[1] || null
    };
  }
  const exams = new Map();
  for (const exam of [...merged.exams, ...(Array.isArray(second?.exams) ? second.exams : [])]) {
    if (!exam?.id || (exam.username && exam.username !== currentUser?.username)) continue;
    if (!exams.has(String(exam.id))) exams.set(String(exam.id), exam);
  }
  const deleted = new Set(merged.deletedExams);
  merged.exams = [...exams.values()].filter(exam => !deleted.has(String(exam.id))).sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || ''))).slice(0, 3000);
  return merged;
}

function applyQuizCloudSnapshot(snapshot) {
  if (!currentUser || currentUser.username === 'anonymous') return false;
  try {
    localStorage.setItem(getProgressStorageKey(), JSON.stringify(snapshot.progress || {}));
    localStorage.setItem(getExamHistoryStorageKey(), JSON.stringify(snapshot.exams || []));
    localStorage.setItem(EXAM_HISTORY_KEY + '__deleted__' + currentUser.username.toLowerCase(), JSON.stringify(snapshot.deletedExams || []));
    if (snapshot.dismissedAnnouncements && typeof snapshot.dismissedAnnouncements === 'object') {
      const mergedDismissed = { ...readDismissedAnnouncementsMap() };
      for (const [annId, ver] of Object.entries(snapshot.dismissedAnnouncements)) {
        const cleanVer = Number(ver) || 0;
        if (cleanVer > (Number(mergedDismissed[annId]) || 0)) mergedDismissed[annId] = cleanVer;
      }
      writeDismissedAnnouncementsMap(mergedDismissed);
    }
    return true;
  } catch (_) { return false; }
}

async function startQuizCloudSync() {
  const login = pokemonCloudLogin();
  if (!login || !currentUser || currentUser.username === 'anonymous' || !navigator.onLine) return { ok: false, code: 'sign_in' };
  if (quizCloudSync?.token === login.token && quizCloudSync.ready) {
    scheduleQuizCloudWrite(quizCloudSync);
    return { ok: true, existing: true };
  }
  stopQuizCloudSync();
  const state = { username: login.username, owner: login.owner, token: login.token, ready: false, working: false };
  quizCloudSync = state;
  const remote = await pokemonCloudRequest('QuizRead', { username: state.username, token: state.token });
  if (!quizCloudCurrent(state)) return { ok: false, code: 'sign_in' };
  if (!remote.ok) {
    state.error = remote.code || 'unavailable';
    if (remote.code === 'sign_in' || remote.code === 'quiz_link_unavailable') {
      console.warn('Quiz Cloud is not linked; local quiz data is retained.');
    }
    return remote;
  }
  let remoteSnapshot = { progress: {}, exams: [] };
  try { if (remote.save) remoteSnapshot = JSON.parse(remote.save); } catch (_) {}
  const localSnapshot = JSON.parse(quizCloudLocalSnapshot());
  const merged = quizCloudMergeSnapshots(remoteSnapshot, localSnapshot);
  if (!applyQuizCloudSnapshot(merged)) return { ok: false, code: 'local_storage' };
  state.ready = true;
  state.revision = Number(remote.revision) || 0;
  state.displayName = currentUser.displayName;
  if (!remote.save || JSON.stringify(merged) !== JSON.stringify(remoteSnapshot)) await writeQuizCloud(state, merged);
  return { ok: true, revision: state.revision };
}

function scheduleQuizCloudWrite(state = quizCloudSync, delay = 1600) {
  if (!state || !state.ready || !quizCloudCurrent(state)) return;
  state.pending = true;
  clearTimeout(state.timer);
  state.timer = setTimeout(() => writeQuizCloud(state), delay);
}

async function writeQuizCloud(state = quizCloudSync, snapshot = null) {
  if (!state || !state.ready || !quizCloudCurrent(state)) return { ok: false, code: 'sign_in' };
  if (state.working) { state.pending = true; return { ok: false, code: 'saving' }; }
  state.working = true;
  state.pending = false;
  const submitted = snapshot ? JSON.stringify(snapshot) : quizCloudLocalSnapshot();
  const result = await pokemonCloudRequest('QuizWrite', {
    username: state.username, token: state.token, displayName: state.displayName || currentUser.displayName,
    save: submitted
  });
  if (!quizCloudCurrent(state)) return { ok: false, code: 'sign_in' };
  state.working = false;
  if (result.ok) {
    state.revision = Number(result.revision) || state.revision;
    state.error = '';
    if (result.save) {
      try {
        const combined = quizCloudMergeSnapshots(JSON.parse(result.save), JSON.parse(quizCloudLocalSnapshot()));
        applyQuizCloudSnapshot(combined);
      } catch (_) {}
    }
    if (state.pending || quizCloudLocalSnapshot() !== submitted) scheduleQuizCloudWrite(state, 300);
    return { ok: true, revision: state.revision };
  }
  state.error = result.code || 'unavailable';
  if (result.code === 'busy' || result.code === 'unavailable') scheduleQuizCloudWrite(state, 5000);
  return result;
}

function flushQuizCloudSync() {
  if (quizCloudSync?.ready) writeQuizCloud(quizCloudSync);
}

window.addEventListener('online', () => {
  if (pokemonCloud) retryPokemonCloudSync();
  else autoLinkLocalPokemonSaveToCloud();
  if (quizCloudSync) startQuizCloudSync();
});
window.addEventListener('pagehide', () => { flushPokemonCloudSave(); flushQuizCloudSync(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    retryPokemonCloudSync();
    if (quizCloudSync) startQuizCloudSync();
  } else { flushPokemonCloudSave(); flushQuizCloudSync(); }
});

const TowerCloud=(()=>{
  function call(op,fields={}){
    const login=pokemonCloudLogin();
    if(!login)return Promise.resolve({ok:false,code:'sign_in'});
    return pokemonCloudRequest('pvp_'+op,{build:window.QUIZ_BUILD_TIMESTAMP,...fields,token:login.token});
  }
  return {profile:()=>call('profile'),shop:item=>call('shop',{item}),
    pvpCreateRoom:options=>call('room_create',options),pvpJoinRoom:code=>call('room_join',{code}),
    pvpGetRoomState:code=>call('room_state',{code}),pvpSubmitTurn:turn=>call('room_submit_turn',turn),
    pvpReportRanked:turn=>call('report_ranked',turn),ranked:(rival,track,scope)=>call('ranked',{rival,track,...scope}),leave:code=>call('leave',{code})};
})();

