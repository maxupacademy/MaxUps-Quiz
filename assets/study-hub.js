/* RxCU MCQ Study Hub: four banks and a two-step topic picker. */
window.StudyHub = (() => {
  'use strict';

  const LS_TOP_TAG = 'ple_studyhub_top_tag';
  const LS_PROGRAM = 'ple_studyhub_program';
  const SS_GATEWAY_DONE = 'ple_studyhub_gateway_shown';
  const LS_SIM_PREFIX = 'ple_studyhub_sim_cfg_v4_';
  const LEGACY_YEAR_TAGS = new Set(['Y1', 'Y2', 'Y3', 'Y4', 'Y5']);

  function normalizeTopTagId(id) {
    return LEGACY_YEAR_TAGS.has(id) ? 'CLASSROOM' : (id || 'CC');
  }

  let manifest = null;
  let manifestPromise = null;
  let activeTopTag = normalizeTopTagId(safeGet(LS_TOP_TAG));
  let programFilter = safeGet(LS_PROGRAM) || 'ALL';
  let activeCategoryTab = 'ALL';
  const loadedChunks = new Map();
  const missingChunks = new Set();

  // Sim Exam UI state
  let currentSimMode = null; // 'CLASSROOM' | 'IP' | 'PC'
  let simCfg = null;
  let simStatusMsg = '';

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }
  function esc(v) {
    return typeof escapeHtml === 'function'
      ? escapeHtml(String(v ?? ''))
      : String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function formatAcademicProgram(code) {
    if (code === 'PC') return 'Pharm Care';
    if (code === 'IP') return 'Pharm Sci';
    return 'Pharm Care & Pharm Sci';
  }

  function formatPleBadge(tagId) {
    if (tagId === 'IP') return 'IP1';
    if (tagId === 'PC') return 'PC1';
    return 'CC1';
  }

  // Maps Study Hub categories onto CC1's 3 semantic deck colors: clinic (teal), product (purple), sap (amber)
  function getCategorySemanticTheme(catId) {
    switch (catId) {
      case 'MED':
      case 'IDT':
      case 'PT':
      case 'Pharmacotherapy':
      case 'ClinicalPK':
        return { tab: 'clinic', card: 'clinic-card', fill: 'clinic-fill', colorVar: 'var(--clinic)' };
      case 'SCI':
      case 'BPP':
      case 'IDQ':
      case 'IND':
      case 'Formulation':
      case 'Engineering':
      case 'QC':
        return { tab: 'product', card: 'product-card', fill: 'product-fill', colorVar: 'var(--product)' };
      case 'IDG':
      case 'GMP_RA':
      case 'Service':
      default:
        return { tab: 'sap', card: 'sap-card', fill: 'sap-fill', colorVar: 'var(--sap)' };
    }
  }

  function getCategoryShortTabLabel(catId) {
    if (/^Y[1-5]$/.test(catId)) return 'ปี ' + catId.slice(1);
    if (catId === 'GMP_RA') return 'GMP & RA';
    if (catId === 'ClinicalPK') return 'Clinical PK';
    return catId;
  }

  async function ensureManifest() {
    if (manifest) return manifest;
    if (!manifestPromise) {
      manifestPromise = fetch('assets/study-hub-manifest.json?v=340')
        .then(r => { if (!r.ok) throw new Error('manifest load failed'); return r.json(); })
        .then(data => { manifest = data; return data; })
        .catch(err => {
          console.warn('[StudyHub] Failed to load manifest:', err);
          manifestPromise = null;
          return null;
        });
    }
    return manifestPromise;
  }

  function getTopTagObj(id) {
    if (!manifest) return null;
    return manifest.topTags.find(t => t.id === id) || manifest.topTags.find(t => t.id === 'CC') || manifest.topTags[0];
  }

  function getAccountSummary() {
    const userName = (typeof currentUser !== 'undefined' && currentUser)
      ? (currentUser.displayName || currentUser.username || 'บุคคลทั่วไป')
      : 'บุคคลทั่วไป';
    const liveCount = (window.QUIZ_OFFLINE_DB && window.QUIZ_OFFLINE_DB.length) || window.QUIZ_TOTAL_QUESTIONS || 0;
    return { userName, liveCount };
  }

  function getTagSvgIcon(tagId) {
    if (tagId === 'CC') {
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>';
    }
    if (tagId === 'IP') {
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.31"/><path d="M14 2v7.31"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/></svg>';
    }
    if (tagId === 'PC') {
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/></svg>';
    }
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>';
  }

  // Matches #lobbyDeckGrid .deck-name svg (40x40 rounded #eaf3fc tile with #102f52 stroke)
  function getDeckSvgIcon(catId) {
    switch (catId) {
      case 'SCI':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.31"/><path d="M14 2v7.31"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/></svg>';
      case 'MED':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/></svg>';
      case 'BPP':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
      case 'IDT':
      case 'Pharmacotherapy':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/></svg>';
      case 'IDQ':
      case 'Formulation':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>';
      case 'IDG':
      case 'GMP_RA':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20h10"/><path d="M6 6l6-1 6 1"/><path d="M12 3v17"/><path d="M9 12 6 6l-3 6a3 3 0 0 0 6 0Z"/><path d="M21 12l-3-6-3 6a3 3 0 0 0 6 0Z"/></svg>';
      case 'PT':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></svg>';
      case 'IND':
      case 'Engineering':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/></svg>';
      case 'QC':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"/><path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/></svg>';
      case 'ClinicalPK':
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>';
      case 'Service':
      default:
        return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/><path d="M9 21v-4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v4"/><path d="M10 9h4"/><path d="M12 7v4"/></svg>';
    }
  }

  // ===== POST-LOGIN GATEWAY OVERLAY =====
  async function openGateway() {
    const data = await ensureManifest();
    const overlay = document.getElementById('topTagGatewayOverlay');
    if (!data || !overlay) return;

    const descriptions = {
      CC: 'สมรรถนะร่วม',
      IP: 'เภสัชกรรมอุตสาหการ',
      PC: 'การบริบาลทางเภสัชกรรม',
      CLASSROOM: 'รายวิชาชั้นปี 1–5'
    };
    overlay.innerHTML = `
      <section class="bank-picker" aria-labelledby="bankTitle">
        <header><strong>MaxUp Quiz</strong><span>${esc(getAccountSummary().userName)}</span></header>
        <h2 id="bankTitle">เลือกคลังข้อสอบ</h2>
        <div class="bank-options">
          ${data.topTags.map(t => `
            <button type="button" data-gw-tag="${esc(t.id)}">
              <span class="kai" data-kai="${esc(t.id)}" aria-hidden="true"></span>
              <span><b>${esc(t.label)}</b><small>${esc(descriptions[t.id])}</small></span>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
            </button>`).join('')}
        </div>
      </section>`;
    overlay.hidden = false;
    document.getElementById('lobbyView')?.setAttribute('inert', '');
    overlay.querySelector('[data-gw-tag]')?.focus({preventScroll:true});
    overlay.querySelectorAll('[data-gw-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        closeGateway();
        selectTopTag(btn.dataset.gwTag, true);
      });
    });
  }

  function closeGateway() {
    const overlay = document.getElementById('topTagGatewayOverlay');
    if (overlay) overlay.hidden = true;
    document.getElementById('lobbyView')?.removeAttribute('inert');
    try { sessionStorage.setItem(SS_GATEWAY_DONE, '1'); } catch (_) {}
  }

  // ===== TOP TAG BAR INSIDE #lobbyView =====
  async function renderTopTagBar() {
    const data = await ensureManifest();
    const bar = document.getElementById('studyHubTopTagBar');
    if (!data || !bar) return;

    const restoreFocus = bar.contains(document.activeElement);
    bar.innerHTML = data.topTags.map(t => `
      <button type="button" class="sh-pill ${t.id === activeTopTag ? 'active' : ''}"
        data-sh-tag="${esc(t.id)}" aria-pressed="${t.id === activeTopTag}">
        ${getTagSvgIcon(t.id)}${esc(t.label)}
      </button>`).join('');
    if (restoreFocus) bar.querySelector('.active')?.focus({preventScroll:true});
    bar.querySelectorAll('[data-sh-tag]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (btn.dataset.shTag === activeTopTag) return;
        await selectTopTag(btn.dataset.shTag);
      });
    });
  }

  // ===== DYNAMIC LOBBY SIM EXAM BANNER PER TOP TAG =====
  function updateSimBannerForTag(tagId) {
    const bannerBtn = document.querySelector('#lobbyView .sim-quick-card');
    if (!bannerBtn) return;
    const titleEl = bannerBtn.querySelector('.exam-banner-title');
    const actionEl = bannerBtn.querySelector('.exam-banner-action');
    const arrowSvg = '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';

    const label = { CC: 'CC1', IP: 'IP1', PC: 'PC1' }[tagId] || 'MaxUp Quiz';
    if (titleEl) titleEl.innerHTML = `จำลองสอบ <span>${label}</span>`;
    if (actionEl) actionEl.innerHTML = `ตั้งค่าการสอบ ${arrowSvg}`;
  }

  // ===== QUESTION HELPERS (MEMOIZED CHUNKS OR OFFLINE DB) =====
  function getCourseLocalRows(tagId, course) {
    const cached = loadedChunks.get(course.chunk);
    if (cached && cached.length) return cached;
    const db = window.QUIZ_OFFLINE_DB || [];
    if (!db.length || tagId === 'CC') return [];
    const matched = db.filter(q =>
      q &&
      (tagId === 'CLASSROOM'
        ? (q.topTag === 'CLASSROOM' || (course.year && q.topTag === course.year))
        : q.topTag === tagId) &&
      (q.courseCode === course.code || q.subtopic === course.code)
    );
    if (matched.length) loadedChunks.set(course.chunk, matched);
    return matched;
  }

  const bankLoads = new Map();
  function loadCompiledBanks(tag) {
    const courses = tag.categories.flatMap(c => c.courses);
    const banks = tag.id === 'CLASSROOM' ? ['Y1','Y2','Y3','Y4','Y5'] : [tag.id+'1'];
    return Promise.all(banks.map(bank => {
      if (!bankLoads.has(bank)) {
        bankLoads.set(bank, fetch('data/banks/'+bank+'.json', {cache:'no-store'})
          .then(res => res.ok ? res.json() : Promise.reject(new Error(String(res.status))))
          .then(data => {
            for (const course of courses) {
              if (course.year && tag.id === 'CLASSROOM' && course.year !== bank) continue;
              const rows = data[course.code];
              if (!Array.isArray(rows) || !rows.length) continue;
              rows.forEach((q,i) => {
                q.itemNo=i+1;
                q.sheetName=q.id.split('::')[0];
                q.caseContext=q.caseStem || '';
                q.topTag=tag.id;
                q.courseCode=course.code;
              });
              loadedChunks.set(course.chunk, rows);
            }
          }).catch(() => bankLoads.delete(bank)));
      }
      return bankLoads.get(bank);
    }));
  }

  async function fetchCourseRows(course) {
    const cached = loadedChunks.get(course.chunk);
    if (cached) return cached;
    if (missingChunks.has(course.chunk)) throw new Error('not_compiled');

    const res = await fetch(course.chunk, { cache: 'no-store' });
    if (!res.ok) {
      missingChunks.add(course.chunk);
      throw new Error('not_compiled');
    }
    const payload = await res.json();
    const rows = Array.isArray(payload) ? payload : (Array.isArray(payload?.questions) ? payload.questions : []);
    if (!rows.length) throw new Error('empty');
    loadedChunks.set(course.chunk, rows);
    return rows;
  }

  // ===== EXACT CC1 CATEGORY TABS + DECK GRID REUSE FOR CLASSROOM / IP1 / PC1 =====
  async function selectTopTag(tagId, forceAnnouncements = false) {
    const data = await ensureManifest();
    if (!data) return;
    tagId = normalizeTopTagId(tagId);
    if (!data.topTags.some(t => t.id === tagId)) tagId = 'CC';

    const tagChanged = activeTopTag !== tagId;
    activeTopTag = tagId;
    if (tagChanged) activeCategoryTab = 'ALL';
    safeSet(LS_TOP_TAG, tagId);

    const lobbyEl = document.getElementById('lobbyView');
    if (lobbyEl) lobbyEl.dataset.topTag = tagId;

    renderTopTagBar();
    updateSimBannerForTag(tagId);
    switchChatBank(tagId);
    if (tagChanged || forceAnnouncements) loadSystemAnnouncements(true);
    const isCC = tagId === 'CC';
    const ccTrackTabs = document.querySelector('#lobbyView .track-tabs-bar:not(#studyHubTrackTabsBar)');
    const shTrackTabs = document.getElementById('studyHubTrackTabsBar');
    const progMount = document.getElementById('studyHubProgramFilterMount');
    const deckGrid = document.getElementById('lobbyDeckGrid');
    const deckSearch = document.getElementById('lobbySearchInput');
    const emptySearch = document.getElementById('emptyDeckSearch');
    const sectionTitle = document.getElementById('lobbySectionDeckTitle');
    const trackDesc = document.getElementById('lobbyGreetingTrackDesc');
    const catalog = document.getElementById('studyHubCourseCatalog');

    if (catalog) catalog.hidden = true;
    if (ccTrackTabs) ccTrackTabs.style.display = isCC ? '' : 'none';
    if (shTrackTabs) shTrackTabs.style.display = isCC ? 'none' : '';
    if (deckGrid) deckGrid.style.display = '';
    if (deckSearch) {
      deckSearch.style.display = '';
      if (tagChanged) deckSearch.value = '';
    }

    if (isCC) {
      if (progMount) {
        progMount.hidden = true;
        progMount.innerHTML = '';
      }
      if (deckSearch) deckSearch.placeholder = 'ค้นหาหมวดวิชา';
      if (typeof switchTrack === 'function' && typeof currentTrack !== 'undefined') {
        switchTrack(currentTrack);
      }
      return;
    }

    const tag = getTopTagObj(tagId);
    if (!tag) return;

    await loadCompiledBanks(tag);
    if (activeTopTag !== tagId) return;
    const isClassroom = tag.group === 'CLASSROOM';
    if (deckSearch) {
      deckSearch.placeholder = isClassroom
        ? 'ค้นหารหัสหรือชื่อวิชา...'
        : `ค้นหาหมวดข้อสอบ ${tag.label}...`;
    }

    // Update greeting description & section heading
    if (trackDesc) {
      trackDesc.textContent = isClassroom
        ? 'เลือกชั้นปีหรือค้นหาวิชา แล้วเลือกเรื่องที่ต้องการฝึก'
        : 'เลือกหมวดที่ต้องการฝึก หรือเริ่มจำลองสอบ';
    }

    // Program filter pill mount inside .lobby-section-head (Classroom only)
    if (progMount) {
      if (isClassroom) {
        progMount.hidden = false;
        progMount.innerHTML = `
          <div class="sh-seg" role="group" aria-label="กรองสาขาหลักสูตร">
            ${[['ALL', 'ทุกสาขา'], ['PC', 'Pharm Care'], ['IP', 'Pharm Sci']].map(([k, lbl]) => `
              <button type="button" class="${programFilter === k ? 'active' : ''}" data-sh-prog="${k}" aria-pressed="${programFilter === k}">${lbl}</button>
            `).join('')}
          </div>
        `;
        progMount.querySelectorAll('[data-sh-prog]').forEach(btn => {
          btn.addEventListener('click', () => {
            programFilter = btn.dataset.shProg;
            safeSet(LS_PROGRAM, programFilter);
            applyLobbyFilter(tag, btn);
          });
        });
      } else {
        progMount.hidden = true;
        progMount.innerHTML = '';
      }
    }

    renderStudyHubTrackTabs(tag);
    renderStudyHubDecksIntoLobbyGrid(tag);
    if (emptySearch && typeof filterLobbyDecks === 'function') {
      filterLobbyDecks();
    }
    if (sectionTitle) {
      sectionTitle.textContent = isClassroom ? 'เลือกรายวิชา' : 'เลือกหมวดข้อสอบ';
    }
  }

  function applyLobbyFilter(tag, btn) {
    for (const item of btn.parentElement.querySelectorAll('button')) {
      item.classList.toggle('active', item === btn);
      item.setAttribute('aria-pressed', String(item === btn));
    }
    renderStudyHubDecksIntoLobbyGrid(tag);
  }

  function renderStudyHubTrackTabs(tag) {
    const bar = document.getElementById('studyHubTrackTabsBar');
    if (!bar || !tag) return;

    const isClassroom = tag.group === 'CLASSROOM';
    bar.setAttribute('aria-label', isClassroom ? 'เลือกชั้นปี' : 'เลือกหมวดข้อสอบ');
    const tabs = [{id:'ALL', label:isClassroom ? 'ทุกปี' : 'ทั้งหมด', cssClass:'all'}].concat(
      isClassroom
        ? [1,2,3,4,5].map(n => ({id:'Y'+n, label:'ปี '+n, cssClass:'year'}))
        : tag.categories.map(c => ({
            id:c.id, label:getCategoryShortTabLabel(c.id), cssClass:getCategorySemanticTheme(c.id).tab
          }))
    );
    if (!tabs.some(t => t.id === activeCategoryTab)) activeCategoryTab = 'ALL';

    bar.style.gridTemplateColumns = `repeat(${tabs.length}, minmax(0, 1fr))`;
    const restoreFocus = bar.contains(document.activeElement);
    bar.innerHTML = tabs.map(t => `
      <button type="button" class="track-tab-btn ${t.cssClass} ${activeCategoryTab === t.id ? 'active' : ''}" aria-pressed="${activeCategoryTab === t.id}" data-sh-cat-tab="${esc(t.id)}">
        ${esc(t.label)}
      </button>
    `).join('');

    if (restoreFocus) bar.querySelector('.active')?.focus({preventScroll:true});
    bar.querySelectorAll('[data-sh-cat-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCategoryTab = btn.dataset.shCatTab;
        applyLobbyFilter(tag, btn);
      });
    });
  }

  function renderStudyHubDecksIntoLobbyGrid(tag) {
    const grid = document.getElementById('lobbyDeckGrid');
    if (!grid || !tag) return;

    const isClassroom = tag.group === 'CLASSROOM';
    const progress = typeof getQuizProgress === 'function' ? getQuizProgress() : {};

    const streakBadge = document.getElementById('lobbyStreakBadge');
    if (streakBadge) {
      const now = new Date();
      const todayCount = Object.values(progress).filter(p => {
        if (!p || !p.timestamp) return false;
        const d = new Date(p.timestamp);
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
      }).length;
      streakBadge.innerHTML = todayCount > 0 ? `วันนี้ฝึกทำไปแล้ว ${todayCount} ข้อ` : 'วันนี้ยังไม่ได้เริ่มทำข้อสอบ';
    }

    const cards = [];
    tag.categories.forEach(cat => {
      if (!isClassroom && activeCategoryTab !== 'ALL' && cat.id !== activeCategoryTab) return;
      if (isClassroom && programFilter !== 'ALL' && cat.program !== 'BOTH' && cat.program !== programFilter) return;

      const theme = getCategorySemanticTheme(cat.id);
      cat.courses.forEach(course => {
        if (isClassroom && activeCategoryTab !== 'ALL' && course.year !== activeCategoryTab) return;
        if (isClassroom && programFilter !== 'ALL' && course.program !== 'BOTH' && course.program !== programFilter) return;

        const rows = getCourseLocalRows(tag.id, course);
        const doneCount = rows.length ? rows.filter(q => progress[q.id]).length : 0;
        const pct = rows.length ? Math.round((doneCount / rows.length) * 100) : 0;
        const pctBadgeClass = pct > 0 ? '' : 'zero';

        const domainLabel = isClassroom
          ? `ปี ${course.year.slice(1)} · ${course.code}${course.program === 'BOTH' ? '' : ' · '+formatAcademicProgram(course.program)}`
          : getCategoryShortTabLabel(cat.id);

        const displayTitle = isClassroom ? course.name : course.short;
        const countLabel = rows.length
          ? `${rows.length} ข้อ`
          : '';

        const deckLabel = `${tag.label} · ${course.code} ${course.short}`;
        const searchHay = `${course.code} ${course.short} ${course.name} ${cat.id} ${cat.name} ${formatAcademicProgram(course.program)}`;

        cards.push({ color: theme.tab, year: isClassroom ? (parseInt(String(course.year || '').slice(1), 10) || 9) : 0, html: `
          <div class="deck-card ${theme.card}"
               data-category="${esc(deckLabel)}"
               data-search="${esc(searchHay)}"
               data-track="${esc(cat.id)}"
               data-sh-tag="${esc(tag.id)}"
               data-sh-cat="${esc(cat.id)}"
               data-deck-year="${isClassroom ? esc(course.year) : ''}"
               data-sh-course="${esc(course.code)}"
               title="${esc(course.name)} (${esc(course.code)})">
            <div class="deck-card-top">
              <span class="deck-domain">${esc(domainLabel)}</span>
              <span ${rows.length ? '' : 'hidden'} class="deck-pct-badge ${pctBadgeClass}">${pct}% ทำแล้ว</span>
            </div>
            <button type="button" class="deck-name">
              ${getDeckSvgIcon(cat.id)}
              <span>${esc(displayTitle).replace('/', '/<wbr>')}</span>
            </button>
            ${rows.length ? `<div class="deck-count">${esc(countLabel)}</div>
            <div class="deck-bar"><div class="deck-bar-fill ${theme.fill}" style="width:${pct}%"></div></div>` : ''}
          </div>
        ` });
      });
    });

    if (!cards.length) {
      grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:var(--ink-faint); padding:24px;">ยังไม่มีรายวิชาที่ตรงกับตัวกรองในหมวดนี้</div>';
      return;
    }

    if (isClassroom) {
      const order = { clinic: 0, product: 1, sap: 2 };
      cards.sort((a, b) => a.year - b.year || order[a.color] - order[b.color]);
    }
    grid.innerHTML = cards.map(c => c.html).join('');

    grid.querySelectorAll('.deck-card[data-sh-course]').forEach(cardEl => {
      cardEl.addEventListener('click', () => {
        openCourse(tag, cardEl.dataset.shCat, cardEl.dataset.shCourse);
      });
    });

    if (typeof filterLobbyDecks === 'function') filterLobbyDecks();
    if (typeof renderSidebarCommunity === 'function') renderSidebarCommunity();
    if (typeof updateLobbyAdminUI === 'function') updateLobbyAdminUI();
  }

  async function openCourse(tag, catId, courseCode) {
    const cat = tag.categories.find(c => c.id === catId);
    const course = cat?.courses.find(c => c.code === courseCode);
    if (!course) return;

    let rows = getCourseLocalRows(tag.id, course);
    if (!rows.length) {
      try {
        rows = await fetchCourseRows(course);
      } catch (_) {
        const msg = 'ยังไม่มีข้อสอบในวิชานี้';
        if (typeof showToast === 'function') showToast(msg);
        else alert(msg);
        return;
      }
    }

    const deckKey = `${tag.label} · ${course.code} ${course.short}`;
    rows.forEach((q, i) => {
      q.topTag = tag.id;
      q.category = deckKey;
      q.track = cat.id;
      if (!q.id) q.id = `${tag.id}-${course.code}-${i + 1}`;
    });
    if (typeof allQuestionsMap !== 'undefined') {
      allQuestionsMap[deckKey] = rows;
    }
    if (typeof handleDeckCardClick === 'function') {
      handleDeckCardClick(deckKey, cat.id);
    }
  }

  // =========================================================================
  // SIM EXAM VIEW (#studyHubSimExamView) — 3-CARD LAYOUT (NO PROPORTION SLIDERS)
  // =========================================================================
  const DEFAULT_SUBTOPIC_LABEL = 'ทั่วไป / ไม่ระบุเรื่องย่อย';

  function extractCourseSubtopics(q) {
    if (typeof getQuestionSubtopics === 'function') {
      return getQuestionSubtopics(q);
    }
    const raw = q && q.subtopic ? String(q.subtopic).trim() : '';
    if (!raw) return [];
    return raw.split(/\s*[;,]\s*/).map(s => s.trim()).filter(Boolean);
  }

  function getEffectiveQuestionSubtopics(q) {
    const subs = extractCourseSubtopics(q);
    return subs.length ? subs : [DEFAULT_SUBTOPIC_LABEL];
  }

  let settingsStep = false;
  function simSourceMatches(q){
    const sources=simCfg.selectedSources || [];
    return currentSimMode==='CLASSROOM' || !sources.length || sources.includes('all') || sources.includes('type:'+String(q.examType||'').trim());
  }
  function getCourseSubtopicsInfo(tagId, course) {
    const rows = getCourseLocalRows(tagId, course).filter(simSourceMatches);
    const countMap = new Map();
    rows.forEach(q => {
      const subs = getEffectiveQuestionSubtopics(q);
      const seen = new Set();
      subs.forEach(s => {
        if (seen.has(s)) return;
        seen.add(s);
        countMap.set(s, (countMap.get(s) || 0) + 1);
      });
    });
    const subtopics = Array.from(countMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
    return { rows, totalCount: rows.length, subtopics };
  }

  function isQuestionAllowedBySubtopics(courseKey, q, excludedSet) {
    if (!excludedSet || !excludedSet.size) return true;
    const subs = getEffectiveQuestionSubtopics(q);
    return subs.some(s => !excludedSet.has(`${courseKey}::${s}`));
  }

  function getClassroomTagObj() {
    // Group only the simulation view by year. Keep the bank and course keys intact.
    const tag = getTopTagObj('CLASSROOM');
    if (!tag) return null;
    const courses = tag.categories.flatMap(c => c.courses);
    const categories = [1,2,3,4,5].map(n => ({
      id: 'Y' + n, name: 'ปี ' + n, program: 'BOTH',
      courses: courses.filter(course => course.year === 'Y' + n)
    })).filter(c => c.courses.length);
    return { ...tag, categories };
  }

  function getClassroomValidCatIds(prog) {
    const tag = getClassroomTagObj();
    if (!tag) return [];
    return tag.categories
      .filter(c => prog === 'ALL' || c.program === 'BOTH' || c.program === prog)
      .map(c => c.id);
  }

  function getClassroomCourseKeys(catIds, prog) {
    const keys = [];
    const tag = getClassroomTagObj();
    if (!tag) return keys;
    const catSet = new Set(catIds || []);
    tag.categories.forEach(c => {
      if (!catSet.has(c.id)) return;
      c.courses.forEach(x => {
        if (prog === 'ALL' || x.program === 'BOTH' || x.program === prog) {
          keys.push(`${tag.id}::${x.code}`);
        }
      });
    });
    return keys;
  }

  function getDefaultSimConfig(mode) {
    if (mode === 'CLASSROOM') {
      const prog = programFilter || 'ALL';
      const validCats = getClassroomValidCatIds(prog);
      return {
        program: prog,
        categories: validCats,
        selectedCourses: getClassroomCourseKeys(validCats, prog),
        excludedSubtopics: [],
        sourceDrawerOpen: false,
        subtopicOpen: true,
        subtopicSearch: '',
        subtopicTab: 'all',
        collapsedBoxes: [],
        expandedBoxes: [],
        countMode: '60',
        totalCount: 60,
        examMode: 'exam',
        order: 'shuffle',
        timer: 'auto'
      };
    }

    const tag = getTopTagObj(mode);
    const cats = tag?.categories || [];
    const defaultKeys = cats.flatMap(c => c.courses.map(x => `${tag.id}::${x.code}`));

    return {
      sourceType: 'all',
      sourceYear: 'all',
      selectedSources: ['all'],
      selectedCourses: defaultKeys,
      excludedSubtopics: [],
      sourceDrawerOpen: false,
      subtopicOpen: true,
      subtopicSearch: '',
      subtopicTab: 'all',
      collapsedBoxes: [],
      expandedBoxes: [],
      countMode: '120',
      totalCount: 120,
      examMode: 'exam',
      order: 'shuffle',
      timer: 'auto'
    };
  }

  function loadSimConfig(mode) {
    const def = getDefaultSimConfig(mode);
    try {
      const raw = safeGet(LS_SIM_PREFIX + mode);
      if (!raw) return def;
      const saved = JSON.parse(raw);
      if (mode === 'CLASSROOM' && saved.categories?.some(id => !/^Y[1-5]$/.test(id))) {
        const selected = new Set(saved.selectedCourses || []);
        saved.categories = getClassroomValidCatIds(saved.program || 'ALL').filter(id =>
          getClassroomCourseKeys([id], saved.program || 'ALL').some(key => selected.has(key)));
        saved.subtopicTab = 'all';
      }
      return Object.assign({}, def, saved);
    } catch (_) {
      return def;
    }
  }

  function saveSimConfig(mode, cfg) {
    try { safeSet(LS_SIM_PREFIX + mode, JSON.stringify(cfg)); } catch (_) {}
  }

  function getSimCourseEntriesForPool() {
    const entries = [];
    if (currentSimMode === 'CLASSROOM') {
      const tag = getClassroomTagObj();
      if (!tag) return entries;
      const catSet = new Set(simCfg.categories || []);
      const prog = simCfg.program || 'ALL';
      tag.categories.forEach(c => {
        if (!catSet.has(c.id)) return;
        c.courses.forEach(course => {
          if (prog === 'ALL' || course.program === 'BOTH' || course.program === prog) {
            entries.push({ tag, cat: c, course, key: `${tag.id}::${course.code}` });
          }
        });
      });
      return entries;
    }

    const tag = getTopTagObj(currentSimMode);
    if (!tag) return entries;
    tag.categories.forEach(c => {
      c.courses.forEach(course => {
        entries.push({ tag, cat: c, course, key: `${tag.id}::${course.code}` });
      });
    });
    return entries;
  }

  function routeSimExam() {
    if (activeTopTag === 'CC') return false; // Use CC1's #simExamView untouched
    if (activeTopTag === 'IP') {
      openSimExam('IP');
      return true;
    }
    if (activeTopTag === 'PC') {
      openSimExam('PC');
      return true;
    }
    openSimExam('CLASSROOM');
    return true;
  }

  async function openSimExam(mode) {
    await ensureManifest();
    const view = document.getElementById('studyHubSimExamView');
    if (!view || !manifest) return;

    currentSimMode = mode;
    simStatusMsg = '';
    simCfg = loadSimConfig(mode);
    settingsStep=false; simCfg.subtopicSearch=''; simCfg.subtopicTab='all';
    document.querySelectorAll('.modal-overlay.show, .paper-modal-overlay.show').forEach(m => m.classList.remove('show'));
    ['lobbyView', 'quizView', 'browseView', 'resultView', 'examReviewView'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    const ccSim = document.getElementById('simExamView');
    if (ccSim) ccSim.classList.remove('show');

    view.hidden = false;
    view.classList.add('show');
    renderSimExamView();
    window.scrollTo(0, 0);
  }

  function closeSimExam() {
    const view = document.getElementById('studyHubSimExamView');
    if (view) {
      view.classList.remove('show');
      view.hidden = true;
    }
    if (typeof appQuizMode !== 'undefined') {
      try { appQuizMode = 'practice'; } catch (_) {}
    }
    const lobby = document.getElementById('lobbyView');
    if (lobby) lobby.style.display = '';
  }

  function renderSimExamView() {
    const view = document.getElementById('studyHubSimExamView');
    if (!view || !manifest || !simCfg) return;

    const isClassroom = currentSimMode === 'CLASSROOM';
    const classroomTag = isClassroom ? getClassroomTagObj() : null;
    const pleTag = !isClassroom ? getTopTagObj(currentSimMode) : null;

    const headerTitle = isClassroom
      ? 'จำลองสอบ MaxUp Quiz'
      : `จำลองสอบ ${formatPleBadge(currentSimMode)}`;

    // Pool entries & loaded question / subtopic counts
    const allPoolEntries = getSimCourseEntriesForPool();
    const selCourseSet = new Set(simCfg.selectedCourses || []);
    const excludedSet = new Set(simCfg.excludedSubtopics || []);
    const selectedEntries = allPoolEntries.filter(e => selCourseSet.has(e.key));

    let totalAvailableInSystem = 0;
    let totalSelectedPool = 0;
    let totalSubtopicItems = 0;
    let selectedSubtopicItems = 0;
    const courseInfoMap = new Map();

    allPoolEntries.forEach(e => {
      const info = getCourseSubtopicsInfo(e.tag.id, e.course);
      courseInfoMap.set(e.key, info);
      totalAvailableInSystem += info.totalCount;
      const isCourseOn = selCourseSet.has(e.key);
      if (info.subtopics.length > 0) {
        totalSubtopicItems += info.subtopics.length;
        if (isCourseOn) {
          selectedSubtopicItems += info.subtopics.filter(s => !excludedSet.has(`${e.key}::${s.name}`)).length;
          totalSelectedPool += info.rows.filter(q => isQuestionAllowedBySubtopics(e.key, q, excludedSet)).length;
        }
      }
    });

    let drawerChipsHtml='';
    let validCats = [];
    let selectedCats = [];

    if (isClassroom) {
      validCats = (classroomTag?.categories || []).filter(c =>
        simCfg.program === 'ALL' || c.program === 'BOTH' || c.program === simCfg.program
      );
      const validCatIds = validCats.map(c => c.id);
      selectedCats = (simCfg.categories || []).filter(id => validCatIds.includes(id));
      const isAllCats = validCats.length > 0 && selectedCats.length === validCats.length;
      drawerChipsHtml = `
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          <button type="button" data-sh-src-chip="ALL"
            class="sim-source-chip${isAllCats ? ' selected' : ''}"
            style="padding:7px 14px; font-size:0.75rem;">
            ทุกปี
          </button>
          ${validCats.map(c => {
            const on = selectedCats.includes(c.id);
            return `
              <button type="button" data-sh-src-chip="${esc(c.id)}"
                class="sim-source-chip${!isAllCats && on ? ' selected' : ''}"
                style="padding:7px 12px; font-size:0.75rem;">
                ${esc(getCategoryShortTabLabel(c.id))}
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else {
      const srcSet = new Set(simCfg.selectedSources || ['all']);
      drawerChipsHtml = `
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          ${[
            ['all','ทุกชุด'],['type:ข้อสอบจริง','ข้อสอบจริง'],
            ['type:ข้อสอบจำลอง','ข้อสอบจำลอง'],['type:ข้อสอบฝึกหัด','ข้อสอบฝึกหัด']
          ].map(([k, lbl]) => `
            <button type="button" data-sh-src-chip="${esc(k)}"
              class="sim-source-chip${srcSet.has(k) ? ' selected' : ''}"
              style="padding:7px 14px; font-size:0.75rem;">
              ${lbl}
            </button>
          `).join('')}
        </div>
      `;
    }

    // ② COUNT + MODE + ORDER + TIMER
    const defaultCount = isClassroom ? 60 : 120;
    const numericCount = simCfg.countMode === 'ALL'
      ? totalSelectedPool
      : Math.max(1, parseInt(simCfg.totalCount, 10) || defaultCount);

    // ③ SUBJECTS & SUBTOPICS PICKER (NO PROPORTION SLIDERS)
    const qFilter = (simCfg.subtopicSearch || '').trim().toLowerCase();
    
    const expandedSet = new Set(simCfg.expandedBoxes || []);

    const activeCatObjs = isClassroom
      ? validCats.filter(c => selectedCats.includes(c.id))
      : (pleTag?.categories || []);

    const subTabs = [{ id: 'all', label: 'ทั้งหมด', color: '' }].concat(
      activeCatObjs.map(c => ({
        id: c.id,
        label: getCategoryShortTabLabel(c.id),
        color: getCategorySemanticTheme(c.id).colorVar
      }))
    );

    const activeSubTab = !isClassroom && subTabs.some(t=>t.id===simCfg.subtopicTab) ? simCfg.subtopicTab : 'all';

    // Build one .sim-subtopic-cat-box per course matching activeSubTab & search
    const boxesHtmlParts = [];
    allPoolEntries.forEach(e => {
      if (activeSubTab !== 'all' && e.cat.id !== activeSubTab) return;

      const info = courseInfoMap.get(e.key) || { rows: [], totalCount: 0, subtopics: [] };
      const courseHay = `${e.tag.label} ${e.cat.id} ${e.cat.name} ${e.course.code} ${e.course.short} ${e.course.name}`.toLowerCase();
      const courseMatches = !qFilter || courseHay.includes(qFilter);
      const matchingSubs = info.subtopics.filter(s => !qFilter || courseMatches || s.name.toLowerCase().includes(qFilter));
      if (qFilter && !courseMatches && !matchingSubs.length) return;

      const theme = getCategorySemanticTheme(e.cat.id);
      const isCourseChecked = selCourseSet.has(e.key);
      let allSubChecked = isCourseChecked;
      let partialChecked = false;
      let metaText = '0 ข้อ';

      if (info.subtopics.length > 0) {
        const activeSubsCount = isCourseChecked
          ? info.subtopics.filter(s => !excludedSet.has(`${e.key}::${s.name}`)).length
          : 0;
        allSubChecked = isCourseChecked && activeSubsCount === info.subtopics.length;
        partialChecked = isCourseChecked && activeSubsCount > 0 && activeSubsCount < info.subtopics.length;
        const selectedQCount = isCourseChecked
          ? info.rows.filter(q => isQuestionAllowedBySubtopics(e.key, q, excludedSet)).length
          : 0;
        metaText = `${selectedQCount}/${info.totalCount} ข้อ (${activeSubsCount}/${info.subtopics.length} เรื่องย่อย)`;
      }

      const defaultCollapsed = true;
      const isCollapsed = !expandedSet.has(e.key) && (!qFilter || courseMatches);

      const badgeLabel = getCategoryShortTabLabel(e.cat.id);
      const titleLabel = isClassroom
        ? `${e.course.code} ${e.course.name}`
        : `${e.course.short} — ${e.course.name}`;

      let chipsHtml = '';
      if (matchingSubs.length > 0) {
        chipsHtml = matchingSubs.map(sub => {
          const subKey = `${e.key}::${sub.name}`;
          const isOn = isCourseChecked && !excludedSet.has(subKey);
          return `
            <button type="button" aria-pressed="${isOn}" class="sim-sub-chip ${isOn ? 'active' : ''}" 
                  data-sh-sub-chip="${esc(subKey)}"
                  data-sh-course-key="${esc(e.key)}"
                  data-sh-sub-name="${esc(sub.name)}"
                  title="${esc(sub.name)} (${sub.count} ข้อ)">
              ${esc(sub.name)} (${sub.count})
            </button>
          `;
        }).join('');
      } else { chipsHtml = ""; }

      boxesHtmlParts.push(`
        <div class="sim-subtopic-cat-box ${isCollapsed ? 'collapsed' : ''}"
             data-sh-cat-box="${esc(e.key)}"
             data-default-collapsed="${defaultCollapsed ? '1' : '0'}">
          <div class="sim-subtopic-cat-header" data-sh-box-toggle="${esc(e.key)}">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; margin:0; min-width:0; flex:1;" data-sh-stop>
              <input type="checkbox"
                     ${allSubChecked ? 'checked' : ''}
                     data-sh-course-check="${esc(e.key)}"
                     data-partial="${partialChecked ? '1' : '0'}">
              <span class="sh-sim-course-badge" style="color:${theme.colorVar};">${esc(badgeLabel)}</span>
              <span style="line-height:1.3; overflow-wrap:anywhere;">${esc(titleLabel)}</span>
            </label>
            ${info.totalCount ? `<button type="button" class="topic-more" aria-expanded="${!isCollapsed}">${metaText.split(' (')[0]} · เรื่องย่อย ${isCollapsed?'▾':'▴'}</button>` : '<small>0 ข้อ</small>'}
          </div>
          <div class="sim-subtopic-chips-grid">
            ${chipsHtml}
          </div>
        </div>
      `);
    });

    const boxesHtml = boxesHtmlParts.length
      ? boxesHtmlParts.join('')
      : '<div style="padding:16px; text-align:center; color:var(--ink-faint); font-size:0.75rem;">ไม่พบวิชาหรือเรื่องย่อยที่ตรงกับคำค้นหา</div>';

    const unitNoun = isClassroom ? 'วิชา' : 'หมวด';
    const oldScroll=view.querySelector('.topic-list')?.scrollTop || 0;
    const summary=`${selectedEntries.length} ${unitNoun} · ${totalSelectedPool.toLocaleString()} ข้อ`;
    view.innerHTML = `
      <!-- Sticky Header — exact CC1 single row -->
      <div class="sim-panel-header" style="gap:8px;">
        <button type="button" class="back-home-btn" id="shSimBackBtn" style="flex-shrink:0; white-space:nowrap;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
          กลับ
        </button>
        <span style="font-size:0.875rem; font-weight:700; color:var(--ink); flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(headerTitle)}</span>
      </div>

      <!-- Scrollable Body — 3-card layout (no proportion sliders) -->
      <div class="sim-panel-body">

        <div class="exam-intro"><span class="kai" data-kai="${currentSimMode}"></span>
          <div><small>ขั้นที่ ${settingsStep?2:1} จาก 2</small>
          <div>${settingsStep?'ตั้งค่าการสอบ':isClassroom?'เลือกวิชาและเรื่องย่อย':'เลือกหมวดและเรื่องย่อย'}</div></div>
        </div>
        ${settingsStep ? `
        <div style="background:var(--card); border:1px solid var(--border); border-radius:12px; padding:16px; display:flex; flex-direction:column; gap:12px;">
          <div>
            <div class="sim-section-label">จำนวนข้อ</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="setup-chip-btn ${simCfg.countMode === '120' ? 'active' : ''}" data-sh-count="120" style="flex:1; min-width:70px; padding:8px 4px; font-size:0.75rem; line-height:1.4;">120 ข้อ<br><span style="font-size:0.625rem; opacity:0.75;">สอบจริง 3 ชม.</span></button>
              <button type="button" class="setup-chip-btn ${simCfg.countMode === '60' ? 'active' : ''}" data-sh-count="60" style="flex:1; min-width:70px; padding:8px 4px; font-size:0.75rem; line-height:1.4;">60 ข้อ<br><span style="font-size:0.625rem; opacity:0.75;">1.5 ชม.</span></button>
              <button type="button" class="setup-chip-btn ${simCfg.countMode === '30' ? 'active' : ''}" data-sh-count="30" style="flex:1; min-width:70px; padding:8px 4px; font-size:0.75rem; line-height:1.4;">30 ข้อ<br><span style="font-size:0.625rem; opacity:0.75;">45 นาที</span></button>
              <button type="button" class="setup-chip-btn ${simCfg.countMode === 'ALL' ? 'active' : ''}" data-sh-count="ALL" style="flex:1; min-width:70px; padding:8px 4px; font-size:0.75rem; line-height:1.4;">ทุกข้อ<br><span style="font-size:0.625rem; opacity:0.75;">${totalSelectedPool ? totalSelectedPool + ' ข้อ' : 'ทั้งหมดที่มี'}</span></button>
              <label class="custom-count">กำหนดเอง
                <input type="number" id="shSimTotalCount" value="${esc(numericCount)}" min="1" max="9999" style="width:44px; border:none; background:transparent; font-weight:700; font-family:'IBM Plex Mono'; font-size:0.875rem; text-align:center; outline:none;">
                <span style="font-size:0.6875rem; color:var(--ink-soft);">ข้อ</span>
              </label>
            </div>
          </div>

          <div>
            <div class="sim-section-label">รูปแบบการทำ</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="setup-chip-btn ${simCfg.examMode === 'exam' ? 'active' : ''}" data-sh-mode="exam" style="flex:1; padding:7px 6px; font-size:0.75rem;">โหมดสอบจริง</button>
              <button type="button" class="setup-chip-btn ${simCfg.examMode === 'practice' ? 'active' : ''}" data-sh-mode="practice" style="flex:1; padding:7px 6px; font-size:0.75rem;">ฝึกฝนทีละข้อ</button>
            </div>
          </div>

          <div>
            <div class="sim-section-label">ลำดับข้อสอบ</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="setup-chip-btn ${simCfg.order === 'shuffle' ? 'active' : ''}" data-sh-order="shuffle" style="flex:1; padding:7px 6px; font-size:0.75rem;">สุ่มลำดับ (คละเรื่อง)</button>
              <button type="button" class="setup-chip-btn ${simCfg.order === 'original' ? 'active' : ''}" data-sh-order="original" style="flex:1; padding:7px 6px; font-size:0.75rem;">เรียงตามต้นฉบับ (1 → N)</button>
            </div>
          </div>

          <div>
            <div class="sim-section-label">เวลา</div>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              ${[
                ['auto', 'อัตโนมัติ'],
                ['180', '180 นาที'],
                ['90', '90 นาที'],
                ['60', '60 นาที'],
                ['45', '45 นาที'],
                ['30', '30 นาที'],
                ['15', '15 นาที'],
                ['0', '♾️ ไม่จำกัด']
              ].map(([val, lbl]) => `
                <button type="button" class="setup-chip-btn ${simCfg.timer === val ? 'active' : ''}" data-sh-timer="${val}" style="padding:5px 10px; font-size:0.71875rem;">${lbl}</button>
              `).join('')}
            </div>
          </div>
        </div>
        ` : `
        <section class="pick-source">
          ${isClassroom?`<div class="program-options">${[['ALL','ทุกสาขา'],['PC','Pharm Care'],['IP','Pharm Sci']].map(([id,label])=>`<button type="button" data-program="${id}" aria-pressed="${simCfg.program===id}">${label}</button>`).join('')}</div>`:''}
          <p>${isClassroom?'ชั้นปี':'ชุดข้อสอบ'} <small>เลือกได้หลายรายการ</small></p>
          ${drawerChipsHtml}
        </section>
        <section id="shSimSubtopicPanel">
            <div style="display:flex; gap:8px; margin-bottom:12px; align-items:center; flex-wrap:wrap;">
              <input type="text" id="shSimSubSearchInput" placeholder="${isClassroom ? 'ค้นหาวิชาหรือเรื่องย่อย...' : 'ค้นหาหมวดหรือเรื่องย่อย...'}" value="${esc(simCfg.subtopicSearch || '')}" style="flex:1; min-width:160px; padding:6px 10px; font-size:0.75rem; border:1px solid var(--border); border-radius:6px; background:var(--bg);">
              <button type="button" class="setup-chip-btn" id="shSimSubSelectAll" style="padding:4px 8px; font-size:0.6875rem;">เลือกทั้งหมด</button>
              <button type="button" class="setup-chip-btn" id="shSimSubClearAll" style="padding:4px 8px; font-size:0.6875rem;">ล้างทั้งหมด</button>
            </div>
            <div style="display:${isClassroom?'none':'flex'};gap:6px;margin-bottom:8px;flex-wrap:wrap">
              ${subTabs.map(tb => `
                <button type="button" class="setup-chip-btn ${activeSubTab === tb.id ? 'active' : ''}" data-sh-sub-tab="${esc(tb.id)}" style="padding:3px 8px; font-size:0.6875rem; ${tb.color ? `color:${tb.color};` : ''}">${esc(tb.label)}</button>
              `).join('')}
            </div>
            <div class="topic-list">
              ${boxesHtml}
            </div>
        </section>`}
        ${simStatusMsg ? `
          <div style="background:var(--sap-soft); border:1px solid var(--sap-border); color:#92400E; border-radius:10px; padding:10px 14px; font-size:0.78125rem; line-height:1.5; font-weight:500;">
            ${esc(simStatusMsg)}
          </div>
        ` : ''}

        <div class="exam-bottom">
          <span aria-live="polite">${summary}</span>
          <button type="button" class="submit-btn" id="shSimLaunchBtn" ${selectedEntries.length?'':'disabled'}>
          ${settingsStep?'เริ่มจำลองสอบ':'ตั้งค่าการสอบ →'}</button>
        </div>

      </div>
    `;

    view.querySelectorAll('input[data-sh-course-check][data-partial="1"]').forEach(cb => {
      cb.indeterminate = true;
    });

    const list=view.querySelector('.topic-list');
    if(list) list.scrollTop=oldScroll;
    view.querySelectorAll('[data-sh-src-chip]').forEach(b=>b.setAttribute('aria-pressed',b.classList.contains('selected')));
    bindSimEvents(view, allPoolEntries);
  }

  function bindSimEvents(view, allPoolEntries) {
    const isClassroom = currentSimMode === 'CLASSROOM';
    const persistAndRender = () => {
      simStatusMsg = '';
      saveSimConfig(currentSimMode, simCfg);
      renderSimExamView();
    };

    const toggleWholeCourse = (courseKey, forceChecked) => {
      const set = new Set(simCfg.selectedCourses || []);
      const shouldEnable = typeof forceChecked === 'boolean' ? forceChecked : !set.has(courseKey);
      if (shouldEnable) set.add(courseKey);
      else set.delete(courseKey);
      simCfg.selectedCourses = Array.from(set);
      const prefix = `${courseKey}::`;
      simCfg.excludedSubtopics = (simCfg.excludedSubtopics || []).filter(k => !k.startsWith(prefix));
    };

    function goStep(next) {
      settingsStep=next;
      persistAndRender();
      window.scrollTo(0,0);
    }
    view.querySelector('#shSimBackBtn').onclick=()=>settingsStep ? goStep(false) : closeSimExam();
    view.querySelectorAll('[data-program]').forEach(b=>b.onclick=()=>{
        const val=b.dataset.program;
        if(simCfg.program===val) return;
        const prevValid = getClassroomValidCatIds(simCfg.program);
        const wasAll = prevValid.length > 0 && prevValid.every(id => (simCfg.categories || []).includes(id));
        simCfg.program = val;
        const nextValid = getClassroomValidCatIds(val);
        const kept = (simCfg.categories || []).filter(id => nextValid.includes(id));
        simCfg.categories = (wasAll || !kept.length) ? nextValid : kept;
        simCfg.selectedCourses = getClassroomCourseKeys(simCfg.categories, simCfg.program);
        simCfg.excludedSubtopics = [];
        simCfg.subtopicTab = 'all';
        persistAndRender();
    });

    view.querySelectorAll('[data-sh-src-chip]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.shSrcChip;
        if (isClassroom) {
          const validIds = getClassroomValidCatIds(simCfg.program);
          const curCats = (simCfg.categories || []).filter(id => validIds.includes(id));
          const isAllCats = validIds.length > 0 && curCats.length === validIds.length;
          if (key === 'ALL') {
            simCfg.categories = validIds.slice();
          } else if (isAllCats) {
            simCfg.categories = [key];
          } else {
            const set = new Set(curCats);
            if (set.has(key)) set.delete(key);
            else set.add(key);
            simCfg.categories = set.size ? Array.from(set) : validIds.slice();
          }
          const prior=new Set(getClassroomCourseKeys(curCats,simCfg.program));
          const selected=new Set(simCfg.selectedCourses);
          simCfg.selectedCourses=getClassroomCourseKeys(simCfg.categories,simCfg.program).filter(k=>!prior.has(k)||selected.has(k));
          simCfg.excludedSubtopics=simCfg.excludedSubtopics.filter(s=>simCfg.selectedCourses.some(k=>s.startsWith(k+'::')));
          simCfg.subtopicTab='all';
        } else {
          if (key === 'all') {
            simCfg.selectedSources = ['all'];
            simCfg.sourceType = 'all';
          } else {
            const set = new Set((simCfg.selectedSources || []).filter(x => x !== 'all'));
            if (set.has(key)) set.delete(key);
            else set.add(key);
            simCfg.selectedSources = set.size ? Array.from(set) : ['all'];
            simCfg.sourceType = simCfg.selectedSources.length === 1 && simCfg.selectedSources[0].startsWith('type:')
              ? simCfg.selectedSources[0].slice(5)
              : 'all';
          }
        }
        persistAndRender();
      });
    });

    // ② Count presets + custom input + mode + order + timer
    view.querySelectorAll('[data-sh-count]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modeVal = btn.dataset.shCount;
        simCfg.countMode = modeVal;
        if (modeVal !== 'ALL') {
          simCfg.totalCount = parseInt(modeVal, 10) || 60;
          if (modeVal === '120') simCfg.timer = '180';
          else if (modeVal === '60') simCfg.timer = '90';
          else if (modeVal === '30') simCfg.timer = '45';
        }
        persistAndRender();
      });
    });

    view.querySelector('#shSimTotalCount')?.addEventListener('input', e => {
      const n = Math.max(1, parseInt(e.target.value, 10) || 1);
      simCfg.countMode = 'CUSTOM';
      simCfg.totalCount = n;
      view.querySelectorAll('[data-sh-count]').forEach(b => b.classList.remove('active'));
      saveSimConfig(currentSimMode, simCfg);
    });

    view.querySelectorAll('[data-sh-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        simCfg.examMode = btn.dataset.shMode;
        persistAndRender();
      });
    });

    view.querySelectorAll('[data-sh-order]').forEach(btn => {
      btn.addEventListener('click', () => {
        simCfg.order = btn.dataset.shOrder;
        persistAndRender();
      });
    });

    view.querySelectorAll('[data-sh-timer]').forEach(btn => {
      btn.addEventListener('click', () => {
        simCfg.timer = btn.dataset.shTimer;
        persistAndRender();
      });
    });

    const subSearchEl = view.querySelector('#shSimSubSearchInput');
    if (subSearchEl) {
      subSearchEl.addEventListener('input', e => {
        simCfg.subtopicSearch = e.target.value;
        renderSimExamView();
        const again = document.getElementById('shSimSubSearchInput');
        if (again) {
          view.querySelector('.topic-list').scrollTop=0;
          again.focus({preventScroll:true});
          again.setSelectionRange(again.value.length, again.value.length);
        }
      });
    }

    view.querySelector('#shSimSubSelectAll')?.addEventListener('click', () => {
      simCfg.selectedCourses = allPoolEntries.map(e => e.key);
      simCfg.excludedSubtopics = [];
      persistAndRender();
    });

    view.querySelector('#shSimSubClearAll')?.addEventListener('click', () => {
      simCfg.selectedCourses = [];
      simCfg.excludedSubtopics = [];
      persistAndRender();
    });

    view.querySelectorAll('[data-sh-sub-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        simCfg.subtopicTab = btn.dataset.shSubTab;
        persistAndRender();
      });
    });

    view.querySelectorAll('[data-sh-stop]').forEach(el => {
      el.addEventListener('click', e => e.stopPropagation());
    });

    view.querySelectorAll('[data-sh-box-toggle]').forEach(hdr => {
      hdr.addEventListener('click', () => {
        const boxId = hdr.dataset.shBoxToggle;
        const boxEl = hdr.closest('[data-sh-cat-box]');
        if(!hdr.querySelector('button')) return;
        const set=new Set(simCfg.expandedBoxes||[]);
        if(hdr.querySelector('button').getAttribute('aria-expanded')==='true') {
          set.delete(boxId);
          if(simCfg.subtopicSearch) simCfg.subtopicSearch='';
        } else set.add(boxId);
        simCfg.expandedBoxes=Array.from(set);
        persistAndRender();
      });
    });

    view.querySelectorAll('[data-sh-course-check]').forEach(cb => {
      cb.addEventListener('change', () => {
        toggleWholeCourse(cb.dataset.shCourseCheck, cb.checked);
        persistAndRender();
      });
    });

    view.querySelectorAll('[data-sh-sub-chip]').forEach(chip => {
      chip.addEventListener('click', () => {
        const subKey = chip.dataset.shSubChip;
        const courseKey = chip.dataset.shCourseKey;
        const subName = chip.dataset.shSubName;
        const entry = allPoolEntries.find(e => e.key === courseKey);
        if (!entry) return;

        const info = getCourseSubtopicsInfo(entry.tag.id, entry.course);
        const allSubNames = info.subtopics.map(s => s.name);
        const courseSet = new Set(simCfg.selectedCourses || []);
        const excludedSet = new Set(simCfg.excludedSubtopics || []);

        if (!courseSet.has(courseKey)) {
          courseSet.add(courseKey);
          allSubNames.forEach(name => {
            if (name !== subName) excludedSet.add(`${courseKey}::${name}`);
            else excludedSet.delete(`${courseKey}::${name}`);
          });
        } else {
          if (excludedSet.has(subKey)) excludedSet.delete(subKey);
          else excludedSet.add(subKey);

          const remaining = allSubNames.filter(name => !excludedSet.has(`${courseKey}::${name}`));
          if (!remaining.length) {
            courseSet.delete(courseKey);
            allSubNames.forEach(name => excludedSet.delete(`${courseKey}::${name}`));
          }
        }

        simCfg.selectedCourses = Array.from(courseSet);
        simCfg.excludedSubtopics = Array.from(excludedSet);
        persistAndRender();
      });
    });

    view.querySelector('#shSimLaunchBtn').onclick=async e=>{
      if(!settingsStep) return goStep(true);
      e.currentTarget.disabled=true;
      await launchStudyHubSimExam(allPoolEntries);
    };
  }

  function shuffleArr(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  async function launchStudyHubSimExam(allPoolEntries) {
    const isClassroom = currentSimMode === 'CLASSROOM';
    const selSet = new Set(simCfg.selectedCourses || []);
    const excludedSet = new Set(simCfg.excludedSubtopics || []);
    const entries = allPoolEntries.filter(e => selSet.has(e.key));

    if (!entries.length) {
      simStatusMsg = isClassroom
        ? 'กรุณาเลือกอย่างน้อย 1 รายวิชาใน MaxUp Quiz ก่อนเริ่มจำลองสอบ'
        : `กรุณาเลือกอย่างน้อย 1 หมวดข้อสอบของ ${formatPleBadge(currentSimMode)} ก่อนเริ่มจำลองสอบ`;
      renderSimExamView();
      return;
    }

    const orderedPools = new Array(entries.length).fill(null);
    const missingSheets = new Set();

    await Promise.all(entries.map(async (entry, courseIdx) => {
      let rows = getCourseLocalRows(entry.tag.id, entry.course);
      if (!rows.length) {
        try {
          rows = await fetchCourseRows(entry.course);
        } catch (_) {
          missingSheets.add(entry.tag.sheetKey);
          return;
        }
      }
      const filtered = rows
        .map((q, rowIdx) => ({ q, rowIdx }))
        .filter(({ q }) => simSourceMatches(q) && isQuestionAllowedBySubtopics(entry.key, q, excludedSet))
        .map(({ q, rowIdx }) => Object.assign({}, q, {
          topTag: entry.tag.id,
          category: `${entry.tag.label} · ${entry.course.code} ${entry.course.short}`,
          track: entry.cat.id,
          id: q.id || `${entry.tag.id}-${entry.course.code}-${rowIdx + 1}`,
          _courseOrder: courseIdx,
          _rowOrder: rowIdx
        }));
      if (filtered.length) orderedPools[courseIdx] = filtered;
    }));

    const flatPool = orderedPools.filter(Boolean).flat();
    if (!flatPool.length) {
      if (missingSheets.size) {
        simStatusMsg = 'ไม่มีข้อสอบสำหรับรายการที่เลือก';
      } else {
        simStatusMsg = 'ไม่มีข้อสอบในเรื่องย่อยที่เลือก กรุณาเลือกอย่างน้อย 1 เรื่องย่อยก่อนเริ่มจำลองสอบ';
      }
      renderSimExamView();
      return;
    }

    const defaultCount = isClassroom ? 60 : 120;
    const target = simCfg.countMode === 'ALL'
      ? flatPool.length
      : Math.min(flatPool.length, Math.max(1, parseInt(simCfg.totalCount, 10) || defaultCount));

    let picked = simCfg.countMode === 'ALL'
      ? flatPool.slice()
      : shuffleArr(flatPool).slice(0, target);

    if (simCfg.order === 'shuffle') {
      picked = shuffleArr(picked);
    } else {
      picked.sort((a, b) => (a._courseOrder - b._courseOrder) || (a._rowOrder - b._rowOrder));
    }
    picked.forEach(q => {
      delete q._courseOrder;
      delete q._rowOrder;
    });

    const titlePrefix = isClassroom
      ? `จำลองสอบ MaxUp Quiz (${picked.length} ข้อ)`
      : `จำลองสอบ ${formatPleBadge(currentSimMode)} (${picked.length} ข้อ)`;

    closeSimExam();
    if (typeof appQuizMode !== 'undefined') {
      try { appQuizMode = simCfg.examMode; } catch (_) {}
    }
    const subRow = document.getElementById('quizSubtopicRow');
    if (subRow) subRow.style.display = 'none';
    if (typeof startQuizWithQuestions === 'function') {
      startQuizWithQuestions(picked, titlePrefix);
    }
    if (typeof startConfiguredQuizTimer === 'function') {
      startConfiguredQuizTimer(simCfg.timer, simCfg.examMode, picked.length);
    }
  }

  // ===== LIFECYCLE HOOKS =====
  async function onAfterLogin() {
    await ensureManifest();
    await renderTopTagBar();
    await selectTopTag(activeTopTag);
    let alreadyShown = false;
    try { alreadyShown = sessionStorage.getItem(SS_GATEWAY_DONE) === '1'; } catch (_) {}
    if (!alreadyShown) {
      await openGateway();
    } else {
      loadSystemAnnouncements(true);
    }
  }

  function onLogout() {
    resetAnnouncementBank();
    closeGateway();
    closeSimExam();
    try { sessionStorage.removeItem(SS_GATEWAY_DONE); } catch (_) {}
  }

  // ===== PVP HELPERS (USED BY assets/pokemon-pvp.js) =====
  function getTopTags() {
    if (manifest?.topTags) return manifest.topTags;
    return [
      { id: 'CC',        label: 'CC1',         group: 'PLE',       sheetKey: 'Sheet_CC',        categories: [] },
      { id: 'IP',        label: 'IP1',         group: 'PLE',       sheetKey: 'Sheet_IP',        categories: [] },
      { id: 'PC',        label: 'PC1',         group: 'PLE',       sheetKey: 'Sheet_PC',        categories: [] },
      { id: 'CLASSROOM', label: 'MaxUp Quiz', group: 'CLASSROOM', sheetKey: 'Sheet_Classroom', categories: [] }
    ];
  }

  function isPvpBankReady(tagId) {
    tagId = normalizeTopTagId(tagId);
    if (tagId === 'CC') return true;
    const db = window.QUIZ_OFFLINE_DB || [];
    if (tagId === 'CLASSROOM') {
      return db.some(q => q && (q.topTag === 'CLASSROOM' || LEGACY_YEAR_TAGS.has(q.topTag)));
    }
    return db.some(q => q && q.topTag === tagId);
  }

  function getPvpSubOptions(tagId) {
    if (tagId === 'CC') {
      return {
        ready: true,
        sheetKey: 'Sheet_CC',
        bankFile: 'battle-bank.json',
        categories: [
          { id: 'ALL', label: 'ทุกสาย (All CC1)', courses: [] },
          { id: 'Clinic', label: 'Clinic', courses: [] },
          { id: 'Product', label: 'Product', courses: [] },
          { id: 'SAP', label: 'SAP', courses: [] }
        ]
      };
    }
    const tag = getTopTagObj(tagId);
    const ready = isPvpBankReady(tagId);
    const cats = [{ id: 'ALL', label: `ทุกหมวดใน ${tag?.label || tagId}`, courses: [] }];
    if (tag?.categories) {
      tag.categories.forEach(c => {
        cats.push({
          id: c.id,
          label: `${getCategoryShortTabLabel(c.id)} · ${c.name}`,
          courses: (c.courses || []).map(x => ({ code: x.code, label: `${x.short} (${x.code})` }))
        });
      });
    }
    return {
      ready,
      sheetKey: tag?.sheetKey || `Sheet_${tagId}`,
      bankFile: `battle-bank-${String(tagId).toLowerCase()}.json`,
      categories: cats
    };
  }

  ensureManifest();

  window.addEventListener('quiz-offline-ready', () => {
    if (activeTopTag === 'CC' && typeof buildLobby === 'function') buildLobby();
  });

  return {
    ensureManifest,
    openGateway,
    closeGateway,
    selectTopTag,
    refreshActiveTag: () => selectTopTag(activeTopTag),
    routeSimExam,
    openSimExam,
    closeSimExam,
    onAfterLogin,
    onLogout,
    getActiveTopTag: () => activeTopTag,
    getTopTags,
    getPvpSubOptions,
    isPvpBankReady
  };
})();
