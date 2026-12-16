function appDataBook_(create) {
  return pokemonCloudBook_(create === true);
}

function findSheetByName_(book, name) {
  if (!book) return null;
  const sheets = book.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName() === name) return sheets[i];
  }
  return null;
}

function quizProfilesSheet_(create) {
  const book = appDataBook_(create === true);
  if (!book) return null;
  let sheet = book.getSheetByName('User_Profiles');
  if (!sheet && create === true) {
    sheet = book.insertSheet('User_Profiles');
    sheet.getRange(1, 1).setValue('MaxUps Quiz — User Profiles (Cloud)');
    sheet.getRange(2, 1, 1, 8).setValues([[
      'Username', 'Display Name', 'Total Answered', 'Total Correct',
      'Accuracy', 'Streak', 'Last Active', 'Cloud Owner ID'
    ]]);
    sheet.getRange(2, 1, 1, 8).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
    sheet.setFrozenRows(2);
  }
  return sheet || null;
}

function quizProfileRow_(sheet, username) {
  const count = sheet ? sheet.getLastRow() - 2 : 0;
  const key = String(username ?? '').trim().toLowerCase();
  if (count <= 0 || !key) return 0;
  // Sheets may store an older all-numeric username as a number.
  const values = sheet.getRange(3, 1, count, 1).getValues();
  for (let index = values.length - 1; index >= 0; index--) {
    if (String(values[index][0] ?? '').trim().toLowerCase() === key) return index + 3;
  }
  return 0;
}

function ensureCommunityChatSheet_(book) {
  if (!book) return null;
  let sheet = book.getSheetByName('Community_Chat');
  if (!sheet) {
    sheet = book.insertSheet('Community_Chat');
    sheet.getRange(1, 1).setValue('MaxUps Quiz — Community Chat (Cloud)');
    sheet.getRange(2, 1, 1, 7).setValues([[
      'Message ID', 'Timestamp', 'Username', 'Display Name', 'Message', 'Reply To ID', 'Topic Tag'
    ]]);
    sheet.getRange(2, 1, 1, 7).setFontWeight('bold').setBackground('#0F766E').setFontColor('#FFFFFF');
    sheet.setFrozenRows(2);
  }
  return sheet;
}

function migrateUserDataToCloudSheet() {
  const source = getSpreadsheet_();
  const target = appDataBook_(true);
  if (!source || !target) {
    const msg = 'ไม่พบไฟล์ต้นทางหรือไฟล์ Cloud ปลายทาง';
    Logger.log(msg);
    try { SpreadsheetApp.getUi().alert(msg); } catch (_) {}
    return msg;
  }
  if (source.getId() === target.getId()) {
    const msg = 'Active spreadsheet และไฟล์ Cloud เป็นไฟล์เดียวกันอยู่แล้ว';
    Logger.log(msg);
    try { SpreadsheetApp.getUi().alert(msg); } catch (_) {}
    return msg;
  }
  const tabs = [
    'User_Profiles',
    'Log_Quiz_Results',
    'Community_Chat',
    'Log_Question_Validations',
    'Question_Validation_Counts'
  ];
  const copied = [];
  const skipped = [];
  tabs.forEach(name => {
    const src = findSheetByName_(source, name);
    if (!src || src.getLastRow() < 1 || src.getLastColumn() < 1) {
      skipped.push(name + ' (ไม่มีข้อมูลในต้นทาง)');
      return;
    }
    const headerRows = (name === 'User_Profiles' || name === 'Community_Chat') ? 2 : 1;
    let dst = findSheetByName_(target, name);
    if (dst && dst.getLastRow() > headerRows) {
      if (name === 'User_Profiles' && src.getLastRow() > 2) {
        const existing = new Set(
          dst.getRange(3, 1, dst.getLastRow() - 2, 1).getValues()
            .map(r => String(r[0] || '').trim().toLowerCase())
            .filter(Boolean)
        );
        const srcCols = src.getLastColumn();
        const width = Math.max(8, srcCols, dst.getLastColumn());
        if (dst.getMaxColumns() < width) {
          dst.insertColumnsAfter(dst.getMaxColumns(), width - dst.getMaxColumns());
        }
        if (!String(dst.getRange(2, 8).getValue() || '').trim()) {
          dst.getRange(2, 8).setValue('Cloud Owner ID');
        }
        const missingRows = [];
        src.getRange(3, 1, src.getLastRow() - 2, srcCols).getValues().forEach(r => {
          const uname = String(r[0] || '').trim().toLowerCase();
          if (!uname || existing.has(uname)) return;
          existing.add(uname);
          missingRows.push(Array.from({ length: width }, (_, i) => i < r.length ? r[i] : ''));
        });
        if (missingRows.length > 0) {
          dst.getRange(dst.getLastRow() + 1, 1, missingRows.length, width).setValues(missingRows);
          copied.push(name + ' (+' + missingRows.length + ' แถวที่ขาด)');
        } else {
          skipped.push(name + ' (มีครบใน Cloud อยู่แล้ว)');
        }
        return;
      }
      skipped.push(name + ' (มีข้อมูลใน Cloud อยู่แล้ว)');
      return;
    }
    if (!dst) dst = target.insertSheet(name);
    else dst.clearContents();
    const rows = src.getLastRow();
    const cols = src.getLastColumn();
    const values = src.getRange(1, 1, rows, cols).getValues();
    dst.getRange(1, 1, rows, cols).setValues(values);
    dst.setFrozenRows(Math.min(headerRows, rows));
    copied.push(name + ' (' + rows + ' แถว)');
  });
  SpreadsheetApp.flush();
  const summary = 'ย้ายข้อมูลผู้ใช้เข้า Cloud Sheet เสร็จสิ้น\n' +
    '• Source: ' + source.getName() + ' (' + source.getId() + ')\n' +
    '• Target: ' + target.getName() + ' (' + target.getId() + ')\n' +
    '• คัดลอกแล้ว: ' + (copied.length ? copied.join(', ') : '-') + '\n' +
    '• ข้าม: ' + (skipped.length ? skipped.join(', ') : '-') + '\n' +
    '(ข้อมูลเดิมในไฟล์ข้อสอบยังคงอยู่ครบ ไม่ถูกลบ)';
  Logger.log(summary);
  try { SpreadsheetApp.getUi().alert(summary); } catch (_) {}
  return summary;
}

