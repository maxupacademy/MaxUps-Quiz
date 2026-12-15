// MaxUps Quiz Configuration — Connected Live to Google Sheets
window.MAXUPS_CONFIG = {
  appName: 'MaxUps Quiz',
  brandName: 'MaxUp Academy',
  version: '1.0.0-sheets',
  dataMode: 'apps_script', // 'google_sheets' | 'apps_script' | 'local'
  storagePrefix: 'maxups_quiz_v1_',
  // Google Sheets & Apps Script connection
  remote: {
    scriptId: '1EyBbGI2A_DgajQhwQlEfreRmAkoCIWcnozKxULoC78gwSiklrPXX5wIY',
    spreadsheetId: '1gTkKAz62B4-RpExxngYxj1m0vmOY0Vz6AfYejxphPtA',
    sheetName: 'Questions',
    // When Apps Script Web App is deployed, paste its /exec URL here to enable
    // private sheet mode + automatic Results/Reports write-back to Google Sheets.
    webAppUrl: 'https://script.google.com/macros/s/AKfycbyy9n9-y2AJAlOuGIXz9vGcs1LqJW6I-WcoymFPF0y-NRxgsTpDdSwmZ1yWaxvckpCsDA/exec'
  },
  // Include local 30-question multi-subject sample set alongside Google Sheet rows?
  // false = pure live Google Sheet bank (teacher controls 100% of questions in Sheet)
  mergeLocalDemoSamples: false,
  // Grade & Subject Tag Taxonomy (ม.1–ม.3 กลุ่มหลัก + แท็กวิชา ฟิสิกส์/เคมี/ชีววิทยา/วิทย์โลกฯ/คณิตศาสตร์)
  grades: [
    { id: 'ม.1', label: 'ม.1', fullLabel: 'มัธยมศึกษาปีที่ 1' },
    { id: 'ม.2', label: 'ม.2', fullLabel: 'มัธยมศึกษาปีที่ 2' },
    { id: 'ม.3', label: 'ม.3', fullLabel: 'มัธยมศึกษาปีที่ 3' }
  ],
  subjectTags: [
    { id: 'physics', name: 'ฟิสิกส์', shortName: 'ฟิสิกส์', color: '#EA580C', softBg: '#FFF7ED', border: '#FED7AA' },
    { id: 'chemistry', name: 'เคมี', shortName: 'เคมี', color: '#7C3AED', softBg: '#F5F3FF', border: '#DDD6FE' },
    { id: 'biology', name: 'ชีววิทยา', shortName: 'ชีววิทยา', color: '#059669', softBg: '#ECFDF5', border: '#A7F3D0' },
    { id: 'earth_space', name: 'วิทย์โลกและดาราศาสตร์', shortName: 'วิทย์โลกฯ', color: '#0284C7', softBg: '#F0F9FF', border: '#BAE6FD' },
    { id: 'math', name: 'คณิตศาสตร์', shortName: 'คณิตศาสตร์', color: '#0B48A1', softBg: '#EFF6FF', border: '#BFDBFE' }
  ],
  topicTagMap: {
    sci_m1_u1: ['chemistry'],
    sci_m1_u2: ['biology'],
    sci_m1_u3: ['biology'],
    sci_m1_u4: ['physics'],
    sci_m1_u5: ['earth_space'],
    sci_m1_u6: ['earth_space'],
    sci_m2_u1: ['chemistry'],
    sci_m2_u2: ['biology'],
    sci_m2_u3: ['physics'],
    sci_m2_u4: ['physics'],
    sci_m2_u5: ['chemistry'],
    sci_m2_u6: ['earth_space'],
    sci_m2_u7: ['earth_space'],
    sci_m3_u1: ['biology'],
    sci_m3_u2: ['biology'],
    sci_m3_u3: ['chemistry'],
    sci_m3_u4: ['chemistry'],
    sci_m3_u5: ['physics'],
    sci_m3_u6: ['physics'],
    sci_m3_u7: ['physics'],
    sci_m3_u8: ['earth_space']
  },
  normalizeTagToken: function (token) {
    const t = String(token || '').trim().toLowerCase();
    if (!t) return null;
    if (t === 'physics' || t.indexOf('ฟิสิกส์') !== -1 || t.indexOf('phys') !== -1) return 'physics';
    if (t === 'chemistry' || t.indexOf('เคมี') !== -1 || t.indexOf('chem') !== -1) return 'chemistry';
    if (t === 'biology' || t.indexOf('ชีว') !== -1 || t.indexOf('bio') !== -1) return 'biology';
    if (t === 'earth_space' || t.indexOf('โลก') !== -1 || t.indexOf('ดาราศาสตร์') !== -1 || t.indexOf('บรรยากาศ') !== -1 || t.indexOf('อวกาศ') !== -1 || t.indexOf('earth') !== -1) return 'earth_space';
    if (t === 'math' || t.indexOf('คณิต') !== -1 || t.indexOf('math') !== -1) return 'math';
    return null;
  },
  inferQuestionTags: function (q) {
    const out = [];
    const add = function (id) { if (id && out.indexOf(id) === -1) out.push(id); };
    const rawTags = q.subjectTags || q.tags || q.domain || q.branch || '';
    if (Array.isArray(rawTags)) {
      rawTags.forEach(function (tok) { add(window.MAXUPS_CONFIG.normalizeTagToken(tok)); });
    } else if (typeof rawTags === 'string' && rawTags.trim()) {
      rawTags.split(/[,;|/]+/).forEach(function (tok) { add(window.MAXUPS_CONFIG.normalizeTagToken(tok)); });
    }
    if (out.length > 0) return out;

    const topicKey = String(q.topicId || '').trim();
    if (topicKey && window.MAXUPS_CONFIG.topicTagMap[topicKey]) {
      window.MAXUPS_CONFIG.topicTagMap[topicKey].forEach(add);
      if (out.length > 0) return out;
    }

    const sub = String(q.subjectId || '').toLowerCase();
    if (sub.indexOf('math') === 0) { add('math'); return out; }
    if (sub.indexOf('phys') === 0) { add('physics'); return out; }
    if (sub.indexOf('chem') === 0) { add('chemistry'); return out; }
    if (sub.indexOf('bio') === 0) { add('biology'); return out; }

    const txt = (String(q.topicName || '') + ' ' + String(q.subtopicName || '')).toLowerCase();
    if (/ไฟฟ้า|คลื่น|แสง|แรง|เคลื่อนที่|พลังงาน|ความร้อน|เสียง|แม่เหล็ก/.test(txt)) add('physics');
    if (/สาร|เคมี|ปฏิกิริยา|กรด|เบส|วัสดุ|ธาตุ|อะตอม/.test(txt)) add('chemistry');
    if (/เซลล์|พืช|สิ่งมีชีวิต|ร่างกาย|ระบบนิเวศ|พันธุกรรม|ยีน|ชีว/.test(txt)) add('biology');
    if (/โลก|บรรยากาศ|ดาราศาสตร์|สุริยะ|อวกาศ|ธรณี|ทรัพยากรพลังงาน/.test(txt)) add('earth_space');
    if (/คณิต|สมการ|พหุนาม|เรขาคณิต|ตรีโกณ|สถิติ|ความน่าจะเป็น|วงกลม|ฟังก์ชัน/.test(txt)) add('math');
    return out.length > 0 ? out : ['physics'];
  },
  inferQuestionGrade: function (q) {
    const lv = String(q.level || '').trim();
    if (/ม.1/.test(lv)) return 'ม.1';
    if (/ม.2/.test(lv)) return 'ม.2';
    if (/ม.3/.test(lv)) return 'ม.3';
    const sid = String(q.subjectId || '').toLowerCase();
    if (sid.indexOf('_m1') !== -1) return 'ม.1';
    if (sid.indexOf('_m2') !== -1) return 'ม.2';
    if (sid.indexOf('_m3') !== -1) return 'ม.3';
    return lv || 'ม.ต้น';
  },
  subjects: [
    {
      id: 'sci_m1',
      name: 'วิทยาศาสตร์ ม.1',
      shortName: 'วิทย์ ม.1',
      level: 'ม.1',
      color: '#0284C7',
      softBg: '#F0F9FF',
      border: '#BAE6FD',
      icon: 'leaf'
    },
    {
      id: 'sci_m2',
      name: 'วิทยาศาสตร์ ม.2',
      shortName: 'วิทย์ ม.2',
      level: 'ม.2',
      color: '#0D9488',
      softBg: '#F0FDFA',
      border: '#99F6E4',
      icon: 'zap'
    },
    {
      id: 'sci_m3',
      name: 'วิทยาศาสตร์ ม.3',
      shortName: 'วิทย์ ม.3',
      level: 'ม.3',
      color: '#059669',
      softBg: '#ECFDF5',
      border: '#A7F3D0',
      icon: 'microscope'
    },
    {
      id: 'math_j',
      name: 'คณิตศาสตร์ ม.ต้น',
      shortName: 'คณิต ม.ต้น',
      level: 'ม.ต้น',
      color: '#0B48A1',
      softBg: '#EFF6FF',
      border: '#BFDBFE',
      icon: 'calculator'
    },
    {
      id: 'math_s',
      name: 'คณิตศาสตร์ ม.ปลาย',
      shortName: 'คณิต ม.ปลาย',
      level: 'ม.ปลาย',
      color: '#1E3A8A',
      softBg: '#EEF2FF',
      border: '#C7D2FE',
      icon: 'sigma'
    },
    {
      id: 'phys_s',
      name: 'ฟิสิกส์ ม.ปลาย',
      shortName: 'ฟิสิกส์',
      level: 'ม.ปลาย',
      color: '#EA580C',
      softBg: '#FFF7ED',
      border: '#FED7AA',
      icon: 'atom'
    },
    {
      id: 'chem_s',
      name: 'เคมี ม.ปลาย',
      shortName: 'เคมี',
      level: 'ม.ปลาย',
      color: '#7C3AED',
      softBg: '#F5F3FF',
      border: '#DDD6FE',
      icon: 'flask'
    },
    {
      id: 'bio_s',
      name: 'ชีววิทยา ม.ปลาย',
      shortName: 'ชีววิทยา',
      level: 'ม.ปลาย',
      color: '#0D9488',
      softBg: '#F0FDFA',
      border: '#99F6E4',
      icon: 'dna'
    }
  ],
  examPresets: [
    {
      id: 'preset_sci_m1_mix',
      title: 'จำลองสอบวิทยาศาสตร์ ม.1 รวม 6 หน่วย',
      subtitle: 'คละครบทั้งเล่ม 1–2 (สารรอบตัว, เซลล์, พืช, ความร้อน, บรรยากาศ 1–2)',
      subjectIds: ['sci_m1'],
      questionCount: 20,
      durationMinutes: 25,
      badge: 'วิทย์ ม.1'
    },
    {
      id: 'preset_sci_m1_thinking',
      title: 'ข้อสอบเน้นการคิด วิทยาศาสตร์ ม.1',
      subtitle: 'ฝึกวิเคราะห์ 15 ข้อจากทั้งสองเล่ม ดูเฉลยหลังส่งคำตอบ',
      subjectIds: ['sci_m1'],
      questionCount: 15,
      durationMinutes: 20,
      badge: 'วิทย์ ม.1 · วิเคราะห์'
    },
    {
      id: 'preset_sci_m1_quick',
      title: 'ควิซสั้น 10 ข้อ วิทยาศาสตร์ ม.1',
      subtitle: 'สุ่มทบทวนเร็ว 10 ข้อ ใช้เวลา 12 นาที เหมาะสำหรับซ้อมก่อนสอบย่อย',
      subjectIds: ['sci_m1'],
      questionCount: 10,
      durationMinutes: 12,
      badge: 'วิทย์ ม.1 · ซ้อมเร็ว'
    },
    {
      id: 'preset_sci_m2_mix',
      title: 'จำลองสอบวิทยาศาสตร์ ม.2 รวม 7 หน่วย',
      subtitle: 'คละครบทั้งเล่ม 1–2 (สารละลาย, ร่างกาย, แรง, งาน-พลังงาน, แยกสาร, โลก, พลังงาน)',
      subjectIds: ['sci_m2'],
      questionCount: 20,
      durationMinutes: 25,
      badge: 'วิทย์ ม.2'
    },
    {
      id: 'preset_sci_m2_thinking',
      title: 'ข้อสอบเน้นการคิด วิทยาศาสตร์ ม.2',
      subtitle: 'ฝึกวิเคราะห์ 15 ข้อจากทั้งสองเล่ม ดูเฉลยหลังส่งคำตอบ',
      subjectIds: ['sci_m2'],
      questionCount: 15,
      durationMinutes: 20,
      badge: 'วิทย์ ม.2 · วิเคราะห์'
    },
    {
      id: 'preset_sci_m2_quick',
      title: 'ควิซสั้น 10 ข้อ วิทยาศาสตร์ ม.2',
      subtitle: 'สุ่มทบทวนเร็ว 10 ข้อ ใช้เวลา 12 นาที เหมาะสำหรับซ้อมก่อนสอบย่อย',
      subjectIds: ['sci_m2'],
      questionCount: 10,
      durationMinutes: 12,
      badge: 'วิทย์ ม.2 · ซ้อมเร็ว'
    },
    {
      id: 'preset_sci_m3_mix',
      title: 'จำลองสอบวิทยาศาสตร์ ม.3 รวม 8 หน่วย',
      subtitle: 'คละครบทั้งเล่ม 1–2 (ระบบนิเวศ, พันธุกรรม, วัสดุ, เคมี, ไฟฟ้า, คลื่น, แสง, ดาราศาสตร์)',
      subjectIds: ['sci_m3'],
      questionCount: 20,
      durationMinutes: 25,
      badge: 'วิทย์ ม.3'
    },
    {
      id: 'preset_sci_m3_onet',
      title: 'ตะลุยโจทย์แนว O-NET วิทยาศาสตร์ ม.3',
      subtitle: 'คัดเฉพาะข้อสอบเน้นการคิดแนว O-NET จับเวลาจริง ซ่อนเฉลยจนกว่าจะส่ง',
      subjectIds: ['sci_m3'],
      examTypeFilter: 'ข้อสอบเน้นการคิดแนว O-NET',
      questionCount: 15,
      durationMinutes: 20,
      badge: 'แนว O-NET'
    },
    {
      id: 'preset_sci_m3_quick',
      title: 'ควิซสั้น 10 ข้อ วิทยาศาสตร์ ม.3',
      subtitle: 'สุ่มทบทวนเร็ว 10 ข้อ ใช้เวลา 12 นาที เหมาะสำหรับซ้อมก่อนสอบย่อย',
      subjectIds: ['sci_m3'],
      questionCount: 10,
      durationMinutes: 12,
      badge: 'วิทย์ ม.3 · ซ้อมเร็ว'
    },
    {
      id: 'preset_sci_all_mix',
      title: 'จำลองสอบรวมวิทยาศาสตร์ ม.1–ม.3',
      subtitle: 'สุ่มคละโจทย์วิทยาศาสตร์ทั้ง 3 ชั้นปี รวม 21 หน่วย เตรียมสอบเข้า ม.4',
      subjectIds: ['sci_m1', 'sci_m2', 'sci_m3'],
      questionCount: 30,
      durationMinutes: 35,
      badge: 'รวม ม.1–ม.3'
    }
  ]
};
