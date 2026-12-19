/**
 * MaxUps Quiz — Production Google Apps Script Web App API
 * Spreadsheet ID: 1gTkKAz62B4-RpExxngYxj1m0vmOY0Vz6AfYejxphPtA
 *
 * Endpoints:
 *   GET  ?action=ping       -> health & row counts
 *   GET  ?action=questions  -> published MCQ questions (?includeAll=1 for short_answer too)
 *   GET  ?action=results    -> recent 80 results
 *   GET  ?action=reports    -> recent 50 reports
 *   POST { action: "saveResult", ... } -> append to Results tab
 *   POST { action: "saveReport", ... } -> append to Reports tab
 */

const SPREADSHEET_ID = '1gTkKAz62B4-RpExxngYxj1m0vmOY0Vz6AfYejxphPtA';
const SHEET_QUESTIONS = 'Questions';
const SHEET_RESULTS = 'Results';
const SHEET_REPORTS = 'Reports';
const SUBJECT_LEVEL_TABS = [
  'คณิต_ม.ต้น', 'คณิต_ม.ปลาย',
  'ฟิสิกส์_ม.ต้น', 'ฟิสิกส์_ม.ปลาย',
  'เคมี_ม.ต้น', 'เคมี_ม.ปลาย',
  'ชีวะ_ม.ต้น', 'ชีวะ_ม.ปลาย',
  'วิทย์โลก_ม.ต้น', 'วิทย์โลก_ม.ปลาย'
];

const RESULT_HEADERS = [
  'timestamp', 'sessionId', 'mode', 'modeLabel', 'title',
  'correct', 'answered', 'total', 'percent', 'durationSeconds'
];

const REPORT_HEADERS = [
  'timestamp', 'questionId', 'subjectName', 'topicName', 'reason', 'note', 'status'
];

function getSpreadsheet_() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0 && headers && headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length)
      .setBackground('#0B48A1')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
  }
  return sh;
}

function parseBoolean_(val) {
  if (typeof val === 'boolean') return val;
  const s = String(val || '').trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES';
}

function readQuestions_(includeAll) {
  const ss = getSpreadsheet_();
  const sh = ss.getSheetByName(SHEET_QUESTIONS);
  if (!sh || sh.getLastRow() < 2) {
    return [];
  }
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(function (h) { return String(h).trim(); });
  const idx = {};
  headers.forEach(function (h, i) { idx[h] = i; });

  const out = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const id = String(row[idx.id] || '').trim();
    if (!id) continue;

    const status = String(row[idx.status] || 'ready').trim().toLowerCase();
    if (status === 'draft' || status === 'hidden' || status === 'deleted') {
      continue;
    }

    const qType = String(row[idx.questionType] || 'mcq').trim().toLowerCase();
    if (!includeAll && qType !== 'mcq') {
      continue;
    }

    const choices = [row[idx.choice1], row[idx.choice2], row[idx.choice3], row[idx.choice4], row[idx.choice5]]
      .map(function (c) { return c === null || c === undefined ? '' : String(c).trim(); })
      .filter(function (c) { return c.length > 0; });

    let ansIdx = null;
    if (row[idx.answerIndex] !== '' && row[idx.answerIndex] !== null && row[idx.answerIndex] !== undefined) {
      ansIdx = Number(row[idx.answerIndex]);
    } else if (row[idx.answerChoiceNo] !== '' && row[idx.answerChoiceNo] !== null && row[idx.answerChoiceNo] !== undefined) {
      ansIdx = Number(row[idx.answerChoiceNo]) - 1;
    }

    if (qType === 'mcq' && (choices.length < 2 || ansIdx === null || isNaN(ansIdx) || ansIdx < 0 || ansIdx >= choices.length)) {
      continue;
    }

    const volume = row[idx.volume] ? Number(row[idx.volume]) : null;
    const unitNum = row[idx.unitNum] ? Number(row[idx.unitNum]) : null;
    const hasFigure = parseBoolean_(row[idx.hasFigure]);
    const imagePath = String(row[idx.imagePath] || '').trim();

    const level = String(row[idx.level] || 'ม.3').trim();
    const sourceText = String(row[idx.source] || '').trim();
    const pubLabel = (/ipst|สสวท|sswt/i.test(id + ' ' + sourceText))
      ? 'สสวท.'
      : ((/อักษร/i.test(sourceText) || /^SC[123]-/i.test(id)) ? 'อักษร' : '');
    const yearLabel = pubLabel
      ? (volume ? (pubLabel + ' ' + level + ' ล.' + volume) : (pubLabel + ' ' + level))
      : (volume ? (level + ' ล.' + volume) : level);

    out.push({
      id: id,
      subjectId: String(row[idx.subjectId] || 'sci_m3').trim(),
      subjectName: String(row[idx.subjectName] || 'วิทยาศาสตร์ ม.3').trim(),
      level: level,
      volume: volume,
      unitNum: unitNum,
      topicId: String(row[idx.topicId] || '').trim(),
      topicName: String(row[idx.topicName] || '').trim(),
      subtopicName: String(row[idx.subtopicName] || '').trim(),
      questionType: qType,
      examType: String(row[idx.examType] || 'ข้อสอบเน้นการคิด').trim(),
      difficulty: String(row[idx.difficulty] || 'กลาง').trim(),
      year: yearLabel,
      source: sourceText,
      question: String(row[idx.question] || '').trim(),
      choices: choices,
      answerIndex: ansIdx,
      answerText: String(row[idx.answerText] || '').trim(),
      explanation: String(row[idx.explanation] || '').trim(),
      tip: '',
      hasFigure: hasFigure,
      figureNote: String(row[idx.figureNote] || '').trim(),
      image: imagePath
    });
  }
  return out;
}