function setupQuizAccountSheet() {
  return migrateUserDataToCloudSheet();
}

function quizCloudBindProfile_(sheet, username, owner) {
  const row = quizProfileRow_(sheet, username);
  if (!row) return { ok: true, linked: false };
  const ownerCell = sheet.getRange(row, 8);
  const existingOwner = String(ownerCell.getValue() || '').trim();
  if (existingOwner && existingOwner !== String(owner)) return { ok: false, code: 'quiz_link_conflict' };
  if (!String(sheet.getRange(2, 8).getValue() || '').trim()) sheet.getRange(2, 8).setValue('Cloud Owner ID');
  if (!existingOwner) ownerCell.setValue(owner);
  return { ok: true, linked: true };
}

function quizCloudIdentity_(data) {
  const secret = PropertiesService.getScriptProperties().getProperty('POKEMON_CLOUD_SECRET');
  const owner = pokemonCloudReadToken_(secret, data.token);
  const username = typeof data.username === 'string' ? data.username : '';
  if (!owner || !/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username)) return null;
  const book = pokemonCloudBook_(false);
  const accounts = book?.getSheetByName('Pokemon Accounts');
  if (!accounts) return null;
  const row = pokemonCloudRow_(accounts, 'u:' + pokemonCloudMac_(secret, 'user:' + username));
  if (!row || accounts.getRange(row, 2).getValue() !== owner) return null;
  const profiles = quizProfilesSheet_(true);
  const profileRow = quizProfileRow_(profiles, username);
  if (profileRow && String(profiles.getRange(profileRow, 8).getValue() || '').trim() !== owner) return null;
  return { owner, username, book, profiles };
}

function quizCloudDate_(value) {
  const timestamp = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : '';
}

