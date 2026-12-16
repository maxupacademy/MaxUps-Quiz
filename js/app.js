// MaxUps Quiz — Main Application Controller (Demo Mode)
(function () {
  'use strict';

  const CONFIG = window.MAXUPS_CONFIG;

  // The sheet and offline bank use relative paths or Google Drive links.
  function figureRevision(path) {
    return String(path || '').startsWith('data/m3_science_aksorn/figures/') ? '?v=diagram2' : '';
  }

  function extractDriveFileId(rawPath) {
    const s = String(rawPath || '').trim();
    if (!s) return '';
    if (window.MAXUPS_FIGURE_IDS && window.MAXUPS_FIGURE_IDS[s]) {
      return window.MAXUPS_FIGURE_IDS[s];
    }
    let m = s.match(/https?:\/\/drive\.google\.com\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,})/i);
    if (m) return m[1];
    m = s.match(/https?:\/\/(?:drive|docs)\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([A-Za-z0-9_-]{10,})/i);
    if (m) return m[1];
    m = s.match(/https?:\/\/lh\d\.googleusercontent\.com\/d\/([A-Za-z0-9_-]{10,})/i);
    if (m) return m[1];
    return '';
  }

  function figureCandidates(path) {
    const s = String(path || '').trim();
    if (!s) return [];
    const rev = figureRevision(s);
    const fileId = extractDriveFileId(s);
    const urls = [];
    const add = function (u) {
      if (u && urls.indexOf(u) === -1) urls.push(u);
    };
    if (fileId && navigator.onLine !== false) {
      const encId = encodeURIComponent(fileId);
      add('https://lh3.googleusercontent.com/d/' + encId + '=w2048' + rev);
      add('https://drive.google.com/thumbnail?id=' + encId + '&sz=w2000');
      add('https://drive.google.com/uc?export=view&id=' + encId);
    }
    if (!/^https?:\/\/drive\.google\.com\/(?:file\/|open\?)/i.test(s)) {
      add(s + rev);
    }
    if (urls.length === 0 && fileId) {
      const encId = encodeURIComponent(fileId);
      add('https://lh3.googleusercontent.com/d/' + encId + '=w2048');
      add('https://drive.google.com/thumbnail?id=' + encId + '&sz=w2000');
    }
    return urls;
  }

  function figureUrl(path) {
    const list = figureCandidates(path);
    return list[0] || String(path || '').trim();
  }

  function figureFallbacksAttr(path) {
    const list = figureCandidates(path);
    return list.length > 1 ? JSON.stringify(list.slice(1)) : '';
  }

  document.addEventListener('error', function (event) {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.dataset.fallbacks) {
      let nextList = [];
      try {
        const parsed = JSON.parse(img.dataset.fallbacks);
        if (Array.isArray(parsed)) nextList = parsed.filter(Boolean);
      } catch (_) {}
      const nextUrl = nextList.shift();
      if (nextList.length > 0) {
        img.dataset.fallbacks = JSON.stringify(nextList);
      } else {
        delete img.dataset.fallbacks;
      }
      if (nextUrl && img.getAttribute('src') !== nextUrl) {
        img.src = nextUrl;
        return;
      }
    }
    if (!img.dataset.original) return;
    const original = img.dataset.original;
    delete img.dataset.original;
    if (img.getAttribute('src') !== original) img.src = original;
  }, true);
  const SheetsApi = window.MaxUpsSheetsApi;
  function isShortAnswer(q) {
    return Boolean(q && q.questionType === 'short_answer');
  }

  function enrichQuestions(list) {
    return (Array.isArray(list) ? list : []).map(function (q) {
      if (!q) return q;
      const sourceGroup = q.sourceGroup || (CONFIG.inferSourceGroup ? CONFIG.inferSourceGroup(q) : 'other');
      const grade = q.grade || (CONFIG.inferQuestionGrade ? CONFIG.inferQuestionGrade(q) : (q.level || 'ม.ต้น'));
      const tags = (Array.isArray(q.subjectTags) && q.subjectTags.length > 0)
        ? q.subjectTags
        : (CONFIG.inferQuestionTags ? CONFIG.inferQuestionTags(Object.assign({}, q, { sourceGroup: sourceGroup })) : []);
      return Object.assign({}, q, { sourceGroup: sourceGroup, grade: grade, subjectTags: tags });
    });
  }

  let ALL_QUESTIONS = enrichQuestions(SheetsApi ? SheetsApi.getLocalFallbackQuestions() : (window.MAXUPS_QUESTIONS || []));
  const Storage = window.MaxUpsStorage;
  const CHOICE_LABELS = ['ก', 'ข', 'ค', 'ง', 'จ'];

  const state = {
    activeMenu: 'practice', // 'practice' | 'random' | 'exam' | 'review' | 'history'
    practiceSelection: {
      stage: 'select', // 'select' | 'lessons'
      grade: null, // null | 'all' | 'ม.1' | 'ม.2' | 'ม.3'
      tag: null // null | 'all' | 'physics' | 'chemistry' | 'biology' | 'earth_space' | 'math'
    },
    practiceFilter: {
      source: 'all', // 'all' | 'aksorn' | 'ipst' | 'other'
      topicId: 'all',
      difficulty: 'all',
      examType: 'all',
      questionType: 'all',
      viewMode: 'card'
    },
    randomConfig: {
      grades: [], // [] means none explicitly picked unless allGrades is true
      allGrades: false,
      tags: [],
      allTags: false,
      source: 'all',
      questionType: 'all',
      count: 10,
      difficulty: 'all',
      avoidRepeats: true
    },
    examCustomSubjects: Array.from(new Set(ALL_QUESTIONS.filter(function (q) { return !isShortAnswer(q); }).map(function (q) { return q.subjectId; }))),
    examCustomSources: Array.from(new Set(ALL_QUESTIONS.filter(function (q) { return !isShortAnswer(q); }).map(function (q) { return q.sourceGroup; }))),
    reviewTab: 'wrong', // 'wrong' | 'starred'
    reviewSubjectFilter: 'all',
    historyTab: 'sessions', // 'sessions' | 'analytics' | 'reports'
    session: null,
    timerId: null,
    reportTargetQuestionId: null,
    resetConfirmArmed: false,
    toastTimerId: null
  };

  // ==================== HELPERS ====================
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeMathSafe(str) {
    if (window.MaxUpsMath && typeof window.MaxUpsMath.escapeHtmlWithMathSymbols === 'function') {
      return window.MaxUpsMath.escapeHtmlWithMathSymbols(str);
    }
    return escapeHtml(str);
  }

  function formatChoiceHtml(str) {
    if (window.MaxUpsMath && typeof window.MaxUpsMath.formatChoiceText === 'function') {
      return window.MaxUpsMath.formatChoiceText(str);
    }
    return escapeMathSafe(str);
  }

  /* ---------- Structured explanation (pattern from PLE CC Quiz) ---------- */
  const EXP_SECTION_DEFS = [
    { re: /✅\s*คำตอบที่ถูกต้อง\s*:?/, label: 'คำตอบที่ถูกต้อง', style: 'answer', icon: '✅' },
    { re: /💡\s*Background\s*:?/i, label: 'Background', style: 'general', icon: '💡' },
    { re: /🎯\s*ทำไมข้อนี้ถึงถูก\s*:?/, label: 'ทำไมข้อนี้ถึงถูก', style: 'correct', icon: '🎯' },
    { re: /🔍\s*ข้ออื่นผิดเพราะอะไร\s*:?/, label: 'ข้ออื่นผิดเพราะอะไร', style: 'wrong', icon: '🔍' },
    { re: /📖\s*(?:Guideline|อ้างอิง)[^:\n]*:?/i, label: 'อ้างอิง', style: 'general', icon: '📖' },
    { re: /📌\s*(?:จุดจำก่อนสอบ|สรุป)[^:\n]*:?/, label: 'จุดจำก่อนสอบ', style: 'recall', icon: '📌' }
  ];
  const EXP_SPLIT_RE = new RegExp('(' + EXP_SECTION_DEFS.map(function (d) { return '(?:' + d.re.source + ')'; }).join('|') + ')', 'i');

  function buildExplanationSections(q, chosen) {
    const shortMode = isShortAnswer(q);
    const label = !shortMode ? (CHOICE_LABELS[q.answerIndex] || '') : '';
    const answerLine = shortMode
      ? String(q.answerText || '').trim()
      : ('ข้อ ' + label + (q.choices && q.choices[q.answerIndex] ? '. ' + q.choices[q.answerIndex] : ''));
    const text = String(q.explanation || '').replace(/<br\s*\/?>/gi, '\n').trim();
    const hasMarkers = EXP_SECTION_DEFS.some(function (d) { return d.re.test(text); });
    const sections = [];

    if (hasMarkers) {
      let cur = null;
      text.split(EXP_SPLIT_RE).forEach(function (p) {
        if (p === undefined) return;
        const def = p.length < 60 ? EXP_SECTION_DEFS.find(function (d) { return d.re.test(p); }) : null;
        if (def) { cur = { def: def, body: '' }; sections.push(cur); }
        else if (cur) { cur.body += p; }
        else if (p.trim()) { sections.push({ def: { label: 'อธิบาย', style: 'general', icon: '' }, body: p }); }
      });
    } else if (shortMode) {
      if (answerLine) {
        sections.push({ def: EXP_SECTION_DEFS[0], body: answerLine });
      }
      if (text && text !== answerLine) {
        sections.push({ def: EXP_SECTION_DEFS[2], body: text });
      }
    } else {
      sections.push({ def: EXP_SECTION_DEFS[0], body: answerLine });
      const why = text.replace(/^วิเคราะห์คำตอบ\s*/, '').replace(/\s*ดังนั้น\s*ตอบข้อ\s*\S+\.?\s*$/, '').trim();
      sections.push({ def: EXP_SECTION_DEFS[2], body: why || text });
    }
    if (answerLine && !sections.some(function (s) { return s.def.style === 'answer'; })) {
      sections.unshift({ def: EXP_SECTION_DEFS[0], body: answerLine });
    }

    const hasWrong = sections.some(function (s) { return s.def.style === 'wrong' && s.body.trim(); });
    const answered = !shortMode && chosen !== undefined;
    const chosenLabel = answered ? CHOICE_LABELS[chosen] : '';
    const html = sections.map(function (s) {
      const body = s.body.trim();
      if (!body) return '';
      let secLabel = s.def.label;
      if (shortMode) {
        if (s.def.style === 'answer') secLabel = 'แนวคำตอบ';
        else if (s.def.style === 'correct') secLabel = 'อธิบายและวิธีคิด';
      }
      let inner;
      if (!shortMode && s.def.style === 'wrong') {
        inner = body.split(/\n+/).filter(function (l) { return l.trim(); }).map(function (ln) {
          const m = ln.match(/^\s*[•\-\*]?\s*(?:ข้อ\s*)?([ก-จ])[\.\):]/);
          const mine = !!(m && chosenLabel && m[1] === chosenLabel && chosen !== q.answerIndex);
          return '<div class="exp-wrong-line' + (mine ? ' is-mine' : '') + '">' +
            (mine ? '<span class="exp-mine-tag">ข้อที่คุณเลือก</span>' : '') +
            formatRichText(ln.replace(/^\s*[•\-\*]\s*/, '')) + '</div>';
        }).join('');
      } else {
        inner = '<div class="exp-sec-text">' + formatRichText(body) + '</div>';
      }
      return '<section class="exp-section exp-section--' + s.def.style + '">' +
        '<strong class="exp-section-label">' + (s.def.icon ? s.def.icon + ' ' : '') + secLabel + '</strong>' +
        inner + '</section>';
    }).join('');
    const pending = (!shortMode && !hasWrong && answered && chosen !== q.answerIndex)
      ? '<section class="exp-section exp-section--wrong"><strong class="exp-section-label">🔍 ข้อที่คุณเลือกผิดเพราะอะไร</strong>' +
        '<div class="exp-wrong-line is-mine"><span class="exp-mine-tag">ข้อ ' + chosenLabel + '</span> ' +
        formatRichText(String((q.choices && q.choices[chosen]) || '')) +
        '<div class="exp-pending-note">ข้อนี้ยังไม่มีคำอธิบายรายตัวเลือก (ครูเพิ่มได้ในหัวข้อ 🔍 ข้ออื่นผิดเพราะอะไร ในคอลัมน์เฉลย)</div></div></section>'
      : '';
    return html + pending;
  }
  function formatRichText(str) {
    const raw = window.MaxUpsMath && typeof window.MaxUpsMath.normalizeMathAndEntities === 'function'
      ? window.MaxUpsMath.normalizeMathAndEntities(str)
      : String(str || '');
    const text = String(raw || '');
    if (text.indexOf('|') === -1 || text.indexOf('\n') === -1) {
      return escapeMathSafe(text);
    }
    const lines = text.split('\n');
    let out = [];
    let i = 0;
    while (i < lines.length) {
      if (
        i + 1 < lines.length &&
        lines[i].trim().startsWith('|') &&
        /^\|\s*[-:]+/.test(lines[i + 1].trim())
      ) {
        const parseRow = function (ln) {
          return ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
        };
        const headers = parseRow(lines[i]);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          bodyRows.push(parseRow(lines[i]));
          i += 1;
        }
        let tbl = '<table class="q-md-table"><thead><tr>';
        headers.forEach(function (h) { tbl += '<th>' + escapeMathSafe(h) + '</th>'; });
        tbl += '</tr></thead><tbody>';
        bodyRows.forEach(function (r) {
          tbl += '<tr>';
          r.forEach(function (c) { tbl += '<td>' + escapeMathSafe(c) + '</td>'; });
          tbl += '</tr>';
        });
        tbl += '</tbody></table>';
        out.push(tbl);
      } else {
        out.push(escapeMathSafe(lines[i]));
        i += 1;
      }
    }
    return out.join('\n');
  }

  function renderMath(el) {
    if (!el) return;
    if (window.MaxUpsMath && typeof window.MaxUpsMath.renderMathInContainer === 'function') {
      window.MaxUpsMath.renderMathInContainer(el);
      return;
    }
    if (typeof window.renderMathInElement !== 'function') return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true }
        ],
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'canvas'],
        throwOnError: false,
        strict: false
      });
    } catch (e) {}
  }

  function getTagMeta(tagId) {
    const list = CONFIG.subjectTags || [];
    return list.find(function (t) { return t.id === tagId; }) || {
      id: tagId,
      name: tagId,
      shortName: tagId,
      color: '#0B48A1',
      softBg: '#EFF6FF',
      border: '#BFDBFE'
    };
  }

  function getSourceMeta(sourceId) {
    const list = CONFIG.sourceGroups || [];
    return list.find(function (s) { return s.id === sourceId; }) || {
      id: sourceId || 'other',
      name: sourceId || 'แหล่งอื่น ๆ',
      shortName: sourceId || 'อื่น ๆ',
      color: '#475569',
      softBg: '#F1F5F9',
      border: '#CBD5E1'
    };
  }

  function getAvailableSourceGroups(questions) {
    const present = new Set();
    (questions || []).forEach(function (q) {
      if (q && q.sourceGroup) present.add(q.sourceGroup);
    });
    const out = [];
    (CONFIG.sourceGroups || []).forEach(function (sg) {
      if (present.has(sg.id)) out.push(sg);
    });
    present.forEach(function (id) {
      if (!out.some(function (sg) { return sg.id === id; })) {
        out.push(getSourceMeta(id));
      }
    });
    return out;
  }

  function getSourceOrder(sourceGroup) {
    const idx = (CONFIG.sourceGroups || []).findIndex(function (s) { return s.id === sourceGroup; });
    return idx === -1 ? 99 : idx;
  }

  function getGradeMeta(gradeId) {
    const list = CONFIG.grades || [];
    return list.find(function (g) { return g.id === gradeId; }) || { id: gradeId, label: gradeId, fullLabel: gradeId };
  }

  function filterQuestionsDeduplicated(questions, allowedGrades, allowedTags, allowedSources) {
    const useGradeFilter = Array.isArray(allowedGrades) && allowedGrades.length > 0;
    const useTagFilter = Array.isArray(allowedTags) && allowedTags.length > 0;
    const useSourceFilter = Array.isArray(allowedSources) && allowedSources.length > 0;
    const seen = new Set();
    const out = [];
    questions.forEach(function (q) {
      if (!q || seen.has(q.id)) return;
      if (useGradeFilter && allowedGrades.indexOf(q.grade) === -1) return;
      if (useSourceFilter && allowedSources.indexOf(q.sourceGroup) === -1) return;
      if (useTagFilter) {
        const qTags = Array.isArray(q.subjectTags) ? q.subjectTags : [];
        const hasMatch = qTags.some(function (t) { return allowedTags.indexOf(t) !== -1; });
        if (!hasMatch) return;
      }
      seen.add(q.id);
      out.push(q);
    });
    return out;
  }

  function cleanLessonShortTitle(topicName) {
    return String(topicName || '')
      .replace(/^หน่วยที่\s*\d+\s*/i, '')
      .replace(/^บทที่\s*\d+\s*/i, '')
      .trim() || String(topicName || '');
  }

  function getSubjectMeta(subjectId) {
    return CONFIG.subjects.find(s => s.id === subjectId) || {
      id: subjectId,
      name: subjectId,
      shortName: subjectId,
      color: '#0B48A1',
      softBg: '#EFF6FF',
      border: '#BFDBFE'
    };
  }

  function getSubjectOrder(subjectId) {
    const idx = CONFIG.subjects.findIndex(function (s) { return s.id === subjectId; });
    return idx === -1 ? 999 : idx;
  }

  function compareTopicsOrDecks(a, b) {
    const subDiff = getSubjectOrder(a.subjectId) - getSubjectOrder(b.subjectId);
    if (subDiff !== 0) return subDiff;
    const ua = a.unitNum || 999;
    const ub = b.unitNum || 999;
    if (ua !== ub) return ua - ub;
    const sa = getSourceOrder(a.sourceGroup);
    const sb = getSourceOrder(b.sourceGroup);
    if (sa !== sb) return sa - sb;
    return String(a.topicId || '').localeCompare(String(b.topicId || ''));
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function formatDateTime(ts) {
    try {
      return new Date(ts).toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function showToast(msg) {
    const box = $('toastBox');
    if (!box) return;
    box.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(state.toastTimerId);
    state.toastTimerId = setTimeout(function () {
      box.classList.add('hidden');
    }, 2600);
  }

  // ==================== HEADER & GLOBAL METRICS ====================
  function applyFontSize(size) {
    document.body.setAttribute('data-font-size', size);
    Storage.savePrefs({ fontSize: size });
    document.querySelectorAll('.font-switcher button').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-font') === size);
    });
  }

  function updateGlobalBadges() {
    const wrongIds = Storage.getWrongIds();
    const starredIds = Storage.getStarredIds();
    const seenIds = Storage.getSeenIds();
    const history = Storage.getHistory();
    const reports = Storage.getReports();

    $('headerBankCount').textContent = ALL_QUESTIONS.length;
    $('heroDoneCount').textContent = seenIds.length;
    $('heroWrongCount').textContent = wrongIds.length;
    $('heroStarCount').textContent = starredIds.length;

    const wrongBadge = $('badgeWrongCount');
    wrongBadge.textContent = wrongIds.length;
    wrongBadge.classList.toggle('muted', wrongIds.length === 0);

    const histBadge = $('badgeHistoryCount');
    histBadge.textContent = history.length;
    histBadge.classList.toggle('muted', history.length === 0);

    $('reviewWrongTabCount').textContent = wrongIds.length;
    $('reviewStarredTabCount').textContent = starredIds.length;
    $('reportCountBadge').textContent = reports.length;
  }

  // ==================== NAVIGATION BETWEEN 6 MENUS ====================
  function switchMenu(menuName) {
    stopTimer();
    state.session = null;
    state.activeMenu = menuName;
    if (window.MaxUpsInk && typeof window.MaxUpsInk.hideWorkspace === 'function') {
      window.MaxUpsInk.hideWorkspace();
    }

    $('quizView').classList.add('hidden');
    $('lobbyView').classList.remove('hidden');
    $('mainNavWrap').classList.remove('hidden');

    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-menu') === menuName);
    });

    document.querySelectorAll('.menu-panel').forEach(function (sec) {
      sec.classList.toggle('hidden', sec.id !== 'panel-' + menuName);
    });

    updateGlobalBadges();
    if (menuName === 'practice') renderPracticePanel();
    if (menuName === 'random') renderRandomPanel();
    if (menuName === 'exam') renderExamPanel();
    if (menuName === 'review') renderReviewPanel();
    if (menuName === 'history') renderHistoryPanel();

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==================== MENU 1: ฝึกตามบท (GRADE + SUBJECT TAG -> INLINE SOURCE & LESSONS) ====================
  function getPracticeScopeQuestions() {
    const sel = state.practiceSelection;
    if (!sel.grade && !sel.tag) return [];
    const grades = sel.grade && sel.grade !== 'all' ? [sel.grade] : null;
    const tags = sel.tag && sel.tag !== 'all' ? [sel.tag] : null;
    return filterQuestionsDeduplicated(ALL_QUESTIONS, grades, tags, null);
  }

  function getPracticeBaseScopeLabel() {
    const sel = state.practiceSelection;
    if (!sel.grade && !sel.tag) return 'ยังไม่ได้เลือกชั้นเรียนหรือวิชา';
    return [
      !sel.grade || sel.grade === 'all' ? 'ทุกชั้น' : sel.grade,
      !sel.tag || sel.tag === 'all' ? 'ทุกวิชา' : getTagMeta(sel.tag).name
    ].join(' › ');
  }

  function getPracticeScopeLabel() {
    const sel = state.practiceSelection;
    const base = getPracticeBaseScopeLabel();
    if (!sel.grade && !sel.tag) return base;
    if (state.practiceFilter.source && state.practiceFilter.source !== 'all') {
      return base + ' › ' + getSourceMeta(state.practiceFilter.source).shortName;
    }
    return base;
  }

  function getFilteredPracticeQuestions() {
    const f = state.practiceFilter;
    return getPracticeScopeQuestions().filter(function (q) {
      if (f.source !== 'all' && q.sourceGroup !== f.source) return false;
      if (f.topicId !== 'all' && q.topicId !== f.topicId) return false;
      if (f.difficulty !== 'all' && q.difficulty !== f.difficulty) return false;
      if (f.examType !== 'all' && q.examType !== f.examType) return false;
      if (f.questionType !== 'all' && q.questionType !== f.questionType) return false;
      return true;
    });
  }

  function renderPracticeSelectorStage() {
    const sel = state.practiceSelection;
    const gradeBtnAll = $('btnPracticeAllGrades');
    const tagBtnAll = $('btnPracticeAllTags');
    if (gradeBtnAll) {
      gradeBtnAll.classList.toggle('selected', sel.grade === 'all');
      gradeBtnAll.textContent = sel.grade === 'all' ? '✓ ทุกชั้น' : 'ทุกชั้น';
    }
    if (tagBtnAll) {
      tagBtnAll.classList.toggle('selected', sel.tag === 'all');
      tagBtnAll.textContent = sel.tag === 'all' ? '✓ ทุกวิชา' : 'ทุกวิชา';
    }

    const activeGradeFilter = sel.grade && sel.grade !== 'all' ? [sel.grade] : null;
    const activeTagFilter = sel.tag && sel.tag !== 'all' ? [sel.tag] : null;

    // Render Grade tiles
    const gradeWrap = $('practiceGradeTiles');
    let gHtml = '';
    (CONFIG.grades || []).forEach(function (g) {
      const cnt = filterQuestionsDeduplicated(ALL_QUESTIONS, [g.id], activeTagFilter, null).length;
      const isSelected = sel.grade === g.id;
      gHtml +=
        '<button type="button" class="selector-tile ' + (isSelected ? 'selected' : '') + '" data-grade="' + escapeHtml(g.id) + '"' + (cnt === 0 && !isSelected ? ' disabled' : '') + '>' +
          '<div class="selector-tile-main">' +
            '<span class="selector-tile-label">' + escapeHtml(g.label) + '</span>' +
            '<span class="selector-tile-sub">' + cnt + ' ข้อ</span>' +
          '</div>' +
          '<span class="selector-tile-check">' + (isSelected ? '✓' : '') + '</span>' +
        '</button>';
    });
    gradeWrap.innerHTML = gHtml;
    gradeWrap.querySelectorAll('.selector-tile').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const gId = btn.getAttribute('data-grade');
        sel.grade = sel.grade === gId ? null : gId;
        if (sel.grade && sel.grade !== 'all' && sel.tag && sel.tag !== 'all') {
          if (filterQuestionsDeduplicated(ALL_QUESTIONS, [sel.grade], [sel.tag], null).length === 0) {
            sel.tag = null;
          }
        }
        renderPracticePanel();
      });
    });

    // Render Subject Tag tiles (hide subjects with 0 questions in the entire bank)
    const tagWrap = $('practiceTagTiles');
    let tHtml = '';
    (CONFIG.subjectTags || []).forEach(function (tag) {
      const totalInBank = filterQuestionsDeduplicated(ALL_QUESTIONS, null, [tag.id], null).length;
      if (totalInBank === 0) return;
      const cnt = filterQuestionsDeduplicated(ALL_QUESTIONS, activeGradeFilter, [tag.id], null).length;
      const isSelected = sel.tag === tag.id;
      if (!isSelected && activeGradeFilter && cnt === 0) return;
      tHtml +=
        '<button type="button" class="selector-tile ' + (isSelected ? 'selected' : '') + '" data-tag="' + escapeHtml(tag.id) + '">' +
          '<div class="selector-tile-main">' +
            '<span class="selector-tile-label"><span class="selector-tile-dot" style="background:' + tag.color + ';"></span>' + escapeHtml(tag.name) + '</span>' +
            '<span class="selector-tile-sub">' + cnt + ' ข้อ</span>' +
          '</div>' +
          '<span class="selector-tile-check">' + (isSelected ? '✓' : '') + '</span>' +
        '</button>';
    });
    tagWrap.innerHTML = tHtml;
    tagWrap.querySelectorAll('.selector-tile').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const tId = btn.getAttribute('data-tag');
        sel.tag = sel.tag === tId ? null : tId;
        renderPracticePanel();
      });
    });

    const scopeQuestions = getPracticeScopeQuestions();
    const hasSelection = Boolean(sel.grade || sel.tag);
    const topicCount = new Set(scopeQuestions.map(function (q) { return q.topicId; })).size;

    const sumBar = $('practiceSelectorSummaryBar');
    sumBar.classList.toggle('has-selection', hasSelection && scopeQuestions.length > 0);
    $('practiceSelectorSummaryText').textContent = hasSelection
      ? getPracticeBaseScopeLabel() + ' (' + scopeQuestions.length + ' ข้อ · ' + topicCount + ' บท)'
      : 'ยังไม่ได้เลือกชั้นเรียนหรือวิชา (แตะเลือกอย่างน้อย 1 รายการ)';
    $('btnPracticeResetSelect').classList.toggle('hidden', !hasSelection);

    const proceedBtn = $('btnPracticeProceed');
    proceedBtn.disabled = !hasSelection || scopeQuestions.length === 0;
    proceedBtn.textContent = hasSelection && topicCount > 0
      ? 'ดูบทเรียน (' + topicCount + ' บท) →'
      : 'ดูบทเรียน →';
  }

  function renderPracticeLessonsStage() {
    const scopeQuestions = getPracticeScopeQuestions();
    const availableSources = getAvailableSourceGroups(scopeQuestions);
    if (state.practiceFilter.source !== 'all' && !availableSources.some(function (s) { return s.id === state.practiceFilter.source; })) {
      state.practiceFilter.source = 'all';
    }

    const sourceBar = $('practiceSourceFilterBar');
    if (sourceBar) {
      if (availableSources.length === 0) {
        sourceBar.classList.add('hidden');
        sourceBar.innerHTML = '';
      } else {
        sourceBar.classList.remove('hidden');
        if (availableSources.length === 1) {
          const singleSrc = availableSources[0];
          const singleCnt = scopeQuestions.filter(function (q) { return q.sourceGroup === singleSrc.id; }).length;
          sourceBar.innerHTML =
            '<span class="practice-source-label">แหล่งที่มา:</span>' +
            '<div class="practice-source-pills">' +
              '<span class="source-filter-pill is-single">' +
                '<span class="selector-tile-dot" style="background:' + singleSrc.color + ';"></span>' +
                '<span>' + escapeHtml(singleSrc.name) + '</span>' +
                '<span class="count-tag">' + singleCnt + ' ข้อ</span>' +
              '</span>' +
            '</div>';
        } else {
          let sBarHtml =
            '<span class="practice-source-label">แหล่งที่มา:</span>' +
            '<div class="practice-source-pills">' +
              '<button type="button" class="source-filter-pill' + (state.practiceFilter.source === 'all' ? ' active' : '') + '" data-source="all" aria-pressed="' + (state.practiceFilter.source === 'all' ? 'true' : 'false') + '">' +
                '<span>ทุกแหล่ง</span>' +
                '<span class="count-tag">' + scopeQuestions.length + '</span>' +
              '</button>';
          availableSources.forEach(function (src) {
            const cnt = scopeQuestions.filter(function (q) { return q.sourceGroup === src.id; }).length;
            const active = state.practiceFilter.source === src.id;
            sBarHtml +=
              '<button type="button" class="source-filter-pill' + (active ? ' active' : '') + '" data-source="' + escapeHtml(src.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
                '<span class="selector-tile-dot" style="background:' + src.color + ';"></span>' +
                '<span>' + escapeHtml(src.name) + '</span>' +
                '<span class="count-tag">' + cnt + '</span>' +
              '</button>';
          });
          sBarHtml += '</div>';
          sourceBar.innerHTML = sBarHtml;
          sourceBar.querySelectorAll('button[data-source]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              const nextSrc = btn.getAttribute('data-source') || 'all';
              if (state.practiceFilter.source === nextSrc) return;
              state.practiceFilter.source = nextSrc;
              state.practiceFilter.topicId = 'all';
              renderPracticePanel();
            });
          });
        }
      }
    }

    const sourceScopedQuestions = state.practiceFilter.source === 'all'
      ? scopeQuestions
      : scopeQuestions.filter(function (q) { return q.sourceGroup === state.practiceFilter.source; });

    const scopeLabel = getPracticeScopeLabel();
    $('practiceActiveScopeText').textContent = scopeLabel;
    $('practiceActiveScopeCount').textContent = sourceScopedQuestions.length + ' ข้อ';

    // Populate Topic dropdown inside filter drawer
    const topicMap = new Map();
    sourceScopedQuestions.forEach(function (q) {
      if (!topicMap.has(q.topicId)) {
        topicMap.set(q.topicId, {
          topicId: q.topicId,
          topicName: q.topicName,
          subjectId: q.subjectId,
          sourceGroup: q.sourceGroup,
          unitNum: q.unitNum,
          grade: q.grade,
          count: 0
        });
      }
      topicMap.get(q.topicId).count += 1;
    });
    const sortedTopics = Array.from(topicMap.values()).sort(compareTopicsOrDecks);
    const multipleSourcesInScope = new Set(sortedTopics.map(function (t) { return t.sourceGroup; })).size > 1;

    const topicSel = $('filterTopic');
    let topicOpts = '<option value="all">ทุกบทเรียน (' + sortedTopics.length + ' บท)</option>';
    sortedTopics.forEach(function (t) {
      const srcPrefix = multipleSourcesInScope ? ('[' + getSourceMeta(t.sourceGroup).shortName + '] ') : '';
      topicOpts += '<option value="' + escapeHtml(t.topicId) + '">' + escapeHtml(srcPrefix + t.grade + ' · ' + t.topicName + ' (' + t.count + ' ข้อ)') + '</option>';
    });
    topicSel.innerHTML = topicOpts;
    if (state.practiceFilter.topicId !== 'all' && !topicMap.has(state.practiceFilter.topicId)) {
      state.practiceFilter.topicId = 'all';
    }
    topicSel.value = state.practiceFilter.topicId;

    // Populate ExamType dropdown
    const examTypeEl = $('filterExamType');
    const examTypes = Array.from(new Set(sourceScopedQuestions.map(function (q) { return q.examType; }).filter(Boolean)));
    let etOpts = '<option value="all">ทุกแนวข้อสอบ</option>';
    examTypes.forEach(function (et) {
      etOpts += '<option value="' + escapeHtml(et) + '">' + escapeHtml(et) + '</option>';
    });
    examTypeEl.innerHTML = etOpts;
    if (state.practiceFilter.examType !== 'all' && examTypes.indexOf(state.practiceFilter.examType) === -1) {
      state.practiceFilter.examType = 'all';
    }
    examTypeEl.value = state.practiceFilter.examType;
    $('filterDifficulty').value = state.practiceFilter.difficulty;
    if ($('filterQuestionType')) $('filterQuestionType').value = state.practiceFilter.questionType;
    $('filterPracticeViewMode').value = state.practiceFilter.viewMode;

    const filtered = getFilteredPracticeQuestions();
    $('filteredPracticeCount').textContent = filtered.length;
    const startAllBtn = $('btnStartFilteredPractice');
    startAllBtn.disabled = filtered.length === 0;
    startAllBtn.innerHTML = 'ทำครบทั้ง <span id="filteredPracticeCount">' + filtered.length + '</span> ข้อ';

    const f = state.practiceFilter;
    const activeFilterCount = [f.topicId, f.difficulty, f.examType, f.questionType].filter(function (v) { return v !== 'all'; }).length;
    $('toggleFilters').querySelector('span').textContent = activeFilterCount
      ? 'ตัวกรอง (' + activeFilterCount + ') และมุมมอง'
      : 'ตัวกรองและมุมมอง';

    const decks = new Map();
    filtered.forEach(function (q) {
      if (!decks.has(q.topicId)) {
        decks.set(q.topicId, {
          topicId: q.topicId,
          topicName: q.topicName,
          subjectId: q.subjectId,
          subjectName: q.subjectName,
          sourceGroup: q.sourceGroup,
          grade: q.grade,
          unitNum: q.unitNum,
          tags: new Set(),
          subtopics: new Set(),
          questions: []
        });
      }
      const d = decks.get(q.topicId);
      (q.subjectTags || []).forEach(function (t) { d.tags.add(t); });
      if (q.subtopicName) d.subtopics.add(q.subtopicName);
      d.questions.push(q);
    });
    const sortedDecks = Array.from(decks.values()).sort(compareTopicsOrDecks);

    const grid = $('practiceDeckGrid');
    if (sortedDecks.length === 0) {
      grid.innerHTML =
        '<div class="empty-state" style="grid-column:1/-1;"><h3>ไม่พบโจทย์ที่ตรงกับตัวกรอง</h3><p>ลองเปลี่ยนแหล่งที่มา ระดับความยาก ประเภทข้อสอบ หรือกด “เปลี่ยนชั้น / วิชา” เพื่อเลือกขอบเขตใหม่ครับ</p></div>';
      return;
    }

    // Group by Grade when viewing multiple grades (e.g. ทุกชั้น › ฟิสิกส์)
    const uniqueGrades = Array.from(new Set(sortedDecks.map(function (d) { return d.grade; })));
    const showGradeGroups = uniqueGrades.length > 1;
    const seenSet = new Set(Storage.getSeenIds());

    function renderLessonCard(deck) {
      const doneInDeck = deck.questions.filter(function (q) { return seenSet.has(q.id); }).length;
      const shortCount = deck.questions.filter(isShortAnswer).length;
      const mcqCount = deck.questions.length - shortCount;
      const subList = Array.from(deck.subtopics).slice(0, 2).join(' · ');
      const shortTitle = cleanLessonShortTitle(deck.topicName);
      const srcMeta = getSourceMeta(deck.sourceGroup);
      const srcBadgeHtml = '<span class="source-tag-badge" style="background:' + srcMeta.softBg + '; color:' + srcMeta.color + '; border-color:' + srcMeta.border + ';">' + escapeHtml(srcMeta.shortName) + '</span>';
      const tagsHtml = Array.from(deck.tags).map(function (tagId) {
        const tm = getTagMeta(tagId);
        return '<span class="subject-tag-badge" style="background:' + tm.softBg + '; color:' + tm.color + '; border-color:' + tm.border + ';">' + escapeHtml(tm.shortName) + '</span>';
      }).join('');
      const typeBadgeHtml = shortCount > 0
        ? '<span class="type-tag-badge">' + (mcqCount === 0 ? 'อัตนัย ' + shortCount + ' ข้อ' : ('ปรนัย ' + mcqCount + ' · อัตนัย ' + shortCount)) + '</span>'
        : '';
      const progressVerb = mcqCount === 0 ? 'อ่านแล้ว ' : 'ทำแล้ว ';
      return (
        '<article class="lesson">' +
          '<div class="lesson-info">' +
            '<div class="lesson-tag-row">' +
              '<span class="lesson-meta">' + escapeHtml(deck.grade) + ' · ' + deck.questions.length + ' ข้อ</span>' +
              srcBadgeHtml +
              tagsHtml +
              typeBadgeHtml +
            '</div>' +
            '<h3>' + escapeHtml(deck.topicName) + '</h3>' +
            '<p>' + escapeHtml(subList) + '</p>' +
          '</div>' +
          '<div class="completion">' + progressVerb + doneInDeck + '/' + deck.questions.length + ' ข้อ' +
            '<progress aria-label="จำนวนข้อที่เคยทำหรือเปิดอ่าน" value="' + doneInDeck + '" max="' + deck.questions.length + '"></progress>' +
          '</div>' +
          '<div class="lesson-actions-row">' +
            '<button type="button" class="btn btn-open-deck" data-topic="' + escapeHtml(deck.topicId) + '">เริ่มฝึกเรื่อง' + escapeHtml(shortTitle) + ' ' + deck.questions.length + ' ข้อ</button>' +
          '</div>' +
        '</article>'
      );
    }

    let cardsHtml = '';
    if (showGradeGroups) {
      const gradeOrder = ['ม.1', 'ม.2', 'ม.3'];
      const orderedGrades = uniqueGrades.sort(function (a, b) {
        const ia = gradeOrder.indexOf(a);
        const ib = gradeOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
      orderedGrades.forEach(function (g) {
        const groupDecks = sortedDecks.filter(function (d) { return d.grade === g; });
        const groupQCount = groupDecks.reduce(function (sum, d) { return sum + d.questions.length; }, 0);
        cardsHtml += '<div class="grade-group-heading">' + escapeHtml(g) + ' <span>' + groupDecks.length + ' บท · ' + groupQCount + ' ข้อ</span></div>';
        groupDecks.forEach(function (deck) { cardsHtml += renderLessonCard(deck); });
      });
    } else {
      sortedDecks.forEach(function (deck) { cardsHtml += renderLessonCard(deck); });
    }
    grid.innerHTML = cardsHtml;

    grid.querySelectorAll('.btn-open-deck').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const topicId = btn.getAttribute('data-topic');
        const deck = decks.get(topicId);
        if (!deck) return;
        startQuizSession({
          mode: 'practice',
          modeLabel: 'ฝึกตามบท',
          title: deck.topicName,
          subtitle: getSourceMeta(deck.sourceGroup).shortName + ' · ' + deck.grade + ' · ' + deck.questions.length + ' ข้อ',
          questions: deck.questions,
          instantCheck: true,
          isExam: false,
          durationSeconds: 0,
          viewMode: state.practiceFilter.viewMode
        });
      });
    });
  }

  function renderPracticePanel() {
    const isLessons = state.practiceSelection.stage === 'lessons' && Boolean(state.practiceSelection.grade || state.practiceSelection.tag);
    $('practiceSelectorStage').classList.toggle('hidden', isLessons);
    $('practiceLessonsStage').classList.toggle('hidden', !isLessons);
    if (isLessons) renderPracticeLessonsStage();
    else renderPracticeSelectorStage();
  }

  // ==================== MENU 2: สุ่มโจทย์ (MULTI-SELECT GRADE + SUBJECT TAGS -> OPTIONAL SOURCE) ====================
  function getRandomCandidateQuestions() {
    const cfg = state.randomConfig;
    const hasGradeSel = cfg.allGrades || cfg.grades.length > 0;
    const hasTagSel = cfg.allTags || cfg.tags.length > 0;
    if (!hasGradeSel && !hasTagSel) return [];

    const gradeFilter = cfg.allGrades || cfg.grades.length === 0 ? null : cfg.grades;
    const tagFilter = cfg.allTags || cfg.tags.length === 0 ? null : cfg.tags;
    const sourceFilter = cfg.source && cfg.source !== 'all' ? [cfg.source] : null;
    return filterQuestionsDeduplicated(ALL_QUESTIONS, gradeFilter, tagFilter, sourceFilter).filter(function (q) {
      if (cfg.difficulty !== 'all' && q.difficulty !== cfg.difficulty) return false;
      if (cfg.questionType !== 'all' && q.questionType !== cfg.questionType) return false;
      return true;
    });
  }

  function getRandomScopeLabel() {
    const cfg = state.randomConfig;
    const hasGradeSel = cfg.allGrades || cfg.grades.length > 0;
    const hasTagSel = cfg.allTags || cfg.tags.length > 0;
    if (!hasGradeSel && !hasTagSel) return 'ยังไม่ได้เลือกชั้นเรียนหรือวิชา';

    const gText = cfg.allGrades || cfg.grades.length === 0 ? 'ทุกชั้น' : cfg.grades.join(' + ');
    const tText = cfg.allTags || cfg.tags.length === 0
      ? 'ทุกวิชา'
      : cfg.tags.map(function (t) { return getTagMeta(t).shortName; }).join(', ');
    const parts = [gText, tText];
    if (cfg.source && cfg.source !== 'all') {
      parts.push(getSourceMeta(cfg.source).shortName);
    }
    return parts.join(' › ');
  }

  function renderRandomPanel() {
    const cfg = state.randomConfig;
    const gradeBtnAll = $('btnRandomAllGrades');
    const tagBtnAll = $('btnRandomAllTags');
    if (gradeBtnAll) {
      gradeBtnAll.classList.toggle('selected', cfg.allGrades);
      gradeBtnAll.textContent = cfg.allGrades ? '✓ ทุกชั้น' : 'ทุกชั้น';
    }
    if (tagBtnAll) {
      tagBtnAll.classList.toggle('selected', cfg.allTags);
      tagBtnAll.textContent = cfg.allTags ? '✓ ทุกวิชา' : 'ทุกวิชา';
    }

    const activeGradesForCounts = cfg.allGrades || cfg.grades.length === 0 ? null : cfg.grades;
    const activeTagsForCounts = cfg.allTags || cfg.tags.length === 0 ? null : cfg.tags;

    // Grade tiles
    let gHtml = '';
    (CONFIG.grades || []).forEach(function (g) {
      const cnt = filterQuestionsDeduplicated(ALL_QUESTIONS, [g.id], activeTagsForCounts, null).length;
      const isSelected = !cfg.allGrades && cfg.grades.indexOf(g.id) !== -1;
      gHtml +=
        '<button type="button" class="selector-tile ' + (isSelected ? 'selected' : '') + '" data-grade="' + escapeHtml(g.id) + '"' + (cnt === 0 && !isSelected ? ' disabled' : '') + '>' +
          '<div class="selector-tile-main">' +
            '<span class="selector-tile-label">' + escapeHtml(g.label) + '</span>' +
            '<span class="selector-tile-sub">' + cnt + ' ข้อ</span>' +
          '</div>' +
          '<span class="selector-tile-check">' + (isSelected ? '✓' : '') + '</span>' +
        '</button>';
    });
    const gradeWrap = $('randomGradeTiles');
    gradeWrap.innerHTML = gHtml;
    gradeWrap.querySelectorAll('.selector-tile').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const gId = btn.getAttribute('data-grade');
        cfg.allGrades = false;
        if (cfg.grades.indexOf(gId) !== -1) {
          cfg.grades = cfg.grades.filter(function (x) { return x !== gId; });
        } else {
          cfg.grades = cfg.grades.concat([gId]);
        }
        renderRandomPanel();
      });
    });

    // Subject Tag tiles
    let tHtml = '';
    (CONFIG.subjectTags || []).forEach(function (tag) {
      const totalInBank = filterQuestionsDeduplicated(ALL_QUESTIONS, null, [tag.id], null).length;
      if (totalInBank === 0) return;
      const cnt = filterQuestionsDeduplicated(ALL_QUESTIONS, activeGradesForCounts, [tag.id], null).length;
      const isSelected = !cfg.allTags && cfg.tags.indexOf(tag.id) !== -1;
      if (!isSelected && activeGradesForCounts && cnt === 0) return;
      tHtml +=
        '<button type="button" class="selector-tile ' + (isSelected ? 'selected' : '') + '" data-tag="' + escapeHtml(tag.id) + '">' +
          '<div class="selector-tile-main">' +
            '<span class="selector-tile-label"><span class="selector-tile-dot" style="background:' + tag.color + ';"></span>' + escapeHtml(tag.name) + '</span>' +
            '<span class="selector-tile-sub">' + cnt + ' ข้อ</span>' +
          '</div>' +
          '<span class="selector-tile-check">' + (isSelected ? '✓' : '') + '</span>' +
        '</button>';
    });
    const tagWrap = $('randomTagTiles');
    tagWrap.innerHTML = tHtml;
    tagWrap.querySelectorAll('.selector-tile').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const tId = btn.getAttribute('data-tag');
        cfg.allTags = false;
        if (cfg.tags.indexOf(tId) !== -1) {
          cfg.tags = cfg.tags.filter(function (x) { return x !== tId; });
        } else {
          cfg.tags = cfg.tags.concat([tId]);
        }
        renderRandomPanel();
      });
    });

    const hasAnySel = cfg.allGrades || cfg.grades.length > 0 || cfg.allTags || cfg.tags.length > 0;
    const baseCandidates = hasAnySel
      ? filterQuestionsDeduplicated(ALL_QUESTIONS, activeGradesForCounts, activeTagsForCounts, null)
      : ALL_QUESTIONS;
    const availSources = getAvailableSourceGroups(baseCandidates);
    if (hasAnySel && cfg.source !== 'all' && !availSources.some(function (s) { return s.id === cfg.source; })) {
      cfg.source = 'all';
    }

    const srcSel = $('randomSource');
    if (srcSel) {
      let srcOpts = '<option value="all">' + (hasAnySel ? ('ทุกแหล่งที่มา (' + baseCandidates.length + ' ข้อ)') : 'ทุกแหล่งที่มา') + '</option>';
      availSources.forEach(function (src) {
        const cnt = baseCandidates.filter(function (q) { return q.sourceGroup === src.id; }).length;
        srcOpts += '<option value="' + escapeHtml(src.id) + '">' + escapeHtml(hasAnySel ? (src.name + ' (' + cnt + ' ข้อ)') : src.name) + '</option>';
      });
      srcSel.innerHTML = srcOpts;
      srcSel.value = cfg.source || 'all';
    }

    document.querySelectorAll('#randomCountChips .option-chip').forEach(function (chip) {
      const val = Number(chip.getAttribute('data-count'));
      chip.classList.toggle('active', val === cfg.count);
    });

    $('randomDifficulty').value = cfg.difficulty;
    if ($('randomQuestionType')) $('randomQuestionType').value = cfg.questionType;
    $('chkAvoidRepeats').checked = cfg.avoidRepeats;
    $('lblAvoidRepeats').classList.toggle('checked', cfg.avoidRepeats);

    const candidates = getRandomCandidateQuestions();
    const sumBar = $('randomScopeSummaryBar');
    sumBar.classList.toggle('has-selection', hasAnySel && candidates.length > 0);
    $('randomScopeSummaryText').textContent = hasAnySel
      ? getRandomScopeLabel() + ' (' + candidates.length + ' ข้อ)'
      : 'ยังไม่ได้เลือกชั้นเรียนหรือวิชา (แตะเลือกอย่างน้อย 1 รายการ)';
    $('btnRandomResetSelect').classList.toggle('hidden', !hasAnySel);

    $('randomAvailableCount').textContent = candidates.length;

    const actualCount = cfg.count === 999 ? candidates.length : Math.min(cfg.count, candidates.length);
    const isShort = hasAnySel && candidates.length > 0 && cfg.count !== 999 && cfg.count > candidates.length;
    const shortageBanner = $('randomShortageBanner');
    shortageBanner.classList.toggle('hidden', !isShort);
    if (isShort) {
      $('randomShortageText').textContent =
        'ขอบเขตนี้มีโจทย์พร้อมใช้ ' + candidates.length + ' ข้อ (น้อยกว่าที่เลือกไว้ ' + cfg.count + ' ข้อ) สามารถเริ่มสุ่มตามที่มี หรือปรับเป็น "ทั้งหมด" ได้เลย';
      $('btnRandomUseAvailable').textContent = 'ใช้ ' + candidates.length + ' ข้อที่มี';
    }

    const startBtn = $('btnStartRandom');
    startBtn.disabled = candidates.length === 0;
    startBtn.textContent = candidates.length > 0
      ? 'เริ่มสุ่ม ' + actualCount + ' ข้อ'
      : (!hasAnySel ? 'เลือกชั้นหรือวิชาก่อนเริ่มสุ่ม' : 'ไม่พบโจทย์ตามตัวกรองที่เลือก');
  }

  function startRandomQuiz() {
    const cfg = state.randomConfig;
    const hasAnySel = cfg.allGrades || cfg.grades.length > 0 || cfg.allTags || cfg.tags.length > 0;
    const candidates = getRandomCandidateQuestions();
    if (candidates.length === 0) {
      showToast(hasAnySel ? 'ไม่พบโจทย์ตามตัวกรองที่เลือก' : 'กรุณาเลือกอย่างน้อย 1 ชั้นเรียนหรือวิชา');
      return;
    }

    let ordered;
    if (state.randomConfig.avoidRepeats) {
      const seen = new Set(Storage.getSeenIds());
      const wrong = new Set(Storage.getWrongIds());
      const unseenOrWrong = shuffleArray(candidates.filter(function (q) { return !seen.has(q.id) || wrong.has(q.id); }));
      const seenCorrect = shuffleArray(candidates.filter(function (q) { return seen.has(q.id) && !wrong.has(q.id); }));
      ordered = unseenOrWrong.concat(seenCorrect);
    } else {
      ordered = shuffleArray(candidates);
    }

    const limit = state.randomConfig.count === 999 ? ordered.length : Math.min(state.randomConfig.count, ordered.length);
    const chosen = ordered.slice(0, limit);

    startQuizSession({
      mode: 'random',
      modeLabel: 'สุ่มโจทย์',
      title: getRandomScopeLabel() + ' (' + chosen.length + ' ข้อ)',
      subtitle: state.randomConfig.avoidRepeats ? 'คัดข้อที่ยังไม่เคยทำ/เคยพลาดขึ้นก่อน' : 'สุ่มอิสระจากขอบเขตที่เลือก',
      questions: chosen,
      instantCheck: true,
      isExam: false,
      durationSeconds: 0,
      viewMode: Storage.getPrefs().viewMode || 'card'
    });
  }

  // ==================== MENU 3: สอบจับเวลา (MCQ ONLY) ====================
  function renderExamPanel() {
    const mcqBank = ALL_QUESTIONS.filter(function (q) { return !isShortAnswer(q); });
    const presetGrid = $('examPresetGrid');
    let presetHtml = '';
    CONFIG.examPresets.forEach(function (preset) {
      const pool = mcqBank.filter(q => preset.subjectIds.includes(q.subjectId) && (!preset.examTypeFilter || q.examType === preset.examTypeFilter));
      if (pool.length === 0) return;
      const actualCount = Math.min(preset.questionCount, pool.length);
      presetHtml +=
        '<div class="preset-card">' +
        '<div>' +
        '<span class="preset-badge">' +
        escapeHtml(preset.badge) +
        '</span>' +
        '<h4 style="margin:10px 0 6px; font-size:1.02rem; color:var(--navy-deep);">' +
        escapeHtml(preset.title) +
        '</h4>' +
        '<p style="margin:0; font-size:0.84rem; color:var(--text-sub);">' +
        escapeHtml(preset.subtitle) +
        '</p>' +
        '</div>' +
        '<div>' +
        '<div class="preset-meta" style="margin-bottom:12px;">' +
        '<span>📝 ' +
        actualCount +
        ' ข้อ</span>' +
        '<span>⏱ ' +
        preset.durationMinutes +
        ' นาที</span>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-sm btn-start-preset" style="width:100%;" data-preset="' +
        preset.id +
        '">เริ่มสอบชุดนี้</button>' +
        '</div>' +
        '</div>';
    });
    presetGrid.innerHTML = presetHtml;

    presetGrid.querySelectorAll('.btn-start-preset').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const preset = CONFIG.examPresets.find(p => p.id === btn.getAttribute('data-preset'));
        if (!preset) return;
        const pool = shuffleArray(mcqBank.filter(q => preset.subjectIds.includes(q.subjectId) && (!preset.examTypeFilter || q.examType === preset.examTypeFilter)));
        // The pool is shuffled already. Cover each available unit once before filling the remaining slots.
        const coverUnits = /_(mix|thinking)$/.test(preset.id);
        const firstByUnit = new Map();
        const rest = [];
        pool.forEach(q => {
          if (coverUnits && !firstByUnit.has(q.topicId)) firstByUnit.set(q.topicId, q);
          else rest.push(q);
        });
        const chosen = shuffleArray([...firstByUnit.values(), ...rest].slice(0, preset.questionCount));
        startQuizSession({
          mode: 'exam',
          modeLabel: 'สอบจับเวลา',
          title: preset.title,
          subtitle: chosen.length + ' ข้อ · เวลา ' + preset.durationMinutes + ' นาที (เปิดเฉลยหลังส่ง)',
          questions: chosen,
          instantCheck: false,
          isExam: true,
          durationSeconds: preset.durationMinutes * 60,
          viewMode: 'card'
        });
      });
    });

    const checkWrap = $('examSubjectChecks');
    let chkHtml = '';
    CONFIG.subjects.forEach(function (sub) {
      const cnt = mcqBank.filter(q => q.subjectId === sub.id).length;
      if (!cnt) return;
      const checked = state.examCustomSubjects.includes(sub.id);
      chkHtml +=
        '<label class="check-pill ' +
        (checked ? 'checked' : '') +
        '">' +
        '<input type="checkbox" value="' +
        sub.id +
        '" ' +
        (checked ? 'checked' : '') +
        ' />' +
        '<span>' +
        escapeHtml(sub.name) +
        ' (' + cnt + ')' +
        '</span>' +
        '</label>';
    });
    checkWrap.innerHTML = chkHtml;

    checkWrap.querySelectorAll('input[type="checkbox"]').forEach(function (chk) {
      chk.addEventListener('change', function () {
        const id = chk.value;
        if (chk.checked) {
          if (!state.examCustomSubjects.includes(id)) state.examCustomSubjects.push(id);
        } else {
          state.examCustomSubjects = state.examCustomSubjects.filter(x => x !== id);
        }
        renderExamPanel();
      });
    });

    const srcWrap = $('examSourceChecks');
    if (srcWrap) {
      const selectedSubMcq = mcqBank.filter(function (q) {
        return state.examCustomSubjects.includes(q.subjectId);
      });
      if (state.examCustomSubjects.length === 0) {
        srcWrap.innerHTML = '<span style="font-size:0.84rem; color:var(--text-muted);">เลือกวิชาในชุดสอบก่อนเพื่อดูแหล่งที่มาที่มีข้อสอบปรนัย</span>';
      } else {
        let srcHtml = '';
        getAvailableSourceGroups(selectedSubMcq).forEach(function (src) {
          const cnt = selectedSubMcq.filter(q => q.sourceGroup === src.id).length;
          if (!cnt) return;
          const checked = state.examCustomSources.includes(src.id);
          srcHtml +=
            '<label class="check-pill ' +
            (checked ? 'checked' : '') +
            '">' +
            '<input type="checkbox" value="' +
            escapeHtml(src.id) +
            '" ' +
            (checked ? 'checked' : '') +
            ' />' +
            '<span>' +
            escapeHtml(src.name) +
            ' (' + cnt + ')' +
            '</span>' +
            '</label>';
        });
        srcWrap.innerHTML = srcHtml;

        srcWrap.querySelectorAll('input[type="checkbox"]').forEach(function (chk) {
          chk.addEventListener('change', function () {
            const id = chk.value;
            if (chk.checked) {
              if (!state.examCustomSources.includes(id)) state.examCustomSources.push(id);
            } else {
              state.examCustomSources = state.examCustomSources.filter(x => x !== id);
            }
            renderExamPanel();
          });
        });
      }
    }

    const customPoolCount = mcqBank.filter(function (q) {
      return state.examCustomSubjects.includes(q.subjectId) && state.examCustomSources.includes(q.sourceGroup);
    }).length;
    $('btnStartCustomExam').disabled = customPoolCount === 0;
  }

  function startCustomExam() {
    const mcqBank = ALL_QUESTIONS.filter(function (q) { return !isShortAnswer(q); });
    const pool = shuffleArray(mcqBank.filter(function (q) {
      return state.examCustomSubjects.includes(q.subjectId) && state.examCustomSources.includes(q.sourceGroup);
    }));
    if (pool.length === 0) {
      showToast('กรุณาเลือกวิชาและแหล่งที่มาที่มีข้อสอบปรนัยอย่างน้อย 1 ข้อ');
      return;
    }
    const count = Math.min(Number($('customExamCount').value) || 10, pool.length);
    const minutes = Number($('customExamMinutes').value) || 15;
    const chosen = pool.slice(0, count);

    startQuizSession({
      mode: 'exam',
      modeLabel: 'สอบจับเวลา',
      title: 'ชุดสอบกำหนดเอง (' + chosen.length + ' ข้อ)',
      subtitle: 'เวลา ' + minutes + ' นาที · เปิดเฉลยเมื่อส่งข้อสอบ',
      questions: chosen,
      instantCheck: false,
      isExam: true,
      durationSeconds: minutes * 60,
      viewMode: 'card'
    });
  }

  // ==================== MENU 4: ทบทวนข้อผิด / ปักดาว ====================
  function getReviewQuestions() {
    const ids = state.reviewTab === 'wrong' ? Storage.getWrongIds() : Storage.getStarredIds();
    const idSet = new Set(ids);
    return ALL_QUESTIONS.filter(function (q) {
      if (!idSet.has(q.id)) return false;
      if (state.reviewSubjectFilter !== 'all' && q.subjectId !== state.reviewSubjectFilter) return false;
      return true;
    });
  }

  function renderReviewPanel() {
    $('subtabWrong').classList.toggle('active', state.reviewTab === 'wrong');
    $('subtabStarred').classList.toggle('active', state.reviewTab === 'starred');

    // Subject filter dropdown
    const sel = $('reviewSubjectFilter');
    let opts = '<option value="all">ทุกวิชา</option>';
    CONFIG.subjects.forEach(function (sub) {
      const cnt = ALL_QUESTIONS.filter(q => q.subjectId === sub.id).length;
      if (!cnt && state.reviewSubjectFilter !== sub.id) return;
      opts +=
        '<option value="' +
        sub.id +
        '"' +
        (state.reviewSubjectFilter === sub.id ? ' selected' : '') +
        '>' +
        escapeHtml(sub.name) +
        '</option>';
    });
    sel.innerHTML = opts;

    const list = getReviewQuestions();
    const btnAll = $('btnStartReviewAll');
    btnAll.disabled = list.length === 0;
    btnAll.textContent =
      (state.reviewTab === 'wrong' ? 'ฝึกทบทวนข้อผิดทั้งหมด' : 'ฝึกข้อที่ปักดาวทั้งหมด') +
      ' (' +
      list.length +
      ' ข้อ)';

    const mount = $('reviewListContainer');
    if (list.length === 0) {
      const isWrong = state.reviewTab === 'wrong';
      mount.innerHTML =
        '<div class="empty-state">' +
        '<h3>' +
        (isWrong ? 'เยี่ยมมาก! ยังไม่มีข้อที่ตอบผิดค้างอยู่' : 'ยังไม่มีข้อสอบที่ปักดาวไว้') +
        '</h3>' +
        '<p>' +
        (isWrong
          ? 'เมื่อน้องทำโจทย์ในโหมดฝึกตามบท สุ่มโจทย์ หรือสอบจับเวลาแล้วตอบพลาด ข้อนั้นจะมาเก็บไว้ที่นี่โดยอัตโนมัติ'
          : 'กดปุ่ม "★ ปักดาว" ที่มุมขวาบนของข้อสอบระหว่างทำ เพื่อเก็บข้อสำคัญไว้กลับมาทบทวนภายหลัง') +
        '</p>' +
        '<button type="button" class="btn btn-soft btn-sm" id="btnEmptyGoPractice">ไปหน้าฝึกตามบท</button>' +
        '</div>';
      const goBtn = $('btnEmptyGoPractice');
      if (goBtn) goBtn.addEventListener('click', function () { switchMenu('practice'); });
      return;
    }

    let html = '<div class="history-list">';
    list.forEach(function (q, idx) {
      const meta = getSubjectMeta(q.subjectId);
      const srcMeta = getSourceMeta(q.sourceGroup);
      html +=
        '<div class="history-item">' +
        '<div style="flex:1; min-width:220px;">' +
        '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:5px;">' +
        '<span class="subject-tag" style="background:' +
        meta.softBg +
        '; color:' +
        meta.color +
        '; border-color:' +
        meta.border +
        ';">' +
        escapeHtml(meta.shortName) +
        '</span>' +
        '<span class="q-meta-pill source-' + escapeHtml(srcMeta.id) + '">' + escapeHtml(srcMeta.shortName) + '</span>' +
        (isShortAnswer(q) ? '<span class="q-meta-pill type-short">อัตนัย</span>' : '') +
        '<span class="q-meta-pill">' +
        escapeHtml(q.topicName) +
        '</span>' +
        '<span class="q-meta-pill">' +
        escapeHtml(q.id) +
        '</span>' +
        '</div>' +
        '<div class="review-q-preview" style="font-family:var(--font-academic); font-size:0.94rem;">' +
        formatRichText(q.question) +
        '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-soft btn-sm btn-review-one" data-idx="' +
        idx +
        '">ทำข้อนี้</button>' +
        '</div>';
    });
    html += '</div>';
    mount.innerHTML = html;
    renderMath(mount);

    mount.querySelectorAll('.btn-review-one').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const idx = Number(btn.getAttribute('data-idx'));
        const q = list[idx];
        if (!q) return;
        startQuizSession({
          mode: 'review',
          modeLabel: state.reviewTab === 'wrong' ? 'ทบทวนข้อผิด' : 'ทบทวนข้อปักดาว',
          title: q.topicName + ' (' + q.id + ')',
          subtitle: q.subjectName,
          questions: [q],
          instantCheck: true,
          isExam: false,
          durationSeconds: 0,
          viewMode: 'card'
        });
      });
    });
  }

  // ==================== MENU 5: ประวัติการทำ & วิเคราะห์ ====================
  function renderHistoryPanel() {
    $('subtabSessions').classList.toggle('active', state.historyTab === 'sessions');
    $('subtabAnalytics').classList.toggle('active', state.historyTab === 'analytics');
    $('subtabReports').classList.toggle('active', state.historyTab === 'reports');

    const mount = $('historyTabContent');

    if (state.historyTab === 'sessions') {
      const history = Storage.getHistory();
      if (history.length === 0) {
        mount.innerHTML =
          '<div class="empty-state">' +
          '<h3>ยังไม่มีประวัติการทำข้อสอบ</h3>' +
          '<p>ลองเริ่มทำโจทย์สักชุดแล้วกด "ส่งคำตอบ" คะแนนและเวลาจะถูกบันทึกไว้ที่นี่ทันที</p>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btnHistGoPractice">เริ่มฝึกทำโจทย์ชุดแรก</button>' +
          '</div>';
        const b = $('btnHistGoPractice');
        if (b) b.addEventListener('click', function () { switchMenu('practice'); });
        return;
      }

      let html = '<div class="history-list">';
      history.forEach(function (item) {
        const isUngraded = Boolean(item.ungradedOnly);
        const readCount = item.shortRead !== undefined ? item.shortRead : item.answered;
        const readTotal = item.shortTotal || item.total || 0;
        const pct = !isUngraded && item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
        const scoreCls = pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'low';
        const mixedNote = !isUngraded && item.shortTotal > 0 ? (' · +อัตนัย ' + item.shortTotal + ' ข้อ') : '';
        html +=
          '<div class="history-item">' +
          '<div>' +
          '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">' +
          '<span class="q-meta-pill" style="background:#EFF6FF; color:var(--navy-primary); border-color:#BFDBFE;">' +
          escapeHtml(item.modeLabel) +
          '</span>' +
          '<strong style="color:var(--navy-deep);">' +
          escapeHtml(item.title) +
          '</strong>' +
          '</div>' +
          '<div style="font-size:0.8rem; color:var(--text-muted);">' +
          escapeHtml(formatDateTime(item.timestamp)) +
          ' · ใช้เวลา ' +
          formatDuration(item.durationSeconds) +
          escapeHtml(mixedNote) +
          '</div>' +
          '</div>' +
          (isUngraded
            ? '<div class="history-score-pill neutral">อัตนัย · ดูเฉลย ' + readCount + ' / ' + readTotal + ' ข้อ</div>'
            : '<div class="history-score-pill ' + scoreCls + '">' + item.correct + ' / ' + item.total + ' (' + pct + '%)</div>') +
          '</div>';
      });
      html += '</div>';
      mount.innerHTML = html;
      return;
    }

    if (state.historyTab === 'analytics') {
      const qStats = Storage.getQuestionStats();
      const attemptedIds = Object.keys(qStats);
      if (attemptedIds.length === 0) {
        mount.innerHTML =
          '<div class="empty-state">' +
          '<h3>ยังไม่มีข้อมูลสถิติรายวิชา</h3>' +
          '<p>เมื่อเริ่มตอบโจทย์ปรนัย ระบบจะสรุปความแม่นยำแยกตามรายวิชาและแนะนำบทที่ควรฝึกเพิ่มให้ครับ (ข้อสอบอัตนัยไม่นับรวมในคะแนน)</p>' +
          '</div>';
        return;
      }

      const mcqOnly = ALL_QUESTIONS.filter(function (q) { return !isShortAnswer(q); });
      const subjectAgg = {};
      CONFIG.subjects.forEach(function (s) {
        const cnt = mcqOnly.filter(q => q.subjectId === s.id).length;
        if (cnt > 0) {
          subjectAgg[s.id] = { meta: s, attempts: 0, correct: 0 };
        }
      });
      const topicAgg = {};

      mcqOnly.forEach(function (q) {
        const st = qStats[q.id];
        if (!st || st.attempts === 0) return;
        if (subjectAgg[q.subjectId]) {
          subjectAgg[q.subjectId].attempts += st.attempts;
          subjectAgg[q.subjectId].correct += st.correct;
        }
        if (!topicAgg[q.topicId]) {
          topicAgg[q.topicId] = {
            topicId: q.topicId,
            topicName: q.topicName,
            subjectName: q.subjectName,
            attempts: 0,
            correct: 0
          };
        }
        topicAgg[q.topicId].attempts += st.attempts;
        topicAgg[q.topicId].correct += st.correct;
      });

      const weakTopics = Object.values(topicAgg)
        .map(t => Object.assign({}, t, { pct: Math.round((t.correct / t.attempts) * 100) }))
        .sort((a, b) => a.pct - b.pct);

      let html = '';
      if (weakTopics.length > 0 && weakTopics[0].pct < 80) {
        const w = weakTopics[0];
        html +=
          '<div class="tutor-tip" style="margin-top:0; margin-bottom:16px;">' +
          '<strong>แนะนำบทที่ควรทบทวนก่อน:</strong> ' +
          escapeHtml(w.subjectName + ' — ' + w.topicName) +
          ' (ความแม่นยำ ' +
          w.pct +
          '% จาก ' +
          w.attempts +
          ' ครั้ง)</div>';
      }

      html += '<h3 style="margin:0 0 12px; font-size:0.96rem; color:var(--navy-deep);">ความแม่นยำแยกตามรายวิชา</h3>';
      html += '<div class="analytics-bars" style="margin-bottom:20px;">';
      Object.values(subjectAgg).forEach(function (row) {
        const pct = row.attempts > 0 ? Math.round((row.correct / row.attempts) * 100) : 0;
        const labelRight = row.attempts > 0 ? row.correct + '/' + row.attempts + ' ครั้ง (' + pct + '%)' : 'ยังไม่เคยทำ';
        html +=
          '<div class="bar-row">' +
          '<div class="bar-row-head">' +
          '<span>' +
          escapeHtml(row.meta.name) +
          '</span>' +
          '<span style="font-family:var(--font-mono); font-size:0.82rem; color:var(--text-sub);">' +
          labelRight +
          '</span>' +
          '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' +
          pct +
          '%; background:' +
          row.meta.color +
          ';"></div></div>' +
          '</div>';
      });
      html += '</div>';

      html += '<h3 style="margin:0 0 12px; font-size:0.96rem; color:var(--navy-deep);">สรุปรายบทเรียนที่เคยฝึก</h3>';
      html += '<div class="analytics-bars">';
      weakTopics.forEach(function (t) {
        const barColor = t.pct >= 80 ? '#15803D' : t.pct >= 50 ? '#D97706' : '#B91C1C';
        html +=
          '<div class="bar-row">' +
          '<div class="bar-row-head">' +
          '<span>' +
          escapeHtml(t.topicName) +
          ' <small style="color:var(--text-muted); font-weight:400;">(' +
          escapeHtml(t.subjectName) +
          ')</small></span>' +
          '<span style="font-family:var(--font-mono); font-size:0.82rem;">' +
          t.correct +
          '/' +
          t.attempts +
          ' (' +
          t.pct +
          '%)</span>' +
          '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' +
          t.pct +
          '%; background:' +
          barColor +
          ';"></div></div>' +
          '</div>';
      });
      html += '</div>';

      mount.innerHTML = html;
      return;
    }

    // Reports tab
    const reports = Storage.getReports();
    if (reports.length === 0) {
      mount.innerHTML =
        '<div class="empty-state">' +
        '<h3>ยังไม่มีรายการแจ้งโจทย์ผิด</h3>' +
        '<p>ระหว่างทำโจทย์สามารถกดปุ่ม "แจ้งโจทย์ผิด" เพื่อบันทึกข้อเสนอแนะได้ (โหมดเดโมเก็บในเครื่องก่อน ยังไม่ส่งเข้าชีตจริง)</p>' +
        '</div>';
      return;
    }
    let rHtml = '<div class="history-list">';
    reports.forEach(function (r) {
      rHtml +=
        '<div class="history-item">' +
        '<div>' +
        '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:4px;">' +
        '<span class="q-num-badge">' +
        escapeHtml(r.questionId) +
        '</span>' +
        '<strong>' +
        escapeHtml(r.reason) +
        '</strong>' +
        '</div>' +
        '<div style="font-size:0.84rem; color:var(--text-sub);">' +
        escapeHtml(r.note || 'ไม่ได้ระบุรายละเอียดเพิ่มเติม') +
        '</div>' +
        '<div style="font-size:0.76rem; color:var(--text-muted); margin-top:4px;">' +
        escapeHtml(formatDateTime(r.timestamp)) +
        ' · บันทึกในเครื่อง (Local Demo)</div>' +
        '</div>' +
        '</div>';
    });
    rHtml += '</div>';
    mount.innerHTML = rHtml;
  }

  // ==================== QUIZ ENGINE (CARD + SCROLL + EXAM TIMER) ====================
  function startQuizSession(opts) {
    stopTimer();
    state.session = {
      mode: opts.mode,
      modeLabel: opts.modeLabel,
      title: opts.title,
      subtitle: opts.subtitle,
      questions: opts.questions.slice(),
      instantCheck: Boolean(opts.instantCheck),
      isExam: Boolean(opts.isExam),
      durationSeconds: opts.durationSeconds || 0,
      remainingSeconds: opts.durationSeconds || 0,
      startedAt: Date.now(),
      currentIndex: 0,
      answers: {}, // { [questionId]: selectedChoiceIndex }
      revealedShort: {}, // { [questionId]: boolean }
      shortDrafts: {}, // { [questionId]: string }
      viewMode: opts.viewMode || 'card', // 'card' | 'scroll'
      mapOpen: false,
      submitted: false,
      reviewingSolutions: false,
      savedToHistory: false
    };

    $('lobbyView').classList.add('hidden');
    $('mainNavWrap').classList.add('hidden');
    $('quizView').classList.remove('hidden');
    $('summaryViewport').classList.add('hidden');

    $('quizModeTitle').textContent = state.session.modeLabel + ' · ' + state.session.title;
    $('quizModeSub').textContent = state.session.subtitle;
    $('examNavigatorPanel').classList.add('hidden');

    // Timer setup
    const timerChip = $('quizTimerChip');
    if (state.session.isExam && state.session.durationSeconds > 0) {
      timerChip.classList.remove('hidden', 'warning');
      $('quizTimerText').textContent = formatDuration(state.session.remainingSeconds);
      state.timerId = setInterval(tickExamTimer, 1000);
    } else {
      timerChip.classList.add('hidden');
    }

    renderQuizView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function tickExamTimer() {
    const s = state.session;
    if (!s || !s.isExam || s.submitted) {
      stopTimer();
      return;
    }
    s.remainingSeconds -= 1;
    if (s.remainingSeconds < 0) s.remainingSeconds = 0;
    $('quizTimerText').textContent = formatDuration(s.remainingSeconds);
    $('quizTimerChip').classList.toggle('warning', s.remainingSeconds <= 120);

    if (s.remainingSeconds <= 0) {
      stopTimer();
      showToast('หมดเวลาสอบแล้ว ระบบตรวจคำตอบให้ทันทีครับ');
      finishQuizSession();
    }
  }

  function isQuestionRevealed(q) {
    const s = state.session;
    if (!s) return false;
    if (s.submitted || s.reviewingSolutions) return true;
    if (isShortAnswer(q)) return Boolean(s.revealedShort && s.revealedShort[q.id]);
    return s.instantCheck && s.answers[q.id] !== undefined;
  }

  function buildQuestionCardHtml(q, idx) {
    const s = state.session;
    const meta = getSubjectMeta(q.subjectId);
    const srcMeta = getSourceMeta(q.sourceGroup);
    const shortMode = isShortAnswer(q);
    const chosen = s.answers[q.id];
    const revealed = isQuestionRevealed(q);
    const starred = Storage.isStarred(q.id);

    let answerAreaHtml = '';
    let explanationHtml = '';

    if (shortMode) {
      const draftVal = (s.shortDrafts && s.shortDrafts[q.id]) || '';
      const toggleLabel = revealed ? 'ซ่อนเฉลย' : 'เปิดดูเฉลย';
      answerAreaHtml =
        '<div class="short-answer-area">' +
          '<textarea class="short-answer-input" data-sa-qid="' + escapeHtml(q.id) + '" rows="3" placeholder="ทดคำตอบหรือวิธีคิดของตนเองไว้ตรงนี้ (ไม่ส่งตรวจ / ไม่คิดคะแนน)">' +
            escapeHtml(draftVal) +
          '</textarea>' +
          (!s.submitted
            ? '<div class="short-answer-actions">' +
                '<button type="button" class="btn btn-navy btn-sm btn-toggle-short-exp" data-sa-qid="' + escapeHtml(q.id) + '">' + toggleLabel + '</button>' +
                '<span class="short-answer-hint">ไม่ต้องส่งตรวจ ไม่คิดคะแนน กดเปิดอ่านเฉลยเองได้เลย</span>' +
              '</div>'
            : '') +
        '</div>';

      if (revealed) {
        explanationHtml =
          '<div class="explanation-box is-short-box">' +
            '<div class="exp-header">' +
              '<span class="exp-badge info">เฉลยและวิธีคิด (อัตนัย)</span>' +
              '<span style="font-size:0.78rem; color:var(--text-muted);">' + escapeHtml(q.subtopicName) + '</span>' +
            '</div>' +
            '<div class="exp-body exp-structured">' +
              buildExplanationSections(q, undefined) +
            '</div>' +
            (q.tip ? '<div class="tutor-tip"><strong>ติวเตอร์ทิป:</strong> ' + formatRichText(q.tip) + '</div>' : '') +
          '</div>';
      }
    } else {
      let choicesHtml = '';
      q.choices.forEach(function (ch, cIdx) {
        let cls = 'choice-btn';
        let statusTag = '';
        if (revealed) {
          if (cIdx === q.answerIndex) {
            cls += ' is-correct';
            statusTag = '<span class="choice-status-tag" style="color:var(--ok);">✓ เฉลย</span>';
          } else if (chosen === cIdx && cIdx !== q.answerIndex) {
            cls += ' is-wrong';
            statusTag = '<span class="choice-status-tag" style="color:var(--err);">✕ ที่เลือก</span>';
          }
        } else if (chosen === cIdx) {
          cls += ' selected';
        }

        const disabledAttr = revealed ? ' disabled' : '';
        choicesHtml +=
          '<button type="button" class="' +
          cls +
          '" data-q-idx="' +
          idx +
          '" data-c-idx="' +
          cIdx +
          '"' +
          disabledAttr +
          '>' +
          '<span class="choice-key">' +
          (CHOICE_LABELS[cIdx] || String(cIdx + 1)) +
          '</span>' +
          '<span class="choice-text">' +
          formatChoiceHtml(ch) +
          '</span>' +
          statusTag +
          '</button>';
      });
      answerAreaHtml = '<div class="choices-list">' + choicesHtml + '</div>';

      if (revealed) {
        const answered = chosen !== undefined;
        const isRight = answered && chosen === q.answerIndex;
        const boxCls = !answered ? '' : isRight ? ' is-correct-box' : ' is-wrong-box';
        const badgeCls = !answered ? 'info' : isRight ? 'ok' : 'err';
        const badgeText = !answered
          ? 'เฉลยข้อนี้ (' + CHOICE_LABELS[q.answerIndex] + ')'
          : isRight
          ? '✓ ตอบถูกต้อง!'
          : '✕ ยังไม่ตรง — คำตอบที่ถูกคือข้อ ' + CHOICE_LABELS[q.answerIndex];

        explanationHtml =
          '<div class="explanation-box' +
          boxCls +
          '">' +
          '<div class="exp-header">' +
          '<span class="exp-badge ' +
          badgeCls +
          '">' +
          badgeText +
          '</span>' +
          '<span style="font-size:0.78rem; color:var(--text-muted);">' +
          escapeHtml(q.subtopicName) +
          '</span>' +
          '</div>' +
          '<div class="exp-body exp-structured">' +
          buildExplanationSections(q, chosen) +
          '</div>' +
          (q.tip
            ? '<div class="tutor-tip"><strong>ติวเตอร์ทิป:</strong> ' + formatRichText(q.tip) + '</div>'
            : '') +
          '</div>';
      }
    }

    return (
      '<article class="question-card" id="q-card-' +
      idx +
      '" data-ink-qid="' +
      escapeHtml(q.id) +
      '">' +
      '<div class="q-card-header">' +
      '<div class="q-tags">' +
      '<span class="q-num-badge">ข้อ ' +
      (idx + 1) +
      '</span>' +
      '<span class="subject-tag" style="background:' +
      meta.softBg +
      '; color:' +
      meta.color +
      '; border-color:' +
      meta.border +
      ';">' +
      escapeHtml(meta.shortName) +
      '</span>' +
      '<span class="q-meta-pill source-' + escapeHtml(srcMeta.id) + '">' + escapeHtml(srcMeta.shortName) + '</span>' +
      (shortMode ? '<span class="q-meta-pill type-short">อัตนัย · อ่านเฉลยเอง</span>' : '') +
      '<span class="q-meta-pill">' +
      escapeHtml(q.topicName) +
      '</span>' +
      '<span class="q-meta-pill diff-' +
      escapeHtml(q.difficulty) +
      '">' +
      escapeHtml(q.difficulty) +
      '</span>' +
      '<span class="q-meta-pill">' +
      escapeHtml(q.examType + (q.source ? ' · ' + q.source : (q.year ? ' ' + q.year : ''))) +
      '</span>' +
      '</div>' +
      '<div class="q-card-actions">' +
      '<button type="button" class="icon-action-btn btn-star-q ' +
      (starred ? 'starred' : '') +
      '" data-qid="' +
      escapeHtml(q.id) +
      '">' +
      (starred ? '★ ปักดาวแล้ว' : '☆ ปักดาว') +
      '</button>' +
      '<button type="button" class="icon-action-btn btn-report-q" data-qid="' +
      escapeHtml(q.id) +
      '">แจ้งโจทย์ผิด</button>' +
      '</div>' +
      '</div>' +
      '<div class="question-stem">' +
      formatRichText(q.question) +
      '</div>' +
      (q.image
        ? (function () {
            const primarySrc = figureUrl(q.image);
            const fallbacks = figureFallbacksAttr(q.image);
            return (
              '<figure class="q-figure-wrap"><img src="' +
              escapeHtml(primarySrc) +
              '" referrerpolicy="no-referrer"' +
              (fallbacks ? ' data-fallbacks="' + escapeHtml(fallbacks) + '"' : '') +
              ' alt="' +
              escapeHtml(q.figureNote || ('ภาพประกอบข้อ ' + q.id)) +
              '" loading="lazy" onclick="window.open(this.src, \'_blank\')" />' +
              (q.figureNote ? '<figcaption>' + escapeHtml(q.figureNote) + ' (คลิกเพื่อขยายภาพ)</figcaption>' : '') +
              '</figure>'
            );
          })()
        : '') +
      answerAreaHtml +
      explanationHtml +
      '</article>'
    );
  }

  function bindQuestionCardEvents(container) {
    container.querySelectorAll('.choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const qIdx = Number(btn.getAttribute('data-q-idx'));
        const cIdx = Number(btn.getAttribute('data-c-idx'));
        handleSelectChoice(qIdx, cIdx);
      });
    });

    container.querySelectorAll('.short-answer-input').forEach(function (ta) {
      ta.addEventListener('input', function () {
        if (!state.session) return;
        const qid = ta.getAttribute('data-sa-qid');
        if (!state.session.shortDrafts) state.session.shortDrafts = {};
        state.session.shortDrafts[qid] = ta.value;
      });
    });

    container.querySelectorAll('.btn-toggle-short-exp').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const s = state.session;
        if (!s) return;
        const qid = btn.getAttribute('data-sa-qid');
        if (!s.revealedShort) s.revealedShort = {};
        const nextState = !s.revealedShort[qid];
        s.revealedShort[qid] = nextState;
        if (nextState && Storage && typeof Storage.markSeen === 'function') {
          Storage.markSeen(qid);
          updateGlobalBadges();
        }
        const scrollY = s.viewMode === 'scroll' ? window.scrollY : null;
        renderQuizView();
        if (scrollY !== null) window.scrollTo(0, scrollY);
      });
    });

    container.querySelectorAll('.btn-star-q').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const qid = btn.getAttribute('data-qid');
        const nowStarred = Storage.toggleStar(qid);
        updateGlobalBadges();
        showToast(nowStarred ? 'ปักดาวข้อสอบ ' + qid + ' แล้ว' : 'เอาดาวออกจาก ' + qid + ' แล้ว');
        renderQuizView();
      });
    });

    container.querySelectorAll('.btn-report-q').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openReportModal(btn.getAttribute('data-qid'));
      });
    });
  }

  function handleSelectChoice(qIdx, cIdx) {
    const s = state.session;
    if (!s) return;
    const q = s.questions[qIdx];
    if (!q) return;
    if (isQuestionRevealed(q)) return;

    s.answers[q.id] = cIdx;
    s.currentIndex = qIdx;

    if (s.instantCheck) {
      const isCorrect = cIdx === q.answerIndex;
      Storage.recordAnswer(q.id, isCorrect);
      updateGlobalBadges();
    }

    renderQuizView();
  }

  function renderNavigator() {
    const s = state.session;
    if (!s) return;
    const panel = $('examNavigatorPanel');
    panel.classList.toggle('hidden', !s.mapOpen);
    if (!s.mapOpen) return;

    const legendRead = $('navLegendRead');
    if (legendRead) {
      legendRead.classList.toggle('hidden', !s.questions.some(isShortAnswer));
    }

    const starredSet = new Set(Storage.getStarredIds());
    let html = '';
    s.questions.forEach(function (q, idx) {
      const chosen = s.answers[q.id];
      const revealed = isQuestionRevealed(q);
      let cls = 'nav-tile';
      if (idx === s.currentIndex) cls += ' current';
      if (isShortAnswer(q)) {
        if (s.revealedShort && s.revealedShort[q.id]) cls += ' answered';
      } else if (revealed && chosen !== undefined) {
        cls += chosen === q.answerIndex ? ' correct' : ' wrong';
      } else if (chosen !== undefined) {
        cls += ' answered';
      }
      html +=
        '<button type="button" class="' +
        cls +
        '" data-jump="' +
        idx +
        '">' +
        (idx + 1) +
        (starredSet.has(q.id) ? '<span class="star-dot">★</span>' : '') +
        '</button>';
    });
    const grid = $('examNavigatorGrid');
    grid.innerHTML = html;

    grid.querySelectorAll('.nav-tile').forEach(function (tile) {
      tile.addEventListener('click', function () {
        const idx = Number(tile.getAttribute('data-jump'));
        s.currentIndex = idx;
        renderQuizView();
        if (s.viewMode === 'scroll') {
          const el = $('q-card-' + idx);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  function renderQuizView() {
    const s = state.session;
    if (!s) return;

    // Toggle view mode buttons
    $('btnModeCard').classList.toggle('active', s.viewMode === 'card');
    $('btnModeScroll').classList.toggle('active', s.viewMode === 'scroll');

    const total = s.questions.length;
    let mcqTotal = 0;
    let mcqAnswered = 0;
    let mcqCorrect = 0;
    let shortTotal = 0;
    let shortRead = 0;
    s.questions.forEach(function (q) {
      if (isShortAnswer(q)) {
        shortTotal += 1;
        if (s.revealedShort && s.revealedShort[q.id]) shortRead += 1;
      } else {
        mcqTotal += 1;
        if (s.answers[q.id] !== undefined) {
          mcqAnswered += 1;
          if (s.answers[q.id] === q.answerIndex) mcqCorrect += 1;
        }
      }
    });
    const doneTotal = mcqAnswered + shortRead;

    if (s.viewMode === 'card') {
      $('quizProgressCount').textContent = 'ข้อ ' + (s.currentIndex + 1) + ' / ' + total;
      $('quizProgressFill').style.width = Math.round(((s.currentIndex + 1) / total) * 100) + '%';
    } else {
      $('quizProgressCount').textContent = (shortTotal > 0 ? 'ดำเนินการแล้ว ' : 'ตอบแล้ว ') + doneTotal + ' / ' + total + ' ข้อ';
      $('quizProgressFill').style.width = Math.round((doneTotal / total) * 100) + '%';
    }

    if (mcqTotal === 0) {
      $('quizProgressScore').textContent = 'เปิดดูเฉลยแล้ว ' + shortRead + ' / ' + shortTotal + ' ข้อ (ไม่คิดคะแนน)';
    } else if (shortTotal === 0) {
      if (s.instantCheck || s.submitted) {
        $('quizProgressScore').textContent = 'ถูก ' + mcqCorrect + ' / ' + mcqAnswered + ' ข้อ';
      } else {
        $('quizProgressScore').textContent = 'ตอบแล้ว ' + mcqAnswered + ' / ' + mcqTotal + ' ข้อ';
      }
    } else {
      $('quizProgressScore').textContent = (s.instantCheck || s.submitted)
        ? ('ปรนัยถูก ' + mcqCorrect + ' / ' + mcqAnswered + ' · อัตนัยดูเฉลย ' + shortRead + ' / ' + shortTotal)
        : ('ปรนัยตอบ ' + mcqAnswered + '/' + mcqTotal + ' · อัตนัยดู ' + shortRead + '/' + shortTotal);
    }

    $('btnFinishQuiz').textContent = s.submitted
      ? (mcqTotal === 0 ? 'ดูสรุปการฝึก' : 'ดูสรุปคะแนน')
      : s.isExam
      ? 'ส่งข้อสอบ'
      : (mcqTotal === 0 ? 'จบชุดฝึกนี้' : 'สรุปผลชุดนี้');

    renderNavigator();

    const summaryEl = $('summaryViewport');
    const cardVp = $('cardPracticeViewport');
    const scrollVp = $('scrollPracticeViewport');

    if (s.submitted && !s.reviewingSolutions) {
      cardVp.classList.add('hidden');
      scrollVp.classList.add('hidden');
      summaryEl.classList.remove('hidden');
      const tb = $('quizInkToolbar');
      if (tb) tb.classList.add('hidden');
      if (window.MaxUpsInk && typeof window.MaxUpsInk.hideWorkspace === 'function') {
        window.MaxUpsInk.hideWorkspace();
      }
      renderSummaryView();
      return;
    }

    summaryEl.classList.add('hidden');

    if (s.viewMode === 'card') {
      cardVp.classList.remove('hidden');
      scrollVp.classList.add('hidden');
      const q = s.questions[s.currentIndex];
      const mount = $('cardQuestionMount');
      mount.innerHTML = buildQuestionCardHtml(q, s.currentIndex);
      renderMath(mount);
      bindQuestionCardEvents(mount);
      if (window.MaxUpsInk && typeof window.MaxUpsInk.syncWorkspace === 'function') {
        window.MaxUpsInk.syncWorkspace({
          container: mount,
          activeQId: q ? q.id : '',
          isExam: s.isExam,
          onToast: showToast
        });
      }

      $('btnPrevQ').disabled = s.currentIndex === 0;
      const isLast = s.currentIndex === total - 1;
      $('btnNextQ').textContent = isLast
        ? (s.submitted ? 'กลับหน้าสรุปผล' : (mcqTotal === 0 ? 'สรุปการฝึก →' : 'สรุปผลคะแนน →'))
        : 'ข้อถัดไป →';
    } else {
      cardVp.classList.add('hidden');
      scrollVp.classList.remove('hidden');
      if (mcqTotal === 0) {
        $('scrollStatsText').textContent = 'อัตนัย · เปิดดูเฉลยแล้ว ' + shortRead + ' / ' + shortTotal + ' ข้อ (ไม่คิดคะแนน)';
      } else if (shortTotal === 0) {
        $('scrollStatsText').textContent =
          s.instantCheck || s.submitted
            ? 'ตอบแล้ว ' + mcqAnswered + ' / ' + mcqTotal + ' ข้อ · ถูก ' + mcqCorrect + ' ข้อ'
            : 'ตอบแล้ว ' + mcqAnswered + ' / ' + mcqTotal + ' ข้อ (โหมดสอบจับเวลา)';
      } else {
        $('scrollStatsText').textContent =
          'ปรนัยตอบแล้ว ' + mcqAnswered + '/' + mcqTotal + ' (ถูก ' + mcqCorrect + ') · อัตนัยดูเฉลย ' + shortRead + '/' + shortTotal + ' ข้อ';
      }
      $('btnScrollSubmit').textContent = s.submitted
        ? 'กลับหน้าสรุปผล'
        : (mcqTotal === 0 ? 'จบชุดฝึกนี้' : 'ส่งคำตอบและดูสรุปผล');

      const mount = $('scrollQuestionsMount');
      let allHtml = '';
      s.questions.forEach(function (q, idx) {
        allHtml += buildQuestionCardHtml(q, idx);
      });
      mount.innerHTML = allHtml;
      renderMath(mount);
      bindQuestionCardEvents(mount);
      if (window.MaxUpsInk && typeof window.MaxUpsInk.syncWorkspace === 'function') {
        const curQ = s.questions[s.currentIndex] || s.questions[0];
        window.MaxUpsInk.syncWorkspace({
          container: mount,
          activeQId: curQ ? curQ.id : '',
          isExam: s.isExam,
          onToast: showToast
        });
      }
    }
  }

  function finishQuizSession() {
    const s = state.session;
    if (!s) return;
    stopTimer();
    s.submitted = true;
    s.reviewingSolutions = false;

    let mcqTotal = 0;
    let mcqCorrect = 0;
    let mcqAnswered = 0;
    let shortTotal = 0;
    let shortRead = 0;

    s.questions.forEach(function (q) {
      if (isShortAnswer(q)) {
        shortTotal += 1;
        if (s.revealedShort && s.revealedShort[q.id]) {
          shortRead += 1;
          if (!s.savedToHistory && Storage && typeof Storage.markSeen === 'function') {
            Storage.markSeen(q.id);
          }
        }
        return;
      }
      mcqTotal += 1;
      const chosen = s.answers[q.id];
      if (chosen !== undefined) {
        mcqAnswered += 1;
        const ok = chosen === q.answerIndex;
        if (ok) mcqCorrect += 1;
        // For exam mode (where answers weren't recorded immediately), record now
        if (!s.instantCheck && !s.savedToHistory) {
          Storage.recordAnswer(q.id, ok);
        }
      } else if (s.isExam && !s.savedToHistory) {
        // Unanswered in exam counts as wrong for review
        Storage.recordAnswer(q.id, false);
      }
    });

    if (!s.savedToHistory) {
      const elapsedSec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
      s.elapsedSeconds = elapsedSec;
      const histEntry = {
        id: 'sess_' + Date.now(),
        timestamp: Date.now(),
        mode: s.mode,
        modeLabel: s.modeLabel,
        title: s.title,
        correct: mcqCorrect,
        answered: mcqTotal > 0 ? mcqAnswered : shortRead,
        total: mcqTotal > 0 ? mcqTotal : shortTotal,
        mcqTotal: mcqTotal,
        shortTotal: shortTotal,
        shortRead: shortRead,
        ungradedOnly: mcqTotal === 0 && shortTotal > 0,
        durationSeconds: elapsedSec
      };
      Storage.addHistoryEntry(histEntry);
      if (mcqTotal > 0 && SheetsApi && SheetsApi.hasWriteBack()) {
        SheetsApi.postToAppsScript(Object.assign({ action: 'saveResult' }, histEntry));
      }
      s.savedToHistory = true;
      updateGlobalBadges();
    }

    renderQuizView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderSummaryView() {
    const s = state.session;
    const mcqQuestions = s.questions.filter(function (q) { return !isShortAnswer(q); });
    const shortQuestions = s.questions.filter(isShortAnswer);
    const shortRead = shortQuestions.filter(function (q) { return s.revealedShort && s.revealedShort[q.id]; }).length;
    const mount = $('summaryViewport');

    if (mcqQuestions.length === 0) {
      const topicCounts = {};
      shortQuestions.forEach(function (q) {
        const key = q.topicId || q.topicName;
        if (!topicCounts[key]) {
          topicCounts[key] = { topicName: q.topicName, subjectName: q.subjectName, count: 0 };
        }
        topicCounts[key].count += 1;
      });
      let topicListHtml = '<div class="history-list">';
      Object.values(topicCounts).forEach(function (t) {
        topicListHtml +=
          '<div class="history-item">' +
            '<div><strong style="color:var(--navy-deep);">' + escapeHtml(t.topicName) + '</strong>' +
            '<div style="font-size:0.8rem; color:var(--text-muted);">' + escapeHtml(t.subjectName) + '</div></div>' +
            '<div class="history-score-pill neutral">' + t.count + ' ข้อ</div>' +
          '</div>';
      });
      topicListHtml += '</div>';

      mount.innerHTML =
        '<div class="summary-hero">' +
          '<div>' +
            '<div class="demo-pill" style="margin-bottom:8px;">สรุปการฝึกอัตนัย · ' + escapeHtml(s.modeLabel) + '</div>' +
            '<h2 style="margin:0 0 6px; font-size:1.4rem;">' + escapeHtml(s.title) + '</h2>' +
            '<p style="margin:0; color:#DBEAFE; font-size:0.92rem; max-width:520px;">ฝึกอ่านและทบทวนโจทย์อัตนัยเรียบร้อย (ข้อสอบอัตนัยไม่มีการตรวจคะแนน สามารถกดดูเฉลยทั้งหมดซ้ำหรือจดโน้ตเพิ่มได้ครับ)</p>' +
          '</div>' +
          '<div style="text-align:right;">' +
            '<div class="summary-score-big">' + shortRead + ' / ' + shortQuestions.length + '</div>' +
            '<div style="font-family:var(--font-mono); color:#E2E8F0; font-size:0.9rem;">อ่านเฉลยแล้ว (อัตนัย ไม่คิดคะแนน) · ใช้เวลา ' + formatDuration(s.elapsedSeconds || 0) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="panel-card">' +
          '<h3 class="panel-title" style="margin-bottom:14px;">บทเรียนในชุดนี้ (อัตนัย ไม่คิดคะแนน)</h3>' +
          topicListHtml +
          '<div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:20px;">' +
            '<button type="button" class="btn btn-navy" id="btnSummaryReviewSolutions">ดูเฉลยและวิธีคิดทุกข้อ</button>' +
            '<button type="button" class="btn btn-outline" id="btnSummaryBackMenu">กลับหน้าเมนูหลัก</button>' +
            '<button type="button" class="btn btn-soft" id="btnSummaryOpenHistory">ดูประวัติการทำ</button>' +
          '</div>' +
        '</div>';

      $('btnSummaryReviewSolutions').addEventListener('click', function () {
        s.reviewingSolutions = true;
        s.currentIndex = 0;
        renderQuizView();
      });
      $('btnSummaryBackMenu').addEventListener('click', function () {
        switchMenu(state.activeMenu);
      });
      $('btnSummaryOpenHistory').addEventListener('click', function () {
        switchMenu('history');
      });
      return;
    }

    const total = mcqQuestions.length;
    let correct = 0;
    const wrongQuestions = [];
    const bySubject = {};

    mcqQuestions.forEach(function (q) {
      const chosen = s.answers[q.id];
      const ok = chosen !== undefined && chosen === q.answerIndex;
      if (ok) correct += 1;
      else wrongQuestions.push(q);

      if (!bySubject[q.subjectId]) {
        bySubject[q.subjectId] = { meta: getSubjectMeta(q.subjectId), total: 0, correct: 0 };
      }
      bySubject[q.subjectId].total += 1;
      if (ok) bySubject[q.subjectId].correct += 1;
    });

    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const feedbackMsg =
      pct >= 80
        ? 'ยอดเยี่ยมมาก! แม่นคอนเซปต์สุด ๆ พร้อมลุยระดับที่ท้าทายขึ้นได้เลย'
        : pct >= 50
        ? 'ทำได้ดีเลยครับ ลองกดทบทวนข้อที่พลาดอีกนิด รับรองคะแนนพุ่งแน่นอน'
        : 'ไม่เป็นไรเลยครับ การฝึกคือการจับจุดอ่อน กดดูวิธีทำทีละข้อแล้วลองใหม่อีกรอบนะ!';
    const mixedNoteHtml = shortQuestions.length > 0
      ? '<p style="margin:12px 0 0; font-size:0.86rem; color:var(--text-sub);">และข้อสอบอัตนัย ' + shortQuestions.length + ' ข้อ (อ่านเฉลยเอง ไม่คิดคะแนน · เปิดอ่านแล้ว ' + shortRead + ' ข้อ)</p>'
      : '';

    let barsHtml = '';
    Object.values(bySubject).forEach(function (row) {
      const spct = Math.round((row.correct / row.total) * 100);
      barsHtml +=
        '<div class="bar-row">' +
        '<div class="bar-row-head">' +
        '<span>' +
        escapeHtml(row.meta.name) +
        '</span>' +
        '<span style="font-family:var(--font-mono);">' +
        row.correct +
        ' / ' +
        row.total +
        ' (' +
        spct +
        '%)</span>' +
        '</div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' +
        spct +
        '%; background:' +
        row.meta.color +
        ';"></div></div>' +
        '</div>';
    });

    mount.innerHTML =
      '<div class="summary-hero">' +
      '<div>' +
      '<div class="demo-pill" style="margin-bottom:8px;">สรุปผลการทำ · ' +
      escapeHtml(s.modeLabel) +
      '</div>' +
      '<h2 style="margin:0 0 6px; font-size:1.4rem;">' +
      escapeHtml(s.title) +
      '</h2>' +
      '<p style="margin:0; color:#DBEAFE; font-size:0.92rem; max-width:520px;">' +
      escapeHtml(feedbackMsg) +
      '</p>' +
      '</div>' +
      '<div style="text-align:right;">' +
      '<div class="summary-score-big">' +
      correct +
      ' / ' +
      total +
      '</div>' +
      '<div style="font-family:var(--font-mono); color:#E2E8F0; font-size:0.9rem;">' +
      pct +
      '% · ใช้เวลา ' +
      formatDuration(s.elapsedSeconds || 0) +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="panel-card">' +
      '<h3 class="panel-title" style="margin-bottom:14px;">คะแนนแยกตามรายวิชา (เฉพาะปรนัย)</h3>' +
      '<div class="analytics-bars">' +
      barsHtml +
      '</div>' +
      mixedNoteHtml +
      '<div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:20px;">' +
      '<button type="button" class="btn btn-navy" id="btnSummaryReviewSolutions">ดูเฉลยและวิธีทำทุกข้อ</button>' +
      (wrongQuestions.length > 0
        ? '<button type="button" class="btn btn-primary" id="btnSummaryRetryWrong">ทบทวนเฉพาะข้อที่ผิด (' +
          wrongQuestions.length +
          ' ข้อ)</button>'
        : '') +
      '<button type="button" class="btn btn-outline" id="btnSummaryBackMenu">กลับหน้าเมนูหลัก</button>' +
      '<button type="button" class="btn btn-soft" id="btnSummaryOpenHistory">ดูประวัติการทำ</button>' +
      '</div>' +
      '</div>';

    $('btnSummaryReviewSolutions').addEventListener('click', function () {
      s.reviewingSolutions = true;
      s.currentIndex = 0;
      renderQuizView();
    });

    const retryBtn = $('btnSummaryRetryWrong');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        startQuizSession({
          mode: 'review',
          modeLabel: 'ทบทวนข้อผิด',
          title: 'ทบทวนข้อที่พลาดจาก: ' + s.title,
          subtitle: wrongQuestions.length + ' ข้อ · ตรวจคำตอบทันที',
          questions: wrongQuestions,
          instantCheck: true,
          isExam: false,
          durationSeconds: 0,
          viewMode: 'card'
        });
      });
    }

    $('btnSummaryBackMenu').addEventListener('click', function () {
      switchMenu(state.activeMenu);
    });

    $('btnSummaryOpenHistory').addEventListener('click', function () {
      switchMenu('history');
    });
  }

  // ==================== REPORT ISSUE MODAL ====================
  function openReportModal(questionId) {
    state.reportTargetQuestionId = questionId;
    $('reportQuestionRef').textContent = 'รหัสข้อสอบ: ' + questionId;
    $('reportNote').value = '';
    $('reportModal').classList.remove('hidden');
  }

  function closeReportModal() {
    state.reportTargetQuestionId = null;
    $('reportModal').classList.add('hidden');
  }

  // ==================== EVENT WIRING ====================
  function initEvents() {
    $('btnBrandHome').addEventListener('click', function () {
      switchMenu('practice');
    });

    document.querySelectorAll('.font-switcher button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyFontSize(btn.getAttribute('data-font'));
      });
    });

    document.querySelectorAll('.nav-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchMenu(tab.getAttribute('data-menu'));
      });
    });

    // Menu 1 selector + lesson filters
    $('btnPracticeAllGrades').addEventListener('click', function () {
      state.practiceSelection.grade = state.practiceSelection.grade === 'all' ? null : 'all';
      renderPracticePanel();
    });
    $('btnPracticeAllTags').addEventListener('click', function () {
      state.practiceSelection.tag = state.practiceSelection.tag === 'all' ? null : 'all';
      renderPracticePanel();
    });
    $('btnPracticeResetSelect').addEventListener('click', function () {
      state.practiceSelection.grade = null;
      state.practiceSelection.tag = null;
      state.practiceFilter.source = 'all';
      renderPracticePanel();
    });
    $('btnPracticeProceed').addEventListener('click', function () {
      if (!state.practiceSelection.grade && !state.practiceSelection.tag) return;
      state.practiceSelection.stage = 'lessons';
      state.practiceFilter.source = 'all';
      state.practiceFilter.topicId = 'all';
      renderPracticePanel();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('btnPracticeChangeScope').addEventListener('click', function () {
      state.practiceSelection.stage = 'select';
      renderPracticePanel();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('toggleFilters').addEventListener('click', function () {
      const closed = $('lessonFilters').classList.toggle('hidden');
      this.setAttribute('aria-expanded', String(!closed));
    });
    $('filterTopic').addEventListener('change', function (e) {
      state.practiceFilter.topicId = e.target.value;
      renderPracticePanel();
    });
    $('filterDifficulty').addEventListener('change', function (e) {
      state.practiceFilter.difficulty = e.target.value;
      renderPracticePanel();
    });
    $('filterExamType').addEventListener('change', function (e) {
      state.practiceFilter.examType = e.target.value;
      renderPracticePanel();
    });
    if ($('filterQuestionType')) {
      $('filterQuestionType').addEventListener('change', function (e) {
        state.practiceFilter.questionType = e.target.value;
        renderPracticePanel();
      });
    }
    $('filterPracticeViewMode').addEventListener('change', function (e) {
      state.practiceFilter.viewMode = e.target.value;
      Storage.savePrefs({ viewMode: e.target.value });
    });
    $('btnStartFilteredPractice').addEventListener('click', function () {
      const list = getFilteredPracticeQuestions();
      if (list.length === 0) return;
      startQuizSession({
        mode: 'practice',
        modeLabel: 'ฝึกตามบท',
        title: getPracticeScopeLabel(),
        subtitle: list.length + ' ข้อ · ตรวจคำตอบและดูวิธีทำทันที',
        questions: list,
        instantCheck: true,
        isExam: false,
        durationSeconds: 0,
        viewMode: state.practiceFilter.viewMode
      });
    });

    // Menu 2 random controls
    $('btnRandomAllGrades').addEventListener('click', function () {
      state.randomConfig.allGrades = !state.randomConfig.allGrades;
      if (state.randomConfig.allGrades) state.randomConfig.grades = [];
      renderRandomPanel();
    });
    $('btnRandomAllTags').addEventListener('click', function () {
      state.randomConfig.allTags = !state.randomConfig.allTags;
      if (state.randomConfig.allTags) state.randomConfig.tags = [];
      renderRandomPanel();
    });
    $('btnRandomResetSelect').addEventListener('click', function () {
      state.randomConfig.grades = [];
      state.randomConfig.allGrades = false;
      state.randomConfig.tags = [];
      state.randomConfig.allTags = false;
      state.randomConfig.source = 'all';
      renderRandomPanel();
    });
    if ($('randomSource')) {
      $('randomSource').addEventListener('change', function (e) {
        state.randomConfig.source = e.target.value;
        renderRandomPanel();
      });
    }
    document.querySelectorAll('#randomCountChips .option-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.randomConfig.count = Number(chip.getAttribute('data-count'));
        renderRandomPanel();
      });
    });
    $('randomDifficulty').addEventListener('change', function (e) {
      state.randomConfig.difficulty = e.target.value;
      renderRandomPanel();
    });
    if ($('randomQuestionType')) {
      $('randomQuestionType').addEventListener('change', function (e) {
        state.randomConfig.questionType = e.target.value;
        renderRandomPanel();
      });
    }
    $('chkAvoidRepeats').addEventListener('change', function (e) {
      state.randomConfig.avoidRepeats = e.target.checked;
      Storage.savePrefs({ avoidRepeats: e.target.checked });
      renderRandomPanel();
    });
    $('btnRandomUseAvailable').addEventListener('click', function () {
      state.randomConfig.count = 999;
      renderRandomPanel();
    });
    $('btnStartRandom').addEventListener('click', startRandomQuiz);

    // Menu 3 exam controls
    $('btnStartCustomExam').addEventListener('click', startCustomExam);

    // Menu 4 review controls
    document.querySelectorAll('[data-review-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.reviewTab = btn.getAttribute('data-review-tab');
        renderReviewPanel();
      });
    });
    $('reviewSubjectFilter').addEventListener('change', function (e) {
      state.reviewSubjectFilter = e.target.value;
      renderReviewPanel();
    });
    $('btnStartReviewAll').addEventListener('click', function () {
      const list = getReviewQuestions();
      if (list.length === 0) return;
      startQuizSession({
        mode: 'review',
        modeLabel: state.reviewTab === 'wrong' ? 'ทบทวนข้อผิด' : 'ทบทวนข้อปักดาว',
        title: state.reviewTab === 'wrong' ? 'ทบทวนข้อที่เคยตอบผิด' : 'ทบทวนข้อที่ปักดาว',
        subtitle: list.length + ' ข้อ · ตอบถูกจะย้ายออกจากรายการข้อผิดอัตโนมัติ',
        questions: list,
        instantCheck: true,
        isExam: false,
        durationSeconds: 0,
        viewMode: 'card'
      });
    });

    // Menu 5 history controls
    document.querySelectorAll('[data-history-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.historyTab = btn.getAttribute('data-history-tab');
        renderHistoryPanel();
      });
    });
    $('btnResetDemoData').addEventListener('click', function () {
      const btn = $('btnResetDemoData');
      if (!state.resetConfirmArmed) {
        state.resetConfirmArmed = true;
        btn.textContent = 'กดอีกครั้งเพื่อยืนยันล้างข้อมูล';
        setTimeout(function () {
          state.resetConfirmArmed = false;
          btn.textContent = 'ล้างข้อมูลเดโม';
        }, 4000);
        return;
      }
      state.resetConfirmArmed = false;
      btn.textContent = 'ล้างข้อมูลเดโม';
      Storage.clearAllDemoData();
      updateGlobalBadges();
      renderHistoryPanel();
      showToast('ล้างข้อมูลเดโมในเครื่องเรียบร้อยแล้ว');
    });

    // Quiz workspace controls
    $('btnExitQuiz').addEventListener('click', function () {
      switchMenu(state.activeMenu);
    });
    $('btnModeCard').addEventListener('click', function () {
      if (!state.session) return;
      state.session.viewMode = 'card';
      Storage.savePrefs({ viewMode: 'card' });
      renderQuizView();
    });
    $('btnModeScroll').addEventListener('click', function () {
      if (!state.session) return;
      state.session.viewMode = 'scroll';
      Storage.savePrefs({ viewMode: 'scroll' });
      renderQuizView();
    });
    $('btnToggleMap').addEventListener('click', function () {
      if (!state.session) return;
      state.session.mapOpen = !state.session.mapOpen;
      renderNavigator();
    });
    $('btnFinishQuiz').addEventListener('click', function () {
      if (!state.session) return;
      if (state.session.submitted) {
        state.session.reviewingSolutions = false;
        renderQuizView();
      } else {
        finishQuizSession();
      }
    });
    $('btnScrollSubmit').addEventListener('click', function () {
      if (!state.session) return;
      if (state.session.submitted) {
        state.session.reviewingSolutions = false;
        renderQuizView();
      } else {
        finishQuizSession();
      }
    });
    $('btnPrevQ').addEventListener('click', function () {
      if (!state.session || state.session.currentIndex <= 0) return;
      state.session.currentIndex -= 1;
      renderQuizView();
    });
    $('btnNextQ').addEventListener('click', function () {
      const s = state.session;
      if (!s) return;
      if (s.currentIndex < s.questions.length - 1) {
        s.currentIndex += 1;
        renderQuizView();
      } else if (s.submitted) {
        s.reviewingSolutions = false;
        renderQuizView();
      } else {
        finishQuizSession();
      }
    });

    // Report Modal controls
    $('btnCancelReport').addEventListener('click', closeReportModal);
    $('reportModal').addEventListener('click', function (e) {
      if (e.target === $('reportModal')) closeReportModal();
    });
    $('btnSubmitReport').addEventListener('click', function () {
      if (!state.reportTargetQuestionId) return;
      const targetQ = ALL_QUESTIONS.find(function (q) { return q.id === state.reportTargetQuestionId; });
      const repEntry = {
        questionId: state.reportTargetQuestionId,
        subjectName: targetQ ? targetQ.subjectName : '',
        topicName: targetQ ? targetQ.topicName : '',
        reason: $('reportReason').value,
        note: $('reportNote').value.trim(),
        timestamp: Date.now()
      };
      Storage.addReport(repEntry);
      if (SheetsApi && SheetsApi.hasWriteBack()) {
        SheetsApi.postToAppsScript(Object.assign({ action: 'saveReport' }, repEntry));
      }
      updateGlobalBadges();
      closeReportModal();
      showToast(SheetsApi && SheetsApi.hasWriteBack() ? 'ส่งรายงานโจทย์ผิดไปยัง Google Sheet เรียบร้อย' : 'บันทึกรายงานโจทย์ผิดเรียบร้อย');
    });

    // Keyboard shortcuts (PLE CC Quiz style)
    document.addEventListener('keydown', function (e) {
      const s = state.session;
      if (!s || $('quizView').classList.contains('hidden')) return;
      if (!$('reportModal').classList.contains('hidden')) {
        if (e.key === 'Escape') closeReportModal();
        return;
      }
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (s.submitted && !s.reviewingSolutions) return;

      if (s.viewMode === 'card' && /^[1-5]$/.test(e.key)) {
        const cIdx = Number(e.key) - 1;
        const q = s.questions[s.currentIndex];
        if (q && !isShortAnswer(q) && cIdx < q.choices.length) {
          e.preventDefault();
          handleSelectChoice(s.currentIndex, cIdx);
        }
      } else if (e.key === 'ArrowLeft' && s.viewMode === 'card') {
        if (s.currentIndex > 0) {
          e.preventDefault();
          s.currentIndex -= 1;
          renderQuizView();
        }
      } else if ((e.key === 'ArrowRight' || e.key === ' ') && s.viewMode === 'card') {
        e.preventDefault();
        if (s.currentIndex < s.questions.length - 1) {
          s.currentIndex += 1;
          renderQuizView();
        }
      } else if (e.key === 's' || e.key === 'S') {
        const q = s.questions[s.currentIndex];
        if (q) {
          e.preventDefault();
          const nowStarred = Storage.toggleStar(q.id);
          updateGlobalBadges();
          showToast(nowStarred ? 'ปักดาวข้อสอบ ' + q.id + ' แล้ว' : 'เอาดาวออกจาก ' + q.id + ' แล้ว');
          renderQuizView();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        s.mapOpen = !s.mapOpen;
        renderNavigator();
      }
    });
  }

  // ==================== LIVE GOOGLE SHEETS SYNC ====================
  function updateDataSourceBadge(source, count) {
    const pill = $('dataSourcePill');
    if (!pill) return;
    pill.classList.remove('is-live', 'is-cache');
    if (source === 'apps_script') {
      pill.textContent = 'อัปเดตแล้ว';
      pill.classList.add('is-live');
    } else if (source === 'google_sheets') {
      pill.textContent = 'อัปเดตแล้ว';
      pill.classList.add('is-live');
    } else if (source === 'cache') {
      pill.textContent = 'ข้อมูลล่าสุดในเครื่อง';
      pill.classList.add('is-cache');
    } else {
      pill.textContent = 'สำรองในเครื่อง (' + count + ' ข้อ)';
      pill.classList.add('is-cache');
    }
  }

  function refreshFromGoogleSheets(showNotify) {
    if (!SheetsApi) return Promise.resolve();
    const syncBtn = $('btnSyncSheets');
    if (syncBtn) syncBtn.classList.add('is-loading');

    return SheetsApi.loadLiveQuestions().then(function (res) {
      if (res && Array.isArray(res.questions) && res.questions.length > 0) {
        ALL_QUESTIONS = enrichQuestions(res.questions);
        const mcqQs = ALL_QUESTIONS.filter(function (q) { return !isShortAnswer(q); });
        const activeSubIds = Array.from(new Set(mcqQs.map(function (q) { return q.subjectId; })));
        if (activeSubIds.length > 0) {
          state.examCustomSubjects = activeSubIds.slice();
        }
        const activeSrcIds = Array.from(new Set(mcqQs.map(function (q) { return q.sourceGroup; })));
        if (activeSrcIds.length > 0) {
          state.examCustomSources = activeSrcIds.slice();
        }
        updateDataSourceBadge(res.source, ALL_QUESTIONS.length);
        updateGlobalBadges();
        // A late bank refresh must not discard an active quiz or its timer.
        if (!state.session) switchMenu(state.activeMenu);
        if (showNotify) {
          showToast(
            res.ok
              ? 'ดึงข้อสอบล่าสุดจาก Google Sheet สำเร็จ (' + ALL_QUESTIONS.length + ' ข้อ)'
              : 'เชื่อมชีตไม่สำเร็จ ใช้ข้อมูลสำรอง ' + ALL_QUESTIONS.length + ' ข้อ'
          );
        }
      } else {
        updateDataSourceBadge('local', ALL_QUESTIONS.length);
      }
    }).finally(function () {
      if (syncBtn) syncBtn.classList.remove('is-loading');
    });
  }

  // ==================== BOOTSTRAP ====================
  function init() {
    const prefs = Storage.getPrefs();
    applyFontSize(prefs.fontSize || 'md');
    state.practiceFilter.viewMode = prefs.viewMode || 'card';
    state.randomConfig.avoidRepeats = prefs.avoidRepeats !== false;

    const syncBtn = $('btnSyncSheets');
    if (syncBtn) {
      syncBtn.addEventListener('click', function () {
        refreshFromGoogleSheets(true);
      });
    }

    initEvents();
    updateGlobalBadges();
    switchMenu('practice');
    refreshFromGoogleSheets(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
