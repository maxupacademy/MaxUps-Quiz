
function isCloudAdminUsername_(username) {
  const u = String(username || '').trim().toLowerCase();
  return u === 'maxnum' || u === 'admin';
}

// Pokémon cloud data lives in its own private spreadsheet. The quiz API never reads it.
var POKEMON_CLOUD_TTL_MS = 12 * 60 * 60 * 1000;
var POKEMON_CLOUD_CHUNK = 40000;
var POKEMON_CLOUD_CHUNKS = 23;
var POKEMON_CLOUD_DEFAULT_ADMIN_VERIFIER = 'd29f4058c7b7ef160e01ee3a314374e5363072cd87c0ac3241110261c1aaeb70';

function handlePokemonCloud_(data) {
  return handlePokemonLocal_(data);
}

function handlePokemonLocal_(data) {
  try {
    if (data.action === 'pokemonCloudStatus') return { ok: true, version: 1 };
    if (data.action === 'pokemonCloudSessionCheck') {
      const idCheck = typeof quizCloudIdentity_ === 'function' ? quizCloudIdentity_(data) : null;
      if (!idCheck) return { ok: false, code: 'sign_in' };
      const adminFlag = typeof isCloudAdminUsername_ === 'function' ? isCloudAdminUsername_(idCheck.username) : false;
      return { ok: true, username: idCheck.username, isAdmin: adminFlag };
    }
    if (data.action === 'pokemonCloudLeaderboardGet') return pokemonCloudLeaderboardGet_(data);
    if (data.action === 'pokemonCloudQuizRead' || data.action === 'pokemonCloudQuizWrite') return handleQuizCloud_(data);
    if (data.action === 'pokemonCloudSignIn' || data.action === 'pokemonCloudCreate') {
      return pokemonCloudAuth_(data, data.action === 'pokemonCloudCreate');
    }
    if (data.action !== 'pokemonCloudRead' && data.action !== 'pokemonCloudWrite') {
      return { ok: false, code: 'unknown_action' };
    }
    const secret = PropertiesService.getScriptProperties().getProperty('POKEMON_CLOUD_SECRET');
    const owner = pokemonCloudReadToken_(secret, data.token);
    if (!owner) return { ok: false, code: 'sign_in' };
    const db = pokemonCloudBook_(false);
    if (!db) return { ok: false, code: 'unavailable' };
    const saves = db.getSheetByName('Pokemon Saves');
    if (data.action === 'pokemonCloudRead') {
      return { ok: true, ...pokemonCloudLoad_(saves, owner) };
    }
    const payload = pokemonCloudEncode_(data.save);
    if (!payload || !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 0) {
      return { ok: false, code: 'invalid_save' };
    }
    return pokemonCloudLocked_(() => {
      const current = pokemonCloudLoad_(saves, owner);
      if (current.revision !== data.expectedRevision) {
        if (current.save === data.save) {
          const synced = pokemonCloudUpdateLeaderboard_(db, owner, JSON.parse(current.save), current.savedAt);
          return synced
            ? { ok: true, revision: current.revision, savedAt: current.savedAt, leaderboardSynced: true, leaderboardAutoShare: true }
            : { ok: false, code: 'unavailable', revision: current.revision, savedAt: current.savedAt };
        }
        return { ok: false, code: 'conflict', ...current };
      }
      const revision = current.revision + 1;
      const savedAt = new Date().toISOString();
      const row = pokemonCloudRow_(saves, owner) || saves.getLastRow() + 1;
      const cells = Array.from({ length: POKEMON_CLOUD_CHUNKS }, (_, i) => {
        const chunk = payload.slice(i * POKEMON_CLOUD_CHUNK, (i + 1) * POKEMON_CLOUD_CHUNK);
        return chunk ? 'b:' + chunk : '';
      });
      saves.getRange(row, 1, 1, cells.length + 3).setValues([[owner, revision, savedAt, ...cells]]);
      if (!pokemonCloudUpdateLeaderboard_(db, owner, JSON.parse(data.save), savedAt)) {
        return { ok: false, code: 'unavailable', revision, savedAt };
      }
      return { ok: true, revision, savedAt, leaderboardSynced: true, leaderboardAutoShare: true };
    });
  } catch (_) {
    // Auth credentials, session tokens and save contents must never appear in logs.
    return { ok: false, code: 'unavailable' };
  }
}