function quizCloudCount_(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function quizCloudSnapshot_(raw, username) {
  if (typeof raw !== 'string' || raw.length > 2000000) return null;
  const data = JSON.parse(raw);
  if (!data?.progress || typeof data.progress !== 'object' || Array.isArray(data.progress) || !Array.isArray(data.exams)) return null;
  const progress = Object.create(null);
  for (const [id, item] of Object.entries(data.progress)) {
    const timestamp = quizCloudDate_(item?.timestamp);
    if (!id || id.length > 500 || !timestamp || typeof item?.isCorrect !== 'boolean') continue;
    progress[id] = {
      selected: Number.isInteger(item.selected) ? item.selected : null,
      isCorrect: item.isCorrect,
      category: String(item.category || '').slice(0, 180),
      timestamp,
      attempts: Math.max(1, quizCloudCount_(item.attempts)),
      wrongCount: Math.max(item.isCorrect ? 0 : 1, quizCloudCount_(item.wrongCount)),
      lastWrongAt: quizCloudDate_(item.lastWrongAt) || (!item.isCorrect ? timestamp : null)
    };
  }
  const exams = [];
  for (const item of data.exams) {
    const timestamp = quizCloudDate_(item?.timestamp);
    if (typeof item?.id !== 'string' || !item.id || item.id.length > 120 || !timestamp) continue;
    const total = quizCloudCount_(item.total);
    const score = Math.min(total, quizCloudCount_(item.score));
    exams.push({
      id: item.id, username, category: String(item.category || '').slice(0, 180), score, total,
      percentage: total ? Math.round(score * 100 / total) : 0,
      mode: String(item.mode || 'exam').slice(0, 40), timestamp
    });
  }
  const deletedExams = [...new Set((Array.isArray(data.deletedExams) ? data.deletedExams : [])
    .filter(id => typeof id === 'string' && id.length > 0 && id.length <= 120).map(id => id.slice(0, 120)))].slice(-5000);
  const baseline = data.profileBaseline && typeof data.profileBaseline === 'object' ? data.profileBaseline : null;
  const profileBaseline = baseline ? {
    total: quizCloudCount_(baseline.total),
    correct: Math.min(quizCloudCount_(baseline.total), quizCloudCount_(baseline.correct)),
    knownIds: [...new Set((Array.isArray(baseline.knownIds) ? baseline.knownIds : [])
      .filter(id => typeof id === 'string' && id.length > 0 && id.length <= 500))].slice(0, 10000)
  } : null;
  const dismissedAnnouncements = Object.create(null);
  if (data.dismissedAnnouncements && typeof data.dismissedAnnouncements === 'object' && !Array.isArray(data.dismissedAnnouncements)) {
    let count = 0;
    for (const [annId, ver] of Object.entries(data.dismissedAnnouncements)) {
      if (count >= 500) break;
      const cleanId = String(annId || '').trim().slice(0, 120);
      const cleanVer = Number.isInteger(Number(ver)) && Number(ver) > 0 ? Math.min(999999, Number(ver)) : 0;
      if (!cleanId || !cleanVer) continue;
      dismissedAnnouncements[cleanId] = cleanVer;
      count++;
    }
  }
  return { progress, exams, deletedExams, profileBaseline, dismissedAnnouncements };
}

function mergeQuizCloudSnapshot_(previous, incoming) {
  for (const [id, next] of Object.entries(incoming.progress)) {
    const old = previous.progress[id];
    if (!old) {
      previous.progress[id] = next;
      continue;
    }
    const answer = next.timestamp > old.timestamp ? next : old;
    previous.progress[id] = {
      ...answer,
      attempts: Math.max(old.attempts, next.attempts),
      wrongCount: Math.max(old.wrongCount, next.wrongCount),
      lastWrongAt: [old.lastWrongAt || '', next.lastWrongAt || ''].sort()[1] || null
    };
  }
  const exams = new Map(previous.exams.map(exam => [exam.id, exam]));
  incoming.exams.forEach(exam => { if (!exams.has(exam.id)) exams.set(exam.id, exam); });
  previous.deletedExams = [...new Set([...(previous.deletedExams || []), ...(incoming.deletedExams || [])])].slice(-5000);
  if (!previous.profileBaseline) previous.profileBaseline = incoming.profileBaseline || null;
  const mergedDismissed = { ...(previous.dismissedAnnouncements || {}) };
  for (const [annId, ver] of Object.entries(incoming.dismissedAnnouncements || {})) {
    const cleanVer = Number(ver) || 0;
    if (cleanVer > (Number(mergedDismissed[annId]) || 0)) {
      mergedDismissed[annId] = cleanVer;
    }
  }
  previous.dismissedAnnouncements = mergedDismissed;
  const deleted = new Set(previous.deletedExams);
  previous.exams = [...exams.values()].filter(exam => !deleted.has(exam.id))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 3000);
  return previous;
}