function readRecentRows_(sheetName, limit) {
  const ss = getSpreadsheet_();
  const sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(function (h) { return String(h).trim(); });
  const rows = [];
  for (let r = values.length - 1; r >= 1 && rows.length < (limit || 50); r--) {
    const obj = {};
    headers.forEach(function (h, i) { obj[h] = values[r][i]; });
    rows.push(obj);
  }
  return rows;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'questions').trim().toLowerCase();

    if (action === 'ping') {
      const ss = getSpreadsheet_();
      const qAll = readQuestions_(true);
      const qMcq = qAll.filter(function (q) { return q.questionType === 'mcq'; });
      const resSh = ss.getSheetByName(SHEET_RESULTS);
      const repSh = ss.getSheetByName(SHEET_REPORTS);
      return jsonResponse_({
        ok: true,
        spreadsheetTitle: ss.getName(),
        spreadsheetId: SPREADSHEET_ID,
        sheets: ss.getSheets().map(function (s) { return s.getName(); }),
        counts: {
          totalQuestions: qAll.length,
          mcqQuestions: qMcq.length,
          shortAnswerQuestions: qAll.length - qMcq.length,
          results: resSh ? Math.max(0, resSh.getLastRow() - 1) : 0,
          reports: repSh ? Math.max(0, repSh.getLastRow() - 1) : 0
        },
        serverTime: new Date().toISOString()
      });
    }

    if (action === 'results') {
      return jsonResponse_({ ok: true, results: readRecentRows_(SHEET_RESULTS, 80) });
    }

    if (action === 'reports') {
      return jsonResponse_({ ok: true, reports: readRecentRows_(SHEET_REPORTS, 50) });
    }

    const includeAll = String(params.includeAll || '') === '1';
    const questions = readQuestions_(includeAll);
    return jsonResponse_({
      ok: true,
      spreadsheetTitle: 'MaxUps QUIZ',
      total: questions.length,
      questions: questions,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();
    const ss = getSpreadsheet_();

    if (typeof action === 'string' && action.indexOf('pokemonCloud') === 0) {
      return jsonResponse_(handlePokemonCloud_(body));
    }

    if (action === 'LeaderboardGet') {
      return jsonResponse_(handlePokemonCloud_({ action: 'pokemonCloudLeaderboardGet', token: body.token }));
    }

    if (action === 'updateQuestion') {
      return jsonResponse_(handleUpdateQuestion_(ss, body));
    }

    if (action === 'addQuestion') {
      return jsonResponse_(handleAddQuestion_(ss, body));
    }

    if (action === 'deleteQuestion') {
      return jsonResponse_(handleDeleteQuestion_(ss, body));
    }

    if (action === 'saveResult') {
      const sh = getOrCreateSheet_(ss, SHEET_RESULTS, RESULT_HEADERS);
      const total = Number(body.total || 0);
      const correct = Number(body.correct || 0);
      const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
      sh.appendRow([
        new Date().toISOString(),
        String(body.id || ('sess_' + Date.now())),
        String(body.mode || ''),
        String(body.modeLabel || ''),
        String(body.title || ''),
        correct,
        Number(body.answered || 0),
        total,
        percent,
        Number(body.durationSeconds || 0)
      ]);
      return jsonResponse_({ ok: true, saved: 'result' });
    }

    if (action === 'saveReport') {
      const sh = getOrCreateSheet_(ss, SHEET_REPORTS, REPORT_HEADERS);
      sh.appendRow([
        new Date().toISOString(),
        String(body.questionId || ''),
        String(body.subjectName || ''),
        String(body.topicName || ''),
        String(body.reason || ''),
        String(body.note || ''),
        'open'
      ]);
      return jsonResponse_({ ok: true, saved: 'report' });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function findAllQuestionRowsById_(ss, qId) {
  const targetId = String(qId || '').trim();
  if (!targetId) return [];
  const tabNames = SUBJECT_LEVEL_TABS.concat([SHEET_QUESTIONS, 'Mock_Questions']);
  const matches = [];
  for (let t = 0; t < tabNames.length; t++) {
    const sh = ss.getSheetByName(tabNames[t]);
    if (!sh || sh.getLastRow() < 2) continue;
    const values = sh.getDataRange().getValues();
    const headers = values[0].map(function (h) { return String(h || '').trim().replace(/^\uFEFF/, ''); });
    const idCol = headers.indexOf('id');
    if (idCol === -1) continue;
    for (let r = 1; r < values.length; r++) {
      if (String(values[r][idCol] || '').trim() === targetId) {
        matches.push({ sheet: sh, tabName: tabNames[t], rowIndex: r + 1, headers: headers });
        break;
      }
    }
  }
  return matches;
}

function resolveTargetSubjectTab_(ss, body) {
  const combined = [
    body.track, body.subjectId, body.subjectName, body.sheetName, body.category, body.topicName
  ].map(function (v) { return String(v || ''); }).join(' ').toLowerCase();
  const lvRaw = String(body.levelGroup || body.level || '').trim();
  const isSenior = lvRaw === 'ม.ปลาย' || lvRaw === 'ม.4' || lvRaw === 'ม.5' || lvRaw === 'ม.6' || combined.indexOf('ม.ปลาย') !== -1;
  const suffix = isSenior ? 'ม.ปลาย' : 'ม.ต้น';
  let prefix = 'ฟิสิกส์';
  if (combined.indexOf('คณิต') !== -1 || combined.indexOf('math') !== -1) prefix = 'คณิต';
  else if (combined.indexOf('เคมี') !== -1 || combined.indexOf('chem') !== -1) prefix = 'เคมี';
  else if (combined.indexOf('ชีว') !== -1 || combined.indexOf('bio') !== -1) prefix = 'ชีวะ';
  else if (combined.indexOf('โลก') !== -1 || combined.indexOf('ดาราศาสตร์') !== -1 || combined.indexOf('earth') !== -1) prefix = 'วิทย์โลก';
  const targetName = prefix + '_' + suffix;
  return ss.getSheetByName(targetName) || ss.getSheetByName(SHEET_QUESTIONS);
}

function handleUpdateQuestion_(ss, body) {
  const qId = String(body.questionId || body.id || '').trim();
  const matches = findAllQuestionRowsById_(ss, qId);
  if (!matches.length) {
    return { ok: false, success: false, error: 'Question not found: ' + qId };
  }
  const updatedTabs = [];
  for (let m = 0; m < matches.length; m++) {
    const found = matches[m];
    const sh = found.sheet;
    const r = found.rowIndex;
    const h = found.headers;
    const setCol = function (name, val) {
      const idx = h.indexOf(name);
      if (idx !== -1 && val !== undefined) sh.getRange(r, idx + 1).setValue(val);
    };
    if (body.question !== undefined) setCol('question', String(body.question));
    if (body.topic !== undefined) setCol('subtopicName', String(body.topic));
    if (body.explanation !== undefined) setCol('explanation', String(body.explanation));
    if (body.questionImage !== undefined && !body.keepQuestionImage) setCol('imagePath', String(body.questionImage));
    if (Array.isArray(body.choices)) {
      for (let i = 0; i < 5; i++) {
        if (body.choices[i] !== undefined) setCol('choice' + (i + 1), String(body.choices[i]));
      }
    }
    if (body.answer !== undefined) {
      const ansNo = Number(body.answer);
      if (ansNo >= 1 && ansNo <= 5) {
        setCol('answerIndex', ansNo - 1);
        setCol('answerChoiceNo', ansNo);
        if (Array.isArray(body.choices) && body.choices[ansNo - 1] !== undefined) {
          setCol('answerText', String(body.choices[ansNo - 1]));
        }
      }
    }
    updatedTabs.push(found.tabName + ':' + r);
  }
  SpreadsheetApp.flush();
  return { ok: true, success: true, id: qId, updatedTabs: updatedTabs, updatedRow: matches[0].rowIndex };
}

function handleAddQuestion_(ss, body) {
  const sh = resolveTargetSubjectTab_(ss, body);
  if (!sh) return { ok: false, success: false, error: 'Target question sheet missing' };
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim().replace(/^\uFEFF/, ''); });
  const choices = Array.isArray(body.choices) ? body.choices : ['', '', '', ''];
  const ansNo = Math.max(1, Math.min(5, Number(body.answer || 1)));
  const newId = String(body.questionId || body.id || ('MX-' + Date.now()));
  const rowMap = {
    id: newId,
    subjectId: String(body.subjectId || 'custom'),
    subjectName: String(body.subjectName || body.sheetName || body.category || 'MaxUp Custom'),
    level: String(body.level || 'ม.ต้น'),
    volume: 1,
    unitNum: 1,
    topicId: String(body.topicId || 'custom'),
    topicName: String(body.sheetName || body.category || 'ทั่วไป'),
    subtopicName: String(body.topic || body.subtopic || ''),
    questionType: 'mcq',
    examType: String(body.examType || 'MaxUp Custom'),
    difficulty: String(body.difficulty || 'กลาง'),
    source: 'MaxUp Web Editor',
    question: String(body.question || ''),
    choice1: String(choices[0] || ''),
    choice2: String(choices[1] || ''),
    choice3: String(choices[2] || ''),
    choice4: String(choices[3] || ''),
    choice5: String(choices[4] || ''),
    answerIndex: ansNo - 1,
    answerChoiceNo: ansNo,
    answerText: String(choices[ansNo - 1] || ''),
    explanation: String(body.explanation || ''),
    hasFigure: Boolean(body.questionImage),
    figureNote: '',
    imagePath: String(body.questionImage || ''),
    status: 'ready'
  };
  const rowArr = headers.map(function (k) { return rowMap[k] !== undefined ? rowMap[k] : ''; });
  sh.appendRow(rowArr);
  SpreadsheetApp.flush();
  return { ok: true, success: true, id: newId, tab: sh.getName() };
}

function handleDeleteQuestion_(ss, body) {
  const qId = String(body.questionId || body.id || '').trim();
  const matches = findAllQuestionRowsById_(ss, qId);
  if (!matches.length) return { ok: false, success: false, error: 'Question not found: ' + qId };
  const deletedTabs = [];
  for (let m = 0; m < matches.length; m++) {
    const found = matches[m];
    const statusIdx = found.headers.indexOf('status');
    if (statusIdx !== -1) {
      found.sheet.getRange(found.rowIndex, statusIdx + 1).setValue('deleted');
      deletedTabs.push(found.tabName + ':' + found.rowIndex);
    }
  }
  SpreadsheetApp.flush();
  return { ok: true, success: true, id: qId, deleted: true, deletedTabs: deletedTabs };
}