function pokemonCloudLocked_(write) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { ok: false, code: 'busy' };
  try {
    const result = write();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function pokemonCloudBook_(create) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('POKEMON_CLOUD_SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  if (!create) return null;
  const book = SpreadsheetApp.create('MaxUps Quiz – Pokémon & User Cloud Saves');
  book.getSheets()[0].setName('Pokemon Accounts')
    .appendRow(['Username key', 'Owner ID', 'Salt', 'Password hash']);
  book.insertSheet('Pokemon Saves')
    .appendRow(['Owner ID', 'Revision', 'Saved at', ...Array.from({ length: POKEMON_CLOUD_CHUNKS }, (_, i) => 'Save part ' + (i + 1))]);
  book.insertSheet('Pokemon Leaderboard')
    .appendRow(['Owner ID', 'Trainer name', 'Trainer avatar', 'Season', 'Region index', 'City index', 'Stage step', 'Badges', 'League wins', 'Wins', 'Party JSON', 'Updated at']);
  props.setProperties({
    POKEMON_CLOUD_SHEET_ID: book.getId(),
    POKEMON_CLOUD_SECRET: Utilities.getUuid() + Utilities.getUuid()
  });
  return book;
}

function pokemonCloudMac_(secret, value) {
  const mac = Utilities.computeHmacSha256Signature(value, secret, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(mac).replace(/=+$/, '');
}

function pokemonCloudSame_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function pokemonCloudToken_(secret, owner) {
  const expires = Date.now() + POKEMON_CLOUD_TTL_MS;
  const body = owner + '.' + expires + '.' + Utilities.getUuid();
  return { token: body + '.' + pokemonCloudMac_(secret, 'session:' + body), owner, expires };
}

function pokemonCloudReadToken_(secret, token) {
  if (!secret || typeof token !== 'string' || token.length > 160) return null;
  const items = token.split('.');
  if (items.length !== 4 || !/^[a-f0-9-]{36}$/.test(items[0]) ||
      !/^\d{13}$/.test(items[1]) || Number(items[1]) <= Date.now() || !/^[a-f0-9-]{36}$/.test(items[2])) return null;
  const signature = pokemonCloudMac_(secret, 'session:' + items.slice(0, 3).join('.'));
  return pokemonCloudSame_(signature, items[3]) ? items[0] : null;
}

function pokemonCloudAuth_(data, create) {
  const username = typeof data.username === 'string' ? data.username : '';
  const verifier = typeof data.verifier === 'string' ? data.verifier : '';
  if (!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username) || username === 'anonymous' || !/^[a-f0-9]{64}$/.test(verifier)) {
    return { ok: false, code: 'credentials' };
  }
  const cache = CacheService.getScriptCache();
  return pokemonCloudLocked_(() => {
    const attemptKey = 'pk_login:' + username;
    const attempts = Number(cache.get(attemptKey)) || 0;
    if (attempts >= 8) return { ok: false, code: 'retry_later' };
    cache.put(attemptKey, String(attempts + 1), 600);
    const signupKey = 'pk_signup_rate';
    const signups = Number(cache.get(signupKey)) || 0;
    if (create && signups >= 30) return { ok: false, code: 'retry_later' };
    const isAdminSeed = username === 'admin';
    const linkedProfiles = typeof quizProfilesSheet_ === 'function' ? quizProfilesSheet_(create || isAdminSeed) : null;
    if (create && !linkedProfiles) return { ok: false, code: 'quiz_link_unavailable' };
    const profileRow = linkedProfiles ? quizProfileRow_(linkedProfiles, username) : 0;
    const book = pokemonCloudBook_(create || isAdminSeed);
    if (!book) return { ok: false, code: 'account_missing' };
    const secret = PropertiesService.getScriptProperties().getProperty('POKEMON_CLOUD_SECRET');
    if (!secret) return { ok: false, code: 'unavailable' };
    const accounts = book.getSheetByName('Pokemon Accounts');
    const usernameKey = 'u:' + pokemonCloudMac_(secret, 'user:' + username);
    const row = pokemonCloudRow_(accounts, usernameKey);
    if (!row) {
      if (isAdminSeed) {
        if (create) return { ok: false, code: 'already_registered' };
        const expectedAdminVerifier = String(
          PropertiesService.getScriptProperties().getProperty('ADMIN_VERIFIER_OVERRIDE') || POKEMON_CLOUD_DEFAULT_ADMIN_VERIFIER
        ).trim();
        if (!pokemonCloudSame_(expectedAdminVerifier, verifier)) {
          return { ok: false, code: 'credentials' };
        }
        const owner = Utilities.getUuid();
        const salt = Utilities.getUuid();
        const hash = 'h:' + pokemonCloudMac_(secret, 'password:' + salt + ':' + verifier);
        accounts.appendRow([usernameKey, owner, salt, hash]);
        if (profileRow) {
          const binding = quizCloudBindProfile_(linkedProfiles, username, owner);
          if (!binding.ok) {
            accounts.deleteRow(accounts.getLastRow());
            return binding;
          }
        }
        cache.remove(attemptKey);
        return {
          ok: true,
          created: true,
          linkedQuizProfile: !!profileRow,
          isAdmin: typeof isCloudAdminUsername_ === 'function' ? isCloudAdminUsername_(username) : true,
          ...pokemonCloudToken_(secret, owner)
        };
      }
      if (!create) return { ok: false, code: 'account_missing' };
      if (profileRow && String(linkedProfiles.getRange(profileRow, 8).getValue() || '').trim()) {
        return { ok: false, code: 'quiz_link_conflict' };
      }
      const owner = Utilities.getUuid();
      const salt = Utilities.getUuid();
      const hash = 'h:' + pokemonCloudMac_(secret, 'password:' + salt + ':' + verifier);
      accounts.appendRow([usernameKey, owner, salt, hash]);
      if (profileRow) {
        const binding = quizCloudBindProfile_(linkedProfiles, username, owner);
        if (!binding.ok) {
          accounts.deleteRow(accounts.getLastRow());
          return binding;
        }
      }
      cache.put(signupKey, String(signups + 1), 3600);
      cache.remove(attemptKey);
      return {
        ok: true,
        created: true,
        linkedQuizProfile: !!profileRow,
        isAdmin: typeof isCloudAdminUsername_ === 'function' ? isCloudAdminUsername_(username) : false,
        ...pokemonCloudToken_(secret, owner)
      };
    }
    const [owner, salt, expected] = accounts.getRange(row, 2, 1, 3).getValues()[0];
    const actual = 'h:' + pokemonCloudMac_(secret, 'password:' + salt + ':' + verifier);
    if (!pokemonCloudSame_(String(expected), actual)) return { ok: false, code: 'credentials' };
    if (profileRow) {
      const linkedOwner = String(linkedProfiles.getRange(profileRow, 8).getValue() || '').trim();
      if (linkedOwner && linkedOwner !== String(owner)) return { ok: false, code: 'quiz_link_conflict' };
      const binding = quizCloudBindProfile_(linkedProfiles, username, owner);
      if (!binding.ok) return binding;
    }
    cache.remove(attemptKey);
    if (create) return { ok: false, code: 'already_registered' };
    return {
      ok: true,
      isAdmin: typeof isCloudAdminUsername_ === 'function' ? isCloudAdminUsername_(username) : false,
      ...pokemonCloudToken_(secret, owner)
    };
  });
}

function pokemonCloudRow_(sheet, key) {
  const count = sheet.getLastRow() - 1;
  if (count < 1) return 0;
  const found = sheet.getRange(2, 1, count, 1).createTextFinder(key).matchEntireCell(true).findNext();
  return found ? found.getRow() : 0;
}

function pokemonCloudEncode_(save) {
  if (typeof save !== 'string' || save.length > 2000000) return '';
  let p;
  try { p = JSON.parse(save); } catch (_) { return ''; }
  if (!p || typeof p.starterChosen !== 'boolean' || !Array.isArray(p.party) ||
      !Array.isArray(p.pcBox) || !Array.isArray(p.unlockedZones) || !p.bag || p.party.length > 6) return '';
  const payload = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(save, 'application/json')).getBytes());
  return payload.length <= POKEMON_CLOUD_CHUNK * POKEMON_CLOUD_CHUNKS ? payload : '';
}

