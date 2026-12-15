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

    const choices = [row[idx.choice1], row[idx.choice2], row[idx.choice3], row[idx.choice4]]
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

    out.push({
      id: id,
      subjectId: String(row[idx.subjectId] || 'sci_m3').trim(),
      subjectName: String(row[idx.subjectName] || 'วิทยาศาสตร์ ม.3').trim(),
      level: String(row[idx.level] || 'ม.3').trim(),
      volume: volume,
      unitNum: unitNum,
      topicId: String(row[idx.topicId] || '').trim(),
      topicName: String(row[idx.topicName] || '').trim(),
      subtopicName: String(row[idx.subtopicName] || '').trim(),
      questionType: qType,
      examType: String(row[idx.examType] || 'ข้อสอบเน้นการคิด').trim(),
      difficulty: String(row[idx.difficulty] || 'กลาง').trim(),
      year: volume ? ('อักษร ม.3 ล.' + volume) : 'อักษร ม.3',
      source: String(row[idx.source] || '').trim(),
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
