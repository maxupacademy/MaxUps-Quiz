// MaxUps Quiz — Live Google Sheets & Apps Script Data Connector
// Priority:
//   1) Apps Script Web App API (if CONFIG.remote.webAppUrl is configured)
//   2) Live Google Sheets gviz/tq endpoint (works over http(s) via fetch AND file:// via JSONP)
//   3) Offline fallback (localStorage cache -> embedded M.1, M.2, M.3 science banks)
window.MaxUpsSheetsApi = (function () {
  'use strict';

  const CONFIG = window.MAXUPS_CONFIG || {};
  const REMOTE = CONFIG.remote || {};
  const CACHE_KEY = (CONFIG.storagePrefix || 'maxups_quiz_v1_') + 'live_questions_cache_v2';
  const CACHE_META_KEY = (CONFIG.storagePrefix || 'maxups_quiz_v1_') + 'live_questions_meta_v2';

  function parseBool(v) {
    if (typeof v === 'boolean') return v;
    const s = String(v || '').trim().toUpperCase();
    return s === 'TRUE' || s === '1' || s === 'YES';
  }

  function cellVal(cell) {
    if (!cell) return '';
    if (cell.v === null || cell.v === undefined) return '';
    return cell.v;
  }

  function normalizeRowObj(raw) {
    const id = String(raw.id || '').trim();
    if (!id) return null;

    const status = String(raw.status || 'ready').trim().toLowerCase();
    if (status === 'draft' || status === 'hidden' || status === 'deleted') {
      return null;
    }

    let qType = String(raw.questionType || 'mcq').trim().toLowerCase();
    if (qType === 'short-answer' || qType === 'shortanswer' || qType === 'อัตนัย') {
      qType = 'short_answer';
    }
    if (qType !== 'mcq' && qType !== 'short_answer') {
      return null;
    }

    let choices = [];
    let ansIdx = null;
    if (qType === 'mcq') {
      choices = Array.isArray(raw.choices)
        ? raw.choices.map(function (c) { return String(c || '').trim(); }).filter(Boolean)
        : [raw.choice1, raw.choice2, raw.choice3, raw.choice4]
            .map(function (c) { return c === null || c === undefined ? '' : String(c).trim(); })
            .filter(Boolean);

      if (raw.answerIndex !== '' && raw.answerIndex !== null && raw.answerIndex !== undefined) {
        ansIdx = Number(raw.answerIndex);
      } else if (raw.answerChoiceNo !== '' && raw.answerChoiceNo !== null && raw.answerChoiceNo !== undefined) {
        ansIdx = Number(raw.answerChoiceNo) - 1;
      }

      if ((ansIdx === null || isNaN(ansIdx)) && raw.answerText) {
        const targetAns = String(raw.answerText).trim();
        const matchedIdx = choices.findIndex(function (c) { return c === targetAns; });
        if (matchedIdx !== -1) {
          ansIdx = matchedIdx;
        }
      }

      if (choices.length < 2 || ansIdx === null || isNaN(ansIdx) || ansIdx < 0 || ansIdx >= choices.length) {
        return null;
      }
    } else if (!String(raw.question || '').trim()) {
      return null;
    }

    const vol = raw.volume ? Number(raw.volume) : null;
    const unitNum = raw.unitNum ? Number(raw.unitNum) : null;
    const imagePath = String(raw.image || raw.imagePath || '').trim();
    const hasFigure = parseBool(raw.hasFigure) || Boolean(imagePath);

    const sourceGroup = CONFIG.inferSourceGroup ? CONFIG.inferSourceGroup(raw) : 'other';
    const subjectId = String(raw.subjectId || 'sci_m3').trim();
    const sidLower = subjectId.toLowerCase();
    const inferredLevel = sidLower.indexOf('_m1') !== -1 ? 'ม.1' : sidLower.indexOf('_m2') !== -1 ? 'ม.2' : sidLower.indexOf('_m3') !== -1 ? 'ม.3' : 'ม.ต้น';
    const level = String(raw.level || inferredLevel).trim();
    const defaultSubjectName = (sidLower.indexOf('math') === 0 ? 'คณิตศาสตร์ ' : 'วิทยาศาสตร์ ') + level;

    const rawTopicId = String(raw.topicId || (subjectId + '_general')).trim();
    let topicId = rawTopicId;
    let topicName = String(raw.topicName || 'ทั่วไป').trim();
    let subtopicName = String(raw.subtopicName || '').trim();
    if (sourceGroup === 'ipst') {
      if (rawTopicId === 'sci_m1_v2_u5_c1') {
        topicId = 'ipst_sci_m1_u5';
        topicName = 'หน่วยที่ 5 พลังงานความร้อน';
        subtopicName = subtopicName ? ('บทที่ 1 ความร้อนกับการเปลี่ยนแปลงของสสาร · ' + subtopicName) : 'บทที่ 1 ความร้อนกับการเปลี่ยนแปลงของสสาร';
      } else if (rawTopicId.indexOf('ipst_') !== 0) {
        topicId = 'ipst_' + rawTopicId;
      }
    } else if (sourceGroup !== 'aksorn' && rawTopicId.indexOf(sourceGroup + '_') !== 0) {
      topicId = sourceGroup + '_' + rawTopicId;
    }
    if (!subtopicName) {
      subtopicName = topicName;
    }

    const pubShort = sourceGroup === 'ipst' ? 'สสวท.' : sourceGroup === 'aksorn' ? 'อักษร' : '';
    const expectedYear = pubShort
      ? (vol ? pubShort + ' ' + level + ' ล.' + vol : pubShort + ' ' + level)
      : (vol ? level + ' ล.' + vol : level);
    const rawYear = String(raw.year || '').trim();
    const hasWrongAksorn = sourceGroup !== 'aksorn' && rawYear.indexOf('อักษร') !== -1;
    const hasWrongGrade = (rawYear.indexOf('ม.1') !== -1 && level !== 'ม.1') ||
      (rawYear.indexOf('ม.2') !== -1 && level !== 'ม.2') ||
      (rawYear.indexOf('ม.3') !== -1 && level !== 'ม.3');
    const year = (!rawYear || hasWrongAksorn || hasWrongGrade) ? expectedYear : rawYear;

    return {
      id: id,
      subjectId: subjectId,
      subjectName: String(raw.subjectName || defaultSubjectName).trim(),
      level: level,
      volume: vol,
      unitNum: unitNum,
      rawTopicId: rawTopicId,
      topicId: topicId,
      topicName: topicName,
      subtopicName: subtopicName,
      questionType: qType,
      difficulty: String(raw.difficulty || 'กลาง').trim(),
      examType: String(raw.examType || 'ข้อสอบเน้นการคิด').trim(),
      year: year,
      source: String(raw.source || '').trim(),
      sourceGroup: sourceGroup,
      question: String(raw.question || '').trim(),
      choices: choices,
      answerIndex: ansIdx,
      answerText: String(raw.answerText || (ansIdx !== null && choices[ansIdx] ? choices[ansIdx] : '') || '').trim(),
      explanation: String(raw.explanation || '').trim(),
      tip: String(raw.tip || '').trim(),
      hasFigure: hasFigure,
      figureNote: String(raw.figureNote || '').trim(),
      image: imagePath,
      grade: CONFIG.inferQuestionGrade ? CONFIG.inferQuestionGrade({ level: level, subjectId: subjectId }) : level,
      subjectTags: CONFIG.inferQuestionTags ? CONFIG.inferQuestionTags({
        subjectTags: raw.subjectTags || raw.tags || raw.domain || raw.branch || '',
        sourceGroup: sourceGroup,
        topicId: topicId,
        subjectId: subjectId,
        topicName: topicName,
        subtopicName: subtopicName
      }) : []
    };
  }

  function parseGvizTable(gvizObj) {
    if (!gvizObj || !gvizObj.table || !Array.isArray(gvizObj.table.rows)) {
      throw new Error('รูปแบบข้อมูล Google Sheet ไม่ถูกต้อง');
    }
    const cols = gvizObj.table.cols || [];
    const rows = gvizObj.table.rows || [];

    // Header row may be in cols[].label OR in rows[0] depending on gviz header auto-detection
    let headers = cols.map(function (c) { return String((c && c.label) || '').trim(); });
    let startIdx = 0;

    const hasValidColLabels = headers.indexOf('id') !== -1 && headers.indexOf('question') !== -1;
    if (!hasValidColLabels && rows.length > 0 && rows[0] && Array.isArray(rows[0].c)) {
      const firstRowVals = rows[0].c.map(function (cell) { return String(cellVal(cell)).trim(); });
      if (firstRowVals.indexOf('id') !== -1 && firstRowVals.indexOf('question') !== -1) {
        headers = firstRowVals;
        startIdx = 1;
      }
    }

    const questions = [];
    for (let r = startIdx; r < rows.length; r++) {
      const row = rows[r];
      if (!row || !Array.isArray(row.c)) continue;
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        const key = headers[c];
        if (!key) continue;
        obj[key] = cellVal(row.c[c]);
      }
      const normalized = normalizeRowObj(obj);
      if (normalized) questions.push(normalized);
    }
    return questions;
  }

  function fetchGvizViaJsonp(spreadsheetId, sheetName, timeoutMs) {
    return new Promise(function (resolve, reject) {
      const cbName = '__maxupsGvizCb_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
      const script = document.createElement('script');
      let done = false;

      const timer = setTimeout(function () {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error('หมดเวลาการเชื่อมต่อ Google Sheet (JSONP)'));
      }, timeoutMs || 12000);

      function cleanup() {
        clearTimeout(timer);
        try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[cbName] = function (payload) {
        if (done) return;
        done = true;
        cleanup();
        try {
          resolve(parseGvizTable(payload));
        } catch (err) {
          reject(err);
        }
      };

      script.onerror = function () {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error('โหลดข้อมูลจาก Google Sheet ไม่สำเร็จ'));
      };

      const url =
        'https://docs.google.com/spreadsheets/d/' +
        encodeURIComponent(spreadsheetId) +
        '/gviz/tq?sheet=' +
        encodeURIComponent(sheetName || 'Questions') +
        '&headers=1&tqx=' +
        encodeURIComponent('out:json;responseHandler:' + cbName) +
        '&_t=' + Date.now();

      script.src = url;
      document.head.appendChild(script);
    });
  }

  function fetchGvizViaFetch(spreadsheetId, sheetName) {
    const url =
      'https://docs.google.com/spreadsheets/d/' +
      encodeURIComponent(spreadsheetId) +
      '/gviz/tq?sheet=' +
      encodeURIComponent(sheetName || 'Questions') +
      '&headers=1&tqx=out:json&_t=' + Date.now();

    return fetch(url, { cache: 'no-store' })
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.text();
      })
      .then(function (txt) {
        const m = txt.match(/setResponse\(([\s\S]+)\);?\s*$/);
        if (!m) throw new Error('รูปแบบการตอบกลับจาก Google Sheet ไม่ถูกต้อง');
        const payload = JSON.parse(m[1]);
        return parseGvizTable(payload);
      });
  }

  function fetchFromAppsScript(webAppUrl) {
    const sep = webAppUrl.indexOf('?') === -1 ? '?' : '&';
    const url = webAppUrl + sep + 'action=questions&includeAll=1&_t=' + Date.now();
    return fetch(url, { cache: 'no-store' })
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (data) {
        if (!data || !data.ok || !Array.isArray(data.questions)) {
          throw new Error((data && data.error) || 'Apps Script ไม่คืนค่ารายการข้อสอบ');
        }
        return data.questions.map(normalizeRowObj).filter(Boolean);
      });
  }

  function saveCache(questions, source) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(questions));
      localStorage.setItem(CACHE_META_KEY, JSON.stringify({
        source: source,
        count: questions.length,
        updatedAt: Date.now()
      }));
    } catch (e) {}
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const list = JSON.parse(raw);
      const meta = JSON.parse(localStorage.getItem(CACHE_META_KEY) || '{}');
      if (Array.isArray(list) && list.length > 0) {
        return { questions: list, meta: meta };
      }
    } catch (e) {}
    return null;
  }

  function getLocalFallbackQuestions() {
    const banks = [
      window.MAXUPS_M1_SCIENCE_QUESTIONS,
      window.MAXUPS_M2_SCIENCE_QUESTIONS,
      window.MAXUPS_M3_SCIENCE_QUESTIONS
    ];
    const combined = [];
    const seenIds = new Set();
    banks.forEach(function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (item) {
        const norm = normalizeRowObj(item);
        if (norm && !seenIds.has(norm.id)) {
          seenIds.add(norm.id);
          combined.push(norm);
        }
      });
    });
    const demo = CONFIG.mergeLocalDemoSamples && Array.isArray(window.MAXUPS_QUESTIONS)
      ? window.MAXUPS_QUESTIONS
      : [];
    if (combined.length > 0) return combined.concat(demo);
    return Array.isArray(window.MAXUPS_QUESTIONS) ? window.MAXUPS_QUESTIONS : [];
  }

  function loadLiveQuestions() {
    const spreadsheetId = REMOTE.spreadsheetId;
    const sheetName = REMOTE.sheetName || 'Questions';
    const webAppUrl = (REMOTE.webAppUrl || '').trim();

    if (webAppUrl) {
      return fetchFromAppsScript(webAppUrl)
        .then(function (questions) {
          saveCache(questions, 'apps_script');
          return { ok: true, source: 'apps_script', questions: questions };
        })
        .catch(function () {
          // Fall back to direct gviz if Apps Script temporarily fails
          return fetchLiveGviz(spreadsheetId, sheetName);
        });
    }

    if (spreadsheetId) {
      return fetchLiveGviz(spreadsheetId, sheetName);
    }

    return Promise.resolve({
      ok: false,
      source: 'local',
      questions: getLocalFallbackQuestions()
    });
  }

  function fetchLiveGviz(spreadsheetId, sheetName) {
    const isFileProtocol = window.location && window.location.protocol === 'file:';
    const attempt = isFileProtocol
      ? fetchGvizViaJsonp(spreadsheetId, sheetName, 12000)
      : fetchGvizViaFetch(spreadsheetId, sheetName).catch(function () {
          return fetchGvizViaJsonp(spreadsheetId, sheetName, 12000);
        });

    return attempt
      .then(function (questions) {
        if (!questions || questions.length === 0) {
          throw new Error('ยังไม่มีข้อสอบในแท็บ ' + sheetName);
        }
        saveCache(questions, 'google_sheets');
        return { ok: true, source: 'google_sheets', questions: questions };
      })
      .catch(function (err) {
        const cached = readCache();
        if (cached) {
          return {
            ok: false,
            source: 'cache',
            error: err && err.message,
            questions: cached.questions,
            cachedAt: cached.meta && cached.meta.updatedAt
          };
        }
        return {
          ok: false,
          source: 'local',
          error: err && err.message,
          questions: getLocalFallbackQuestions()
        };
      });
  }

  function postToAppsScript(payload) {
    const webAppUrl = (REMOTE.webAppUrl || '').trim();
    if (!webAppUrl) return Promise.resolve({ ok: false, skipped: true });
    return fetch(webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false }; });
  }

  return {
    loadLiveQuestions: loadLiveQuestions,
    getLocalFallbackQuestions: getLocalFallbackQuestions,
    postToAppsScript: postToAppsScript,
    hasWriteBack: function () { return Boolean((REMOTE.webAppUrl || '').trim()); }
  };
})();