function pokemonCloudLoad_(sheet, owner) {
  const row = pokemonCloudRow_(sheet, owner);
  if (!row) return { revision: 0, savedAt: null, save: null };
  const [revision, savedAt, ...parts] = sheet.getRange(row, 2, 1, 2 + POKEMON_CLOUD_CHUNKS).getValues()[0];
  const payload = parts.map(part => String(part).slice(2)).join('');
  const compressed = Utilities.newBlob(Utilities.base64Decode(payload), 'application/gzip');
  const save = Utilities.ungzip(compressed).getDataAsString('UTF-8');
  return { revision: Number(revision), savedAt: new Date(savedAt).toISOString(), save };
}

/**
 * Public trainer ranking. The private save/account sheets are never returned.
 * Every authenticated save with a selected starter publishes the limited public profile.
 */
function pokemonCloudLeaderboardTotals_(regionProgress, leagueWins, activeBadges, worldRounds) {
  const bounded = (value, max) => Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));
  if (!Array.isArray(regionProgress)) {
    const regionsCleared = bounded(leagueWins, 9);
    return { regionsCleared, totalBadges: Math.min(72, regionsCleared * 8 + bounded(activeBadges, 8)), routes: 0, worldRounds: 0 };
  }
  const progress = regionProgress.slice(0, 9);
  const regionsCleared = progress.filter(region => region && region.cleared === true).length;
  const totalBadges = progress.reduce((total, region) => total + (Array.isArray(region?.badges) ? bounded(region.badges.length, 8) : 0), 0);
  const routes = progress.reduce((total, region) => total + (region?.cleared ? 0 : bounded(region?.stageStep, 4)), 0);
  return { regionsCleared, totalBadges, routes, worldRounds: regionsCleared === 9 ? bounded(worldRounds, 999999) : 0 };
}

