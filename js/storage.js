// MaxUps Quiz — Local Persistence Layer (Demo Mode)
// Stores history, wrongIds, starredIds, seenIds, reports, and user preferences in localStorage.
window.MaxUpsStorage = (function () {
  const PREFIX = (window.MAXUPS_CONFIG && window.MAXUPS_CONFIG.storagePrefix) || 'maxups_quiz_demo_v1_';

  const KEYS = {
    history: PREFIX + 'history',
    wrong: PREFIX + 'wrong_ids',
    starred: PREFIX + 'starred_ids',
    seen: PREFIX + 'seen_ids',
    stats: PREFIX + 'question_stats',
    reports: PREFIX + 'reports',
    prefs: PREFIX + 'prefs'
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Ignore storage quota issues in private browsing
    }
  }

  function getPrefs() {
    return Object.assign(
      {
        fontSize: 'md', // 'sm' | 'md' | 'lg' | 'xl'
        viewMode: 'card', // 'card' | 'scroll'
        avoidRepeats: true
      },
      readJson(KEYS.prefs, {})
    );
  }

  function savePrefs(partial) {
    const next = Object.assign(getPrefs(), partial);
    writeJson(KEYS.prefs, next);
    return next;
  }

  function getWrongIds() {
    return readJson(KEYS.wrong, []);
  }

  function getStarredIds() {
    return readJson(KEYS.starred, []);
  }

  function getSeenIds() {
    return readJson(KEYS.seen, []);
  }

  function getQuestionStats() {
    return readJson(KEYS.stats, {});
  }

  function markSeen(questionId) {
    if (!questionId) return;
    const seen = new Set(getSeenIds());
    if (seen.has(questionId)) return;
    seen.add(questionId);
    writeJson(KEYS.seen, Array.from(seen));
  }

  function recordAnswer(questionId, isCorrect) {
    const seen = new Set(getSeenIds());
    seen.add(questionId);
    writeJson(KEYS.seen, Array.from(seen));

    const wrong = new Set(getWrongIds());
    if (isCorrect) {
      wrong.delete(questionId);
    } else {
      wrong.add(questionId);
    }
    writeJson(KEYS.wrong, Array.from(wrong));

    const stats = getQuestionStats();
    const cur = stats[questionId] || { attempts: 0, correct: 0, lastAt: 0 };
    cur.attempts += 1;
    if (isCorrect) cur.correct += 1;
    cur.lastAt = Date.now();
    stats[questionId] = cur;
    writeJson(KEYS.stats, stats);
  }

  function toggleStar(questionId) {
    const starred = new Set(getStarredIds());
    let isNowStarred = false;
    if (starred.has(questionId)) {
      starred.delete(questionId);
      isNowStarred = false;
    } else {
      starred.add(questionId);
      isNowStarred = true;
    }
    writeJson(KEYS.starred, Array.from(starred));
    return isNowStarred;
  }

  function isStarred(questionId) {
    return getStarredIds().includes(questionId);
  }

  function getHistory() {
    return readJson(KEYS.history, []);
  }

  function addHistoryEntry(entry) {
    const list = getHistory();
    list.unshift(entry);
    writeJson(KEYS.history, list.slice(0, 80));
    return list;
  }

  function getReports() {
    return readJson(KEYS.reports, []);
  }

  function addReport(report) {
    const list = getReports();
    list.unshift(report);
    writeJson(KEYS.reports, list.slice(0, 50));
    return list;
  }

  function clearAllDemoData() {
    Object.values(KEYS).forEach(function (k) {
      try {
        localStorage.removeItem(k);
      } catch (e) {}
    });
  }

  return {
    getPrefs,
    savePrefs,
    getWrongIds,
    getStarredIds,
    getSeenIds,
    getQuestionStats,
    markSeen,
    recordAnswer,
    toggleStar,
    isStarred,
    getHistory,
    addHistoryEntry,
    getReports,
    addReport,
    clearAllDemoData
  };
})();