function quizCloudSheetText_(value) {
  const text = String(value || '').trim().slice(0, 180);
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

function quizCloudProfileBaseline_(sheet, username, progress) {
  const row = quizProfileRow_(sheet, username);
  const old = row ? sheet.getRange(row, 3, 1, 2).getValues()[0] : [0, 0];
  const total = Math.max(0, Math.floor(Number(old[0]) || 0));
  const correct = Math.min(total, Math.max(0, Math.floor(Number(old[1]) || 0)));
  return { total, correct, knownIds: Object.keys(progress || {}).slice(0, 10000) };
}

function quizCloudUpdateProfile_(sheet, username, displayName, progress, owner, profileBaseline) {
  const row = quizProfileRow_(sheet, username);
  const old = row ? sheet.getRange(row, 2, 1, 5).getValues()[0] : [];
  if (row) {
    const existingOwner = String(sheet.getRange(row, 8).getValue() || '').trim();
    if (existingOwner && existingOwner !== owner) throw new Error('profile_owner_conflict');
  }
  const name = String(old[0] || displayName || username).trim().slice(0, 100);
  const baseline = profileBaseline || quizCloudProfileBaseline_(sheet, username, progress);
  const known = new Set(baseline.knownIds || []);
  const newAnswers = Object.entries(progress).filter(([id]) => !known.has(id)).map(([, answer]) => answer);
  const total = baseline.total + newAnswers.length;
  const correct = baseline.correct + newAnswers.filter(answer => answer.isCorrect).length;
  const accuracy = total ? Math.round(correct * 100 / total) : 0;
  if (!String(sheet.getRange(2, 8).getValue() || '').trim()) sheet.getRange(2, 8).setValue('Cloud Owner ID');
  const targetRow = row || Math.max(3, sheet.getLastRow() + 1);
  if (!row) sheet.getRange(targetRow, 1).setNumberFormat('@');
  sheet.getRange(targetRow, 1, 1, 8).setValues([[
    username, quizCloudSheetText_(name), total, correct, accuracy + '%', Number(old[4]) || 1,
    new Date().toISOString(), owner
  ]]);
  return name;
}

function handleQuizCloud_(data) {
  const identity = quizCloudIdentity_(data);
  if (!identity) return { ok: false, code: 'sign_in' };
  const profiles = identity.profiles;
  if (!profiles) return { ok: false, code: 'quiz_link_unavailable' };
  return pokemonCloudLocked_(() => {
    let sheet = identity.book.getSheetByName('Quiz Saves');
    const existing = sheet ? pokemonCloudLoad_(sheet, identity.owner) : { save: null, revision: 0 };
    const previous = existing.save
      ? quizCloudSnapshot_(existing.save, identity.username)
      : { progress: Object.create(null), exams: [] };
    if (!previous) return { ok: false, code: 'invalid_save' };
    if (data.action === 'pokemonCloudQuizRead') {
      return { ok: true, save: JSON.stringify(previous), revision: existing.revision };
    }
    if (data.action !== 'pokemonCloudQuizWrite') return { ok: false, code: 'unknown_action' };
    let incoming;
    try { incoming = quizCloudSnapshot_(data.save, identity.username); } catch (_) {}
    if (!incoming) return { ok: false, code: 'invalid_save' };
    const merged = mergeQuizCloudSnapshot_(previous, incoming);
    if (!merged.profileBaseline) merged.profileBaseline = quizCloudProfileBaseline_(profiles, identity.username, merged.progress);
    const save = JSON.stringify(merged);
    if (save.length > 2000000) return { ok: false, code: 'invalid_save' };
    if (existing.save !== save) {
      const payload = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(save)).getBytes());
      if (payload.length > POKEMON_CLOUD_CHUNK * POKEMON_CLOUD_CHUNKS) return { ok: false, code: 'invalid_save' };
      if (!sheet) {
        sheet = identity.book.insertSheet('Quiz Saves');
        sheet.appendRow(['Owner ID', 'Revision', 'Saved at',
          ...Array.from({ length: POKEMON_CLOUD_CHUNKS }, (_, i) => 'Save part ' + (i + 1))]);
      }
      const cells = Array.from({ length: POKEMON_CLOUD_CHUNKS }, (_, i) => {
        const chunk = payload.slice(i * POKEMON_CLOUD_CHUNK, (i + 1) * POKEMON_CLOUD_CHUNK);
        return chunk ? 'b:' + chunk : '';
      });
      const row = pokemonCloudRow_(sheet, identity.owner) || sheet.getLastRow() + 1;
      sheet.getRange(row, 1, 1, cells.length + 3)
        .setValues([[identity.owner, existing.revision + 1, new Date().toISOString(), ...cells]]);
    }
    const displayName = quizCloudUpdateProfile_(profiles, identity.username, data.displayName, merged.progress, identity.owner, merged.profileBaseline);
    return { ok: true, save, revision: existing.revision + (existing.save !== save ? 1 : 0), displayName };
  });
}