function pokemonCloudUpdateLeaderboard_(book, owner, save, savedAt) {
  try {
    let sheet = book.getSheetByName('Pokemon Leaderboard');
    if (!sheet) {
      sheet = book.insertSheet('Pokemon Leaderboard');
      sheet.appendRow(['Owner ID', 'Trainer name', 'Trainer avatar', 'Season', 'Region index', 'City index', 'Stage step', 'Badges', 'League wins', 'Wins', 'Party JSON', 'Updated at', 'Regional totals JSON']);
    } else if (sheet.getMaxColumns() < 13) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), 13 - sheet.getMaxColumns());
    }
    if (sheet.getLastColumn() < 13) sheet.getRange(1, 13).setValue('Regional totals JSON');
    const row = pokemonCloudRow_(sheet, owner);
    if (!save || save.starterChosen !== true) {
      if (row) sheet.deleteRow(row);
      CacheService.getScriptCache().remove('pokemon_public_leaderboard_v1');
      CacheService.getScriptCache().remove('pokemon_public_leaderboard_v2');
      return true;
    }

    const trainerName = Array.from(String(save.trainerName || '').replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, 24).join('');
    const trainerAvatar = /^[a-z0-9_-]{1,32}$/i.test(String(save.trainerAvatar || '')) ? String(save.trainerAvatar) : 'red';
    const regionIdx = Math.max(0, Math.min(8, Math.floor(Number(save.regionIdx) || 0)));
    const season = Math.max(1, Math.min(9999, Math.floor(Number(save.season) || 1)));
    const party = (Array.isArray(save.party) ? save.party : []).slice(0, 6).map(mon => ({
      id: Math.max(1, Math.min(1025, Math.floor(Number(mon && mon.id) || 1))),
      level: Math.max(1, Math.min(100, Math.floor(Number(mon && mon.level) || 1))),
      shiny: !!(mon && mon.isShiny)
    }));
    const activeBadges = Array.isArray(save.badges) ? save.badges.length : 0;
    const totals = pokemonCloudLeaderboardTotals_(save.regionProgress, save.leagueWins, activeBadges, save.worldLeague?.roundsCleared);
    const fields = [
      owner, trainerName || 'Trainer', trainerAvatar, season, regionIdx,
      Math.max(0, Math.min(9, Math.floor(Number(save.cityIdx) || 0))),
      Math.max(0, Math.min(4, Math.floor(Number(save.stageStep) || 0))),
      Math.max(0, Math.min(9, activeBadges)),
      Math.max(0, Math.floor(Number(save.leagueWins) || 0)),
      Math.max(0, Math.floor(Number(save.wins) || 0)),
      JSON.stringify(party), savedAt || new Date().toISOString(), JSON.stringify(totals)
    ];
    const targetRow = row || sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, fields.length).setValues([fields]);
    CacheService.getScriptCache().remove('pokemon_public_leaderboard_v1');
    CacheService.getScriptCache().remove('pokemon_public_leaderboard_v2');
    return true;
  } catch (_) {
    return false;
  }
}

