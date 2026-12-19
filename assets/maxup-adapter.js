/* ==========================================================================
   MaxUp Academy Adapter for PLE CC StudyHub Engine (v4)
   - Featured Presets Tab ("ชุดข้อสอบแนะนำ") + Admin Config Studio
   - Compact Hero Strip + Professor Meow avatar + quick CTAs
   - Unified Filter Dock (5-Subject dot tabs + Level Segmented + Live Subtopic Search)
   - Spacious Grouped 3-Column Topic Cards -> Topic Exam-Type Picker Modal
   - Context-synced Browse / Weakness / Print (PDF) + Global KaTeX Render
   ========================================================================== */
(() => {
  'use strict';

  const BASE_SUBJECT_ORDER = ['ALL', 'FEATURED', 'คณิตศาสตร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา', 'วิทย์โลกฯ'];
  const SUBJECTS_ONLY = ['คณิตศาสตร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา', 'วิทย์โลกฯ'];
  const LEVEL_ORDER = ['ALL', 'ม.ต้น', 'ม.ปลาย'];
  const SUBJECT_KEY_MAP = {
    'FEATURED': 'featured',
    'คณิตศาสตร์': 'math',
    'ฟิสิกส์': 'physics',
    'เคมี': 'chemistry',
    'ชีววิทยา': 'biology',
    'วิทย์โลกฯ': 'earth'
  };

  const ADMIN_STORAGE_KEY = 'maxup_admin_presets_v1';
  const DEFAULT_ADMIN_CONFIG = {
    defaultTabFeatured: false,
    presets: [
      {
        id: 'preset_junior_mix',
        title: 'ติวเข้มวิทย์-คณิต ม.ต้น',
        desc: 'รวมโจทย์คัดสรร ม.ต้น ครบ 5 วิชาหลัก พร้อมเฉลยละเอียดทีละข้อ',
        badge: 'แนะนำ ม.ต้น',
        subject: 'ALL',
        level: 'ม.ต้น',
        source: 'ALL',
        count: 20,
        mode: 'practice',
        timerMins: 30,
        visible: true
      },
      {
        id: 'preset_senior_alevel',
        title: 'ตะลุยโจทย์ ม.ปลาย (A-Level)',
        desc: 'ชุดจำลองสอบระดับ ม.ปลาย จับเวลาฝึกความแม่นยำก่อนลงสนามจริง',
        badge: 'ติวสอบ ม.ปลาย',
        subject: 'ALL',
        level: 'ม.ปลาย',
        source: 'ALL',
        count: 20,
        mode: 'exam',
        timerMins: 30,
        visible: true
      },
      {
        id: 'preset_warmup_10',
        title: 'Warm-up 10 ข้อก่อนเริ่มเรียน',
        desc: 'ทบทวนคอนเซปต์เร็วๆ 10 ข้อ เหมาะสำหรับอุ่นเครื่องก่อนเรียนพิเศษ',
        badge: 'ฝึกเร็ว 10 ข้อ',
        subject: 'ALL',
        level: 'ALL',
        source: 'ALL',
        count: 10,
        mode: 'practice',
        timerMins: 15,
        visible: true
      }
    ]
  };

  function loadAdminConfig() {
    try {
      const raw = localStorage.getItem(ADMIN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.presets)) {
          return {
            defaultTabFeatured: !!parsed.defaultTabFeatured,
            presets: parsed.presets
          };
        }
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_ADMIN_CONFIG));
  }

  function saveAdminConfig(cfg) {
    try {
      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  function isCurrentUserAdmin() {
    try {
      // Local presets and bank audit only. Cloud editing has its own authorization.
      if (currentUser?.username === 'device:admin') return true;
      if (typeof window.isAnnouncementAdminSession === 'function' && window.isAnnouncementAdminSession()) return true;
      const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
      if (u && u.username && typeof window.isUserAllowedAdmin === 'function') {
        return !!window.isUserAllowedAdmin(u.username);
      }
    } catch (_) {}
    return false;
  }

  let adminConfig = loadAdminConfig();
  let selectedSubject = adminConfig.defaultTabFeatured ? 'FEATURED' : 'ALL';
  let selectedLevel = 'ALL';
  let searchQuery = '';

  function getSubjectOrder() {
    if (adminConfig.defaultTabFeatured) {
      return ['FEATURED', 'ALL', ...SUBJECTS_ONLY];
    }
    return BASE_SUBJECT_ORDER;
  }

  function getSubjectKey(track) {
    return SUBJECT_KEY_MAP[track] || 'math';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderMathIn(el) { Study.math(el); }

  function getCategories() {
    return Array.isArray(window.QUIZ_OFFLINE_CATEGORIES) ? window.QUIZ_OFFLINE_CATEGORIES : [];
  }

  function getSubtopicsForCategory(catName) {
    const qs = (window.QUIZ_OFFLINE_QUESTIONS || {})[catName] || [];
    if (qs.length > 0) {
      return Array.from(new Set(qs.map(q => q.subtopic).filter(Boolean)));
    }
    return [];
  }

  const SUBJECT_ICON_COLORS = {
    math: '%231D4ED8',
    physics: '%23DC2626',
    chemistry: '%23B45309',
    biology: '%2315803D',
    earth: '%237C3AED'
  };

  function subjectIcon(track){
    const paths={
      math:'M10 12H54V52H10ZM10 32H54M32 12V52M16 22H26M21 17V27M38 22H48M17 38L25 46M25 38L17 46M38 40H48M38 45H48',
      physics:'M9 32C9 15 55 15 55 32S9 49 9 32ZM32 9C49 9 49 55 32 55S15 9 32 9ZM30 32H34',
      chemistry:'M23 9H41M26 9V26L11 51Q10 55 16 55H48Q54 55 53 51L38 26V9M20 37Q27 33 32 37T44 37M27 46H29M37 42H39',
      biology:'M12 49Q1 16 51 10Q60 56 12 49ZM9 55L41 22M22 40V27M29 33H42',
      earth:'M9 32A23 23 0 1 0 55 32A23 23 0 1 0 9 32M9 32H55M32 9C14 22 14 42 32 55C50 42 50 22 32 9M14 18Q32 26 50 18M14 46Q32 38 50 46'
    };
    const key=getSubjectKey(track);
    const color=({physics:'#bd5100',chemistry:'#7136c8',biology:'#007865',math:'#0b48a1'})[key]||'#075a8f';
    return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="'+color+'" opacity=".08"/><path d="'+(paths[key]||paths.earth)+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  }
  function getTopicIconUrl(catName, track) {
    const exact = window.MAXUP_TOPIC_ICONS && window.MAXUP_TOPIC_ICONS[catName];
    if (exact) {
      return `https://api.iconify.design/icon-park/${exact}.svg`;
    }
    const n = String(catName || '');
    const t = String(track || '');
    const sk = getSubjectKey(t);
    let icon = 'calculator';

    if (t === 'คณิตศาสตร์') {
      if (/วงกลม|ภาคตัดกรวย/.test(n)) icon = 'round';
      else if (/ทรง|ปริมาตร|พื้นที่ผิว|สามมิติ/.test(n)) icon = 'cube';
      else if (/สามเหลี่ยม|ตรีโกณ|พีทาโกรัส|ความเท่ากัน|คล้าย|มุม|เรขาคณิต/.test(n)) icon = 'triangle-ruler';
      else if (/พาราโบลา|กำลังสอง/.test(n)) icon = 'parabola';
      else if (/กราฟ|ฟังก์ชัน|แคลคูลัส|อินทิกรัล|อนุพันธ์|ลิมิต|เอ็กซ์โพเนนเชียล|ลอการิทึม/.test(n)) icon = 'chart-line';
      else if (/สถิติ|ข้อมูล|แผนภาพ/.test(n)) icon = 'chart-histogram';
      else if (/ความน่าจะเป็น|คอมบินาทอริก|นับ/.test(n)) icon = 'chart-pie';
      else if (/เมทริกซ์|ระบบสมการ|ดีเทอร์มิแนนต์/.test(n)) icon = 'grid-four';
      else if (/เวกเตอร์|พิกัด/.test(n)) icon = 'coordinate-system';
      else if (/เซต|ตรรกศาสตร์|เหตุผล/.test(n)) icon = 'intersection';
      else if (/ลำดับ|อนุกรม|พหุนาม|สมการ|อสมการ|จำนวน|เลขยกกำลัง|อัตราส่วน|ร้อยละ|เศษส่วน/.test(n)) icon = 'formula';
      else icon = 'calculator';
    } else if (t === 'ฟิสิกส์') {
      if (/ไฟฟ้า|วงจร|ประจุ|กระแส|อิเล็กทรอนิกส์|อิเล็กตรอน/.test(n)) icon = 'lightning';
      else if (/แม่เหล็ก|เหนี่ยวนำ|มอเตอร์/.test(n)) icon = 'magnet';
      else if (/แสง|ทัศนศาสตร์|กระจก|เลนส์/.test(n)) icon = 'light';
      else if (/เสียง|การได้ยิน/.test(n)) icon = 'sound';
      else if (/คลื่น|ฮาร์มอนิก/.test(n)) icon = 'sinusoid';
      else if (/ความร้อน|อุณหภูมิ|แก๊ส|อุณหพลศาสตร์/.test(n)) icon = 'thermometer';
      else if (/ของไหล|ความดัน|ของแข็ง|พยุง/.test(n)) icon = 'water';
      else if (/เคลื่อนที่|นิวตัน|แรง|โพรเจกไทล์|วงกลม|สมดุล|โมเมนตัม|หมุน/.test(n)) icon = 'acceleration';
      else if (/งาน|พลังงาน|กำลัง|เครื่องกล|ทรัพยากรพลังงาน/.test(n)) icon = 'battery-charge';
      else if (/อะตอม|นิวเคลียร์|ฟิสิกส์ยุคใหม่/.test(n)) icon = 'experiment';
      else icon = 'speed';
    } else if (t === 'เคมี') {
      if (/อะตอม|ตารางธาตุ|โครงสร้าง/.test(n)) icon = 'mindmap-map';
      else if (/พันธะ|โมเลกุล/.test(n)) icon = 'hexagon-one';
      else if (/ไฟฟ้าเคมี|เคมีไฟฟ้า|กัลวานิก|อิเล็กโทรไลต์/.test(n)) icon = 'energy-socket';
      else if (/ปริมาณสาร|โมล|แก๊ส|อัตราการเกิด|สมดุล|ปฏิกิริยา/.test(n)) icon = 'test-tube';
      else if (/อินทรีย์|พอลิเมอร์|ชีวโมเลกุล|รอบตัว|วัสดุ/.test(n)) icon = 'experiment';
      else if (/ของแข็ง|ของเหลว|เปลี่ยนแปลง/.test(n)) icon = 'balance-two';
      else icon = 'flask';
    } else if (t === 'ชีววิทยา') {
      if (/เซลล์|กล้องจุลทรรศน์|จุลินทรีย์|สิ่งมีชีวิต/.test(n)) icon = 'microscope';
      else if (/พันธุกรรม|ดีเอ็นเอ|ยีน|โครโมโซม|การแบ่ง/.test(n)) icon = 'cell';
      else if (/พืช|สังเคราะห์ด้วยแสง|ลำเลียงในพืช/.test(n)) icon = 'leaves-two';
      else if (/หัวใจ|เลือด|หมุนเวียน|หายใจ/.test(n)) icon = 'heart-rate';
      else if (/ประสาท|สมอง|รับรู้|ฮอร์โมน|ต่อมไร้ท่อ/.test(n)) icon = 'brain';
      else if (/กระดูก|กล้ามเนื้อ|เคลื่อนไหว/.test(n)) icon = 'bone';
      else if (/นิเวศ|สิ่งแวดล้อม|ความหลากหลาย|วิวัฒนาการ|ประชากร/.test(n)) icon = 'tree';
      else if (/แมลง|สัตว์/.test(n)) icon = 'bug';
      else if (/อาหาร|ย่อย|ขับถ่าย|สืบพันธุ์|ภูมิคุ้มกัน|ร่างกายมนุษย์/.test(n)) icon = 'eyes';
      else icon = 'seedling';
    } else if (t === 'วิทย์โลกฯ') {
      if (/เอกภพ|กาแล็กซี|ดาราศาสตร์|ดาวฤกษ์|สุริยะ/.test(n)) icon = 'planet';
      else if (/อวกาศ|เทคโนโลยีอวกาศ/.test(n)) icon = 'rocket-one';
      else if (/กล้องโทรทรรศน์|สำรวจ/.test(n)) icon = 'telescope';
      else if (/ดวงอาทิตย์|ฤดูกาล/.test(n)) icon = 'sun';
      else if (/ดวงจันทร์|น้ำขึ้น/.test(n)) icon = 'moon';
      else if (/บรรยากาศ|อากาศ|ภูมิอากาศ|พายุ/.test(n)) icon = 'wind';
      else if (/น้ำ|วัฏจักร/.test(n)) icon = 'waterfalls-v';
      else if (/ธรณี|แผ่นดินไหว|ภูเขาไฟ|หิน|แร่|ซากดึกดำบรรพ์|เปลือกโลก|เวลา/.test(n)) icon = 'mountain';
      else icon = 'earth';
    }

    return `https://api.iconify.design/icon-park/${icon}.svg`;
  }

  function getTopicLevelGroup(cat) {
    if (!cat) return 'ม.ต้น';
    if (cat.levelGroup === 'ม.ต้น' || cat.levelGroup === 'ม.ปลาย') return cat.levelGroup;
    return ['ม.4', 'ม.5', 'ม.6', 'ม.ปลาย'].includes(cat.grade) ? 'ม.ปลาย' : 'ม.ต้น';
  }

  function getQuestionLevelGroup(q, catMeta) {
    const lv = (q && q.levelGroup) || (catMeta && catMeta.levelGroup) || '';
    if (lv === 'ม.ต้น' || lv === 'ม.ปลาย') return lv;
    const g = (q && q.grade) || (catMeta && catMeta.grade) || '';
    return ['ม.4', 'ม.5', 'ม.6', 'ม.ปลาย'].includes(g) ? 'ม.ปลาย' : 'ม.ต้น';
  }

  function getQuestionSourceBucket(q) {
    if (q.sourceGroup) return q.sourceGroup;
    const idStr = String((q && q.id) || '');
    const examType = String((q && q.examType) || '');
    if (/^MOCK-/i.test(idStr) || examType.includes('จำลอง MaxUp')) return 'mock';
    if (/^SC[123]-/i.test(idStr) || String((q && q.sourceGroup) || '') === 'aksorn') return 'aksorn';
    return 'other';
  }

  function getQuestionExamTypeLabel(q) {
    const raw = String((q && q.examType) || '').trim();
    if (raw) return raw;
    const src = getQuestionSourceBucket(q);
    if (src === 'mock') return 'ข้อสอบจำลอง MaxUp';
    if (src === 'aksorn') return 'คลังข้อสอบ อักษรฯ';
    return 'ข้อสอบฝึกหัดทั่วไป';
  }

  const studyFilters = {};
  const filterLabels = {
    grade: 'ชั้นเรียน', difficulty: 'ความยาก', questionType: 'รูปแบบ',
    sourceGroup: 'กลุ่มแหล่งข้อสอบ', progress: 'ประวัติ'
  };
  const searchableFields = { examType: 'แนวข้อสอบ', source: 'แหล่งข้อสอบ', subtopic: 'หัวข้อย่อย', questionPattern: 'รูปแบบโจทย์', skill: 'ทักษะ' };
  const optionLabels = {
    short: 'เขียนตอบ', mcq: 'ปรนัย', mock: 'ข้อสอบจำลอง', ipst: 'สสวท.',
    aksorn: 'อักษร', other: 'อื่น ๆ', fresh: 'ยังไม่เคยทำ', wrong: 'เคยตอบผิด'
  };

  function filteredTopics(state) {
    const progress = window.getQuizProgress?.() || {};
    const term = (state.search || '').trim().toLowerCase();
    const results = [];
    for (const cat of getCategories()) {
      if (state.subject !== 'ALL' && cat.track !== state.subject) continue;
      if (state.level !== 'ALL' && cat.levelGroup !== state.level) continue;
      const questions = (window.QUIZ_OFFLINE_QUESTIONS[cat.name] || []).filter(q => {
        if (state.source && state.source !== 'ALL' && getQuestionSourceBucket(q) !== state.source) return false;
        if (term && ![q.topicName, q.subtopic, q.id, q.question].some(v => v?.toLowerCase().includes(term))) return false;
        const history = progress[q.id];
        if (state.filters?.progress === 'fresh' && history) return false;
        if (state.filters?.progress === 'wrong' && !(history?.wrongCount || history?.isCorrect === false)) return false;
        for (const key of Object.keys(searchableFields)) {
          const selected = state.filters?.[key];
          if (selected?.length && !selected.includes(q[key])) return false;
        }
        return Object.keys(filterLabels).every(key =>
          key === 'progress' || !state.filters?.[key] || state.filters[key] === q[key]);
      });
      if (questions.length) {
        const done = questions.filter(q => progress[q.id]).length;
        results.push({ ...cat, questions, count: questions.length, pct: Math.round(100 * done / questions.length) });
      }
    }
    return results;
  }

  function studyState() {
    return { subject: selectedSubject, level: selectedLevel, search: searchQuery, filters: studyFilters };
  }

  function filterPanel(state, change) {
    const panel = document.createElement('dialog');
    panel.className = 'mx-filter-panel mx-advanced';
    const rows = filteredTopics({ ...state, filters: {} }).flatMap(t => t.questions);
    const fields = Object.keys(filterLabels).filter(k => k !== 'sourceGroup' || !state.source);
    const values = key => [...new Set(rows.map(q => q[key]).filter(Boolean))].sort((a,b) => a.localeCompare(b,'th'));

    panel.innerHTML = `<form>
      <header><strong>กรองข้อสอบ</strong><button type="button" data-close aria-label="ปิด">×</button></header>
      <div class="mx-fields">${fields.map(key => {
        const options = key === 'progress' ? ['fresh','wrong'] : values(key);
        return `<label>${filterLabels[key]}<select name="${key}"><option value="">ทั้งหมด</option>
          ${options.map(v => `<option value="${escapeHtml(v)}" ${state.filters?.[key] === v ? 'selected' : ''}>${escapeHtml(optionLabels[v] || v)}</option>`).join('')}
        </select></label>`;
      }).join('')}</div>
      ${Object.entries(searchableFields).map(([key, title]) => {
        const options = values(key);
        if (!options.length && !state.filters?.[key]?.length) return "";
        return `<section class="mx-lookup">
          <label>${title} <small>${options.length} รายการ</small>
            <input type="search" aria-label="ค้นหา${title}" placeholder="ค้นหา${title}…" autocomplete="off">
          </label>
          <div class="mx-checks" hidden>
            ${options.map(value => `<label><input type="checkbox" name="${key}" value="${escapeHtml(value)}"
              ${state.filters?.[key]?.includes(value) ? 'checked' : ''}>${escapeHtml(value)}</label>`).join('')}
            <p hidden>ไม่พบรายการ</p>
          </div>
          <div class="mx-chosen"></div>
        </section>`;
      }).join('')}
      <footer><button type="button" data-reset>ล้างตัวกรอง</button><button type="submit"></button></footer>
    </form>`;
    document.body.append(panel);
    const form = panel.querySelector('form');
    const read = () => {
      const data = new FormData(form);
      const filters = Object.fromEntries(data);
      for (const key of Object.keys(searchableFields)) filters[key] = data.getAll(key);
      return filters;
    };
    const update = () => {
      const n = filteredTopics({ ...state, filters: read() }).reduce((sum,t) => sum + t.count, 0);
      form.querySelector('[type=submit]').textContent = `แสดง ${n} ข้อ`;
    };
    form.onchange = update;
    for (const group of form.querySelectorAll('.mx-lookup')) {
      const input = group.querySelector('[type=search]');
      const list = group.querySelector('.mx-checks');
      const boxes = [...list.querySelectorAll('input')];
      const showMatches = () => {
        form.querySelectorAll('.mx-checks').forEach(el => el.hidden = el !== list);
        const query = input.value.trim().toLowerCase();
        let matches = 0;
        boxes.forEach(box => {
          const match = box.value.toLowerCase().includes(query);
          box.parentElement.hidden = !match;
          if (match) matches++;
        });
        list.querySelector('p').hidden = matches > 0;
        list.scrollTop = 0;
      };
      const renderChosen = () => {
        const chosen = group.querySelector('.mx-chosen');
        chosen.replaceChildren();
        for (const box of boxes.filter(el => el.checked)) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.textContent = box.value + ' ×';
          chip.onclick = () => {
            box.checked = false;
            renderChosen();
            update();
          };
          chosen.append(chip);
          renderMathIn(chip);
        }
      };
      input.onfocus = input.onclick = input.oninput = showMatches;
      input.onkeydown = event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          const first = boxes.find(box => !box.parentElement.hidden);
          if (first) first.click();
        }
      };
      group.onfocusout = event => {
        if (!group.contains(event.relatedTarget)) list.hidden = true;
      };
      list.onchange = renderChosen;
      renderChosen();
    }
    form.querySelector('[data-close]').onclick = () => panel.close();
    form.querySelector('[data-reset]').onclick = () => {
      form.querySelectorAll('select').forEach(el => el.value = '');
      form.querySelectorAll('[type=checkbox]').forEach(el => el.checked = false);
      form.querySelectorAll('[type=search]').forEach(el => el.value = '');
      form.querySelectorAll('.mx-chosen').forEach(el => el.replaceChildren());
      form.querySelectorAll('.mx-checks').forEach(el => el.hidden = true);
      update();
    };
    form.onsubmit = e => {
      e.preventDefault();
      change(read());
      panel.close();
    };
    panel.onclose = () => panel.remove();
    panel.showModal();
    renderMathIn(panel);
    update();
  }

  function filterButton(filters = {}) {
    const active = Object.values(filters).flat().filter(Boolean);
    return `<button type="button" class="mx-refine">แนวข้อสอบ · แหล่งข้อสอบ · ตัวกรอง${active.length ? ' (' + active.length + ')' : ''}</button>`;
  }

  function applyBranding() {
    document.title = 'MaxUp Quiz — คลังข้อสอบวิทยาศาสตร์และคณิตศาสตร์ MaxUp Academy';

    try { sessionStorage.setItem('ple_studyhub_gateway_shown', '1'); } catch (_) {}
    try { localStorage.setItem('ple_studyhub_top_tag', 'CC'); } catch (_) {}

    const annModal = document.getElementById('sysAnnModal');
    if (annModal && !annModal.hidden) annModal.hidden = true;

    document.querySelectorAll('footer, .lobby-footer, .app-footer').forEach(ft => {
      if (/เภสัช|RxCU|PLE-CC/i.test(ft.textContent)) {
        ft.innerHTML = '<div style="text-align:center;padding:16px 0;color:#64748B;font-size:0.82rem;">© 2026 <strong>MaxUp Academy</strong> — Learning Center</div>';
      }
    });

    const authLogo = document.querySelector('.auth-logo');
    if (authLogo && !authLogo.dataset.maxupBranded) {
      authLogo.dataset.maxupBranded = '1';
      authLogo.innerHTML = `
        <div class="maxup-login-brand">
          <div class="maxup-meow-portrait">
            <img src="assets/brand/pumpkin-mascot.jpg" alt="Pumpkin - Professor Meow">
          </div>
          <img class="maxup-logo-main" src="assets/brand/maxup.png" alt="MaxUp Academy">
          <h1 style="margin:4px 0 0;font-size:1.25rem;color:#001B48;">MaxUp Quiz</h1>
          <p style="margin:2px 0 0;font-size:0.85rem;color:#475569;">เลือกวิชา ฝึกโจทย์ แล้วทบทวนจากข้อที่พลาด</p>
        </div>
      `;
    }

    const lobbyBrandP = document.querySelector('#lobbyView header p, #lobbyView .lobby-brand p, #lobbyView p');
    if (lobbyBrandP && /เภสัชศาสตร์|RxCU|PLE-CC/.test(lobbyBrandP.textContent)) {
      lobbyBrandP.innerHTML = '<span>คลังข้อสอบวิทยาศาสตร์-คณิตศาสตร์ <strong>MaxUp Academy</strong> (Offline)</span>';
    }
    document.querySelectorAll('#lobbyView h1, #lobbyView .brand-name').forEach(el => {
      if (/RxCU|PLE-CC|MaxUp Quiz/i.test(el.textContent) && !el.querySelector('img')) {
        el.innerHTML = '<img class="maxup-header-logo" src="assets/brand/maxup.png" alt="MaxUp Quiz">';
      }
    });
  }

  function clearStaleSwCaches() {
    try {
        if ('caches' in window && !sessionStorage.getItem('maxup_sw_cleaned_v17')) {
        sessionStorage.setItem('maxup_sw_cleaned_v17', '1');
        caches.keys().then(keys => {
          keys.forEach(k => {
            if (k.includes('ple-cc') || k.startsWith('maxups-quiz-v2') || /^maxups-quiz-v3\.[0-8]$/.test(k)) caches.delete(k);
          });
        });
      }
    } catch (_) {}
  }

  function normalizeOfflineQuestionImages() {
    try {
      if (typeof window.normalizeImageUrl !== 'function') return;
      const qMap = window.QUIZ_OFFLINE_QUESTIONS || {};
      Object.values(qMap).forEach(list => {
        if (!Array.isArray(list)) return;
        list.forEach(q => {
          if (!q) return;
          if (q.questionImage) q.questionImage = window.normalizeImageUrl(q.questionImage) || q.questionImage;
          if (q.answerImage) q.answerImage = window.normalizeImageUrl(q.answerImage) || q.answerImage;
        });
      });
    } catch (_) {}
  }

  function ensureAllDecksLoaded() {
    try {
      normalizeOfflineQuestionImages();
      if (typeof window.selectTrack === 'function') {
        window.selectTrack('ALL');
      } else if (typeof window.switchTrack === 'function') {
        window.switchTrack('ALL');
      }
    } catch (_) {}
  }

  function launchTopicSubsetQuiz(catName, track, qsList, titleLabel, mode, resume=false) {
    if (!Array.isArray(qsList) || !qsList.length) {
      if (typeof window.showToast === 'function') window.showToast('ยังไม่มีข้อสอบในชุดที่เลือก');
      return;
    }
    const chosenMode = mode || 'practice';
    currentCategory=catName;
    if(!resume){currentSubtopic='__all__';practiceExamTypeFilter='all';practiceExamYearFilter='all'}
    try { window.currentTrack = track || window.currentTrack; } catch (_) {}
    if (typeof window.setAppQuizMode === 'function') window.setAppQuizMode(chosenMode);

    const subRow = document.getElementById('quizSubtopicRow');
    if (subRow) subRow.style.display = chosenMode === 'practice' ? 'flex' : 'none';

    if (chosenMode === 'practice') {
      try {
        if (typeof window.populatePracticeSubtopicDropdowns === 'function') window.populatePracticeSubtopicDropdowns(qsList);
        if (typeof window.populatePracticeExamTypeDropdowns === 'function') window.populatePracticeExamTypeDropdowns(qsList);
        if (typeof window.populatePracticeExamYearDropdowns === 'function') window.populatePracticeExamYearDropdowns(qsList);
      } catch (_) {}
    }

    if (typeof window.stopQuizCountdownTimer === 'function') window.stopQuizCountdownTimer();
    if (typeof window.startQuizWithQuestions === 'function') {
      window.startQuizWithQuestions(qsList, titleLabel || catName, { skipRestore: !resume });
    }
    if (chosenMode === 'exam' && typeof window.startConfiguredQuizTimer === 'function') {
      const mins = Math.max(10, Math.round(qsList.length * 1.5));
      window.startConfiguredQuizTimer(String(mins), 'exam', qsList.length);
    }
  }

  function buildAllQuestionsLookup() {
    const qMap = window.QUIZ_OFFLINE_QUESTIONS || {};
    const byId = new Map();
    const allList = [];
    getCategories().forEach(c => {
      const qs = qMap[c.name] || [];
      qs.forEach((q, idx) => {
        if (!q) return;
        const id = String(q.id || `${c.name}::${idx}`);
        const item = { q, id, cat: c, topic: c.name, track: q.track || c.track || 'วิทยาศาสตร์', levelGroup: getQuestionLevelGroup(q, c), source: getQuestionSourceBucket(q) };
        if (!byId.has(id)) byId.set(id, item);
        allList.push(item);
      });
    });
    return { byId, allList };
  }

  function launchPresetQuiz(preset) {
    if (!preset) return;
    let finalQs = [];
    const { byId } = buildAllQuestionsLookup();

    if (preset.selectionMode === 'custom' && Array.isArray(preset.questionIds) && preset.questionIds.length) {
      finalQs = preset.questionIds.map(id => byId.get(String(id))?.q).filter(Boolean);
      if (preset.order === 'shuffle') {
        for (let i = finalQs.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [finalQs[i], finalQs[j]] = [finalQs[j], finalQs[i]];
        }
      }
    } else {
      const cats = getCategories();
      const qMap = window.QUIZ_OFFLINE_QUESTIONS || {};
      const topicFilter = Array.isArray(preset.topics) && preset.topics.length ? new Set(preset.topics) : null;
      let pool = [];
      cats.forEach(c => {
        if (topicFilter && !topicFilter.has(c.name)) return;
        if (!topicFilter && preset.subject && preset.subject !== 'ALL' && c.track !== preset.subject) return;
        const qs = (qMap[c.name] || []).filter(q => {
          const okLv = !preset.level || preset.level === 'ALL' || getQuestionLevelGroup(q, c) === preset.level;
          const okSrc = !preset.source || preset.source === 'ALL' || getQuestionSourceBucket(q) === preset.source;
          return okLv && okSrc;
        });
        pool.push(...qs);
      });

      if (preset.order !== 'original') {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
      }
      const targetCount = Math.min(pool.length, Math.max(1, parseInt(preset.count, 10) || 20));
      finalQs = pool.slice(0, targetCount);
    }

    if (!finalQs.length) {
      if (typeof window.showToast === 'function') window.showToast('ไม่พบข้อสอบที่ตรงกับเงื่อนไขของชุดแนะนำนี้');
      return;
    }

    const mode = preset.mode === 'exam' ? 'exam' : 'practice';
    if (typeof window.setAppQuizMode === 'function') window.setAppQuizMode(mode);
    const subRow = document.getElementById('quizSubtopicRow');
    if (subRow) subRow.style.display = mode === 'practice' ? 'flex' : 'none';
    if (mode === 'practice') {
      try {
        if (typeof window.populatePracticeSubtopicDropdowns === 'function') window.populatePracticeSubtopicDropdowns(finalQs);
        if (typeof window.populatePracticeExamTypeDropdowns === 'function') window.populatePracticeExamTypeDropdowns(finalQs);
        if (typeof window.populatePracticeExamYearDropdowns === 'function') window.populatePracticeExamYearDropdowns(finalQs);
      } catch (_) {}
    }
    if (typeof window.startQuizWithQuestions === 'function') {
      window.startQuizWithQuestions(finalQs, `${preset.title} (${finalQs.length} ข้อ)`, { skipRestore: true });
    }
    if (mode === 'exam' && typeof window.startConfiguredQuizTimer === 'function') {
      const mins = Math.max(5, parseInt(preset.timerMins, 10) || Math.round(finalQs.length * 1.5));
      window.startConfiguredQuizTimer(String(mins), 'exam', finalQs.length);
    }
  }

  // ========================================================================
  // Unified Lobby v4: Hero Strip + Filter Dock + Featured Presets + 3-Col Cards
  // ========================================================================
  function ensureLobbyRoot() {
    const mainCol = document.querySelector('.lobby-main-col');
    if (!mainCol) return null;
    let root = document.getElementById('maxupLobbyRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'maxupLobbyRoot';
      mainCol.insertBefore(root, mainCol.firstChild);
    }
    return root;
  }

  function renderHeroStripHtml() {
    const cats = getCategories();
    const totalQ = window.QUIZ_TOTAL_QUESTIONS || cats.reduce((s, c) => s + (c.count || 0), 0);
    const totalTopics = cats.length;
    const greetingEl = document.getElementById('lobbyGreetingName');
    const userName = (greetingEl && greetingEl.textContent.trim()) || 'ผู้ใช้งาน';
    const resumeBtn = document.getElementById('resumeExamButton');
    const hasResume = resumeBtn && !resumeBtn.hidden;
    const simLabel = 'จำลองสอบ';

    return `
      <section class="mx-hero-strip" aria-label="ภาพรวมการฝึกทำข้อสอบ">
        <div class="mx-hero-left">
          <div class="mx-hero-avatar">
            <img src="assets/brand/pumpkin-mascot.jpg" alt="Professor Meow">
          </div>
          <div class="mx-hero-copy">
            <h2 class="mx-hero-title">สวัสดี, ${escapeHtml(userName)}</h2>
            <p class="mx-hero-sub">
              <span>คลังข้อสอบวิทย์-คณิต ${totalQ.toLocaleString()} ข้อ · ${totalTopics} บทเรียน</span>
              ${isCurrentUserAdmin() ? '<button class="mx-btn-ghost-dark" id="mxAudit">ตรวจฐานข้อมูล</button>' : ''}
            </p>
          </div>
        </div>
        <div class="mx-hero-actions">
          <button type="button" class="mx-btn-ghost-dark" id="mxStudio">จัดชุดและพิมพ์</button>
          <button type="button" class="mx-btn-ghost-dark" id="mxHistory">ประวัติ</button>
          ${hasResume ? `
            <button type="button" class="mx-btn-ghost-dark" id="mxHeroResumeBtn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>
              <span>ทำข้อสอบต่อ</span>
            </button>
          ` : ''}
          <button type="button" class="mx-btn-ghost-dark" id="mxHeroSyllabusBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
            <span>โครงสร้างหลักสูตร</span>
          </button>
          <button type="button" class="mx-btn-orange" id="mxHeroSimBtn">
            <span>${escapeHtml(simLabel)}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
          </button>
        </div>
      </section>
    `;
  }

  function renderFilterDockHtml() {
    const order = getSubjectOrder();
    const isFeatured = selectedSubject === 'FEATURED';

    return `
      <section class="mx-filter-dock" aria-label="ตัวกรองบทเรียน">
        <div class="mx-subject-tabs" role="tablist" aria-label="เลือกวิชาหรือชุดแนะนำ">
          ${order.map(s => {
            const sk = s === 'ALL' ? '' : getSubjectKey(s);
            const label = s === 'ALL' ? 'ทุกวิชา' : (s === 'FEATURED' ? 'ชุดข้อสอบแนะนำ' : s);
            return `
              <button type="button" role="tab" aria-selected="${selectedSubject === s}" class="mx-subj-tab ${selectedSubject === s ? 'active' : ''}" data-mx-subj="${escapeHtml(s)}" ${sk ? `data-subj-key="${sk}"` : ''}>
                <span class="mx-subj-dot" ${sk ? `data-subj="${sk}"` : ''}></span>
                <span>${escapeHtml(label)}</span>
              </button>
            `;
          }).join('')}
        </div>
        ${!isFeatured ? `
          <div class="mx-controls-row">
            <div class="mx-segmented" role="tablist" aria-label="เลือกระดับชั้น">
              ${LEVEL_ORDER.map(lv => `
                <button type="button" role="tab" aria-selected="${selectedLevel === lv}" class="mx-seg-btn ${selectedLevel === lv ? 'active' : ''}" data-mx-level="${escapeHtml(lv)}">
                  ${lv === 'ALL' ? 'ทั้งหมด' : escapeHtml(lv)}
                </button>
              `).join('')}
            </div>
            ${filterButton(studyFilters)}
            <div class="mx-search-wrap">
              <svg class="mx-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input type="search" class="mx-search-input" id="mxDockSearchInput" placeholder="ค้นหาชื่อบท หรือเนื้อหาย่อย..." value="${escapeHtml(searchQuery)}" aria-label="ค้นหาชื่อบทหรือเนื้อหาย่อย">
              <button type="button" class="mx-search-clear" id="mxDockSearchClear" aria-label="ล้างคำค้นหา" ${searchQuery ? '' : 'hidden'}>×</button>
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderTopicCardHtml(cat) {
    const track = cat.track || 'วิทยาศาสตร์';
    const sk = getSubjectKey(track);
    const lv = getTopicLevelGroup(cat);
    const pct = cat.pct;
    const qCount = cat.count;
    const iconUrl = getTopicIconUrl(cat.name, track);

    return `
      <article class="mx-topic-card" role="button" tabindex="0" aria-label="เลือกชุดฝึก ${escapeHtml(cat.name)} ${qCount} ข้อ" data-subj-key="${sk}" data-mx-cat="${escapeHtml(cat.name)}" data-mx-track="${escapeHtml(track)}">
        <div class="mx-card-top">
          <span class="mx-subj-badge ${sk}">${escapeHtml(lv)}</span>
          <span class="mx-pct-pill ${pct > 0 ? 'done' : ''}">${pct}%</span>
        </div>
        <div class="mx-card-header-row">
          <div class="mx-topic-icon-box ${sk}">
            <img class="mx-topic-icon-img" src="${iconUrl}" alt="" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.fallback" data-fallback="${subjectIcon(track)}">
          </div>
          <h4 class="mx-card-title" style="flex:1;min-width:0;">${escapeHtml(cat.topicName || cat.name)}</h4>
        </div>

        <div class="mx-card-progress" aria-hidden="true">
          <div class="mx-card-progress-fill ${sk}" style="width:${pct}%"></div>
        </div>
        <div class="mx-card-footer">
          <span class="mx-card-stats">${qCount} ข้อ</span>
          <span aria-hidden="true">→</span>
        </div>
      </article>
    `;
  }

  function getPresetSummaryText(p) {
    if (p.selectionMode === 'custom' && Array.isArray(p.questionIds)) {
      return `คัดเลือกเจาะจง · ${p.questionIds.length} ข้อ`;
    }
    const subjLabel = p.subject === 'ALL' ? 'รวมทุกวิชา' : p.subject;
    const lvLabel = p.level === 'ALL' ? 'ทุกระดับชั้น' : p.level;
    const topicPart = Array.isArray(p.topics) && p.topics.length ? ` (${p.topics.length} เรื่อง)` : '';
    return `${subjLabel} · ${lvLabel}${topicPart} · ${p.count || 20} ข้อ`;
  }

  function renderFeaturedBrowserHtml() {
    const visiblePresets = (adminConfig.presets || []).filter(p => p && p.visible !== false);
    const canEdit = isCurrentUserAdmin();
    const barHtml = `
      <div class="mx-admin-bar">
        <div style="font-size:0.86rem;color:#7C2D12;line-height:1.45;">
          <strong>ชุดข้อสอบแนะนำโดยผู้สอน (Featured Presets)</strong>
          <div style="font-size:0.78rem;color:#9A3412;">${canEdit ? 'กดที่การ์ดเพื่อเริ่มทำ หรือกดแก้ไข/ลบที่การ์ดได้ทันที' : 'กดที่การ์ดเพื่อเริ่มทำข้อสอบชุดที่ผู้สอนคัดสรรไว้'}</div>
        </div>
        ${canEdit ? `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button type="button" class="mx-admin-btn" id="mxCreatePresetDirectBtn" style="background:#FF7A00;border-color:#FF7A00;color:#FFFFFF;">+ สร้างชุดใหม่</button>
          <button type="button" class="mx-admin-btn" id="mxOpenAdminPresetsBtn">จัดลำดับ / ตั้งค่าหน้าแรก</button>
        </div>` : ''}
      </div>
    `;

    if (!visiblePresets.length) {
      return barHtml + `
        <div class="mx-empty-state" style="margin-top:14px;">
          <p>ยังไม่มีชุดข้อสอบแนะนำที่เปิดแสดงอยู่</p>
          ${canEdit ? '<button type="button" class="mx-admin-btn" id="mxOpenAdminPresetsEmptyBtn">+ สร้างชุดข้อสอบแนะนำใหม่</button>' : ''}
        </div>
      `;
    }

    const cardsHtml = visiblePresets.map(p => {
      const modeLabel = p.mode === 'exam' ? `จับเวลา ${p.timerMins || 30} นาที` : 'ฝึกฝนเฉลยทีละข้อ';
      return `
        <article class="mx-preset-card" tabindex="0" role="button" data-mx-preset-id="${escapeHtml(p.id)}">
          <div class="mx-card-top">
            <span class="mx-preset-badge">${escapeHtml(p.badge || 'ชุดแนะนำ')}</span>
            <span class="mx-preset-mode-pill">${escapeHtml(modeLabel)}</span>
          </div>
          <h4 class="mx-preset-title">${escapeHtml(p.title)}</h4>
          <p class="mx-preset-desc">${escapeHtml(p.desc || '')}</p>
          <div class="mx-preset-footer">
            <span style="font-size:0.76rem;color:#475569;">${escapeHtml(getPresetSummaryText(p))}</span>
            ${canEdit ? `
            <span class="mx-preset-card-actions">
              <button type="button" class="mx-preset-act-btn" data-mx-preset-edit="${escapeHtml(p.id)}">แก้ไข</button>
              <button type="button" class="mx-preset-act-btn danger" data-mx-preset-del="${escapeHtml(p.id)}">ลบ</button>
            </span>` : '<span style="font-size:0.78rem;font-weight:700;color:#FF7A00;">เริ่มทำ →</span>'}
          </div>
        </article>
      `;
    }).join('');

    return barHtml + `<div class="mx-featured-grid" style="margin-top:14px;">${cardsHtml}</div>`;
  }

  function renderTopicBrowserHtml() {
    if (selectedSubject === 'FEATURED') {
      return renderFeaturedBrowserHtml();
    }

    const cats = getCategories();
    if (!cats.length) {
      return `
        <div class="mx-empty-state">
          <p>กำลังเตรียมคลังข้อสอบ MaxUp Academy...</p>
        </div>
      `;
    }

    const filtered = filteredTopics(studyState());
    if (window.QUIZ_OFFLINE_ERROR) return '<p role="alert">โหลดคลังข้อสอบไม่ครบ กรุณาเปิดหน้าเว็บใหม่</p>';
    if (!window.QUIZ_OFFLINE_LOADED) return '<p role="status">กำลังโหลดคลังข้อสอบ…</p>';
    if (!filtered.length) {
      return `
        <div class="mx-empty-state">
          <p>ไม่พบบทเรียนที่ตรงกับตัวกรองที่เลือก</p>
          <button type="button" class="mx-src-pill active" id="mxResetFiltersBtn">ล้างตัวกรองทั้งหมด</button>
        </div>
      `;
    }

    const sections = [];
    if (selectedSubject === 'ALL') {
      SUBJECTS_ONLY.forEach(subj => {
        const items = filtered.filter(c => (c.track || '') === subj);
        if (items.length) {
          sections.push({
            title: subj,
            dotKey: getSubjectKey(subj),
            items
          });
        }
      });
    } else {
      const sk = getSubjectKey(selectedSubject);
      ['ม.ต้น', 'ม.ปลาย'].forEach(lv => {
        const items = filtered.filter(c => getTopicLevelGroup(c) === lv);
        if (items.length) {
          sections.push({
            title: `${selectedSubject} · ระดับ${lv}`,
            dotKey: sk,
            items
          });
        }
      });
    }

    const active = Object.entries(studyFilters).flatMap(([key, value]) =>
      [value].flat().filter(Boolean).map(v => ({ key, v })));
    const chips = active.map(({key,v}, i) =>
      `<button class="mx-refine" data-chip="${i}" data-field="${key}" data-value="${escapeHtml(v)}">${escapeHtml(optionLabels[v] || v)} ×</button>`).join('');
    const total = filtered.reduce((n,t) => n+t.count,0);
    return `<div class="mx-tools"><span role="status">${total.toLocaleString()} ข้อ · ${filtered.length} บทเรียน</span>${chips}
      <button class="mx-refine" id="mxResetFiltersBtn">ล้างทั้งหมด</button></div>` + sections.map(sec => `
      <section class="mx-group-section">
        <div class="mx-group-header">
          <h3 class="mx-group-title">
            <span class="mx-subj-dot" data-subj="${sec.dotKey}"></span>
            <span>${escapeHtml(sec.title)}</span>
          </h3>
          <span class="mx-group-count">${sec.items.length} บทเรียน</span>
        </div>
        <div class="mx-topic-grid">
          ${sec.items.map(cat => renderTopicCardHtml(cat)).join('')}
        </div>
      </section>
    `).join('');
  }

  function bindBrowserEvents(browserEl) {
    if (!browserEl) return;

    document.getElementById('mxCreatePresetDirectBtn')?.addEventListener('click', () => {
      if (!isCurrentUserAdmin()) return;
      openAdminPresetsModal('__NEW__');
    });
    document.getElementById('mxOpenAdminPresetsBtn')?.addEventListener('click', () => {
      if (!isCurrentUserAdmin()) return;
      openAdminPresetsModal();
    });
    document.getElementById('mxOpenAdminPresetsEmptyBtn')?.addEventListener('click', () => {
      if (!isCurrentUserAdmin()) return;
      openAdminPresetsModal('__NEW__');
    });

    browserEl.querySelectorAll('[data-mx-preset-edit]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        e.preventDefault();
        if (!isCurrentUserAdmin()) return;
        openAdminPresetsModal(btn.dataset.mxPresetEdit);
      });
    });

    browserEl.querySelectorAll('[data-mx-preset-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        e.preventDefault();
        if (!isCurrentUserAdmin()) return;
        const pid = btn.dataset.mxPresetDel;
        const target = (adminConfig.presets || []).find(item => item.id === pid);
        if (!target) return;
        if (!window.confirm(`ต้องการลบชุดข้อสอบแนะนำ "${target.title}" ใช่หรือไม่?`)) return;
        adminConfig.presets = (adminConfig.presets || []).filter(item => item.id !== pid);
        saveAdminConfig(adminConfig);
        renderMaxUpLobby();
      });
    });

    browserEl.querySelectorAll('.mx-preset-card').forEach(card => {
      const goPreset = () => {
        const p = (adminConfig.presets || []).find(item => item.id === card.dataset.mxPresetId);
        if (p) launchPresetQuiz(p);
      };
      card.addEventListener('click', goPreset);
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goPreset();
        }
      });
    });

    browserEl.querySelectorAll('.mx-topic-card').forEach(card => {
      card.onclick = () => {
        const cat = filteredTopics(studyState()).find(t => t.name === card.dataset.mxCat);
        if (cat) openTopicExamTypeModal(cat.name, cat.track, cat.questions);
      };
      card.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          card.click();
        }
      };
    });

    browserEl.querySelectorAll('[data-chip]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.field;
        if (Array.isArray(studyFilters[key])) studyFilters[key] = studyFilters[key].filter(v => v !== btn.dataset.value);
        else delete studyFilters[key];
        renderMaxUpLobby();
      };
    });
    document.getElementById('mxResetFiltersBtn')?.addEventListener('click', () => {
      Object.keys(studyFilters).forEach(k => delete studyFilters[k]);
      selectedSubject = 'ALL';
      selectedLevel = 'ALL';
      searchQuery = '';
      renderMaxUpLobby();
    });
  }

  function updateBrowserOnly() {
    const browserEl = document.getElementById('mxTopicBrowser');
    if (!browserEl) return;
    browserEl.innerHTML = renderTopicBrowserHtml();
    renderMathIn(browserEl);
    bindBrowserEvents(browserEl);
  }

  function showAudit() {
    const dialog = document.createElement('dialog');
    dialog.className = 'mx-filter-panel';
    const audit = window.QUIZ_SHEET_AUDIT || {};
    const rows = window.QUIZ_OFFLINE_DB;
    const tabs = new Set([...Object.keys(audit), ...rows.map(q => q.sourceTab)]);
    const syllabus = new Map(window.MAXUPS_SYLLABUS.map(topic => [topic.topicId, new Set(topic.subtopics)]));
    dialog.innerHTML = `<header><strong>ผลตรวจคลังข้อสอบ</strong><button>ปิด</button></header>
      <p>ข้อมูลตอนสร้างคลัง ${escapeHtml(window.QUIZ_BUILD_TIMESTAMP)}</p>
      ${[...tabs].map(tab => {
        const bank = rows.filter(q => q.sourceTab === tab);
        const missing = bank.filter(q => String(q.hasFigure).toLowerCase() === 'true' && !q.questionImage && !Study.diagram(q.diagram));
        const report = audit[tab];
        const unmatched = bank.filter(q => q.taxonomyPending || !syllabus.get(q.topicId)?.has(q.subtopic));
        const moved = bank.filter(q => q.sourceTrack && q.sourceTrack !== q.track);
        return `<details><summary>${escapeHtml(tab)} · พร้อมใช้ ${bank.length} / ${report?.total ?? '–'}</summary>
          <p>บทที่ใช้งาน ${new Set(bank.map(q => q.topicName)).size} บท · ข้อเขียน ${bank.filter(q => q.questionType === 'short').length} ข้อ</p>
          <details><summary>รอตรวจหมวดตามหลักสูตร ${unmatched.length} ข้อ</summary>
            ${unmatched.map(q => `<p>${escapeHtml(q.id)} · ${escapeHtml(q.topicId)} · ${escapeHtml(q.subtopic)}</p>`).join('')}
          </details>
          ${moved.length ? `<p>จัดข้ามวิชา · ${moved.map(q => escapeHtml(q.id + ' → ' + q.track)).join(', ')}</p>` : ''}
          <p>พักไว้ ${escapeHtml(report?.held.join(', ') || '–')}</p>
          <p>ระบุว่ามีรูปแต่ขาดพาธ ${escapeHtml(missing.map(q => q.id).join(', ') || '–')}</p>
          <p>ขาดระดับความยาก ${bank.filter(q => !q.difficulty).length} ข้อ · ขาดคำอธิบาย ${bank.filter(q => !q.explanation).length} ข้อ</p></details>`;
      }).join('')}`;
    document.body.append(dialog);
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  }

  let home = true, owner = null;
  function resetFilters(subject='ALL') {
    selectedSubject=subject;
    selectedLevel='ALL';
    searchQuery='';
    Object.keys(studyFilters).forEach(k=>delete studyFilters[k]);
  }
  function navigation(){
    return '<nav class="mx-nav" aria-label="เมนูหลัก">'+['หน้าแรก','ฝึกโจทย์','สอบจำลอง','สถิติ','ฉัน'].map((v,i)=>'<button type="button" data-nav="'+i+'" '+(i===(home?0:1)?'aria-current="page"':'')+'>'+v+'</button>').join('')+'</nav>';
  }
  function bindNav(root) {
    root.querySelectorAll('[data-nav]').forEach(btn=>btn.onclick=()=>{
      const i=Number(btn.dataset.nav);
      if(i===2)return window.openSimExamPanel();
      if(i===3)return dashboard();
      if(i===4)return profile();
      home=i===0;
      if(home||selectedSubject==='FEATURED')resetFilters();
      renderMaxUpLobby();
    });
  }
  function popup(title,body){
    const d=document.createElement('dialog');
    d.className='mx-popup';
    d.innerHTML='<button type="button" aria-label="ปิด" style="float:right">×</button><h2>'+escapeHtml(title)+'</h2>'+body;
    d.querySelector('button').onclick=()=>d.close();
    d.onclose=()=>d.remove();
    document.body.append(d);d.showModal();Study.math(d);return d;
  }
  function profile(){
    const d=popup(currentUser?.displayName||'ผู้ฝึก','<p>ประวัติการฝึกและเป้าหมายในเบราว์เซอร์นี้</p><label>เป้าหมายต่อวัน <input type="number" min="1" max="500" value="'+(Number(Study.read('prefs').goal)||20)+'"></label> <button data-save>บันทึก</button><hr><button data-history>ประวัติการสอบ</button> <button data-out>ออกจากระบบ</button>');
    d.querySelector('[data-save]').onclick=()=>{
      const inp=d.querySelector('input');
      if(!inp.reportValidity()||!inp.value)return;
      Study.save('prefs',{goal:inp.valueAsNumber});d.close();renderMaxUpLobby();
    };
    d.querySelector('[data-out]').onclick=()=>{d.close();doLogout()};
    d.querySelector('[data-history]').onclick=()=>{d.close();openHistoryModal()};
  }
  function lessons(){
    const p=getQuizProgress();
    return filteredTopics({subject:'ALL',level:'ALL'}).map(t=>{
      const done=t.questions.filter(q=>p[q.id]);
      const n=done.length, pct=n?Math.round(100*done.filter(q=>p[q.id].isCorrect).length/n):null;
      return {...t,n,pct,weak:n>=5&&pct<60};
    }).sort((a,b)=>(a.pct??101)-(b.pct??101));
  }
  function dashboard(){
    const rows=lessons();
    const d=popup('ความแม่นยำรายบท','<p>ดูคำตอบล่าสุดของแต่ละข้อ ประเมินเมื่อทำครบ 5 ข้อ กดชื่อบทเพื่อฝึก</p>'+rows.map((t,i)=>'<button class="mx-stat" data-stat="'+i+'"><b>'+escapeHtml(t.name)+'</b><span>'+t.n+' ข้อ · '+(t.n?t.pct+'% · '+(t.n<5?'ข้อมูลน้อย':t.weak?'จุดอ่อน':t.pct<85?'ทบทวน':'แม่นยำ'):'ยังไม่ฝึก')+'</span></button>').join(''));
    d.querySelectorAll('[data-stat]').forEach(b=>b.onclick=()=>{d.close();const t=rows[b.dataset.stat];launchTopicSubsetQuiz(t.name,t.track,t.questions,t.name,'practice')});
  }
  function renderHome(root){
    const rows=lessons(), bank=rows.flatMap(t=>t.questions), p=getQuizProgress();
    const tracks=[...new Set(bank.map(q=>q.track))];
    const days=Study.read('days'),today=Study.date(),count=days[today]||0,goal=Number(Study.read('prefs').goal)||20;
    let streak=0;
    while(days[Study.date(-streak-(count?0:1))])streak++;
    const due=Study.read('due'),last=Study.read('last'), saved=Study.read('saved');
    const pools={
      fresh:bank.filter(q=>!p[q.id]),
      wrong:bank.filter(q=>p[q.id]?.isCorrect===false),
      weak:rows.filter(t=>t.weak).flatMap(t=>t.questions),
      due:bank.filter(q=>due[q.id]?.date<=today),
      saved:bank.filter(q=>saved[q.id])
    };
    const labels={fresh:'ยังไม่เคยทำ',wrong:'ตอบผิดล่าสุด',weak:'บทที่ยังไม่แม่น',due:'ถึงเวลาทบทวน',saved:'ข้อที่บันทึก'};
    const map=new Map(bank.map(q=>[q.id,q]));
    const resume=(last.ids||[]).map(id=>map.get(id)).filter(Boolean);
    root.innerHTML=navigation()+'<main class="mx-home"><section class="mx-welcome"><div><small>MAXUP ACADEMY　 /　QUIZ</small><h1>สวัสดี '+escapeHtml(currentUser?.displayName||'')+'</h1><p>วันนี้ทำแล้ว '+count+' / '+goal+' ข้อ　·　ฝึกต่อเนื่อง '+streak+' วัน</p><progress max="'+goal+'" value="'+count+'"></progress></div><img src="assets/brand/pumpkin-mascot.jpg" alt="Pumpkin"></section>'+
      (resume.length?'<button class="mx-resume" data-continue>ฝึกต่อ　'+escapeHtml(last.category||'ชุดล่าสุด')+'　'+Math.min(last.index+1,resume.length)+' / '+resume.length+' →</button>':'')+
      '<div class="mx-home-line"><h2>เลือกวิชาที่จะฝึก</h2><button data-all>ทุกบทเรียน →</button></div><div class="mx-subject-grid">'+tracks.map((track,i)=>{
        const list=rows.filter(t=>t.track===track);
        return '<button data-track="'+i+'"><img src="'+subjectIcon(track)+'" alt=""><b>'+escapeHtml(track)+'</b><small>'+list.length+' บท · '+list.reduce((n,t)=>n+t.count,0)+' ข้อ</small></button>';
      }).join('')+'</div><div class="mx-home-line"><h2>ฝึกด่วน</h2><select aria-label="จำนวนข้อ" id="mxSize"><option>5</option><option selected>10</option><option>20</option><option value="0">ทั้งหมด</option></select></div><div class="mx-quick">'+Object.entries(labels).map(([k,v])=>'<button data-pool="'+k+'" '+(!pools[k].length?'disabled':'')+'>'+v+' · '+pools[k].length+'</button>').join('')+'</div><div class="mx-quick"><button data-print>จัดชุดพิมพ์</button><button data-course>หลักสูตร</button><button data-flash>บัตรทบทวน</button><button data-gen>สุ่มสมการ</button><button data-time>จับเวลาอ่าน</button><button data-lab>ทดลองเฉลยแบบโต้ตอบ</button></div></main>';
    bindNav(root);
    if(location.hash.startsWith('#paper=')){
      let list=[];
      try{list=location.hash.slice(7).split(',').map(id=>map.get(decodeURIComponent(id)))}catch{}
      const launch=document.createElement('button');
      launch.className='mx-resume';
      launch.disabled=!list.length||list.some(q=>!q)||new Set(list).size!==list.length;
      launch.textContent=launch.disabled?'ชุดจาก QR มีข้อที่ไม่อยู่ในคลังแล้ว':'ทำข้อสอบจาก QR ตามลำดับในเล่ม · '+list.length+' ข้อ';
      launch.onclick=()=>launchTopicSubsetQuiz('ชุดจาก QR','ALL',list,'ชุดจาก QR','exam');
      root.querySelector('.mx-home').prepend(launch);
    }
    const open=track=>{resetFilters(track);home=false;renderMaxUpLobby()};
    root.querySelector('[data-all]').onclick=()=>open('ALL');
    root.querySelectorAll('[data-track]').forEach(b=>b.onclick=()=>open(tracks[b.dataset.track]));
    root.querySelector('[data-print]').onclick=()=>openPrintExamModal();
    root.querySelector('[data-course]').onclick=openSyllabusModal;
    const cont=root.querySelector('[data-continue]');
    if(cont)cont.onclick=()=>{
      currentSubtopic=last.sub||'__all__'; practiceExamTypeFilter=last.et||'all'; practiceExamYearFilter=last.ey||'all';
      launchTopicSubsetQuiz(last.category||'ชุดล่าสุด',resume[0].track,resume,last.category,'practice',true);
    };
    function shuffle(list){
      for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
      return list;
    }
    root.querySelectorAll('[data-pool]').forEach(b=>b.onclick=()=>{
      const k=b.dataset.pool;
      const list=shuffle(pools[k].slice()).slice(0,+root.querySelector('#mxSize').value||bank.length);
      launchTopicSubsetQuiz(labels[k],'ALL',list,labels[k],'practice');
    });
    root.querySelector('[data-flash]').onclick=()=>{
      const cards=shuffle((pools.saved.length?pools.saved:bank).slice());
      let i=0;
      const d=popup('บัตรทบทวน','<article></article><button data-next>ใบถัดไป</button>');
      const draw=()=>{
        const q=cards[i]; if(!q)return;
        d.querySelector('article').innerHTML=formatQuestionText(q.question)+Study.diagram(q.diagram)+'<details><summary>ดูคำตอบ</summary>'+formatQuestionText(q.answerText||q.choices[q.answer-1])+'</details>';
        Study.math(d);
      };
      d.querySelector('[data-next]').onclick=()=>{i=(i+1)%cards.length;draw()};draw();
    };
    root.querySelector('[data-gen]').onclick=()=>{
      const rand=()=>1+Math.floor(Math.random()*12);
      const a=rand()+1,x=rand(),b=rand(),c=a*x+b;
      const d=popup('ฝึกสมการเชิงเส้น','<p>$'+a+'x+'+b+'='+c+'$</p><label>x = <input type="number"></label> <button data-test>ตรวจคำตอบ</button><div role="status"></div>');
      d.querySelector('[data-test]').onclick=()=>{
        const el=d.querySelector('[role=status]');
        el.textContent=d.querySelector('input').valueAsNumber===x?'ถูกต้อง':'ลองอีกครั้ง';
        Study.solve(el,{solutionSteps:'$'+a+'x='+c+'-'+b+'$\n$x=\\frac{'+(c-b)+'}{'+a+'}='+x+'$'},true);
      };
    };
    root.querySelector('[data-lab]').onclick=()=>{
      const examples=[
        ['เรขาคณิต',{type:'geometry',points:[[60,35,'A'],[60,150,'B'],[175,150,'C']]},'ด้าน AB ตั้งฉากกับ BC\nมุม ABC เท่ากับ 90° เมื่อหมุนทั้งรูป ขนาดมุมยังคงเดิม'],
        ['ฟิสิกส์',{type:'force',force:6,mass:2},'แรงลัพธ์คงตัว 6 N กระทำต่อมวล 2 kg\n$a=F/m=3$ เมตรต่อวินาทีกำลังสอง\nเริ่มจากหยุดนิ่ง $v=3t$ และ $x=1.5t^2$'],
        ['เคมี',null,'$H_2 + O_2 \\rightarrow H_2O$\nเพิ่มน้ำเป็น 2 โมเลกุลเพื่อให้ออกซิเจนเท่ากันทั้งสองข้าง\n$H_2 + O_2 \\rightarrow 2H_2O$\nปรับไฮโดรเจนทางซ้ายเป็น 4 อะตอม\n$2H_2 + O_2 \\rightarrow 2H_2O$'],
        ['ชีววิทยา',null,'เลือดที่มีออกซิเจนต่ำจากร่างกาย → หัวใจห้องบนขวา\nห้องล่างขวา → ปอด แลกเปลี่ยนแก๊ส\nเลือดที่มีออกซิเจนสูง → ห้องบนซ้าย\nห้องล่างซ้าย → เอออร์ตา → ร่างกาย'],
        ['TGAT2',{type:'cube',faces:['A','B','C','D','E','F']},'ลองคลี่กล่อง แล้วหาหน้าที่ตรงข้ามกับ A\nคู่ตรงข้ามคือ A กับ C, B กับ D และ E กับ F']
      ];
      const d=popup('ตัวอย่างเฉลย','<select aria-label="วิชา">'+examples.map(([label],i)=>'<option value="'+i+'">'+label+'</option>').join('')+'</select><article></article>');
      const select=d.querySelector('select'), el=d.querySelector('article');
      select.onchange=()=>{const [,diagram,solutionSteps]=examples[select.value];el.replaceChildren();Study.solve(el,{diagram,solutionSteps},true)};
      select.onchange();
    };
    root.querySelector('[data-time]').onclick=()=>{
      const d=popup('อ่านหนังสือ 25 นาที','<h2 role="timer">25:00</h2>');
      const end=Date.now()+1500000;
      const t=setInterval(()=>{const n=Math.ceil((end-Date.now())/1000);if(n<=0||!d.open)clearInterval(t);d.querySelector('[role=timer]').textContent=n<=0?'ครบเวลา พัก 5 นาที':Math.floor(n/60)+':'+String(n%60).padStart(2,'0')},1000);
    };
    Study.math(root);
  }

  function renderMaxUpLobby() {
    const root = ensureLobbyRoot();
    if (!root) return;
    if(owner!==currentUser?.username){owner=currentUser?.username;home=true;resetFilters()}
    if(home)return renderHome(root);
    root.innerHTML = `
      ${navigation()}
      ${renderHeroStripHtml()}
      ${renderFilterDockHtml()}
      <div class="mx-topic-browser" id="mxTopicBrowser">
        ${renderTopicBrowserHtml()}
      </div>
    `;

    bindNav(root);
    root.querySelector('#mxAudit')?.addEventListener('click', showAudit);
    root.querySelector('#mxStudio').onclick = () => window.openPrintExamModal();
    root.querySelector('#mxHistory').onclick = () => window.openHistoryModal();
    root.querySelector('.mx-refine')?.addEventListener('click', () => filterPanel(studyState(), filters => {
      Object.assign(studyFilters, filters);
      renderMaxUpLobby();
    }));
    document.getElementById('mxHeroSimBtn')?.addEventListener('click', () => {
      if (typeof window.openSimExamPanel === 'function') window.openSimExamPanel();
    });
    document.getElementById('mxHeroSyllabusBtn')?.addEventListener('click', () => {
      openSyllabusModal();
    });
    document.getElementById('mxHeroResumeBtn')?.addEventListener('click', () => {
      if (typeof window.resumeSimulatedExam === 'function') window.resumeSimulatedExam();
    });

    root.querySelectorAll('[data-mx-subj]').forEach(btn => {
      btn.addEventListener('click', () => {
        resetFilters(btn.dataset.mxSubj);
        renderMaxUpLobby();
      });
    });
    root.querySelectorAll('[data-mx-level]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedLevel = btn.dataset.mxLevel;
        renderMaxUpLobby();
      });
    });

    const searchInp = document.getElementById('mxDockSearchInput');
    const clearBtn = document.getElementById('mxDockSearchClear');
    if (searchInp) {
      searchInp.addEventListener('input', e => {
        searchQuery = e.target.value;
        if (clearBtn) clearBtn.hidden = !searchQuery;
        updateBrowserOnly();
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        searchQuery = '';
        if (searchInp) {
          searchInp.value = '';
          searchInp.focus();
        }
        clearBtn.hidden = true;
        updateBrowserOnly();
      });
    }

    const browserEl = document.getElementById('mxTopicBrowser');
    bindBrowserEvents(browserEl);
    renderMathIn(browserEl);
  }

  // ========================================================================
  // Modals: Topic Exam-Type Picker, Topic Detail, Syllabus Explorer & Admin
  // ========================================================================
  function closeMaxUpModal() {
    const el = document.getElementById('maxupModalBackdrop');
    if (el) el.remove();
  }

  function openTopicExamTypeModal(catName, track, subset) {
    closeMaxUpModal();
    const allQs = subset || ((window.QUIZ_OFFLINE_QUESTIONS || {})[catName] || []).slice();
    if (!allQs.length) {
      if (typeof window.showToast === 'function') window.showToast('ยังไม่มีข้อสอบในเรื่องนี้');
      return;
    }

    const cats = getCategories();
    const meta = cats.find(c => c.name === catName);
    const trackLabel = track || (meta && meta.track) || 'วิทยาศาสตร์';
    const sk = getSubjectKey(trackLabel);
    const lvLabel = getTopicLevelGroup(meta);

    // Tab 1: By Exam Set
    const setGroupsMap = new Map();
    allQs.forEach(q => {
      const label = getQuestionExamTypeLabel(q);
      if (!setGroupsMap.has(label)) setGroupsMap.set(label, []);
      setGroupsMap.get(label).push(q);
    });
    const setOptions = [
      {
        id: '__all__',
        title: 'รวมทุกชุดในเรื่องนี้',
        sub: 'ฝึกทำครบทุกแนวและทุกชุดในบทนี้',
        questions: allQs
      }
    ];
    Array.from(setGroupsMap.entries()).forEach(([label, list]) => {
      setOptions.push({
        id: label,
        title: label,
        sub: 'เฉพาะชุดข้อสอบประเภทนี้',
        questions: list
      });
    });

    // Tab 2: By Subtopic
    const subGroupsMap = new Map();
    allQs.forEach(q => {
      const sub = String((q && q.subtopic) || '').trim() || 'หัวข้อทั่วไปในบทนี้';
      if (!subGroupsMap.has(sub)) subGroupsMap.set(sub, []);
      subGroupsMap.get(sub).push(q);
    });
    const subOptions = [
      {
        id: '__all__',
        title: 'รวมทุกเรื่องย่อยในบทนี้',
        sub: 'ฝึกทำครบทุกเรื่องย่อยในบทเรียนนี้',
        questions: allQs
      }
    ];
    Array.from(subGroupsMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'th'))
      .forEach(([sub, list]) => {
        subOptions.push({
          id: sub,
          title: sub,
          sub: 'เฉพาะข้อสอบในเรื่องย่อยนี้',
          questions: list
        });
      });

    let activeTab = 'bySet'; // 'bySet' | 'bySubtopic'
    const backdrop = document.createElement('div');
    backdrop.id = 'maxupModalBackdrop';
    backdrop.className = 'mx-modal-backdrop';

    function renderPicker() {
      const currentOptions = activeTab === 'bySubtopic' ? subOptions : setOptions;
      backdrop.innerHTML = `
        <div class="mx-modal-box" role="dialog" aria-modal="true" style="max-width:580px;">
          <div class="mx-modal-head">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                <span class="mx-subj-badge ${sk}">${escapeHtml(trackLabel)} · ${escapeHtml(lvLabel)}</span>
                <span style="font-size:0.75rem;color:#64748B;">เลือกวิธีการแบ่งข้อสอบก่อนเข้าทำ</span>
              </div>
              <h3 style="margin:0;font-size:1.05rem;color:#0F172A;">${escapeHtml(catName)}</h3>
            </div>
            <button type="button" class="mx-modal-close" aria-label="ปิด">✕</button>
          </div>
          <div class="mx-modal-body">
            <div class="mx-segmented" role="tablist" aria-label="เลือกรูปแบบการแสดงข้อสอบ" style="align-self:flex-start;">
              <button type="button" role="tab" aria-selected="${activeTab === 'bySet'}" class="mx-seg-btn ${activeTab === 'bySet' ? 'active' : ''}" data-pk-tab="bySet">ตามชุดข้อสอบ</button>
              <button type="button" role="tab" aria-selected="${activeTab === 'bySubtopic'}" class="mx-seg-btn ${activeTab === 'bySubtopic' ? 'active' : ''}" data-pk-tab="bySubtopic">ตามเรื่องย่อย (${Math.max(0, subOptions.length - 1)})</button>
            </div>
            <input type="search" class="mx-search-input" aria-label="ค้นหาชุดฝึก" placeholder="ค้นหาแนวข้อสอบหรือหัวข้อย่อย…">
            <div class="mx-examtype-list" style="margin-top:4px;max-height:56vh;overflow-y:auto;padding-right:2px;">
              ${currentOptions.map((opt, i) => `
                <button type="button" class="mx-examtype-card ${i===0?'mx-combined':''}" data-pk-opt="${i}">
                  <div style="min-width:0;flex:1;">
                    <div class="mx-examtype-title">${escapeHtml(opt.title)}</div>
                    <div class="mx-examtype-sub">${escapeHtml(opt.sub)}</div>
                  </div>
                  <span class="mx-examtype-count">${opt.questions.length} ข้อ →</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      backdrop.querySelector('[type=search]').oninput = event => {
        const term = event.target.value.trim().toLowerCase();
        backdrop.querySelectorAll('[data-pk-opt]').forEach(btn => {
          btn.hidden = !currentOptions[Number(btn.dataset.pkOpt)].title.toLowerCase().includes(term);
        });
      };
      backdrop.querySelector('.mx-modal-close')?.addEventListener('click', closeMaxUpModal);
      backdrop.querySelectorAll('[data-pk-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeTab = btn.dataset.pkTab;
          renderPicker();
        });
      });
      backdrop.querySelectorAll('[data-pk-opt]').forEach(btn => {
        btn.addEventListener('click', () => {
          const opt = currentOptions[parseInt(btn.dataset.pkOpt, 10)];
          if (!opt) return;
          closeMaxUpModal();
          const title = opt.id === '__all__' ? catName : `${catName} (${opt.title})`;
          launchTopicSubsetQuiz(catName, trackLabel, opt.questions, title, 'practice');
        });
      });
      renderMathIn(backdrop);
    }

    backdrop.addEventListener('click', e => { if (e.target === backdrop) closeMaxUpModal(); });
    document.body.appendChild(backdrop);
    renderPicker();
  }

  function openTopicDetailModal(catName, meta) {
    closeMaxUpModal();
    const trackLabel = (meta && meta.track) || 'วิทยาศาสตร์';
    const sk = getSubjectKey(trackLabel);
    const lvLabel = getTopicLevelGroup(meta);
    const subs = getSubtopicsForCategory(catName, trackLabel);
    const qCount = ((window.QUIZ_OFFLINE_QUESTIONS || {})[catName] || []).length;

    const backdrop = document.createElement('div');
    backdrop.id = 'maxupModalBackdrop';
    backdrop.className = 'mx-modal-backdrop';
    backdrop.innerHTML = `
      <div class="mx-modal-box" role="dialog" aria-modal="true">
        <div class="mx-modal-head">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span class="mx-subj-badge ${sk}">${escapeHtml(trackLabel)} · ${escapeHtml(lvLabel)}</span>
              <span style="font-size:0.75rem;color:#64748B;">${qCount} ข้อในคลัง</span>
            </div>
            <h3 style="margin:0;font-size:1.05rem;color:#0F172A;">${escapeHtml(catName)}</h3>
          </div>
          <button type="button" class="mx-modal-close" aria-label="ปิด">✕</button>
        </div>
        <div class="mx-modal-body">
          <div style="font-size:0.84rem;font-weight:700;color:#475569;">เนื้อหาและหัวข้อย่อยที่เรียนในบทนี้ (${subs.length} หัวข้อ):</div>
          ${subs.length
            ? `<ol class="mx-subtopic-list">${subs.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`
            : '<div style="font-size:0.84rem;color:#64748B;">ยังไม่มีรายการหัวข้อย่อยเพิ่มเติม</div>'}
          ${qCount > 0 ? `<button type="button" class="mx-sim-cta" id="mxModalStartTopicBtn" style="margin-top:8px;">เลือกประเภทข้อสอบบทนี้ (${qCount} ข้อ)</button>` : ''}
        </div>
      </div>
    `;
    backdrop.addEventListener('click', e => { if (e.target === backdrop) closeMaxUpModal(); });
    backdrop.querySelector('.mx-modal-close')?.addEventListener('click', closeMaxUpModal);
    backdrop.querySelector('#mxModalStartTopicBtn')?.addEventListener('click', () => {
      openTopicExamTypeModal(catName, trackLabel);
    });
    document.body.appendChild(backdrop);
    renderMathIn(backdrop);
  }

  function openSyllabusModal() {
    closeMaxUpModal();
    const categories = new Map(getCategories().map(cat => [cat.topicId, cat.name]));
    const syllabus = window.MAXUPS_SYLLABUS || [];
    const qMap = window.QUIZ_OFFLINE_QUESTIONS || {};
    let modalSubj = SUBJECTS_ONLY.includes(selectedSubject) ? selectedSubject : 'ALL';
    let modalLv = selectedLevel;

    const backdrop = document.createElement('div');
    backdrop.id = 'maxupModalBackdrop';
    backdrop.className = 'mx-modal-backdrop';

    function renderBody() {
      const filtered = syllabus.filter(item =>
        (modalSubj === 'ALL' || item.track === modalSubj) &&
        (modalLv === 'ALL' || item.levelGroup === modalLv)
      );
      backdrop.innerHTML = `
        <div class="mx-modal-box" role="dialog" aria-modal="true" style="max-width:780px;">
          <div class="mx-modal-head">
            <div>
              <h3 style="margin:0;font-size:1.08rem;color:#001B48;">โครงสร้างหลักสูตร MaxUp Academy</h3>
              <div style="font-size:0.78rem;color:#64748B;margin-top:2px;">คลิกที่แต่ละเรื่องเพื่อดูหัวข้อย่อยที่เรียนทั้งหมด (${filtered.length} เรื่อง)</div>
            </div>
            <button type="button" class="mx-modal-close" aria-label="ปิด">✕</button>
          </div>
          <div class="mx-modal-body">
            <div class="mx-sim-pills">
              ${['ALL', ...SUBJECTS_ONLY].map(s => {
                const sk = s === 'ALL' ? '' : getSubjectKey(s);
                return `
                  <button type="button" class="mx-sim-pill ${modalSubj === s ? 'active' : ''}" data-syl-subj="${escapeHtml(s)}" ${sk ? `data-subj-key="${sk}"` : ''}>
                    <span class="mx-subj-dot" ${sk ? `data-subj="${sk}"` : ''}></span>
                    <span>${s === 'ALL' ? 'ทุกวิชา' : escapeHtml(s)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <div class="mx-segmented" style="align-self:flex-start;">
              ${LEVEL_ORDER.map(lv => `
                <button type="button" class="mx-seg-btn ${modalLv === lv ? 'active' : ''}" data-syl-lv="${escapeHtml(lv)}">
                  ${lv === 'ALL' ? 'ทั้งหมด' : escapeHtml(lv)}
                </button>
              `).join('')}
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
              ${filtered.map(item => {
                const sk = getSubjectKey(item.track);
                const category = categories.get(item.topicId);
                const qCount = (qMap[category] || []).length;
                let badgeHtml = '';
                if (modalSubj === 'ALL' && modalLv === 'ALL') {
                  badgeHtml = `<span class="mx-subj-badge ${sk}">${escapeHtml(item.track)} · ${escapeHtml(item.levelGroup)}</span>`;
                } else if (modalSubj !== 'ALL' && modalLv === 'ALL') {
                  badgeHtml = `<span class="mx-subj-badge ${sk}">${escapeHtml(item.levelGroup)}</span>`;
                } else if (modalSubj === 'ALL' && modalLv !== 'ALL') {
                  badgeHtml = `<span class="mx-subj-badge ${sk}">${escapeHtml(item.track)}</span>`;
                } else {
                  badgeHtml = `<span class="mx-subj-dot" data-subj="${sk}"></span>`;
                }
                return `
                  <details class="mx-syl-chapter-card">
                    <summary>
                      <span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        ${badgeHtml}
                        <span>${escapeHtml(item.topicName)}</span>
                      </span>
                      <span style="font-size:0.75rem;color:#64748B;white-space:nowrap;">${item.subtopics.length} หัวข้อ · ${qCount} ข้อ ▼</span>
                    </summary>
                    <div style="margin-top:10px;padding-top:10px;border-top:1px dashed #E2E8F0;">
                      <ol class="mx-subtopic-list">
                        ${item.subtopics.map(sub => `<li>${escapeHtml(sub)}</li>`).join('')}
                      </ol>
                      ${qCount > 0 ? `<button type="button" class="mx-card-syllabus-btn" data-syl-start="${escapeHtml(category)}" data-syl-track="${escapeHtml(item.track)}" style="margin-top:10px;padding:6px 14px;font-size:0.8rem;">เลือกข้อสอบบทนี้ (${qCount} ข้อ) →</button>` : ''}
                    </div>
                  </details>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      backdrop.querySelector('.mx-modal-close')?.addEventListener('click', closeMaxUpModal);
      backdrop.querySelectorAll('[data-syl-subj]').forEach(btn => {
        btn.addEventListener('click', () => { modalSubj = btn.dataset.sylSubj; renderBody(); });
      });
      backdrop.querySelectorAll('[data-syl-lv]').forEach(btn => {
        btn.addEventListener('click', () => { modalLv = btn.dataset.sylLv; renderBody(); });
      });
      backdrop.querySelectorAll('[data-syl-start]').forEach(btn => {
        btn.addEventListener('click', () => {
          openTopicExamTypeModal(btn.dataset.sylStart, btn.dataset.sylTrack);
        });
      });
      renderMathIn(backdrop);
    }

    backdrop.addEventListener('click', e => { if (e.target === backdrop) closeMaxUpModal(); });
    renderBody();
    document.body.appendChild(backdrop);
  }

  function openAdminPresetsModal(initialEditId = null) {
    if (!isCurrentUserAdmin()) {
      if (typeof window.showToast === 'function') window.showToast('สิทธิ์ผู้ดูแลระบบ (Admin) เท่านั้น');
      return;
    }
    closeMaxUpModal();
    const backdrop = document.createElement('div');
    backdrop.id = 'maxupModalBackdrop';
    backdrop.className = 'mx-modal-backdrop';

    const openedDirect = initialEditId !== null;
    let viewMode = initialEditId !== null ? 'edit' : 'list';
    let editingIndex = -1;

    // Draft object + Question Picker filter state
    let draft = null;
    const qFilter = {
      subject: 'ALL',
      level: 'ALL',
      source: 'ALL',
      topic: 'ALL',
      search: '',
      onlySelected: false,
      limit: 60
    };

    function createDraftFromPreset(preset) {
      if (!preset) {
        return {
          id: 'preset_' + Date.now(),
          title: '',
          desc: '',
          badge: 'ชุดแนะนำ',
          selectionMode: 'custom',
          questionIds: [],
          subject: 'ALL',
          level: 'ALL',
          source: 'ALL',
          topics: [],
          count: 15,
          mode: 'practice',
          order: 'original',
          timerMins: 30,
          visible: true
        };
      }
      return {
        id: preset.id || ('preset_' + Date.now()),
        title: preset.title || '',
        desc: preset.desc || '',
        badge: preset.badge || 'ชุดแนะนำ',
        selectionMode: preset.selectionMode === 'custom' ? 'custom' : 'auto',
        questionIds: Array.isArray(preset.questionIds) ? preset.questionIds.slice() : [],
        subject: preset.subject || 'ALL',
        level: preset.level || 'ALL',
        source: preset.source || 'ALL',
        topics: Array.isArray(preset.topics) ? preset.topics.slice() : [],
        count: parseInt(preset.count, 10) || 20,
        mode: preset.mode === 'exam' ? 'exam' : 'practice',
        order: preset.order === 'shuffle' ? 'shuffle' : 'original',
        timerMins: parseInt(preset.timerMins, 10) || 30,
        visible: preset.visible !== false
      };
    }

    function openDraftEditor(editId) {
      if (editId === '__NEW__' || !editId) {
        editingIndex = -1;
        draft = createDraftFromPreset(null);
      } else {
        editingIndex = (adminConfig.presets || []).findIndex(p => p.id === editId);
        draft = createDraftFromPreset(editingIndex >= 0 ? adminConfig.presets[editingIndex] : null);
      }
      qFilter.subject = SUBJECTS_ONLY.includes(draft.subject) ? draft.subject : 'ALL';
      qFilter.level = draft.level === 'ม.ต้น' || draft.level === 'ม.ปลาย' ? draft.level : 'ALL';
      qFilter.source = draft.source || 'ALL';
      qFilter.topic = 'ALL';
      qFilter.search = '';
      qFilter.onlySelected = false;
      qFilter.limit = 60;
      viewMode = 'edit';
    }

    if (initialEditId !== null) {
      openDraftEditor(initialEditId);
    }

    function getFilteredQuestionsForPicker(allList, selectedSet) {
      const term = qFilter.search.trim().toLowerCase();
      return allList.filter(it => {
        if (qFilter.onlySelected && !selectedSet.has(it.id)) return false;
        if (qFilter.subject !== 'ALL' && it.track !== qFilter.subject) return false;
        if (qFilter.level !== 'ALL' && it.levelGroup !== qFilter.level) return false;
        if (qFilter.source !== 'ALL' && it.source !== qFilter.source) return false;
        if (qFilter.topic !== 'ALL' && it.topic !== qFilter.topic) return false;
        if (term) {
          const hay = `${it.id} ${it.topic} ${it.q.subtopic || ''} ${it.q.question || ''}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      });
    }

    function renderEditView() {
      const { allList } = buildAllQuestionsLookup();
      const selectedSet = new Set(draft.questionIds.map(String));
      const availableTopics = getCategories().filter(c => {
        const okSubj = qFilter.subject === 'ALL' || c.track === qFilter.subject;
        const okLv = qFilter.level === 'ALL' || getTopicLevelGroup(c) === qFilter.level;
        return okSubj && okLv;
      });
      if (qFilter.topic !== 'ALL' && !availableTopics.some(c => c.name === qFilter.topic)) {
        qFilter.topic = 'ALL';
      }

      const filteredQs = getFilteredQuestionsForPicker(allList, selectedSet);
      const shownQs = filteredQs.slice(0, qFilter.limit);

      const autoTopics = getCategories().filter(c => {
        const okSubj = draft.subject === 'ALL' || c.track === draft.subject;
        const okLv = draft.level === 'ALL' || getTopicLevelGroup(c) === draft.level;
        return okSubj && okLv;
      });
      const autoSelectedTopics = new Set(draft.topics || []);

      backdrop.innerHTML = `
        <div class="mx-modal-box" role="dialog" aria-modal="true" style="max-width:860px;">
          <div class="mx-modal-head">
            <div style="display:flex;align-items:center;gap:10px;">
              ${!openedDirect ? `<button type="button" class="mx-sim-mini-btn" id="mxAdmBackToListBtn">← กลับ</button>` : ''}
              <div>
                <h3 style="margin:0;font-size:1.06rem;color:#001B48;">${editingIndex >= 0 ? 'แก้ไขชุดข้อสอบแนะนำ' : 'สร้างชุดข้อสอบแนะนำใหม่'}</h3>
                <div style="font-size:0.76rem;color:#64748B;">กำหนดรายละเอียดและเลือกข้อสอบทีละข้อหรือตามชุดเรื่องได้ละเอียด</div>
              </div>
            </div>
            <button type="button" class="mx-modal-close" aria-label="ปิด">✕</button>
          </div>
          <div class="mx-modal-body">
            <!-- Section 1: Metadata -->
            <div class="mx-admin-form" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));">
              <label>ชื่อชุดข้อสอบ *
                <input type="text" id="mxAdmDraftTitle" value="${escapeHtml(draft.title)}" placeholder="เช่น ติวเข้มวงกลม & พีทาโกรัส">
              </label>
              <label>ป้ายกำกับ (Badge)
                <input type="text" id="mxAdmDraftBadge" value="${escapeHtml(draft.badge)}" placeholder="เช่น แนะนำสัปดาห์นี้">
              </label>
              <label>รูปแบบการทำ
                <select id="mxAdmDraftMode">
                  <option value="practice" ${draft.mode === 'practice' ? 'selected' : ''}>ฝึกฝน (เฉลยทีละข้อ)</option>
                  <option value="exam" ${draft.mode === 'exam' ? 'selected' : ''}>จับเวลาสอบ</option>
                </select>
              </label>
              <label>เวลาสอบ (นาที)
                <input type="number" id="mxAdmDraftTimer" min="5" max="180" value="${draft.timerMins}">
              </label>
              <label style="grid-column:span 2;">คำอธิบายสั้นๆ
                <input type="text" id="mxAdmDraftDesc" value="${escapeHtml(draft.desc)}" placeholder="อธิบายเป้าหมายของชุดข้อสอบนี้ให้นักเรียนเห็น">
              </label>
              <label>ลำดับข้อสอบ
                <select id="mxAdmDraftOrder">
                  <option value="original" ${draft.order === 'original' ? 'selected' : ''}>เรียงตามลำดับที่เลือก</option>
                  <option value="shuffle" ${draft.order === 'shuffle' ? 'selected' : ''}>สุ่มลำดับข้อทุกครั้ง</option>
                </select>
              </label>
            </div>

            <!-- Section 2: Selection Mode Switch -->
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
              <span style="font-size:0.86rem;font-weight:700;color:#001B48;">วิธีเลือกข้อสอบเข้าชุดแนะนำ:</span>
              <div class="mx-segmented">
                <button type="button" class="mx-seg-btn ${draft.selectionMode === 'custom' ? 'active' : ''}" data-adm-selmode="custom">เลือกเจาะจงรายข้อ / รายชุด</button>
                <button type="button" class="mx-seg-btn ${draft.selectionMode === 'auto' ? 'active' : ''}" data-adm-selmode="auto">สุ่มอัตโนมัติตามเงื่อนไข</button>
              </div>
            </div>

            ${draft.selectionMode === 'custom' ? `
              <!-- Custom Question-by-Question Picker -->
              <div class="mx-adm-filter-grid">
                <select class="mx-select" id="mxAdmQSubj">
                  <option value="ALL" ${qFilter.subject === 'ALL' ? 'selected' : ''}>ทุกวิชา</option>
                  ${SUBJECTS_ONLY.map(s => `<option value="${s}" ${qFilter.subject === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
                <select class="mx-select" id="mxAdmQLv">
                  <option value="ALL" ${qFilter.level === 'ALL' ? 'selected' : ''}>ทุกระดับชั้น</option>
                  <option value="ม.ต้น" ${qFilter.level === 'ม.ต้น' ? 'selected' : ''}>ม.ต้น</option>
                  <option value="ม.ปลาย" ${qFilter.level === 'ม.ปลาย' ? 'selected' : ''}>ม.ปลาย</option>
                </select>
                <select class="mx-select" id="mxAdmQSrc">
                  <option value="ALL" ${qFilter.source === 'ALL' ? 'selected' : ''}>ทุกชุดข้อสอบ</option>
                  <option value="ipst" ${qFilter.source === 'ipst' ? 'selected' : ''}>สสวท.</option>
              <option value="aksorn" ${qFilter.source === 'aksorn' ? 'selected' : ''}>คลังข้อสอบ อักษรฯ</option>
                  <option value="mock" ${qFilter.source === 'mock' ? 'selected' : ''}>ข้อสอบจำลอง MaxUp</option>
                </select>
                <select class="mx-select" id="mxAdmQTopic">
                  <option value="ALL" ${qFilter.topic === 'ALL' ? 'selected' : ''}>ทุกชื่อเรื่อง (${availableTopics.length})</option>
                  ${availableTopics.map(c => `<option value="${escapeHtml(c.name)}" ${qFilter.topic === c.name ? 'selected' : ''}>${escapeHtml(c.name)} (${c.count})</option>`).join('')}
                </select>
              </div>

              <input type="text" class="mx-sim-search" id="mxAdmQSearch" placeholder="ค้นหารหัสข้อ (ID), คำในโจทย์ หรือเรื่องย่อย..." value="${escapeHtml(qFilter.search)}">

              <div class="mx-adm-selected-bar">
                <span>เลือกไว้แล้ว <strong id="mxAdmSelCount">${selectedSet.size}</strong> ข้อ · แสดงที่กรอง <strong>${filteredQs.length}</strong> ข้อ</span>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="mx-sim-mini-btn ${qFilter.onlySelected ? 'active' : ''}" id="mxAdmOnlySelBtn" style="${qFilter.onlySelected ? 'background:#0B48A1;color:#fff;border-color:#0B48A1;' : ''}">ดูเฉพาะที่เลือกไว้ (${selectedSet.size})</button>
                  <button type="button" class="mx-sim-mini-btn" id="mxAdmCheckFilteredBtn">เลือกทั้งหมดที่กรอง</button>
                  <button type="button" class="mx-sim-mini-btn" id="mxAdmUncheckFilteredBtn">ล้างที่กรอง</button>
                  <button type="button" class="mx-sim-mini-btn" id="mxAdmClearAllQBtn" style="color:#DC2626;border-color:#FECACA;">ล้างทั้งหมด</button>
                </div>
              </div>

              <div class="mx-adm-q-list" id="mxAdmQList">
                ${shownQs.length ? shownQs.map(it => {
                  const isChk = selectedSet.has(it.id);
                  const previewQ = String(it.q.question || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                  return `
                    <label class="mx-adm-q-row ${isChk ? 'checked' : ''}">
                      <input type="checkbox" data-adm-qid="${escapeHtml(it.id)}" ${isChk ? 'checked' : ''}>
                      <div style="min-width:0;flex:1;">
                        <div class="mx-adm-q-meta">
                          <span class="mx-adm-q-id">${escapeHtml(it.id)}</span>
                          <span class="mx-adm-q-tag">${escapeHtml(it.track)} · ${escapeHtml(it.levelGroup)}</span>
                          <span class="mx-adm-q-tag">${escapeHtml(it.topic)}</span>
                          ${it.q.subtopic ? `<span class="mx-adm-q-tag">${escapeHtml(it.q.subtopic)}</span>` : ''}
                        </div>
                        <div class="mx-adm-q-text">${escapeHtml(previewQ)}</div>
                      </div>
                    </label>
                  `;
                }).join('') : '<div style="text-align:center;padding:24px;color:#64748B;font-size:0.84rem;">ไม่พบข้อสอบที่ตรงกับเงื่อนไขที่กรอง</div>'}
                ${filteredQs.length > shownQs.length ? `
                  <button type="button" class="mx-sim-mini-btn" id="mxAdmLoadMoreQBtn" style="align-self:center;margin:6px 0;">แสดงเพิ่มเติมอีก (${filteredQs.length - shownQs.length} ข้อที่เหลือ)</button>
                ` : ''}
              </div>
            ` : `
              <!-- Auto Rule Multi-Topic Selector -->
              <div class="mx-adm-filter-grid">
                <select class="mx-select" id="mxAdmAutoSubj">
                  <option value="ALL" ${draft.subject === 'ALL' ? 'selected' : ''}>ทุกวิชา</option>
                  ${SUBJECTS_ONLY.map(s => `<option value="${s}" ${draft.subject === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
                <select class="mx-select" id="mxAdmAutoLv">
                  <option value="ALL" ${draft.level === 'ALL' ? 'selected' : ''}>ทุกระดับชั้น</option>
                  <option value="ม.ต้น" ${draft.level === 'ม.ต้น' ? 'selected' : ''}>ม.ต้น</option>
                  <option value="ม.ปลาย" ${draft.level === 'ม.ปลาย' ? 'selected' : ''}>ม.ปลาย</option>
                </select>
                <select class="mx-select" id="mxAdmAutoSrc">
                  <option value="ALL" ${draft.source === 'ALL' ? 'selected' : ''}>ทุกชุดข้อสอบ</option>
                  <option value="ipst" ${draft.source === 'ipst' ? 'selected' : ''}>สสวท.</option>
              <option value="aksorn" ${draft.source === 'aksorn' ? 'selected' : ''}>คลังข้อสอบ อักษรฯ</option>
                  <option value="mock" ${draft.source === 'mock' ? 'selected' : ''}>ข้อสอบจำลอง MaxUp</option>
                </select>
                <input type="number" class="mx-select" id="mxAdmAutoCount" min="1" max="200" value="${draft.count}" title="จำนวนข้อที่สุ่ม">
              </div>

              <div class="mx-adm-selected-bar">
                <span>กำหนดชื่อเรื่องเฉพาะ (${autoSelectedTopics.size === 0 ? 'รวมทุกเรื่องที่ตรงกับวิชา/ระดับ' : `เลือกไว้ ${autoSelectedTopics.size} เรื่อง`})</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="mx-sim-mini-btn" id="mxAdmAutoAllTopics">เลือกทุกเรื่อง</button>
                  <button type="button" class="mx-sim-mini-btn" id="mxAdmAutoClrTopics">ไม่เจาะจงเรื่อง (เอาทั้งหมด)</button>
                </div>
              </div>

              <div class="mx-sim-topic-grid" style="max-height:220px;">
                ${autoTopics.map(c => {
                  const chk = autoSelectedTopics.has(c.name);
                  return `
                    <label class="mx-sim-topic-item ${chk ? 'checked' : ''}">
                      <input type="checkbox" data-adm-auto-topic="${escapeHtml(c.name)}" ${chk ? 'checked' : ''}>
                      <span class="mx-sim-topic-name">${escapeHtml(c.name)}</span>
                      <span class="mx-sim-topic-meta">${c.count} ข้อ</span>
                    </label>
                  `;
                }).join('')}
              </div>
            `}

            <div style="display:flex;gap:10px;padding-top:6px;">
              <button type="button" class="mx-sim-cta" id="mxAdmSaveDraftBtn">บันทึกชุดข้อสอบแนะนำ</button>
              <button type="button" class="mx-sim-mini-btn" id="mxAdmCancelDraftBtn" style="min-height:48px;padding:0 18px;">ยกเลิก</button>
            </div>
          </div>
        </div>
      `;

      // Metadata input sync
      const syncMetaFields = () => {
        draft.title = backdrop.querySelector('#mxAdmDraftTitle')?.value || '';
        draft.badge = backdrop.querySelector('#mxAdmDraftBadge')?.value || '';
        draft.mode = backdrop.querySelector('#mxAdmDraftMode')?.value || 'practice';
        draft.timerMins = Math.max(5, parseInt(backdrop.querySelector('#mxAdmDraftTimer')?.value || '30', 10));
        draft.desc = backdrop.querySelector('#mxAdmDraftDesc')?.value || '';
        draft.order = backdrop.querySelector('#mxAdmDraftOrder')?.value || 'original';
        if (draft.selectionMode === 'auto') {
          const cEl = backdrop.querySelector('#mxAdmAutoCount');
          if (cEl) draft.count = Math.max(1, parseInt(cEl.value || '20', 10));
        }
      };

      backdrop.querySelector('.mx-modal-close')?.addEventListener('click', closeMaxUpModal);
      backdrop.querySelector('#mxAdmCancelDraftBtn')?.addEventListener('click', () => {
        if (openedDirect) closeMaxUpModal();
        else { viewMode = 'list'; renderModal(); }
      });
      backdrop.querySelector('#mxAdmBackToListBtn')?.addEventListener('click', () => {
        viewMode = 'list';
        renderModal();
      });

      backdrop.querySelectorAll('[data-adm-selmode]').forEach(btn => {
        btn.addEventListener('click', () => {
          syncMetaFields();
          draft.selectionMode = btn.dataset.admSelmode;
          renderModal();
        });
      });

      if (draft.selectionMode === 'custom') {
        backdrop.querySelector('#mxAdmQSubj')?.addEventListener('change', e => {
          syncMetaFields();
          qFilter.subject = e.target.value;
          qFilter.limit = 60;
          renderModal();
        });
        backdrop.querySelector('#mxAdmQLv')?.addEventListener('change', e => {
          syncMetaFields();
          qFilter.level = e.target.value;
          qFilter.limit = 60;
          renderModal();
        });
        backdrop.querySelector('#mxAdmQSrc')?.addEventListener('change', e => {
          syncMetaFields();
          qFilter.source = e.target.value;
          qFilter.limit = 60;
          renderModal();
        });
        backdrop.querySelector('#mxAdmQTopic')?.addEventListener('change', e => {
          syncMetaFields();
          qFilter.topic = e.target.value;
          qFilter.limit = 60;
          renderModal();
        });
        const qSearchEl = backdrop.querySelector('#mxAdmQSearch');
        if (qSearchEl) {
          qSearchEl.addEventListener('input', e => {
            syncMetaFields();
            qFilter.search = e.target.value;
            qFilter.limit = 60;
            const pos = e.target.selectionStart;
            renderModal();
            const nextEl = backdrop.querySelector('#mxAdmQSearch');
            if (nextEl) { nextEl.focus(); nextEl.setSelectionRange(pos, pos); }
          });
        }
        backdrop.querySelector('#mxAdmOnlySelBtn')?.addEventListener('click', () => {
          syncMetaFields();
          qFilter.onlySelected = !qFilter.onlySelected;
          qFilter.limit = 80;
          renderModal();
        });
        backdrop.querySelector('#mxAdmCheckFilteredBtn')?.addEventListener('click', () => {
          syncMetaFields();
          filteredQs.forEach(it => { if (!selectedSet.has(it.id)) { selectedSet.add(it.id); draft.questionIds.push(it.id); } });
          renderModal();
        });
        backdrop.querySelector('#mxAdmUncheckFilteredBtn')?.addEventListener('click', () => {
          syncMetaFields();
          const dropSet = new Set(filteredQs.map(it => it.id));
          draft.questionIds = draft.questionIds.filter(id => !dropSet.has(String(id)));
          renderModal();
        });
        backdrop.querySelector('#mxAdmClearAllQBtn')?.addEventListener('click', () => {
          syncMetaFields();
          draft.questionIds = [];
          qFilter.onlySelected = false;
          renderModal();
        });
        backdrop.querySelector('#mxAdmLoadMoreQBtn')?.addEventListener('click', () => {
          syncMetaFields();
          qFilter.limit += 80;
          renderModal();
        });
        backdrop.querySelectorAll('[data-adm-qid]').forEach(chk => {
          chk.addEventListener('change', () => {
            const qid = chk.dataset.admQid;
            const row = chk.closest('.mx-adm-q-row');
            if (chk.checked) {
              if (!draft.questionIds.includes(qid)) draft.questionIds.push(qid);
              if (row) row.classList.add('checked');
            } else {
              draft.questionIds = draft.questionIds.filter(x => String(x) !== qid);
              if (row) row.classList.remove('checked');
            }
            const cntEl = backdrop.querySelector('#mxAdmSelCount');
            if (cntEl) cntEl.textContent = String(draft.questionIds.length);
            const onlyBtn = backdrop.querySelector('#mxAdmOnlySelBtn');
            if (onlyBtn) onlyBtn.textContent = `ดูเฉพาะที่เลือกไว้ (${draft.questionIds.length})`;
          });
        });
        renderMathIn(backdrop.querySelector('#mxAdmQList'));
      } else {
        backdrop.querySelector('#mxAdmAutoSubj')?.addEventListener('change', e => {
          syncMetaFields();
          draft.subject = e.target.value;
          draft.topics = [];
          renderModal();
        });
        backdrop.querySelector('#mxAdmAutoLv')?.addEventListener('change', e => {
          syncMetaFields();
          draft.level = e.target.value;
          draft.topics = [];
          renderModal();
        });
        backdrop.querySelector('#mxAdmAutoSrc')?.addEventListener('change', e => {
          syncMetaFields();
          draft.source = e.target.value;
          renderModal();
        });
        backdrop.querySelector('#mxAdmAutoAllTopics')?.addEventListener('click', () => {
          syncMetaFields();
          draft.topics = autoTopics.map(c => c.name);
          renderModal();
        });
        backdrop.querySelector('#mxAdmAutoClrTopics')?.addEventListener('click', () => {
          syncMetaFields();
          draft.topics = [];
          renderModal();
        });
        backdrop.querySelectorAll('[data-adm-auto-topic]').forEach(chk => {
          chk.addEventListener('change', () => {
            const tname = chk.dataset.admAutoTopic;
            const set = new Set(draft.topics || []);
            if (chk.checked) set.add(tname);
            else set.delete(tname);
            draft.topics = Array.from(set);
            const item = chk.closest('.mx-sim-topic-item');
            if (item) item.classList.toggle('checked', chk.checked);
          });
        });
      }

      backdrop.querySelector('#mxAdmSaveDraftBtn')?.addEventListener('click', () => {
        syncMetaFields();
        const cleanTitle = draft.title.trim();
        if (!cleanTitle) {
          if (typeof window.showToast === 'function') window.showToast('กรุณากรอกชื่อชุดข้อสอบแนะนำ');
          backdrop.querySelector('#mxAdmDraftTitle')?.focus();
          return;
        }
        if (draft.selectionMode === 'custom' && (!draft.questionIds || !draft.questionIds.length)) {
          if (typeof window.showToast === 'function') window.showToast('กรุณาเลือกข้อสอบอย่างน้อย 1 ข้อ');
          return;
        }
        draft.title = cleanTitle;
        draft.badge = draft.badge.trim() || 'ชุดแนะนำ';
        draft.desc = draft.desc.trim() || 'ชุดข้อสอบแนะนำที่ผู้สอนจัดเตรียมไว้ให้';
        if (draft.selectionMode === 'custom') {
          draft.count = draft.questionIds.length;
        }

        if (editingIndex >= 0) {
          adminConfig.presets[editingIndex] = draft;
        } else {
          adminConfig.presets.unshift(draft);
        }
        saveAdminConfig(adminConfig);
        renderMaxUpLobby();
        if (typeof window.showToast === 'function') window.showToast('บันทึกชุดข้อสอบแนะนำเรียบร้อย');
        if (openedDirect) {
          closeMaxUpModal();
        } else {
          viewMode = 'list';
          renderModal();
        }
      });
    }

    function renderListView() {
      const presets = adminConfig.presets || [];
      backdrop.innerHTML = `
        <div class="mx-modal-box" role="dialog" aria-modal="true" style="max-width:780px;">
          <div class="mx-modal-head">
            <div>
              <h3 style="margin:0;font-size:1.08rem;color:#001B48;">ตั้งค่าชุดข้อสอบแนะนำ (Admin Studio)</h3>
              <div style="font-size:0.78rem;color:#64748B;margin-top:2px;">สร้าง แก้ไขรายข้อ จัดลำดับ หรือซ่อน/แสดงชุดข้อสอบแนะนำ</div>
            </div>
            <button type="button" class="mx-modal-close" aria-label="ปิด">✕</button>
          </div>
          <div class="mx-modal-body">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <label style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;background:#EFF6FF;border:1px solid #BFDBFE;cursor:pointer;font-size:0.84rem;font-weight:600;color:#001B48;flex:1 1 280px;">
                <input type="checkbox" id="mxAdminDefaultFeaturedChk" ${adminConfig.defaultTabFeatured ? 'checked' : ''} style="width:16px;height:16px;accent-color:#0B48A1;">
                <span>เปิดหน้าเว็บมาให้แสดงแท็บ "ชุดข้อสอบแนะนำ" ก่อนเลย</span>
              </label>
              <button type="button" class="mx-sim-mini-btn" id="mxAdmResetDefaultBtn" title="เพิ่มชุดแนะนำเริ่มต้น 3 ชุดกลับมา">คืนค่าชุดเริ่มต้น</button>
              <button type="button" class="mx-sim-cta" id="mxAdmListNewBtn" style="width:auto;padding:10px 18px;min-height:42px;background:#FF7A00;">+ สร้างชุดแนะนำใหม่</button>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;">
              ${presets.length ? presets.map((p, idx) => `
                <div class="mx-admin-preset-row ${p.visible === false ? 'is-hidden-preset' : ''}">
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:0.88rem;font-weight:700;color:#0F172A;">${escapeHtml(p.title)}</div>
                    <div style="font-size:0.75rem;color:#64748B;">${escapeHtml(p.badge || 'ชุดแนะนำ')} · ${escapeHtml(getPresetSummaryText(p))} · ${p.mode === 'exam' ? 'จับเวลา' : 'ฝึกฝน'}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                    <button type="button" class="mx-sim-mini-btn" data-adm-edit="${escapeHtml(p.id)}" style="color:#0B48A1;border-color:#BFDBFE;">แก้ไข</button>
                    <button type="button" class="mx-sim-mini-btn" data-adm-up="${idx}" ${idx === 0 ? 'disabled' : ''}>ขึ้น</button>
                    <button type="button" class="mx-sim-mini-btn" data-adm-dn="${idx}" ${idx === presets.length - 1 ? 'disabled' : ''}>ลง</button>
                    <button type="button" class="mx-sim-mini-btn" data-adm-toggle="${idx}">${p.visible === false ? 'แสดง' : 'ซ่อน'}</button>
                    <button type="button" class="mx-sim-mini-btn" data-adm-del="${idx}" style="color:#DC2626;border-color:#FECACA;">ลบ</button>
                  </div>
                </div>
              `).join('') : '<div class="mx-empty-state"><p>ยังไม่มีชุดข้อสอบแนะนำ</p></div>'}
            </div>
          </div>
        </div>
      `;

      backdrop.querySelector('.mx-modal-close')?.addEventListener('click', closeMaxUpModal);
      backdrop.querySelector('#mxAdminDefaultFeaturedChk')?.addEventListener('change', e => {
        adminConfig.defaultTabFeatured = e.target.checked;
        saveAdminConfig(adminConfig);
        renderMaxUpLobby();
      });
      backdrop.querySelector('#mxAdmResetDefaultBtn')?.addEventListener('click', () => {
        const existingIds = new Set((adminConfig.presets || []).map(p => p.id));
        DEFAULT_ADMIN_CONFIG.presets.forEach(def => {
          if (!existingIds.has(def.id)) adminConfig.presets.push(JSON.parse(JSON.stringify(def)));
        });
        saveAdminConfig(adminConfig);
        renderModal();
        renderMaxUpLobby();
      });
      backdrop.querySelector('#mxAdmListNewBtn')?.addEventListener('click', () => {
        openDraftEditor('__NEW__');
        renderModal();
      });
      backdrop.querySelectorAll('[data-adm-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          openDraftEditor(btn.dataset.admEdit);
          renderModal();
        });
      });
      backdrop.querySelectorAll('[data-adm-up]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.admUp, 10);
          if (i > 0) {
            [adminConfig.presets[i - 1], adminConfig.presets[i]] = [adminConfig.presets[i], adminConfig.presets[i - 1]];
            saveAdminConfig(adminConfig);
            renderModal();
            renderMaxUpLobby();
          }
        });
      });
      backdrop.querySelectorAll('[data-adm-dn]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.admDn, 10);
          if (i < adminConfig.presets.length - 1) {
            [adminConfig.presets[i + 1], adminConfig.presets[i]] = [adminConfig.presets[i], adminConfig.presets[i + 1]];
            saveAdminConfig(adminConfig);
            renderModal();
            renderMaxUpLobby();
          }
        });
      });
      backdrop.querySelectorAll('[data-adm-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.admToggle, 10);
          adminConfig.presets[i].visible = adminConfig.presets[i].visible === false;
          saveAdminConfig(adminConfig);
          renderModal();
          renderMaxUpLobby();
        });
      });
      backdrop.querySelectorAll('[data-adm-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.admDel, 10);
          adminConfig.presets.splice(i, 1);
          saveAdminConfig(adminConfig);
          renderModal();
          renderMaxUpLobby();
        });
      });
    }

    function renderModal() {
      if (viewMode === 'edit') renderEditView();
      else renderListView();
    }

    backdrop.addEventListener('click', e => { if (e.target === backdrop) closeMaxUpModal(); });
    document.body.appendChild(backdrop);
    renderModal();
  }

  // ========================================================================
  // 2-Step MaxUp Simulated Exam Builder (#simExamView)
  // ========================================================================
  const simState = {
    step: 1,
    subject: 'ALL',
    level: 'ALL',
    source: 'ALL',
    search: '',
    selectedTopics: new Set(),
    initializedTopics: false,
    count: 20,
    useAll: false,
    mode: 'exam',
    order: 'shuffle',
    timerMins: 30
  };

  function getSimFilteredTopics() {
    return filteredTopics(simState);
  }

  function getSimSelectedPool() {
    const topics = getSimFilteredTopics();
    const pool = [];
    topics.forEach(t => {
      if (simState.selectedTopics.has(t.name)) pool.push(...t.questions);
    });
    return pool;
  }

  function renderMaxUpSimBuilder() {
    const body = document.querySelector('#simExamView .sim-panel-body');
    if (!body) return;

    let root = document.getElementById('maxupSimBuilder');
    if (!root) {
      root = document.createElement('div');
      root.id = 'maxupSimBuilder';
      body.appendChild(root);
    }

    const headerTitle = document.querySelector('#simExamView .sim-panel-header span');
    if (headerTitle) headerTitle.textContent = 'จำลองสอบ';

    const stepTitle = document.getElementById('ccStepTitle');
    if (stepTitle) {
      stepTitle.innerHTML = simState.step === 1
        ? '<small>ขั้นที่ 1 จาก 2</small><div>เลือกวิชา ระดับชั้น และเรื่องที่ต้องการสอบ</div>'
        : '<small>ขั้นที่ 2 จาก 2</small><div>ตั้งค่าจำนวนข้อและเวลา</div>';
    }

    const filteredTopics = getSimFilteredTopics();
    if (!simState.initializedTopics) {
      simState.selectedTopics = new Set(filteredTopics.map(t => t.name));
      simState.initializedTopics = true;
    }

    const visibleTopics = filteredTopics;

    const pool = getSimSelectedPool();
    const selectedTopicCount = filteredTopics.filter(t => simState.selectedTopics.has(t.name)).length;

    if (simState.step === 1) {
      root.innerHTML = `
        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">1</span>เลือกวิชา</div>
          </div>
          <div class="mx-sim-pills">
            ${['ALL', ...SUBJECTS_ONLY].map(s => {
              const sk = s === 'ALL' ? '' : getSubjectKey(s);
              return `
                <button type="button" class="mx-sim-pill ${simState.subject === s ? 'active' : ''}" data-mx-sim-subj="${escapeHtml(s)}" ${sk ? `data-subj-key="${sk}"` : ''}>
                  <span class="mx-subj-dot" ${sk ? `data-subj="${sk}"` : ''}></span>
                  <span>${s === 'ALL' ? 'ทุกวิชา' : escapeHtml(s)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">2</span>เลือกระดับชั้น &amp; ชุดข้อสอบ</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
            <div class="mx-segmented">
              ${LEVEL_ORDER.map(lv => `
                <button type="button" class="mx-seg-btn ${simState.level === lv ? 'active' : ''}" data-mx-sim-lv="${escapeHtml(lv)}">
                  ${lv === 'ALL' ? 'ทั้งหมด' : escapeHtml(lv)}
                </button>
              `).join('')}
            </div>
            <select class="mx-select" id="mxSimSourceSelect" aria-label="เลือกชุดข้อสอบ">
              <option value="ALL" ${simState.source === 'ALL' ? 'selected' : ''}>ทุกชุดข้อสอบ</option>
              ${[...new Set((window.QUIZ_OFFLINE_DB||[]).map(getQuestionSourceBucket))].map(k=>`<option value="${escapeHtml(k)}" ${simState.source===k?'selected':''}>${escapeHtml(optionLabels[k]||k)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">3</span>เลือกเรื่องที่ต้องการสอบ</div>
            <span style="font-size:0.78rem;color:#475569;font-weight:600;">พบ ${filteredTopics.length} เรื่อง</span>
          </div>
          <div class="mx-sim-topic-toolbar">
            ${filterButton(simState.filters)}
            <input type="text" class="mx-sim-search" id="mxSimTopicSearch" placeholder="ค้นหาชื่อเรื่อง..." value="${escapeHtml(simState.search)}">
            <button type="button" class="mx-sim-mini-btn" id="mxSimSelectAllBtn">เลือกทั้งหมด</button>
            <button type="button" class="mx-sim-mini-btn" id="mxSimClearAllBtn">ล้าง</button>
          </div>
          <div class="mx-sim-topic-grid">
            ${visibleTopics.length ? visibleTopics.map(t => {
              const checked = simState.selectedTopics.has(t.name);
              return `
                <label class="mx-sim-topic-item ${checked ? 'checked' : ''}">
                  <input type="checkbox" data-mx-sim-topic="${escapeHtml(t.name)}" ${checked ? 'checked' : ''}>
                  <span class="mx-sim-topic-name">${escapeHtml(t.name)}</span>
                  <span class="mx-sim-topic-meta">${t.questions.length} ข้อ</span>
                </label>
              `;
            }).join('') : '<div style="grid-column:1/-1;text-align:center;padding:18px;color:#64748B;font-size:0.84rem;">ไม่พบเรื่องที่ตรงกับเงื่อนไขที่เลือก</div>'}
          </div>
          <div class="mx-sim-summary-bar">
            <span>เลือกแล้ว <strong>${selectedTopicCount}</strong> จาก ${filteredTopics.length} เรื่อง</span>
            <span>พร้อมสุ่ม <strong>${pool.length.toLocaleString()}</strong> ข้อ</span>
          </div>
        </div>

        <button type="button" class="mx-sim-cta" id="mxSimGoStep2Btn" ${pool.length === 0 ? 'disabled' : ''}>
          ตั้งค่าจำนวนข้อและเวลา (${pool.length.toLocaleString()} ข้อ) →
        </button>
      `;

      root.querySelectorAll('[data-mx-sim-subj]').forEach(btn => {
        btn.addEventListener('click', () => {
          simState.subject = btn.dataset.mxSimSubj;
          simState.initializedTopics = false;
          renderMaxUpSimBuilder();
        });
      });
      root.querySelectorAll('[data-mx-sim-lv]').forEach(btn => {
        btn.addEventListener('click', () => {
          simState.level = btn.dataset.mxSimLv;
          simState.initializedTopics = false;
          renderMaxUpSimBuilder();
        });
      });
      document.getElementById('mxSimSourceSelect')?.addEventListener('change', e => {
        simState.source = e.target.value;
        simState.initializedTopics = false;
        renderMaxUpSimBuilder();
      });
      renderMathIn(root);
      root.querySelector('.mx-refine').onclick = () => filterPanel(simState, filters => {
        simState.filters = filters;
        simState.initializedTopics = false;
        renderMaxUpSimBuilder();
      });
      const searchInp = document.getElementById('mxSimTopicSearch');
      if (searchInp) {
        searchInp.addEventListener('input', e => {
          simState.search = e.target.value;
          const pos = e.target.selectionStart;
          renderMaxUpSimBuilder();
          const nextInp = document.getElementById('mxSimTopicSearch');
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
        });
      }
      document.getElementById('mxSimSelectAllBtn')?.addEventListener('click', () => {
        filteredTopics.forEach(t => simState.selectedTopics.add(t.name));
        renderMaxUpSimBuilder();
      });
      document.getElementById('mxSimClearAllBtn')?.addEventListener('click', () => {
        filteredTopics.forEach(t => simState.selectedTopics.delete(t.name));
        renderMaxUpSimBuilder();
      });
      root.querySelectorAll('[data-mx-sim-topic]').forEach(chk => {
        chk.addEventListener('change', () => {
          const name = chk.dataset.mxSimTopic;
          if (chk.checked) simState.selectedTopics.add(name);
          else simState.selectedTopics.delete(name);
          renderMaxUpSimBuilder();
        });
      });
      document.getElementById('mxSimGoStep2Btn')?.addEventListener('click', () => {
        simState.step = 2;
        if (!simState.useAll && simState.count > pool.length) {
          simState.count = Math.min(20, pool.length);
        }
        renderMaxUpSimBuilder();
        window.scrollTo(0, 0);
      });
    } else {
      const effectiveCount = simState.useAll ? pool.length : Math.min(Math.max(1, simState.count), pool.length);
      const presets = [
        { count: 10, mins: 15, label: '10 ข้อ', sub: '15 นาที' },
        { count: 20, mins: 30, label: '20 ข้อ', sub: '30 นาที' },
        { count: 30, mins: 45, label: '30 ข้อ', sub: '45 นาที' },
        { count: 50, mins: 75, label: '50 ข้อ', sub: '75 นาที' },
        { count: 0, mins: Math.max(10, Math.round(pool.length * 1.5)), label: 'ทุกข้อ', sub: `${pool.length} ข้อ` }
      ];

      root.innerHTML = `
        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label">สรุปชุดข้อสอบที่เลือก</div>
            <button type="button" class="mx-sim-mini-btn" id="mxSimBackStep1Btn">← แก้ไขเรื่องที่เลือก</button>
          </div>
          <div style="font-size:0.84rem;color:#475569;line-height:1.6;">
            วิชา: <strong style="color:#0B48A1;">${simState.subject === 'ALL' ? 'ทุกวิชา' : escapeHtml(simState.subject)}</strong> ·
            ระดับชั้น: <strong style="color:#FF7A00;">${simState.level === 'ALL' ? 'ทั้งหมด' : escapeHtml(simState.level)}</strong> ·
            เลือกแล้ว <strong>${selectedTopicCount} เรื่อง</strong> (คลังพร้อมสุ่ม <strong>${pool.length} ข้อ</strong>)
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">1</span>จำนวนข้อสอบ</div>
          </div>
          <div class="mx-sim-preset-grid">
            ${presets.map(p => {
              const isAll = p.count === 0;
              const active = isAll ? simState.useAll : (!simState.useAll && simState.count === p.count);
              return `
                <button type="button" class="mx-sim-preset-btn ${active ? 'active' : ''}" data-mx-preset-count="${p.count}" data-mx-preset-mins="${p.mins}">
                  ${p.label}<small>${p.sub}</small>
                </button>
              `;
            }).join('')}
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:0.82rem;color:#475569;">
            <span>กำหนดจำนวนข้อเอง:</span>
            <input type="number" id="mxSimCustomCount" min="1" max="${pool.length}" value="${effectiveCount}" style="width:76px;padding:6px 8px;border:1px solid #CBD5E1;border-radius:8px;font-weight:700;text-align:center;">
            <span>ข้อ (สูงสุด ${pool.length} ข้อ)</span>
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">2</span>รูปแบบการทำ &amp; การเรียงข้อ</div>
          </div>
          <div class="mx-sim-pills" style="margin-bottom:10px;">
            <button type="button" class="mx-sim-pill ${simState.mode === 'exam' ? 'active' : ''}" data-mx-sim-mode="exam">โหมดสอบจริง (จับเวลา)</button>
            <button type="button" class="mx-sim-pill ${simState.mode === 'practice' ? 'active' : ''}" data-mx-sim-mode="practice">ฝึกฝนทีละข้อ (เฉลยทันที)</button>
          </div>
          <div class="mx-sim-pills">
            <button type="button" class="mx-sim-pill orange ${simState.order === 'shuffle' ? 'active' : ''}" data-mx-sim-order="shuffle">สุ่มลำดับข้อ</button>
            <button type="button" class="mx-sim-pill orange ${simState.order === 'original' ? 'active' : ''}" data-mx-sim-order="original">เรียงตามเรื่อง</button>
          </div>
        </div>

        <button type="button" class="mx-sim-cta" id="mxSimLaunchBtn">
          เริ่มจำลองสอบทันที (${effectiveCount} ข้อ)
        </button>
      `;

      document.getElementById('mxSimBackStep1Btn')?.addEventListener('click', () => {
        simState.step = 1;
        renderMaxUpSimBuilder();
      });
      root.querySelectorAll('[data-mx-preset-count]').forEach(btn => {
        btn.addEventListener('click', () => {
          const c = parseInt(btn.dataset.mxPresetCount, 10);
          simState.timerMins = parseInt(btn.dataset.mxPresetMins, 10) || 30;
          if (c === 0) simState.useAll = true;
          else { simState.useAll = false; simState.count = c; }
          renderMaxUpSimBuilder();
        });
      });
      document.getElementById('mxSimCustomCount')?.addEventListener('input', e => {
        const val = Math.max(1, Math.min(pool.length, parseInt(e.target.value, 10) || 1));
        simState.useAll = false;
        simState.count = val;
        const launchBtn = document.getElementById('mxSimLaunchBtn');
        if (launchBtn) launchBtn.textContent = `เริ่มจำลองสอบทันที (${val} ข้อ)`;
      });
      root.querySelectorAll('[data-mx-sim-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          simState.mode = btn.dataset.mxSimMode;
          renderMaxUpSimBuilder();
        });
      });
      root.querySelectorAll('[data-mx-sim-order]').forEach(btn => {
        btn.addEventListener('click', () => {
          simState.order = btn.dataset.mxSimOrder;
          renderMaxUpSimBuilder();
        });
      });
      document.getElementById('mxSimLaunchBtn')?.addEventListener('click', () => {
        const chosen = pool.slice();
        if (simState.order === 'shuffle') {
          for (let i = chosen.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
          }
        }
        const finalQs = chosen.slice(0, effectiveCount);
        const subjLabel = simState.subject === 'ALL' ? 'ทุกวิชา' : simState.subject;
        const lvLabel = simState.level === 'ALL' ? '' : ` ${simState.level}`;
        if (typeof window.closeSimExamPanel === 'function') window.closeSimExamPanel();
        if (typeof window.setAppQuizMode === 'function') window.setAppQuizMode(simState.mode);
        const subRow = document.getElementById('quizSubtopicRow');
        if (subRow) subRow.style.display = simState.mode === 'practice' ? 'flex' : 'none';
        if (typeof window.startQuizWithQuestions === 'function') {
          window.startQuizWithQuestions(finalQs, `จำลองสอบ — ${subjLabel}${lvLabel} (${finalQs.length} ข้อ)`, { skipRestore: true });
        }
        if (simState.mode === 'exam' && typeof window.startConfiguredQuizTimer === 'function') {
          window.startConfiguredQuizTimer(String(simState.timerMins), 'exam', finalQs.length);
        }
      });
    }
  }

  // ========================================================================
  // Sync Hooks: Browse, Print, Weakness & Global KaTeX Observer
  // ========================================================================
  function hookNativeViews() {
    if (window._maxupViewsHooked) return;
    window._maxupViewsHooked = true;

    // Sync Lobby Admin state (Featured Presets edit/delete buttons) on login/logout
    const origUpdateAdminUI = window.updateLobbyAdminUI;
    if (typeof origUpdateAdminUI === 'function') {
      window.updateLobbyAdminUI = function () {
        origUpdateAdminUI.apply(this, arguments);
        renderMaxUpLobby();
      };
    }

    const origOpenSim = window.openSimExamPanel;
    if (typeof origOpenSim === 'function') {
      window.openSimExamPanel = function () {
        origOpenSim.apply(this, arguments);
        simState.step = 1;
        simState.subject = SUBJECTS_ONLY.includes(selectedSubject) ? selectedSubject : 'ALL';
        simState.level = selectedLevel;
        simState.source = studyFilters.sourceGroup || 'ALL';
        simState.filters = { ...studyFilters, sourceGroup: '' };
        simState.search = searchQuery;
        simState.initializedTopics = false;
        renderMaxUpSimBuilder();
      };
    }

    const backBtn = document.querySelector('#simExamView .back-home-btn');
    if (backBtn) {
      backBtn.onclick = function () {
        if (simState.step === 2) {
          simState.step = 1;
          renderMaxUpSimBuilder();
        } else if (typeof window.closeSimExamPanel === 'function') {
          window.closeSimExamPanel();
        }
      };
    }

    // Sync คลังข้อสอบ (Browse) with currently selected Lobby subject & level
    const origSwitchMode = window.switchAppMode;
    if (typeof origSwitchMode === 'function') {
      window.switchAppMode = function (mode) {
        origSwitchMode.apply(this, arguments);
        if (mode === 'browse') {
          const trackSel = document.getElementById('browseTrackFilter');
          const levelSel = document.getElementById('browseLevelFilter');
          const activeSubj = SUBJECTS_ONLY.includes(selectedSubject) ? selectedSubject : 'all';
          const activeLv = selectedLevel === 'ม.ต้น' || selectedLevel === 'ม.ปลาย' ? selectedLevel : 'all';
          let changed = false;
          if (trackSel && trackSel.value !== activeSubj) {
            trackSel.value = activeSubj;
            changed = true;
          }
          if (levelSel && levelSel.value !== activeLv) {
            levelSel.value = activeLv;
            changed = true;
          }
          if (changed && typeof window.onBrowseTrackChange === 'function') {
            window.onBrowseTrackChange();
          }
          setTimeout(() => renderMathIn(document.getElementById('browseContainer')), 80);
        }
      };
    }

    // MaxUp Print Studio (v8): Modular Cover, Intro, Questions, Answer Sheet, Key Summary & Solutions
    const printState = {
      subject: 'ALL',
      level: 'ALL',
      source: 'ALL',
      search: '',
      selectedTopics: new Set(),
      initializedTopics: false,
      count: 20,
      useAll: false,
      fontSize: '11',
      customTitle: '',
      customCourseTag: '',
      introNote: 'คำชี้แจง: เลือกคำตอบที่ถูกต้องที่สุดเพียงข้อเดียวสำหรับข้อปรนัย และเขียนคำตอบลงในช่องสำหรับข้อเขียน',
      sections: {
        cover: true,
        intro: true,
        questions: true,
        workspace: false,
        answerSheet: true,
        summaryKey: false,
        solutions: false
      }
    };

    function getPrintBuilderTopics() {
      return filteredTopics(printState);
    }

    function resolvePrintImageUrl(rawUrl) {
      const s = String(rawUrl || '').trim();
      if (!s) return '';
      if (typeof window.normalizeImageUrl === 'function') {
        const norm = window.normalizeImageUrl(s);
        if (norm) return norm;
      }
      if (window.MAXUPS_FIGURE_IDS && window.MAXUPS_FIGURE_IDS[s]) {
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(window.MAXUPS_FIGURE_IDS[s])}&sz=w1600`;
      }
      const m = s.match(/\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,})/i)
        || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/i)
        || s.match(/googleusercontent\.com\/d\/([A-Za-z0-9_-]{10,})/i);
      return m ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(m[1])}&sz=w1600` : s;
    }

    function formatPrintTextHtml(raw, options = {}) {
      const grid=Study.table(raw,value=>formatPrintTextHtml(value,options));
      if(grid)return grid;
      raw=Study.normalize(raw);
      if (raw == null || raw === '') return '';
      const inline = !!options.inline;
      const stripEmojis = options.stripEmojis !== false;

      let s = String(raw)
        .replace(/^\[RICH\]\s*/i, '')
        .replace(/\r\n|\r/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
        .replace(/<\/div>\s*<div[^>]*>/gi, '\n')
        .replace(/<li[^>]*>/gi, '\n• ')
        .replace(/<\/li>/gi, '');

      const mathRegex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g;
      const parts = s.split(mathRegex);
      const html = parts.map((part, idx) => {
        if (idx % 2 === 1) return escapeHtml(part);
        let clean = part.replace(/<(?!\/?(?:b|strong|i|em|u|sub|sup)\b)[^>]+>/gi, '');
        if (stripEmojis) {
          clean = clean.replace(/[\u2705\u{1F4A1}\u{1F3AF}\u{1F50D}\u{1F4D6}\u{1F4CC}\u2728\u26A1\u{1F3C6}\u{1F4DD}\u{1F6A9}\u26A0\uFE0F\u{1F525}\u2B50\u{1F31F}]/gu, '');
        }
        clean = escapeHtml(clean)
          .replace(/&lt;(\/?(?:b|strong|i|em|u|sub|sup))&gt;/gi, '<$1>')
          .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
        return clean;
      }).join('');

      const lines = html.split('\n').map(l => l.trim());
      if (inline) {
        return lines.filter(Boolean).join(' ');
      }
      const blocks = [];
      lines.forEach(line => {
        if (!line) {
          if (blocks.length && blocks[blocks.length - 1] !== '<div class="mx-pr-spacer"></div>') {
            blocks.push('<div class="mx-pr-spacer"></div>');
          }
          return;
        }
        if (/^(?:•|-|\*)\s+/.test(line)) {
          const itemBody = line.replace(/^(?:•|-|\*)\s+/, '').trim();
          blocks.push(`<div class="mx-pr-bullet"><span class="mx-pr-bullet-dot">•</span><span>${itemBody}</span></div>`);
        } else {
          blocks.push(`<div class="mx-pr-line">${line}</div>`);
        }
      });
      while (blocks.length && blocks[blocks.length - 1] === '<div class="mx-pr-spacer"></div>') blocks.pop();
      return blocks.join('');
    }

    function formatStructuredSolutionHtml(expRaw, q, ansBody) {
      const topicText = `${q.category || 'ทั่วไป'}${q.subtopic ? ` (${q.subtopic})` : ''}`;
      const ansBoxHtml = `
        <div class="mx-pr-ans-box">
          <div class="mx-pr-ans-topic"><strong>เรื่อง:</strong> ${formatPrintTextHtml(topicText, { inline: true })}</div>
          <div class="mx-pr-ans-val"><strong>คำตอบ:</strong> ${formatPrintTextHtml(ansBody, { inline: true })}</div>
        </div>
      `;

      const normalized = String(expRaw || '')
        .replace(/^\[RICH\]\s*/i, '')
        .replace(/\r\n|\r/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
        .trim();

      const headerDefs = [
        { key: 'answer', re: /(?:✅\s*)?คำตอบที่ถูกต้อง\s*:?/i },
        { key: 'bg', re: /(?:💡\s*)?(?:Background|ทฤษฎีที่เกี่ยวข้อง|หลักการสำคัญ)\s*:?/i },
        { key: 'why', re: /(?:🎯\s*)?(?:ทำไมข้อนี้ถึงถูก|วิธีคิดและเหตุผล|วิธีคิด|แนวคิด)\s*:?/i },
        { key: 'wrong', re: /(?:🔍\s*)?(?:ข้ออื่นผิดเพราะอะไร|วิเคราะห์ตัวเลือกอื่น)\s*:?/i },
        { key: 'ref', re: /(?:(?:📖|📚)\s*)?(?:Guideline\s*อ้างอิง|แนวทางเวชปฏิบัติ\s*อ้างอิง|ทฤษฎี\s*\/\s*สูตรอ้างอิง|ทฤษฎีและหลักการอ้างอิง|แหล่งอ้างอิง)\s*:?/i },
        { key: 'tip', re: /(?:(?:📌|💡)\s*)?(?:สรุปจุดจำก่อนสอบ|จุดจำก่อนสอบ|พี่แนะนำ|เทคนิคลัด|High-yield summary)\s*:?/i }
      ];

      const splitPattern = /((?:✅\s*)?คำตอบที่ถูกต้อง\s*:?|(?:💡\s*)?(?:Background|ทฤษฎีที่เกี่ยวข้อง|หลักการสำคัญ)\s*:?|(?:🎯\s*)?(?:ทำไมข้อนี้ถึงถูก|วิธีคิดและเหตุผล|วิธีคิด|แนวคิด)\s*:?|(?:🔍\s*)?(?:ข้ออื่นผิดเพราะอะไร|วิเคราะห์ตัวเลือกอื่น)\s*:?|(?:(?:📖|📚)\s*)?(?:Guideline\s*อ้างอิง|แนวทางเวชปฏิบัติ\s*อ้างอิง|ทฤษฎี\s*\/\s*สูตรอ้างอิง|ทฤษฎีและหลักการอ้างอิง|แหล่งอ้างอิง)\s*:?|(?:(?:📌|💡)\s*)?(?:สรุปจุดจำก่อนสอบ|จุดจำก่อนสอบ|พี่แนะนำ|เทคนิคลัด|High-yield summary)\s*:?)/gi;

      const matches = Array.from(normalized.matchAll(splitPattern));
      let bodyHtml = '';

      if (!matches.length) {
        bodyHtml = `<div class="mx-pr-sol-exp">${formatPrintTextHtml(normalized || 'ไม่มีคำอธิบายเพิ่มเติม')}</div>`;
      } else {
        const chunks = [];
        if (matches[0].index > 0) {
          const lead = normalized.slice(0, matches[0].index).trim();
          if (lead) chunks.push(`<div class="mx-pr-sol-exp">${formatPrintTextHtml(lead)}</div>`);
        }
        matches.forEach((m, i) => {
          const start = m.index + m[0].length;
          const end = (i + 1 < matches.length) ? matches[i + 1].index : normalized.length;
          const content = normalized.slice(start, end).trim();
          if (!content) return;
          const matchedHeader = headerDefs.find(h => h.re.test(m[0]));
          const kind = matchedHeader ? matchedHeader.key : 'why';
          if (kind === 'answer') return; // Already rendered in official Green Answer Callout
          if (kind === 'tip') {
            chunks.push(`
              <div class="mx-pr-tip-box">
                <div class="mx-pr-tip-title">พี่แนะนำ · จุดจำก่อนสอบ</div>
                <div>${formatPrintTextHtml(content)}</div>
              </div>
            `);
            return;
          }
          const headingLabel = {
            bg: 'หลักการและทฤษฎีสำคัญ',
            why: 'วิธีคิดและเหตุผล',
            wrong: 'วิเคราะห์ตัวเลือกอื่น',
            ref: 'ทฤษฎีและสูตรอ้างอิง'
          }[kind] || 'วิธีคิดและเหตุผล';
          chunks.push(`
            <div class="mx-pr-step-block">
              <div class="mx-pr-step-head">${headingLabel}</div>
              <div class="mx-pr-sol-exp">${formatPrintTextHtml(content)}</div>
            </div>
          `);
        });
        bodyHtml = chunks.join('') || `<div class="mx-pr-sol-exp">${formatPrintTextHtml(normalized)}</div>`;
      }

      const ansImgUrl = resolvePrintImageUrl(q.answerImage || '');
      const ansImgHtml = ansImgUrl ? `<div class="mx-pr-img-wrap"><img src="${escapeHtml(ansImgUrl)}" alt=""></div>` : '';
      return `${ansBoxHtml}${bodyHtml}${ansImgHtml}`;
    }

    function buildMaxUpPrintDocumentHtml(questions, opts) {
      const letters = ['ก', 'ข', 'ค', 'ง', 'จ'];
      const stripChoicePrefix = txt => String(txt || '').replace(/^(?:[กขคงจ]\.|[1-5]\.|[A-Ea-e]\.)\s*/i, '').trim();

      const docTitle = opts.docTitle;
      const courseTag = opts.courseTag;
      const code = escapeHtml(opts.code);
      const sec = opts.sections;

      // Summarize unique topics & subtopics included in selected questions
      const topicSummary = new Map();
      questions.forEach(q => {
        const cat = q.category || 'ทั่วไป';
        if (!topicSummary.has(cat)) topicSummary.set(cat, { count: 0, subs: new Set() });
        const entry = topicSummary.get(cat);
        entry.count++;
        if (q.subtopic) entry.subs.add(q.subtopic);
      });

      const editionLabel = (sec.questions && sec.solutions)
        ? 'ฉบับสมบูรณ์ (ข้อสอบ + เฉลยละเอียด)'
        : (sec.solutions ? 'ฉบับเฉลยละเอียด (Solution Edition)' : 'ฉบับฝึกทำข้อสอบ (Student Edition)');

      let coverHtml = '';
      if (sec.cover) {
        coverHtml = `
          <section class="mx-pr-cover">
            <div class="mx-pr-cover-top">
              <div class="mx-pr-cover-logo-box">
                <img src="assets/brand/maxup-tight.png" alt="MaxUp Academy">
              </div>
              <div class="mx-pr-cover-top-right">
                <span class="mx-pr-cover-tag">${escapeHtml(courseTag)}</span>
                <span class="mx-pr-cover-edition">${escapeHtml(editionLabel)}</span>
              </div>
            </div>
            <div class="mx-pr-cover-accent-line"></div>
            <div class="mx-pr-cover-center">
              <div class="mx-pr-cover-kicker">MAXUPS &nbsp; / &nbsp; EXAM SERIES &nbsp; • &nbsp; ${code}</div>
              <h1 class="mx-pr-cover-title">${escapeHtml(docTitle)}</h1>
              ${Study.qr(questions)||'<div class="mx-orbit" aria-hidden="true"><i></i><i></i><i></i><b>∑</b></div>'}
              <div class="mx-pr-cover-meta">
                <div class="mx-pr-cover-stat"><small>จำนวนข้อสอบ</small><strong>${questions.length} ข้อ</strong></div>
                <div class="mx-pr-cover-stat"><small>ครอบคลุมบทเรียน</small><strong>${topicSummary.size} เรื่อง</strong></div>
                <div class="mx-pr-cover-stat"><small>เวลาสอบ</small><strong>${opts.minutes} นาที</strong></div>
              </div>
            </div>
            <div class="mx-pr-cover-bottom-wrap">
              <div class="mx-pr-cover-bottom">
                <div><span>ชื่อ-นามสกุล:</span><span class="mx-pr-fill-line"></span></div>
                <div><span>ระดับชั้น / ห้อง:</span><span class="mx-pr-fill-line"></span></div>
                <div><span>คะแนน:</span><span class="mx-pr-fill-score">/ ${questions.length}</span></div>
              </div>
              <div class="mx-pr-cover-footer">MaxUp Academy — Mathematics &amp; Science Learning Center</div>
            </div>
          </section>
        `;
      }

      let bodyChunks = [];

      if (sec.intro) {
        const rowsHtml = Array.from(topicSummary.entries()).map(([tname, info], i) => {
          const subPreview = Array.from(info.subs).slice(0, 4).join(' · ') || '-';
          return `<tr>
            <td style="text-align:center;">${i + 1}</td>
            <td><strong>${formatPrintTextHtml(tname, { inline: true })}</strong></td>
            <td>${formatPrintTextHtml(subPreview, { inline: true })}</td>
            <td style="text-align:center;">${info.count} ข้อ</td>
          </tr>`;
        }).join('');
        bodyChunks.push(`
          <section>
            <h2 class="mx-pr-section-h2">ส่วนนำและคำชี้แจง</h2>
            <div class="mx-pr-intro-box">${formatPrintTextHtml(opts.introNote)}</div>
            <table class="mx-pr-topic-table">
              <colgroup>
                <col style="width:34px;">
                <col style="width:28%;">
                <col style="width:auto;">
                <col style="width:62px;">
              </colgroup>
              <thead><tr><th style="text-align:center;">#</th><th>ชื่อเรื่อง</th><th>หัวข้อย่อยที่ครอบคลุม</th><th style="text-align:center;">จำนวน</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </section>
        `);
      }

      if (sec.questions) {
        const qItemsHtml = questions.map((q, idx) => {
          const choices = Array.isArray(q.choices) ? q.choices : [];
          const choicesMarkup = choices.length ? `
            <div class="mx-pr-choices">
              ${choices.map((ch, ci) => `<div class="mx-pr-choice-line"><strong>${letters[ci] || (ci + 1)}.</strong> ${formatPrintTextHtml(stripChoicePrefix(ch), { inline: true })}</div>`).join('')}
            </div>
          ` : '<div class="mx-write">คำตอบ</div>';
          const qImgUrl = resolvePrintImageUrl(q.questionImage || q.image || '');
          const imgHtml = qImgUrl ? `<div class="mx-pr-img-wrap"><img src="${escapeHtml(qImgUrl)}" alt=""></div>` : '';
          const caseText = String(q.caseContext || q.caseStem || '').trim();
          const caseHtml = caseText ? `<div class="mx-pr-case-box">${formatPrintTextHtml(caseText)}</div>` : '';
          const wsHtml = sec.workspace ? `<div class="mx-pr-workspace">พื้นที่ทดคำนวณ</div>` : '';
          return `
            <div class="mx-pr-q-item">
              <div class="mx-pr-q-num">ข้อที่ ${idx + 1}</div>
              ${caseHtml}
              <div class="mx-pr-q-stem">${formatPrintTextHtml(q.question || '')}</div>
              ${imgHtml}${Study.diagram(q.diagram)}
              ${choicesMarkup}
              ${wsHtml}
            </div>
          `;
        }).join('');
        bodyChunks.push(`
          <section class="${sec.intro ? 'mx-pr-section-break' : ''}">
            <h2 class="mx-pr-section-h2">ส่วนแบบทดสอบ (${questions.length} ข้อ)</h2>
            <div class="${opts.columns ? 'mx-two-up' : ''}">${qItemsHtml}</div>
          </section>
        `);
      }

      if (sec.answerSheet) {
        const perPage = 50;
        for (let start = 0; start < questions.length; start += perPage) {
          const batch = questions.slice(start, start + perPage);
          const rows = batch.map((q, i) => {
            const marks = q.choices.length
              ? q.choices.map((_, j) => `<span>${letters[j] || j + 1}</span>`).join('')
              : '<i></i>';
            return `<div class="mx-mark"><b>${start + i + 1}</b>${marks}</div>`;
          });
          bodyChunks.push(`<section class="mx-pr-section-break mx-sheet">
            <h2 class="mx-pr-section-h2">กระดาษคำตอบ · ${code} &nbsp; / &nbsp; ข้อ ${start+1}–${start+batch.length}</h2>
            <div class="mx-identity">ชื่อ–สกุล <i></i> ชั้น / เลขที่ <i></i> คะแนน ____ / ${questions.length}</div>
            <p>ฝนวงกลมให้เต็มช่อง ● เพียงคำตอบเดียว &nbsp; สำหรับข้อเขียนให้ตอบบนเส้นประ</p>
            <div class="mx-columns"><div>${rows.slice(0,25).join('')}</div><div>${rows.slice(25).join('')}</div></div>
          </section>`);
        }
      }

      if (sec.summaryKey) {
        const cells = questions.map((q, idx) => {
          const ansIdx = (typeof q.answer === 'number' && q.answer >= 1) ? q.answer - 1 : -1;
          const ansLetter = ansIdx >= 0 ? (letters[ansIdx] || String(q.answer)) : formatPrintTextHtml(q.shortAnswer || '-', { inline: true });
          return `<div class="mx-pr-key-cell"><span>ข้อ ${idx + 1}</span><strong>${ansLetter}</strong></div>`;
        }).join('');
        bodyChunks.push(`
          <section class="mx-pr-section-break">
            <h2 class="mx-pr-section-h2">ส่วนสรุปคำตอบ (Answer Key Summary)</h2>
            <div class="mx-pr-key-grid">${cells}</div>
          </section>
        `);
      }

      if (sec.solutions) {
        const solItems = questions.map((q, idx) => {
          const choices = Array.isArray(q.choices) ? q.choices : [];
          const ansIdx = (typeof q.answer === 'number' && q.answer >= 1) ? q.answer - 1 : -1;
          const ansLetter = ansIdx >= 0 ? (letters[ansIdx] || String(q.answer)) : '';
          const ansBody = ansIdx >= 0 && choices[ansIdx] ? `${ansLetter}. ${stripChoicePrefix(choices[ansIdx])}` : (q.shortAnswer || '-');
          const exp = String(q.explanation || '').trim() || 'ไม่มีคำอธิบายเพิ่มเติม';
          return `
            <div class="mx-pr-sol-item">
              <div class="mx-pr-sol-head">
                <span class="mx-pr-sol-num">เฉลยข้อที่ ${idx + 1}</span>
              </div>
              ${q.questionImage ? `<div class="mx-pr-img-wrap"><img src="${escapeHtml(resolvePrintImageUrl(q.questionImage))}" alt=""></div>` : ''}
              <div class="mx-pr-sol-q">${formatPrintTextHtml(q.question || '')}</div>
              ${formatStructuredSolutionHtml(exp, q, ansBody)}
            </div>
          `;
        }).join('');
        bodyChunks.push(`
          <section class="mx-pr-section-break">
            <h2 class="mx-pr-section-h2">ส่วนเฉลยละเอียด (Detailed Solutions)</h2>
            ${solItems}
          </section>
        `);
      }

      if (sec.analysis) {
        const rows = [...topicSummary].map(([title, info]) => {
          const indices = questions.flatMap((q,i) => q.category === title ? [i+1] : []);
          return `<tr><td>${escapeHtml(title)}</td><td>${indices.join(', ')}</td><td>____ / ${info.count}</td></tr>`;
        });
        bodyChunks.push(`<section class="mx-pr-section-break"><h2 class="mx-pr-section-h2">วิเคราะห์คะแนนรายบท</h2>
          <table class="mx-pr-topic-table"><thead><tr><th>บทเรียน</th><th>ข้อที่</th><th>คะแนนที่ได้</th></tr></thead>
          <tbody>${rows.join('')}</tbody></table><h3>หัวข้อที่ต้องกลับไปทบทวน</h3><div class="mx-write"></div></section>`);
      }
      if (sec.scratch) bodyChunks.push('<section class="mx-pr-section-break"><h2 class="mx-pr-section-h2">กระดาษทด</h2><div class="mx-scratch"></div></section>');
      if (sec.back) bodyChunks.push(`<section class="mx-pr-section-break mx-back">
        <img src="assets/brand/maxup-tight.png" alt="MaxUp Academy"><h2>${escapeHtml(docTitle)}</h2>
        <div>${code} · ${questions.length} ข้อ · ${opts.minutes} นาที</div></section>`);
      const contentTableHtml = bodyChunks.length ? `
        <table class="mx-pr-doc print-fs-${opts.fontSize}">
          <thead>
            <tr><td>
              <div class="mx-pr-header-bar">
                <div class="mx-pr-logo-tab">
                  <img src="assets/brand/maxup-tight.png" alt="MaxUp">
                </div>
                <div class="mx-pr-banner">
                  <span class="mx-pr-course-pill">${escapeHtml(courseTag)}</span>
                  <div class="mx-pr-doc-title">${escapeHtml(docTitle)}</div>
                </div>
              </div>
            </td></tr>
          </thead>
          <tfoot>
            <tr><td>
              <div class="mx-pr-footer-bar">
                <span class="mx-pr-footer-left">${escapeHtml(docTitle)} · ${escapeHtml(courseTag)}</span>
                <span class="mx-pr-footer-brand">MaxUp Academy</span>
              </div>
            </td></tr>
          </tfoot>
          <tbody>
            <tr><td>${bodyChunks.join('')}</td></tr>
          </tbody>
        </table>
      ` : '';

      const colors = { 'คณิตศาสตร์': '#163c74', 'ฟิสิกส์': '#42377c', 'เคมี': '#00685e', 'ชีววิทยา': '#265e3f', 'วิทย์โลกฯ': '#93471c' };
      const ink = opts.mono ? '#222' : colors[questions[0].track] || '#1f4e79';
      return `<div style="--ink-print:${ink}" class="mx-pr-root ${opts.mono ? 'mx-mono' : ''} print-fs-${opts.fontSize}">${coverHtml}${contentTableHtml}</div>`;
    }

    function reviewPaper(pool, count, publish) {
      const dialog = document.createElement('dialog');
      dialog.className = 'mx-filter-panel mx-paper-review';
      dialog.innerHTML = `<header><strong>ตรวจชุดก่อนพิมพ์</strong><button data-close>กลับ</button></header>
        <div class="mx-fields">
          <label>รหัสชุด<input name="code" maxlength="24" value="SET 01"></label>
          <label>เวลา (นาที)<input name="minutes" type="number" min="1" max="999" value="${Math.ceil(count * 1.5)}"></label>
        </div>
        <label><input type="checkbox" name="columns"> โจทย์ 2 คอลัมน์</label>
        <label><input type="checkbox" name="mono"> พิมพ์ขาวดำ</label>
        <label><input type="checkbox" name="sale"> ฉบับจำหน่าย · เฉพาะข้อที่ตรวจสิทธิ์แล้ว</label>
        <div class="mx-tools"><button data-random>สุ่มใหม่</button><button data-save>บันทึกชุด</button>
        <button data-load>เรียกชุดล่าสุด</button><button data-clear>ล้างรายการ</button></div>
        <input type="search" placeholder="ค้นหารหัส โจทย์ หรือบทเรียน" aria-label="ค้นหาข้อสอบ">
        <details><summary>กำหนดจำนวนรายบทหรือระดับความยาก</summary>
          <select aria-label="จัดสัดส่วนตาม"><option value="category">บทเรียน</option><option value="difficulty">ความยาก</option></select>
          <div class="mx-checks mx-quotas"></div>
          <button data-apply>ใช้จำนวนที่กำหนด</button>
        </details>
        <div class="mx-review-list"></div>
        <p role="status"></p><footer><button data-print>ดูตัวอย่าง / พิมพ์ PDF</button></footer>`;
      document.body.append(dialog);
      const find = selector => dialog.querySelector(selector);
      let selected = pool.slice(0,count);
      const savedKey = 'maxups-paper-' + (currentUser?.username || 'guest');
      const list = find('.mx-review-list');
      const rightsKey = savedKey + '-rights';
      const approved = new Set(JSON.parse(localStorage.getItem(rightsKey) || '[]'));
      const revision = q => window.QUIZ_BUILD_TIMESTAMP + ':' + q.id;
      const cleared = q => q.commercialStatus === 'approved' || approved.has(revision(q));
      find('[name=sale]').onchange = draw;
      function draw() {
        const picked = new Set(selected);
        const query = find('[type=search]').value.trim().toLowerCase();
        const ordered = [...selected, ...pool.filter(q => !picked.has(q))];
        list.innerHTML = ordered.map((q,i) => {
          if (query && ![q.id,q.question,q.category].join(' ').toLowerCase().includes(query)) return '';
          const active = picked.has(q);
          return `<div class="mx-review-row" draggable="${active}" data-position="${i}">
            <label><input type="checkbox" data-idx="${i}" ${active ? 'checked' : ''}>
            <b>${active ? (i+1)+'. ' : ''}${escapeHtml(q.id)}</b> · ${escapeHtml(q.category)} · ${escapeHtml(q.difficulty)}
            <div>${escapeHtml(q.question)}</div><small>${escapeHtml(q.source || '')}</small></label>
            <label class="mx-rights"><input type="checkbox" data-rights="${i}" ${cleared(q) ? 'checked' : ''} ${q.commercialStatus === 'approved' ? 'disabled' : ''}> ตรวจสิทธิ์แล้ว</label>
            ${active ? `<button data-move="-1" data-idx="${i}" aria-label="เลื่อนขึ้น" ${i ? '' : 'disabled'}>↑</button>
            <button data-move="1" data-idx="${i}" aria-label="เลื่อนลง" ${i+1 === selected.length ? 'disabled' : ''}>↓</button>` : ''}
          </div>`;
        }).join('');
        renderMathIn(list);
        list.onclick = event => {
          if (event.target.matches('[data-rights]')) {
            const key = revision(ordered[event.target.dataset.rights]);
            if (event.target.checked) approved.add(key);
            else approved.delete(key);
            try {
              localStorage.setItem(rightsKey, JSON.stringify([...approved]));
            } catch {
              alert('บันทึกสิทธิ์ในเครื่องไม่ได้ กรุณาตรวจพื้นที่ว่าง');
            }
            draw();
            return;
          }
          const target = event.target.closest('[data-idx]');
          if (!target) return;
          const i = Number(target.dataset.idx);
          if (target.dataset.move) {
            const next = i + Number(target.dataset.move);
            [selected[i],selected[next]] = [selected[next],selected[i]];
          } else if (target.checked) selected.push(ordered[i]);
          else selected.splice(i,1);
          draw();
        };
        const missing = selected.filter(q => String(q.hasFigure).toLowerCase() === 'true' && !q.questionImage && !Study.diagram(q.diagram));
        find('[role=status]').textContent = `เลือก ${selected.length} / ${pool.length} ข้อ` +
          (missing.length ? ' · ตรวจรูปก่อนพิมพ์ ' + missing.map(q => q.id).join(', ') : '');
        const pending = selected.filter(q => !cleared(q)).length;
        const sale = find('[name=sale]').checked;
        if (sale && pending) find('[role=status]').textContent += ' · รอตรวจสิทธิ์ ' + pending + ' ข้อ';
        find('[data-print]').disabled = !selected.length || (sale && (pending > 0 || missing.length > 0));
      }
      let dragIndex = null;
      list.ondragstart = event => {
        const row = event.target.closest('[draggable=true]');
        if (row) dragIndex = Number(row.dataset.position);
      };
      list.ondragover = event => event.preventDefault();
      list.ondragend = () => { dragIndex = null; };
      list.ondrop = event => {
        event.preventDefault();
        const row = event.target.closest('[draggable=true]');
        if (!row || dragIndex === null) return;
        const [moved] = selected.splice(dragIndex,1);
        selected.splice(Number(row.dataset.position),0,moved);
        dragIndex = null;
        draw();
      };
      function quotas() {
        const groups = new Map();
        const field = find('select').value;
        for (const q of pool) {
          const key = q[field] || 'ไม่ระบุ';
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(q);
        }
        const picked = new Set(selected);
        find('.mx-quotas').innerHTML = [...groups].map(([key,items]) =>
          `<label>${escapeHtml(key)} (${items.length}) <input type="number" min="0" max="${items.length}" required value="${items.filter(q => picked.has(q)).length}"></label>`
        ).join('');
        find('[data-apply]').onclick = () => {
          const inputs = [...dialog.querySelectorAll('.mx-quotas input')];
          if (!inputs.every(el => el.reportValidity())) return;
          selected = [...groups.values()].flatMap((items,i) => items.slice(0,inputs[i].valueAsNumber));
          find('details').open = false;
          draw();
        };
      }
      find('select').onchange = quotas;
      find('details').ontoggle = () => { if (find('details').open) quotas(); };
      find('[data-clear]').onclick = () => { selected = []; draw(); };
      find('[type=search]').oninput = draw;
      find('[data-close]').onclick = () => dialog.close();
      find('[data-random]').onclick = () => {
        const shuffled = pool.slice();
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i],shuffled[j]] = [shuffled[j],shuffled[i]];
        }
        selected = shuffled.slice(0,count);
        draw();
      };
      find('[data-save]').onclick = () => {
        localStorage.setItem(savedKey, JSON.stringify(selected.map(q => q.id)));
        find('[role=status]').textContent = 'บันทึกลำดับข้อในเครื่องแล้ว';
      };
      find('[data-load]').onclick = () => {
        const ids = JSON.parse(localStorage.getItem(savedKey) || '[]');
        const lookup = new Map(pool.map(q => [q.id,q]));
        if (!ids.length || ids.some(id => !lookup.has(id))) {
          find('[role=status]').textContent = 'ไม่พบชุดที่บันทึกครบทุกข้อในตัวกรองนี้';
          return;
        }
        selected = ids.map(id => lookup.get(id));
        draw();
      };
      find('[data-print]').onclick = () => {
        const time = find('[name=minutes]');
        if (!time.reportValidity() || !time.value) return;
        publish(selected, { code: find('[name=code]').value, minutes: time.valueAsNumber, mono: find('[name=mono]').checked, columns: find('[name=columns]').checked });
        dialog.close();
      };
      dialog.onclose = () => dialog.remove();
      draw();
      dialog.showModal();
    }

    function renderMaxUpPrintBuilder() {
      const modalBox = document.querySelector('#printExamModal .modal-box');
      if (!modalBox) return;
      let root = document.getElementById('maxupPrintBuilder');
      if (!root) {
        root = document.createElement('div');
        root.id = 'maxupPrintBuilder';
        modalBox.appendChild(root);
      }

      const filteredTopics = getPrintBuilderTopics();
      if (!printState.initializedTopics) {
        printState.selectedTopics = new Set(filteredTopics.map(t => t.name));
        printState.initializedTopics = true;
      }

      const visibleTopics = filteredTopics;

      const pool = [];
      filteredTopics.forEach(t => {
        if (printState.selectedTopics.has(t.name)) pool.push(...t.questions);
      });
      const selCount = filteredTopics.filter(t => printState.selectedTopics.has(t.name)).length;
      const effectiveCount = printState.useAll ? pool.length : Math.min(Math.max(1, printState.count), Math.max(1, pool.length));

      const subjTxt = printState.subject === 'ALL' ? 'ทุกวิชา' : printState.subject;
      const lvTxt = printState.level === 'ALL' ? 'ทุกระดับชั้น' : printState.level;
      const defaultTag = `MAXUP ACADEMY : ${subjTxt} (${lvTxt})`;
      const defaultTitle = selCount === 1
        ? (Array.from(printState.selectedTopics).find(t => filteredTopics.some(ft => ft.name === t)) || `ชุดข้อสอบ ${subjTxt}`)
        : `ชุดข้อสอบ${subjTxt} · ${lvTxt}`;

      const anySection = Object.entries(printState.sections)
        .filter(([k]) => k !== 'workspace')
        .some(([, v]) => !!v);

      root.innerHTML = `
        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">1</span>เลือกวิชา</div>
          </div>
          <div class="mx-sim-pills">
            ${['ALL', ...SUBJECTS_ONLY].map(s => {
              const sk = s === 'ALL' ? '' : getSubjectKey(s);
              return `
                <button type="button" class="mx-sim-pill ${printState.subject === s ? 'active' : ''}" data-mx-pr-subj="${escapeHtml(s)}" ${sk ? `data-subj-key="${sk}"` : ''}>
                  <span class="mx-subj-dot" ${sk ? `data-subj="${sk}"` : ''}></span>
                  <span>${s === 'ALL' ? 'ทุกวิชา' : escapeHtml(s)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">2</span>ระดับชั้น &amp; ชุดข้อสอบ</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
            <div class="mx-segmented">
              ${LEVEL_ORDER.map(lv => `
                <button type="button" class="mx-seg-btn ${printState.level === lv ? 'active' : ''}" data-mx-pr-lv="${escapeHtml(lv)}">
                  ${lv === 'ALL' ? 'ทั้งหมด' : escapeHtml(lv)}
                </button>
              `).join('')}
            </div>
            <select class="mx-select" id="mxPrintSourceSelect" aria-label="เลือกชุดข้อสอบสำหรับพิมพ์">
              <option value="ALL" ${printState.source === 'ALL' ? 'selected' : ''}>ทุกชุดข้อสอบ</option>
              ${[...new Set((window.QUIZ_OFFLINE_DB||[]).map(getQuestionSourceBucket))].map(k=>`<option value="${escapeHtml(k)}" ${printState.source===k?'selected':''}>${escapeHtml(optionLabels[k]||k)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">3</span>เลือกชื่อเรื่อง (${selCount}/${filteredTopics.length} เรื่อง · ${pool.length} ข้อ)</div>
          </div>
          <div class="mx-sim-topic-toolbar">
            ${filterButton(printState.filters)}
            <input type="text" class="mx-sim-search" id="mxPrintTopicSearch" placeholder="ค้นหาชื่อเรื่อง..." value="${escapeHtml(printState.search)}">
            <button type="button" class="mx-sim-mini-btn" id="mxPrintSelAllBtn">เลือกทั้งหมด</button>
            <button type="button" class="mx-sim-mini-btn" id="mxPrintClrAllBtn">ล้าง</button>
          </div>
          <div class="mx-sim-topic-grid" style="max-height:175px;">
            ${visibleTopics.length ? visibleTopics.map(t => {
              const checked = printState.selectedTopics.has(t.name);
              return `
                <label class="mx-sim-topic-item ${checked ? 'checked' : ''}">
                  <input type="checkbox" data-mx-pr-topic="${escapeHtml(t.name)}" ${checked ? 'checked' : ''}>
                  <span class="mx-sim-topic-name">${escapeHtml(t.name)}</span>
                  <span class="mx-sim-topic-meta">${t.questions.length} ข้อ</span>
                </label>
              `;
            }).join('') : '<div style="grid-column:1/-1;text-align:center;padding:14px;color:#64748B;font-size:0.84rem;">ไม่พบเรื่องที่ตรงกับเงื่อนไข</div>'}
          </div>
        </div>

        <div class="mx-sim-card">
          <div class="mx-sim-step-head">
            <div class="mx-sim-step-label"><span class="mx-sim-step-num">4</span>จัดการส่วนประกอบเอกสาร &amp; หัวกระดาษ MaxUp</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="mx-sim-mini-btn" data-pr-preset="exam">ชุดข้อสอบ</button>
              <button type="button" class="mx-sim-mini-btn" data-pr-preset="solution">เฉลยละเอียด</button>
              <button type="button" class="mx-sim-mini-btn" data-pr-preset="full">ครบทุกส่วน</button>
            </div>
          </div>
          <div class="mx-admin-form" style="margin-bottom:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));">
            <label>ชื่อชุดข้อสอบ (บน Header &amp; หน้าปก)
              <input type="text" id="mxPrintDocTitleInp" value="${escapeHtml(printState.customTitle || defaultTitle)}">
            </label>
            <label>ป้ายรายวิชา / คอร์ส (บน Header)
              <input type="text" id="mxPrintCourseTagInp" value="${escapeHtml(printState.customCourseTag || defaultTag)}">
            </label>
            <label style="grid-column:1/-1;">ข้อความคำชี้แจงในส่วนนำ
              <input type="text" id="mxPrintIntroInp" value="${escapeHtml(printState.introNote)}">
            </label>
          </div>
          <div class="mx-pr-sec-grid" style="margin-bottom:12px;">
            ${[
              ['cover', 'หน้าปก MaxUp'],
              ['intro', 'ส่วนนำ & ภาพรวม'],
              ['questions', 'ส่วนโจทย์ข้อสอบ'],
              ['workspace', 'เว้นที่ว่างทดเลข'],
              ['answerSheet', 'กระดาษคำตอบฝน'],
              ['summaryKey', 'ตารางสรุปคำตอบ'],
              ['solutions', 'เฉลยละเอียด'],
              ['analysis', 'วิเคราะห์คะแนนรายบท'],
              ['scratch', 'กระดาษทด'],
              ['back', 'ปกหลัง']
            ].map(([key, label]) => `
              <label class="mx-pr-sec-chip ${printState.sections[key] ? 'active' : ''}">
                <input type="checkbox" data-mx-pr-sec="${key}" ${printState.sections[key] ? 'checked' : ''}>
                <span>${label}</span>
              </label>
            `).join('')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            ${[10, 20, 40, 0].map(c => {
              const active = c === 0 ? printState.useAll : (!printState.useAll && printState.count === c);
              return `<button type="button" class="mx-src-pill ${active ? 'active' : ''}" data-mx-pr-cnt="${c}">${c === 0 ? `ทั้งหมด (${pool.length})` : `${c} ข้อ`}</button>`;
            }).join('')}
            <input type="number" id="mxPrintCustomCount" min="1" max="${Math.max(1, pool.length)}" value="${pool.length ? effectiveCount : 0}" style="width:72px;padding:6px 8px;border:1px solid #CBD5E1;border-radius:8px;font-weight:700;text-align:center;">
            <span style="font-size:0.8rem;color:#64748B;">ข้อ</span>
            <select class="mx-select" id="mxPrintFontSelect" style="margin-left:auto;">
              <option value="11" ${printState.fontSize === '11' ? 'selected' : ''}>ตัวอักษร 11pt</option>
              <option value="13" ${printState.fontSize === '13' ? 'selected' : ''}>ตัวอักษร 13pt</option>
              <option value="15" ${printState.fontSize === '15' ? 'selected' : ''}>ตัวอักษร 15pt</option>
            </select>
          </div>
        </div>

        <div style="display:flex;gap:10px;">
          <button type="button" class="mx-sim-cta" id="mxPrintExecuteBtn" ${(pool.length === 0 || !anySection) ? 'disabled' : ''}>
            ตรวจและจัดลำดับข้อ (${pool.length ? effectiveCount : 0} ข้อ)
          </button>
          <button type="button" class="mx-sim-mini-btn" id="mxPrintCancelBtn" style="min-height:48px;padding:0 18px;">ยกเลิก</button>
        </div>
      `;

      const syncPrintTextInputs = () => {
        const tVal = root.querySelector('#mxPrintDocTitleInp')?.value;
        const cVal = root.querySelector('#mxPrintCourseTagInp')?.value;
        const iVal = root.querySelector('#mxPrintIntroInp')?.value;
        if (typeof tVal === 'string') printState.customTitle = tVal === defaultTitle ? '' : tVal;
        if (typeof cVal === 'string') printState.customCourseTag = cVal === defaultTag ? '' : cVal;
        if (typeof iVal === 'string') printState.introNote = iVal;
      };

      root.querySelectorAll('[data-mx-pr-subj]').forEach(btn => {
        btn.addEventListener('click', () => {
          syncPrintTextInputs();
          printState.subject = btn.dataset.mxPrSubj;
          printState.initializedTopics = false;
          renderMaxUpPrintBuilder();
        });
      });
      root.querySelectorAll('[data-mx-pr-lv]').forEach(btn => {
        btn.addEventListener('click', () => {
          syncPrintTextInputs();
          printState.level = btn.dataset.mxPrLv;
          printState.initializedTopics = false;
          renderMaxUpPrintBuilder();
        });
      });
      root.querySelector('#mxPrintSourceSelect')?.addEventListener('change', e => {
        syncPrintTextInputs();
        printState.source = e.target.value;
        printState.initializedTopics = false;
        renderMaxUpPrintBuilder();
      });
      renderMathIn(root);
      root.querySelector('.mx-refine').onclick = () => filterPanel(printState, filters => {
        syncPrintTextInputs();
        printState.filters = filters;
        printState.initializedTopics = false;
        renderMaxUpPrintBuilder();
      });
      const prSearch = root.querySelector('#mxPrintTopicSearch');
      if (prSearch) {
        prSearch.addEventListener('input', e => {
          syncPrintTextInputs();
          printState.search = e.target.value;
          const pos = e.target.selectionStart;
          renderMaxUpPrintBuilder();
          const next = root.querySelector('#mxPrintTopicSearch');
          if (next) { next.focus(); next.setSelectionRange(pos, pos); }
        });
      }
      root.querySelector('#mxPrintSelAllBtn')?.addEventListener('click', () => {
        syncPrintTextInputs();
        filteredTopics.forEach(t => printState.selectedTopics.add(t.name));
        renderMaxUpPrintBuilder();
      });
      root.querySelector('#mxPrintClrAllBtn')?.addEventListener('click', () => {
        syncPrintTextInputs();
        filteredTopics.forEach(t => printState.selectedTopics.delete(t.name));
        renderMaxUpPrintBuilder();
      });
      root.querySelectorAll('[data-mx-pr-topic]').forEach(chk => {
        chk.addEventListener('change', () => {
          syncPrintTextInputs();
          const name = chk.dataset.mxPrTopic;
          if (chk.checked) printState.selectedTopics.add(name);
          else printState.selectedTopics.delete(name);
          renderMaxUpPrintBuilder();
        });
      });
      root.querySelectorAll('[data-pr-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          syncPrintTextInputs();
          const kind = btn.dataset.prPreset;
          Object.assign(printState.sections, { analysis: kind === 'full', scratch: kind === 'full', back: kind === 'full' });
          if (kind === 'exam') {
            Object.assign(printState.sections, { cover: true, intro: true, questions: true, workspace: false, answerSheet: true, summaryKey: false, solutions: false });
          } else if (kind === 'solution') {
            Object.assign(printState.sections, { cover: true, intro: false, questions: false, workspace: false, answerSheet: false, summaryKey: true, solutions: true });
          } else {
            Object.assign(printState.sections, { cover: true, intro: true, questions: true, workspace: true, answerSheet: true, summaryKey: true, solutions: true });
          }
          renderMaxUpPrintBuilder();
        });
      });
      root.querySelectorAll('[data-mx-pr-sec]').forEach(chk => {
        chk.addEventListener('change', () => {
          syncPrintTextInputs();
          printState.sections[chk.dataset.mxPrSec] = chk.checked;
          renderMaxUpPrintBuilder();
        });
      });
      root.querySelectorAll('[data-mx-pr-cnt]').forEach(btn => {
        btn.addEventListener('click', () => {
          syncPrintTextInputs();
          const c = parseInt(btn.dataset.mxPrCnt, 10);
          if (c === 0) printState.useAll = true;
          else { printState.useAll = false; printState.count = c; }
          renderMaxUpPrintBuilder();
        });
      });
      root.querySelector('#mxPrintCustomCount')?.addEventListener('input', e => {
        const val = Math.max(1, Math.min(pool.length || 1, parseInt(e.target.value, 10) || 1));
        printState.useAll = false;
        printState.count = val;
        const execBtn = root.querySelector('#mxPrintExecuteBtn');
        if (execBtn) execBtn.textContent = `ตรวจและจัดลำดับข้อ (${val} ข้อ)`;
      });
      root.querySelector('#mxPrintFontSelect')?.addEventListener('change', e => {
        printState.fontSize = e.target.value;
      });
      root.querySelector('#mxPrintCancelBtn')?.addEventListener('click', () => {
        if (typeof window.closePrintExamModal === 'function') window.closePrintExamModal();
      });
      root.querySelector('#mxPrintExecuteBtn')?.addEventListener('click', () => {
        if (!pool.length) return;
        syncPrintTextInputs();
        const finalCount = printState.useAll ? pool.length : Math.min(Math.max(1, printState.count), pool.length);
        reviewPaper(pool, finalCount, (chosenQs, settings) => {
          const finalDocTitle = (root.querySelector('#mxPrintDocTitleInp')?.value || defaultTitle).trim() || defaultTitle;
          const finalCourseTag = (root.querySelector('#mxPrintCourseTagInp')?.value || defaultTag).trim() || defaultTag;
          const finalIntro = root.querySelector('#mxPrintIntroInp')?.value || printState.introNote;

          const customHtml = buildMaxUpPrintDocumentHtml(chosenQs, {
            ...settings,
            docTitle: finalDocTitle,
            courseTag: finalCourseTag,
            introNote: finalIntro,
            fontSize: printState.fontSize,
            sections: printState.sections
          });

          window._maxupPrintOverride = { customHtml };
          if (typeof window.closePrintExamModal === 'function') window.closePrintExamModal();
          if (typeof window.executePrintExam === 'function') window.executePrintExam();
        });
      });
    }

    const origOpenPrint = window.openPrintExamModal;
    if (typeof origOpenPrint === 'function') {
      window.openPrintExamModal = function () {
        origOpenPrint.apply(this, arguments);
        printState.subject = SUBJECTS_ONLY.includes(selectedSubject) ? selectedSubject : 'ALL';
        printState.level = selectedLevel;
        printState.source = studyFilters.sourceGroup || 'ALL';
        printState.filters = { ...studyFilters, sourceGroup: '' };
        printState.search = searchQuery;
        printState.customTitle = '';
        printState.customCourseTag = '';
        printState.initializedTopics = false;
        renderMaxUpPrintBuilder();
      };
    }

    // Sync จุดอ่อนของฉัน (Weakness Profile) with currently selected Lobby subject
    const origOpenWp = window.openWeaknessProfileModal;
    if (typeof origOpenWp === 'function') {
      window.openWeaknessProfileModal = function () {
        origOpenWp.apply(this, arguments);
        const activeSubj = SUBJECTS_ONLY.includes(selectedSubject) ? selectedSubject : 'all';
        if (typeof window.setWeaknessTrackFilter === 'function') {
          window.setWeaknessTrackFilter(activeSubj);
        }
        setTimeout(() => renderMathIn(document.getElementById('wpModalBody')), 60);
      };
    }
  }

  function installGlobalMathObservers() {
    if (typeof MutationObserver === 'undefined') return;
    const targets = ['resultBreakdownList', 'wpModalBody', 'browseContainer', 'examReviewList', 'sysAnnCardMount'];
    targets.forEach(id => {
      const el = document.getElementById(id);
      if (!el || el.dataset.mxMathObs) return;
      el.dataset.mxMathObs = '1';
      let rendering = false;
      const obs = new MutationObserver(() => {
        if (rendering) return;
        rendering = true;
        try { renderMathIn(el); } finally { rendering = false; }
      });
      obs.observe(el, { childList: true, subtree: true });
    });
  }

  function init() {
    clearStaleSwCaches();
    ensureAllDecksLoaded();
    applyBranding();
    renderMaxUpLobby();
    hookNativeViews();
    installGlobalMathObservers();

    setTimeout(() => {
      const deckGrid = document.getElementById('lobbyDeckGrid');
      if (deckGrid && !deckGrid.querySelector('.deck-card')) {
        ensureAllDecksLoaded();
      }
      applyBranding();
      renderMaxUpLobby();
      hookNativeViews();
      installGlobalMathObservers();
    }, 650);

    const deckGrid = document.getElementById('lobbyDeckGrid');
    if (deckGrid && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => {
        applyBranding();
        renderMaxUpLobby();
      });
      obs.observe(deckGrid, { childList: true });
    }

    const greetingName = document.getElementById('lobbyGreetingName');
    if (greetingName && typeof MutationObserver !== 'undefined') {
      const nameObs = new MutationObserver(() => {
        const heroTitle = document.querySelector('.mx-hero-title');
        if (heroTitle) heroTitle.textContent = `สวัสดี, ${greetingName.textContent.trim() || 'ผู้ใช้งาน'}`;
      });
      nameObs.observe(greetingName, { childList: true, characterData: true, subtree: true });
    }
  }

    window.addEventListener('quiz-offline-ready', () => {
      ensureAllDecksLoaded();
      applyBranding();
      renderMaxUpLobby();
      hookNativeViews();
      installGlobalMathObservers();
    });

    if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 250));
  } else {
    setTimeout(init, 250);
  }
})();