function pokemonCloudLeaderboardGet_(data) {
  try {
    const book = pokemonCloudBook_(false);
    if (!book) return { ok: true, autoShare: true, entries: [], myEntry: null };
    let sheet = book.getSheetByName('Pokemon Leaderboard');
    if (!sheet) return { ok: true, autoShare: true, entries: [], myEntry: null };
    const cache = CacheService.getScriptCache();
    const cacheKey = 'pokemon_public_leaderboard_v2';
    let profiles = null;
    const cached = cache.get(cacheKey);
    if (cached) {
      try { profiles = JSON.parse(cached); } catch (_) {}
    }
    if (!profiles) {
      profiles = [];
      const last = sheet.getLastRow();
      if (last > 1) {
        const rows = sheet.getRange(2, 1, last - 1, Math.min(13, sheet.getMaxColumns())).getValues();
        rows.forEach(row => {
          const owner = String(row[0] || '');
          const trainerName = String(row[1] || '').trim().slice(0, 24);
          if (!owner || !trainerName) return;
          let party = [];
          try { party = JSON.parse(String(row[10] || '[]')); } catch (_) {}
          party = (Array.isArray(party) ? party : []).slice(0, 6).map(mon => ({
            id: Math.max(1, Math.min(1025, Math.floor(Number(mon && mon.id) || 1))),
            level: Math.max(1, Math.min(100, Math.floor(Number(mon && mon.level) || 1))),
            shiny: !!(mon && mon.shiny)
          }));
          const season = Math.max(1, Math.min(9999, Math.floor(Number(row[3]) || 1)));
          const regionIdx = Math.max(0, Math.min(8, Math.floor(Number(row[4]) || 0)));
          const cityIdx = Math.max(0, Math.min(9, Math.floor(Number(row[5]) || 0)));
          const stageStep = Math.max(0, Math.min(4, Math.floor(Number(row[6]) || 0)));
          let totals = pokemonCloudLeaderboardTotals_(null, row[8], row[7], 0);
          if (row[12]) {
            try {
              const parsed = JSON.parse(row[12]);
              if (['regionsCleared', 'totalBadges', 'routes', 'worldRounds'].every(key => Number.isSafeInteger(parsed?.[key]))) {
                totals = parsed;
              }
            } catch (_) {}
          }
          profiles.push({
            owner, trainerName,
            trainerAvatar: /^[a-z0-9_-]{1,32}$/i.test(String(row[2] || '')) ? String(row[2]) : 'red',
            season, regionIdx, cityIdx, stageStep,
            badges: Math.max(0, Math.min(9, Math.floor(Number(row[7]) || 0))),
            leagueWins: Math.max(0, Math.floor(Number(row[8]) || 0)),
            wins: Math.max(0, Math.floor(Number(row[9]) || 0)),
            party, updatedAt: String(row[11] || ''), ...totals
          });
        });
      }
      profiles.sort((a, b) =>
        (b.regionsCleared - a.regionsCleared) || (b.totalBadges - a.totalBadges) ||
        (b.worldRounds - a.worldRounds) || (b.routes - a.routes) || (b.wins - a.wins) ||
        String(b.updatedAt).localeCompare(String(a.updatedAt))
      );
      profiles.forEach((profile, index) => { profile.rank = index + 1; });
      try { cache.put(cacheKey, JSON.stringify(profiles), 60); } catch (_) {}
    }

    let myOwner = null;
    const secret = PropertiesService.getScriptProperties().getProperty('POKEMON_CLOUD_SECRET');
    if (data && data.token && secret) myOwner = pokemonCloudReadToken_(secret, data.token);
    const publicEntry = profile => {
      if (!profile) return null;
      return {
        rank: profile.rank, duelId: arenaId_(profile.owner),
        trainerName: profile.trainerName,
        trainerAvatar: profile.trainerAvatar,
        season: profile.season,
        regionIdx: profile.regionIdx,
        cityIdx: profile.cityIdx,
        stageStep: profile.stageStep,
        badges: profile.badges,
        leagueWins: profile.leagueWins,
        regionsCleared: profile.regionsCleared,
        totalBadges: profile.totalBadges,
        worldRounds: profile.worldRounds,
        party: profile.party
      };
    };
    return {
      ok: true,
      autoShare: true,
      entries: profiles.slice(0, 50).map(publicEntry),
      myEntry: myOwner ? publicEntry(profiles.find(profile => profile.owner === myOwner)) : null
    };
  } catch (_) {
    return { ok: false, code: 'unavailable' };
  }
}
