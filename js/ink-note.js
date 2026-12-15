// MaxUps Quiz — GoodNotes-Style Scratchpad & Vector Ink System (Ported from PLE CC Quiz)
(function () {
  'use strict';

  const INK_DB_NAME = 'maxups_quiz_notes_db_v1';
  const INK_STORE_NAME = 'practice_notes';
  const SIM_SESSION_STORAGE_KEY = 'maxups_quiz_sim_ink_v1';
  const PRACTICE_FALLBACK_LS_PREFIX = 'maxups_quiz_notes_fallback_v1__';
  const INK_SPACE_STEP_PX = 240;
  const INK_SPACE_MAX_PX = 2400;
  const MAX_UNDO_STEPS = 30;

  const INK_COLOR_LIGHT = {
    black: '#1C2320',
    blue: '#2563EB',
    red: '#DC2626',
    green: '#008052',
    violet: '#8038D4',
    orange: '#C34F05',
    pink: '#C02069',
    teal: '#007786'
  };
  const HIGHLIGHT_COLOR_LIGHT = {
    yellow: '#FACC15',
    green: '#4ADE80',
    cyan: '#38BDF8',
    red: '#F87171',
    violet: '#A78BFA',
    orange: '#FB923C',
    pink: '#F472B6',
    teal: '#2DD4BF'
  };

  let toolbarVisible = true;
  let inkTool = 'hand'; // 'hand' | 'pen' | 'highlighter' | 'eraser'
  let inkLastDrawTool = 'pen';
  let inkColor = 'black';
  let inkHighlightColor = 'yellow';
  let inkPenSize = 3;
  let inkHighlightSize = 18;
  let inkEraserSize = 18;
  let inkVisible = true;

  let currentScope = 'practice'; // 'practice' | 'exam'
  let currentInkQId = '';
  let activeCardEl = null;
  let currentCardsRoot = null;
  let toastCallback = null;

  let inkIdbPromise = null;
  let preloaded = false;
  const practiceNotesCache = new Map(); // qId -> NoteDoc
  const examNotesCache = new Map(); // qId -> NoteDoc
  const inkHistoryByQId = new Map(); // qId -> { undo: [], redo: [] }

  let activeDrawState = null;
  let resizeRafId = 0;

  function notify(msg) {
    if (typeof toastCallback === 'function') toastCallback(msg);
  }

  function createEmptyNoteDoc(qId) {
    return {
      qId: String(qId || ''),
      updatedAt: Date.now(),
      pad: { extraPx: 0 },
      sheet: { strokes: [] }
    };
  }

  function cloneNoteDoc(doc) {
    return JSON.parse(JSON.stringify(doc));
  }

  function ensureNoteDocShape(doc, qId) {
    if (!doc || typeof doc !== 'object') return createEmptyNoteDoc(qId);
    if (!doc.pad || typeof doc.pad !== 'object') doc.pad = { extraPx: 0 };
    if (typeof doc.pad.extraPx !== 'number') doc.pad.extraPx = 0;
    if (!doc.sheet || !Array.isArray(doc.sheet.strokes)) doc.sheet = { strokes: [] };
    if (!doc.qId && qId) doc.qId = String(qId);
    return doc;
  }

  function isNoteDocEmpty(doc) {
    if (!doc) return true;
    const hasStrokes = Array.isArray(doc.sheet && doc.sheet.strokes) && doc.sheet.strokes.length > 0;
    const hasSpace = Boolean(doc.pad && Number(doc.pad.extraPx) > 0);
    return !(hasStrokes || hasSpace);
  }

  function resolveStrokeColor(colorKey, toolType) {
    if (toolType === 'highlighter') {
      return HIGHLIGHT_COLOR_LIGHT[colorKey] || HIGHLIGHT_COLOR_LIGHT.yellow;
    }
    return INK_COLOR_LIGHT[colorKey] || INK_COLOR_LIGHT.black;
  }

  function getActiveNoteMap() {
    return currentScope === 'exam' ? examNotesCache : practiceNotesCache;
  }

  function getOrCreateNoteDoc(qId) {
    const map = getActiveNoteMap();
    let doc = map.get(qId);
    if (!doc) {
      doc = createEmptyNoteDoc(qId);
      map.set(qId, doc);
    } else {
      ensureNoteDocShape(doc, qId);
    }
    return doc;
  }

  // ==================== PERSISTENCE (IndexedDB + localStorage + sessionStorage) ====================
  function openInkDatabase() {
    if (inkIdbPromise) return inkIdbPromise;
    inkIdbPromise = new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(INK_DB_NAME, 1);
        req.onupgradeneeded = function (ev) {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(INK_STORE_NAME)) {
            db.createObjectStore(INK_STORE_NAME, { keyPath: 'qId' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
    return inkIdbPromise;
  }

  function preloadNotes() {
    if (preloaded) return Promise.resolve();
    preloaded = true;

    try {
      const fbRaw = localStorage.getItem(PRACTICE_FALLBACK_LS_PREFIX + 'default');
      if (fbRaw) {
        const fbMap = JSON.parse(fbRaw);
        Object.keys(fbMap || {}).forEach(function (qId) {
          const doc = ensureNoteDocShape(fbMap[qId], qId);
          if (!isNoteDocEmpty(doc)) practiceNotesCache.set(qId, doc);
        });
      }
    } catch (e) {}

    try {
      const simRaw = sessionStorage.getItem(SIM_SESSION_STORAGE_KEY);
      if (simRaw) {
        const simMap = JSON.parse(simRaw);
        Object.keys(simMap || {}).forEach(function (qId) {
          const doc = ensureNoteDocShape(simMap[qId], qId);
          if (!isNoteDocEmpty(doc)) examNotesCache.set(qId, doc);
        });
      }
    } catch (e) {}

    return openInkDatabase().then(function (db) {
      if (!db) return;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(INK_STORE_NAME, 'readonly');
          const store = tx.objectStore(INK_STORE_NAME);
          const req = store.getAll();
          req.onsuccess = function () {
            (req.result || []).forEach(function (row) {
              if (row && row.qId && row.doc) {
                const doc = ensureNoteDocShape(row.doc, row.qId);
                if (!isNoteDocEmpty(doc)) practiceNotesCache.set(String(row.qId), doc);
              }
            });
            resolve();
          };
          req.onerror = function () { resolve(); };
        } catch (e) {
          resolve();
        }
      });
    }).then(function () {
      redrawAllVisibleCards();
      updateTopbarNoteButton();
    });
  }

  function persistExamNotes() {
    try {
      const obj = {};
      examNotesCache.forEach(function (v, k) {
        if (!isNoteDocEmpty(v)) obj[k] = v;
      });
      sessionStorage.setItem(SIM_SESSION_STORAGE_KEY, JSON.stringify(obj));
    } catch (e) {}
  }

  function persistPracticeNote(qId, doc) {
    const empty = isNoteDocEmpty(doc);
    if (empty) {
      practiceNotesCache.delete(qId);
    } else {
      doc.updatedAt = Date.now();
      practiceNotesCache.set(qId, cloneNoteDoc(doc));
    }

    openInkDatabase().then(function (db) {
      if (db) {
        try {
          const tx = db.transaction(INK_STORE_NAME, 'readwrite');
          const store = tx.objectStore(INK_STORE_NAME);
          if (empty) store.delete(qId);
          else store.put({ qId: qId, doc: cloneNoteDoc(doc), updatedAt: doc.updatedAt });
          return;
        } catch (e) {}
      }
      try {
        const obj = {};
        practiceNotesCache.forEach(function (v, k) { obj[k] = v; });
        localStorage.setItem(PRACTICE_FALLBACK_LS_PREFIX + 'default', JSON.stringify(obj));
      } catch (e) {}
    });
  }

  function saveNoteDoc(qId, doc) {
    if (!qId) return;
    ensureNoteDocShape(doc, qId);
    if (currentScope === 'exam') {
      if (isNoteDocEmpty(doc)) examNotesCache.delete(qId);
      else examNotesCache.set(qId, cloneNoteDoc(doc));
      persistExamNotes();
    } else {
      persistPracticeNote(qId, doc);
    }
    updateTopbarNoteButton();
  }

  function clearAllPracticeNotesDb() {
    practiceNotesCache.clear();
    try { localStorage.removeItem(PRACTICE_FALLBACK_LS_PREFIX + 'default'); } catch (e) {}
    return openInkDatabase().then(function (db) {
      if (!db) return;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(INK_STORE_NAME, 'readwrite');
          tx.objectStore(INK_STORE_NAME).clear();
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { resolve(); };
        } catch (e) {
          resolve();
        }
      });
    });
  }

  // ==================== UNDO / REDO ====================
  function getHistoryEntry(qId) {
    let h = inkHistoryByQId.get(qId);
    if (!h) {
      h = { undo: [], redo: [] };
      inkHistoryByQId.set(qId, h);
    }
    return h;
  }

  function pushUndoSnapshot(qId, snapshotDoc) {
    if (!qId) return;
    const h = getHistoryEntry(qId);
    h.undo.push(cloneNoteDoc(snapshotDoc));
    if (h.undo.length > MAX_UNDO_STEPS) h.undo.shift();
    h.redo = [];
    updateUndoRedoButtons();
  }

  function updateUndoRedoButtons() {
    const h = currentInkQId ? inkHistoryByQId.get(currentInkQId) : null;
    const uBtn = document.getElementById('btnInkUndo');
    const rBtn = document.getElementById('btnInkRedo');
    if (uBtn) uBtn.disabled = !(h && h.undo.length > 0);
    if (rBtn) rBtn.disabled = !(h && h.redo.length > 0);
  }

  function undoQuizInk() {
    if (!currentInkQId) return;
    const h = getHistoryEntry(currentInkQId);
    if (!h.undo.length) return;
    const currentDoc = getOrCreateNoteDoc(currentInkQId);
    h.redo.push(cloneNoteDoc(currentDoc));
    const prevDoc = h.undo.pop();
    saveNoteDoc(currentInkQId, prevDoc);
    if (activeCardEl) {
      applyPadHeightToCard(activeCardEl, prevDoc);
      redrawCardCanvas(activeCardEl, prevDoc);
    }
    updateUndoRedoButtons();
  }

  function redoQuizInk() {
    if (!currentInkQId) return;
    const h = getHistoryEntry(currentInkQId);
    if (!h.redo.length) return;
    const currentDoc = getOrCreateNoteDoc(currentInkQId);
    h.undo.push(cloneNoteDoc(currentDoc));
    const nextDoc = h.redo.pop();
    saveNoteDoc(currentInkQId, nextDoc);
    if (activeCardEl) {
      applyPadHeightToCard(activeCardEl, nextDoc);
      redrawCardCanvas(activeCardEl, nextDoc);
    }
    updateUndoRedoButtons();
  }

  // ==================== VECTOR RENDERING & ERASER ====================
  function drawStrokeBatch(ctx, strokes, surfaceWidth, alpha) {
    if (!strokes.length) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      if (!s || !Array.isArray(s.pts) || s.pts.length === 0) continue;
      const toolType = s.tool || 'pen';
      const color = resolveStrokeColor(s.color || (toolType === 'highlighter' ? 'yellow' : 'black'), toolType);
      const size = Number(s.size) || (toolType === 'highlighter' ? 18 : 3);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = size;

      const pts = s.pts;
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0][0] * surfaceWidth, pts[0][1], size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(pts[0][0] * surfaceWidth, pts[0][1]);
      if (pts.length === 2) {
        ctx.lineTo(pts[1][0] * surfaceWidth, pts[1][1]);
      } else {
        for (let j = 1; j < pts.length - 1; j++) {
          const x1 = pts[j][0] * surfaceWidth;
          const y1 = pts[j][1];
          const x2 = pts[j + 1][0] * surfaceWidth;
          const y2 = pts[j + 1][1];
          ctx.quadraticCurveTo(x1, y1, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0] * surfaceWidth, last[1]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStrokesOnContext(ctx, strokes, surfaceWidth) {
    if (!ctx || !strokes || !strokes.length || !surfaceWidth) return;
    const hlStrokes = [];
    const penStrokes = [];
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      if (!s) continue;
      if (s.tool === 'highlighter') hlStrokes.push(s);
      else penStrokes.push(s);
    }
    drawStrokeBatch(ctx, hlStrokes, surfaceWidth, 0.36);
    drawStrokeBatch(ctx, penStrokes, surfaceWidth, 1);
  }

  function decimateStrokePoints(pts, surfaceWidth) {
    if (!pts || pts.length <= 2) return pts;
    const out = [pts[0]];
    let prevX = pts[0][0] * surfaceWidth;
    let prevY = pts[0][1];
    for (let i = 1; i < pts.length - 1; i++) {
      const cx = pts[i][0] * surfaceWidth;
      const cy = pts[i][1];
      const dx = cx - prevX;
      const dy = cy - prevY;
      if (dx * dx + dy * dy >= 2.2) {
        out.push(pts[i]);
        prevX = cx;
        prevY = cy;
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  function distPointToSegmentSq(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 0.0001) {
      const dx = px - ax;
      const dy = py - ay;
      return dx * dx + dy * dy;
    }
    let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = px - (ax + t * abx);
    const dy = py - (ay + t * aby);
    return dx * dx + dy * dy;
  }

  function eraseInkAt(doc, canvas, pt) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const radiusPx = inkEraserSize * 0.5;
    const strokes = doc.sheet && doc.sheet.strokes;
    if (!strokes || !strokes.length) return false;

    let changed = false;
    const nextStrokes = [];
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      const pts = s.pts;
      if (!pts || !pts.length) continue;
      const hitR = radiusPx + (Number(s.size) || 3) * 0.45;
      const hitRSq = hitR * hitR;

      if (pts.length === 1) {
        const dx = pts[0][0] * w - pt.xPx;
        const dy = pts[0][1] - pt.yPx;
        if (dx * dx + dy * dy <= hitRSq) changed = true;
        else nextStrokes.push(s);
        continue;
      }

      let touched = false;
      for (let j = 1; j < pts.length; j++) {
        const prev = pts[j - 1];
        const curr = pts[j];
        if (distPointToSegmentSq(pt.xPx, pt.yPx, prev[0] * w, prev[1], curr[0] * w, curr[1]) <= hitRSq) {
          touched = true;
          break;
        }
      }
      if (touched) changed = true;
      else nextStrokes.push(s);
    }

    if (changed) {
      doc.sheet.strokes = nextStrokes;
    }
    return changed;
  }

  // ==================== CARD SURFACE MANAGEMENT ====================
  function applyPadHeightToCard(cardEl, doc) {
    if (!cardEl) return;
    const sheetEl = cardEl.querySelector('.quiz-ink-pad-sheet');
    const surfaceEl = cardEl.querySelector('.quiz-ink-pad-surface');
    if (!sheetEl || !surfaceEl) return;
    const extraPx = (doc && doc.pad && Number(doc.pad.extraPx)) || 0;
    if (extraPx > 0) {
      sheetEl.style.display = 'block';
      surfaceEl.style.height = extraPx + 'px';
    } else {
      sheetEl.style.display = 'none';
      surfaceEl.style.height = '0px';
    }
  }

  function redrawCardCanvas(cardEl, docOverride) {
    if (!cardEl) return;
    const canvasEl = cardEl.querySelector(':scope > .quiz-ink-canvas');
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (!w || !h) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(w, h), Math.sqrt(8000000 / (w * h)));
    const width = Math.max(1, Math.floor(w * ratio));
    const height = Math.max(1, Math.floor(h * ratio));
    if (canvasEl.width !== width || canvasEl.height !== height) {
      canvasEl.width = width;
      canvasEl.height = height;
    }
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!inkVisible) return;
    const qId = cardEl.getAttribute('data-ink-qid');
    const doc = docOverride || (qId ? getActiveNoteMap().get(qId) : null);
    if (!doc || !doc.sheet || !doc.sheet.strokes.length) return;
    drawStrokesOnContext(ctx, doc.sheet.strokes, w);
  }

  function redrawAllVisibleCards() {
    if (!currentCardsRoot) return;
    currentCardsRoot.querySelectorAll('.question-card[data-ink-qid]').forEach(function (card) {
      const qId = card.getAttribute('data-ink-qid');
      const doc = qId ? getActiveNoteMap().get(qId) : null;
      applyPadHeightToCard(card, doc);
      redrawCardCanvas(card, doc);
    });
  }

  function scheduleResizeRedraw() {
    if (resizeRafId) cancelAnimationFrame(resizeRafId);
    resizeRafId = requestAnimationFrame(function () {
      resizeRafId = 0;
      redrawAllVisibleCards();
    });
  }

  function getLocalCoords(canvasEl, clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(rect.width, 1);
    const xPx = Math.max(0, Math.min(w, clientX - rect.left));
    const yPx = Math.max(0, Math.min(rect.height, clientY - rect.top));
    return {
      w: w,
      xPx: xPx,
      xNorm: Math.round((xPx / w) * 10000) / 10000,
      yPx: Math.round(yPx * 10) / 10
    };
  }

  function updateEraserCursor(clientX, clientY, show) {
    const cursorEl = document.getElementById('quizInkEraserCursor');
    if (!cursorEl) return;
    if (!show) {
      cursorEl.style.display = 'none';
      return;
    }
    cursorEl.style.display = 'block';
    cursorEl.style.left = clientX + 'px';
    cursorEl.style.top = clientY + 'px';
    cursorEl.style.width = inkEraserSize + 'px';
    cursorEl.style.height = inkEraserSize + 'px';
  }

  function activateCard(cardEl) {
    if (!cardEl) return;
    activeCardEl = cardEl;
    const qId = cardEl.getAttribute('data-ink-qid') || '';
    if (qId) currentInkQId = qId;
    updateUndoRedoButtons();
    updateTopbarNoteButton();
  }

  function startPointerStroke(cardEl, canvasEl, e, forcedTool) {
    activateCard(cardEl);
    if (!currentInkQId || activeDrawState) return;

    const toolToUse = forcedTool || inkTool;
    if (toolToUse === 'hand') return;

    if (!inkVisible) {
      inkVisible = true;
      updateToolbarUI();
      redrawAllVisibleCards();
    }

    const doc = getOrCreateNoteDoc(currentInkQId);
    const preSnapshot = cloneNoteDoc(doc);
    const pt = getLocalCoords(canvasEl, e.clientX, e.clientY);

    try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}

    if (toolToUse === 'eraser') {
      const erased = eraseInkAt(doc, canvasEl, pt);
      if (erased) redrawCardCanvas(cardEl, doc);
      activeDrawState = {
        cardEl: cardEl,
        canvasEl: canvasEl,
        qId: currentInkQId,
        pointerId: e.pointerId,
        tool: 'eraser',
        preSnapshot: preSnapshot,
        mutated: erased
      };
      if (e.pointerType !== 'touch') updateEraserCursor(e.clientX, e.clientY, true);
      return;
    }

    const isHighlight = toolToUse === 'highlighter';
    const stroke = {
      tool: isHighlight ? 'highlighter' : 'pen',
      color: isHighlight ? inkHighlightColor : inkColor,
      size: isHighlight ? inkHighlightSize : inkPenSize,
      pts: [[pt.xNorm, pt.yPx]]
    };
    doc.sheet.strokes.push(stroke);
    getActiveNoteMap().set(currentInkQId, doc);

    activeDrawState = {
      cardEl: cardEl,
      canvasEl: canvasEl,
      qId: currentInkQId,
      pointerId: e.pointerId,
      tool: stroke.tool,
      preSnapshot: preSnapshot,
      stroke: stroke,
      surfaceWidth: pt.w
    };
    redrawCardCanvas(cardEl, doc);
  }

  function movePointerStroke(canvasEl, e) {
    if (!activeDrawState && toolbarVisible && inkTool === 'eraser' && e.pointerType === 'mouse') {
      updateEraserCursor(e.clientX, e.clientY, true);
      return;
    }
    if (!activeDrawState || activeDrawState.pointerId !== e.pointerId) return;

    const doc = getOrCreateNoteDoc(activeDrawState.qId);
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const list = events && events.length ? events : [e];

    if (activeDrawState.tool === 'eraser') {
      if (e.pointerType !== 'touch') updateEraserCursor(e.clientX, e.clientY, true);
      let mutatedNow = false;
      for (let i = 0; i < list.length; i++) {
        const pt = getLocalCoords(canvasEl, list[i].clientX, list[i].clientY);
        if (eraseInkAt(doc, canvasEl, pt)) mutatedNow = true;
      }
      if (mutatedNow) {
        activeDrawState.mutated = true;
        redrawCardCanvas(activeDrawState.cardEl, doc);
      }
      return;
    }

    const stroke = activeDrawState.stroke;
    for (let i = 0; i < list.length; i++) {
      const pt = getLocalCoords(canvasEl, list[i].clientX, list[i].clientY);
      const last = stroke.pts[stroke.pts.length - 1];
      if (!last || Math.hypot((pt.xNorm - last[0]) * pt.w, pt.yPx - last[1]) >= 1.2) {
        stroke.pts.push([pt.xNorm, pt.yPx]);
      }
    }
    redrawCardCanvas(activeDrawState.cardEl, doc);
  }

  function finishPointerStroke(e) {
    if (!activeDrawState || activeDrawState.pointerId !== e.pointerId) return;
    const st = activeDrawState;
    activeDrawState = null;

    try {
      if (st.canvasEl && st.canvasEl.hasPointerCapture(e.pointerId)) {
        st.canvasEl.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}
    if (st.tool === 'eraser') updateEraserCursor(0, 0, false);

    const doc = getOrCreateNoteDoc(st.qId);
    if (st.tool === 'pen' || st.tool === 'highlighter') {
      st.stroke.pts = decimateStrokePoints(st.stroke.pts, st.surfaceWidth);
      pushUndoSnapshot(st.qId, st.preSnapshot);
      saveNoteDoc(st.qId, doc);
      redrawCardCanvas(st.cardEl, doc);
    } else if (st.tool === 'eraser' && st.mutated) {
      pushUndoSnapshot(st.qId, st.preSnapshot);
      saveNoteDoc(st.qId, doc);
    }
    updateUndoRedoButtons();
  }

  const cardResizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(function (entries) {
        entries.forEach(function (entry) {
          const card = entry.target;
          if (card && card.classList && card.classList.contains('question-card')) {
            redrawCardCanvas(card);
          }
        });
      })
    : null;

  function mountInkOnCard(cardEl) {
    if (!cardEl) return;
    const qId = cardEl.getAttribute('data-ink-qid');
    if (!qId) return;

    // Ensure scratchpad sheet + canvas + add-space trigger exist inside the card
    if (!cardEl.querySelector('.quiz-ink-pad-sheet')) {
      const padWrap = document.createElement('div');
      padWrap.className = 'quiz-ink-pad-sheet';
      padWrap.style.display = 'none';
      padWrap.innerHTML =
        '<div class="quiz-ink-pad-header">' +
          '<span>กระดาษทด</span>' +
          '<div class="quiz-ink-pad-actions">' +
            '<button type="button" class="quiz-ink-pad-btn btn-ink-pad-grow">+ เพิ่มพื้นที่ทด</button>' +
            '<button type="button" class="quiz-ink-pad-btn btn-ink-pad-shrink">− ย่อพื้นที่</button>' +
          '</div>' +
        '</div>' +
        '<div class="quiz-ink-pad-surface"></div>';
      cardEl.appendChild(padWrap);

      padWrap.querySelector('.btn-ink-pad-grow').addEventListener('click', function (ev) {
        ev.stopPropagation();
        addQuizInkSpace(cardEl);
      });
      padWrap.querySelector('.btn-ink-pad-shrink').addEventListener('click', function (ev) {
        ev.stopPropagation();
        shrinkQuizInkSpace(cardEl);
      });
    }

    if (!cardEl.querySelector(':scope > .quiz-ink-sheet-trigger')) {
      const trig = document.createElement('div');
      trig.className = 'quiz-ink-sheet-trigger';
      trig.innerHTML =
        '<button type="button" class="quiz-ink-add-sheet-btn">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>' +
          '<span>เพิ่มพื้นที่กระดาษทด</span>' +
        '</button>';
      cardEl.appendChild(trig);
      trig.querySelector('.quiz-ink-add-sheet-btn').addEventListener('click', function (ev) {
        ev.stopPropagation();
        addQuizInkSpace(cardEl);
      });
    }

    let canvasEl = cardEl.querySelector(':scope > .quiz-ink-canvas');
    if (!canvasEl) {
      canvasEl = document.createElement('canvas');
      canvasEl.className = 'quiz-ink-canvas';
      canvasEl.setAttribute('aria-hidden', 'true');
      cardEl.appendChild(canvasEl);
    }

    if (cardEl.dataset.inkBound !== '1') {
      cardEl.dataset.inkBound = '1';
      // Apple Pencil palm-rejection in Hand mode on iPadOS
      cardEl.addEventListener('touchstart', function (e) {
        if (!inkVisible) return;
        if (e.target && e.target.closest && e.target.closest('.q-card-header, .quiz-ink-pad-header, .quiz-ink-sheet-trigger')) return;
        const t = e.touches && e.touches[0];
        if (t && t.touchType === 'stylus') {
          e.preventDefault();
        }
      }, { passive: false });

      cardEl.addEventListener('pointerdown', function (e) {
        activateCard(cardEl);
        if (!inkVisible) return;
        if (e.target && e.target.closest && e.target.closest('.q-card-header, .quiz-ink-pad-header, .quiz-ink-sheet-trigger')) return;
        if (e.pointerType === 'pen' && inkTool === 'hand') {
          e.preventDefault();
          startPointerStroke(cardEl, canvasEl, e, inkLastDrawTool || 'pen');
        }
      });

      canvasEl.addEventListener('pointerdown', function (e) {
        if (inkTool === 'hand') return;
        if (e.button && e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        startPointerStroke(cardEl, canvasEl, e, inkTool);
      });
      canvasEl.addEventListener('pointermove', function (e) {
        movePointerStroke(canvasEl, e);
      });
      canvasEl.addEventListener('pointerup', finishPointerStroke);
      canvasEl.addEventListener('pointercancel', finishPointerStroke);
      canvasEl.addEventListener('pointerleave', function () {
        if (!activeDrawState) updateEraserCursor(0, 0, false);
      });

      if (cardResizeObserver) cardResizeObserver.observe(cardEl);
    }

    const doc = getActiveNoteMap().get(qId) || null;
    applyPadHeightToCard(cardEl, doc);
    applyDrawClassToCard(cardEl);
    redrawCardCanvas(cardEl, doc);
  }

  function applyDrawClassToCard(cardEl) {
    if (!cardEl) return;
    const isDrawing = toolbarVisible && inkTool !== 'hand';
    cardEl.classList.toggle('ink-draw-active', isDrawing);
    cardEl.classList.toggle('ink-eraser-active', isDrawing && inkTool === 'eraser');
    cardEl.classList.toggle('ink-hidden', !inkVisible);
  }

  function applyDrawClassesToAllCards() {
    if (!currentCardsRoot) return;
    currentCardsRoot.querySelectorAll('.question-card[data-ink-qid]').forEach(applyDrawClassToCard);
  }

  // ==================== TOOLBAR UI ====================
  function updateTopbarNoteButton() {
    const btn = document.getElementById('btnToggleQuizNote');
    if (!btn) return;
    const hasNote = currentInkQId && !isNoteDocEmpty(getActiveNoteMap().get(currentInkQId));
    const isDrawing = toolbarVisible && inkTool !== 'hand';
    btn.classList.toggle('active', isDrawing);
    const dot = btn.querySelector('.note-has-dot');
    if (dot) dot.classList.toggle('hidden', !hasNote);
  }

  function updateToolbarUI() {
    const bar = document.getElementById('quizInkToolbar');
    if (bar) {
      bar.classList.toggle('hidden', !toolbarVisible);
    }
    document.body.classList.toggle('quiz-note-open', toolbarVisible);

    const handBtn = document.getElementById('inkToolHand');
    const penBtn = document.getElementById('inkToolPen');
    const hlBtn = document.getElementById('inkToolHighlighter');
    const eraserBtn = document.getElementById('inkToolEraser');
    if (handBtn) handBtn.classList.toggle('active', inkTool === 'hand');
    if (penBtn) penBtn.classList.toggle('active', inkTool === 'pen');
    if (hlBtn) hlBtn.classList.toggle('active', inkTool === 'highlighter');
    if (eraserBtn) eraserBtn.classList.toggle('active', inkTool === 'eraser');

    const highlighting = inkTool === 'highlighter' || (inkTool === 'hand' && inkLastDrawTool === 'highlighter');
    const colorKey = highlighting ? inkHighlightColor : inkColor;
    const toolType = highlighting ? 'highlighter' : 'pen';
    const trigger = document.getElementById('inkPaletteButton');
    const palette = document.getElementById('inkPalette');

    if (trigger && palette) {
      const swatch = trigger.firstElementChild;
      if (swatch) swatch.style.background = resolveStrokeColor(colorKey, toolType);
      if (palette.parentElement !== document.body) document.body.appendChild(palette);

      const closePalette = function () {
        palette.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      };
      const positionPalette = function () {
        if (!palette.classList.contains('is-open')) return;
        const rect = trigger.getBoundingClientRect();
        const pw = palette.offsetWidth || 200;
        const ph = palette.offsetHeight || 108;
        const left = Math.max(8, Math.min(rect.left + rect.width / 2 - pw / 2, window.innerWidth - pw - 8));
        const top = rect.bottom + ph + 10 > window.innerHeight
          ? Math.max(8, rect.top - ph - 8)
          : rect.bottom + 8;
        palette.style.left = Math.round(left) + 'px';
        palette.style.top = Math.round(top) + 'px';
      };

      if (!palette.dataset.boundFloat) {
        palette.dataset.boundFloat = '1';
        trigger.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          if (palette.classList.contains('is-open')) {
            closePalette();
          } else {
            palette.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            positionPalette();
          }
        });
        document.addEventListener('pointerdown', function (ev) {
          if (!palette.classList.contains('is-open')) return;
          if (palette.contains(ev.target) || trigger.contains(ev.target)) return;
          closePalette();
        });
        document.addEventListener('keydown', function (ev) {
          if (ev.key === 'Escape' && palette.classList.contains('is-open')) {
            closePalette();
          }
        });
        window.addEventListener('resize', positionPalette, { passive: true });
        window.addEventListener('scroll', function () {
          if (palette.classList.contains('is-open')) positionPalette();
        }, { passive: true, capture: true });
      }

      const mapObj = highlighting ? HIGHLIGHT_COLOR_LIGHT : INK_COLOR_LIGHT;
      palette.innerHTML = '';
      Object.keys(mapObj).forEach(function (cKey) {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = cKey;
        b.setAttribute('aria-label', cKey);
        b.setAttribute('aria-pressed', String(colorKey === cKey));
        b.style.background = resolveStrokeColor(cKey, toolType);
        b.addEventListener('click', function (ev) {
          ev.stopPropagation();
          closePalette();
          if (highlighting) setQuizInkHighlightColor(cKey);
          else setQuizInkColor(cKey);
        });
        palette.appendChild(b);
      });
    }

    const visBtn = document.getElementById('btnInkVisibility');
    if (visBtn) {
      visBtn.innerHTML = inkVisible
        ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>'
        : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';
      visBtn.classList.toggle('active', !inkVisible);
    }

    const slider = document.getElementById('inkSizeSlider');
    const valLbl = document.getElementById('inkSizeValueLabel');
    const dot = document.getElementById('inkSizePreviewDot');
    const isEraser = inkTool === 'eraser';
    const curVal = isEraser ? inkEraserSize : (highlighting ? inkHighlightSize : inkPenSize);
    if (slider) {
      slider.min = isEraser ? '8' : (highlighting ? '10' : '1.5');
      slider.max = isEraser ? '44' : (highlighting ? '36' : '10');
      slider.step = isEraser ? '2' : (highlighting ? '2' : '0.5');
      slider.value = String(curVal);
    }
    if (valLbl) valLbl.textContent = curVal + 'px';
    if (dot) {
      if (isEraser) {
        const erVis = Math.min(18, Math.max(8, Math.round(curVal * 0.45)));
        dot.style.width = erVis + 'px';
        dot.style.height = erVis + 'px';
        dot.style.borderRadius = '50%';
        dot.style.background = 'transparent';
        dot.style.border = '1.5px solid #dc2626';
        dot.style.opacity = '1';
      } else if (highlighting) {
        const hlVis = Math.min(16, Math.max(8, Math.round(curVal * 0.55)));
        dot.style.width = '16px';
        dot.style.height = hlVis + 'px';
        dot.style.borderRadius = '3px';
        dot.style.background = resolveStrokeColor(inkHighlightColor, 'highlighter');
        dot.style.border = 'none';
        dot.style.opacity = '0.7';
      } else {
        const penVis = Math.min(14, Math.max(3, Math.round(curVal * 1.4)));
        dot.style.width = penVis + 'px';
        dot.style.height = penVis + 'px';
        dot.style.borderRadius = '50%';
        dot.style.background = resolveStrokeColor(inkColor, 'pen');
        dot.style.border = 'none';
        dot.style.opacity = '1';
      }
    }

    const presets = isEraser ? { S: 12, M: 20, L: 34 } : (highlighting ? { S: 12, M: 18, L: 28 } : { S: 2, M: 3, L: 6 });
    ['S', 'M', 'L'].forEach(function (p) {
      const el = document.getElementById('inkSizePreset' + p);
      if (el) el.classList.toggle('active', Math.abs(curVal - presets[p]) < 0.3);
    });

    applyDrawClassesToAllCards();
    updateUndoRedoButtons();
    updateTopbarNoteButton();
  }

  // ==================== ACTIONS ====================
  function setQuizInkTool(tool) {
    if (['pen', 'highlighter', 'eraser', 'hand'].indexOf(tool) === -1) return;
    toolbarVisible = true;
    inkTool = tool;
    if (tool === 'pen' || tool === 'highlighter') {
      inkLastDrawTool = tool;
      if (!inkVisible) {
        inkVisible = true;
        redrawAllVisibleCards();
      }
    } else if (tool === 'eraser' && !inkVisible) {
      inkVisible = true;
      redrawAllVisibleCards();
    }
    updateEraserCursor(0, 0, false);
    updateToolbarUI();
  }

  function setQuizInkColor(colorKey) {
    if (!Object.prototype.hasOwnProperty.call(INK_COLOR_LIGHT, colorKey)) return;
    inkColor = colorKey;
    toolbarVisible = true;
    inkTool = 'pen';
    inkLastDrawTool = 'pen';
    if (!inkVisible) {
      inkVisible = true;
      redrawAllVisibleCards();
    }
    updateToolbarUI();
  }

  function setQuizInkHighlightColor(colorKey) {
    if (!Object.prototype.hasOwnProperty.call(HIGHLIGHT_COLOR_LIGHT, colorKey)) return;
    inkHighlightColor = colorKey;
    toolbarVisible = true;
    inkTool = 'highlighter';
    inkLastDrawTool = 'highlighter';
    if (!inkVisible) {
      inkVisible = true;
      redrawAllVisibleCards();
    }
    updateToolbarUI();
  }

  function onQuizInkSizeSlider(val) {
    const num = parseFloat(val);
    if (isNaN(num)) return;
    if (inkTool === 'eraser') inkEraserSize = num;
    else if (inkTool === 'highlighter' || (inkTool === 'hand' && inkLastDrawTool === 'highlighter')) inkHighlightSize = num;
    else inkPenSize = num;
    updateToolbarUI();
  }

  function setQuizInkPresetSize(preset) {
    const isEraser = inkTool === 'eraser';
    const isHl = inkTool === 'highlighter' || (inkTool === 'hand' && inkLastDrawTool === 'highlighter');
    const map = isEraser ? { S: 12, M: 20, L: 34 } : (isHl ? { S: 12, M: 18, L: 28 } : { S: 2, M: 3, L: 6 });
    if (!map[preset]) return;
    if (isEraser) inkEraserSize = map[preset];
    else if (isHl) inkHighlightSize = map[preset];
    else inkPenSize = map[preset];
    updateToolbarUI();
  }

  function toggleQuizInkVisibility() {
    inkVisible = !inkVisible;
    updateToolbarUI();
    redrawAllVisibleCards();
  }

  function toggleQuizNoteMode() {
    if (!toolbarVisible) {
      toolbarVisible = true;
      inkTool = inkLastDrawTool || 'pen';
      inkVisible = true;
    } else if (inkTool === 'hand') {
      inkTool = inkLastDrawTool || 'pen';
      inkVisible = true;
    } else {
      inkTool = 'hand';
    }
    updateToolbarUI();
  }

  function addQuizInkSpace(targetCard) {
    const card = targetCard || activeCardEl;
    if (!card) return;
    activateCard(card);
    if (!currentInkQId) return;
    const doc = getOrCreateNoteDoc(currentInkQId);
    const cur = Number(doc.pad.extraPx) || 0;
    if (cur >= INK_SPACE_MAX_PX) {
      notify('ขยายพื้นที่กระดาษทดเต็มขนาดแล้ว');
      return;
    }
    pushUndoSnapshot(currentInkQId, doc);
    doc.pad.extraPx = Math.min(INK_SPACE_MAX_PX, cur + INK_SPACE_STEP_PX);
    saveNoteDoc(currentInkQId, doc);
    applyPadHeightToCard(card, doc);
    redrawCardCanvas(card, doc);
    updateUndoRedoButtons();
    const sheetEl = card.querySelector('.quiz-ink-pad-sheet');
    if (sheetEl && typeof sheetEl.scrollIntoView === 'function') {
      requestAnimationFrame(function () {
        sheetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  function shrinkQuizInkSpace(targetCard) {
    const card = targetCard || activeCardEl;
    if (!card) return;
    activateCard(card);
    if (!currentInkQId) return;
    const doc = getOrCreateNoteDoc(currentInkQId);
    const cur = Number(doc.pad.extraPx) || 0;
    if (cur <= 0) return;
    pushUndoSnapshot(currentInkQId, doc);
    doc.pad.extraPx = Math.max(0, cur - INK_SPACE_STEP_PX);
    saveNoteDoc(currentInkQId, doc);
    applyPadHeightToCard(card, doc);
    redrawCardCanvas(card, doc);
    updateUndoRedoButtons();
  }

  function clearCurrentQuestionInk() {
    if (!currentInkQId) return;
    const doc = getActiveNoteMap().get(currentInkQId);
    if (!doc || isNoteDocEmpty(doc)) {
      notify('ข้อนี้ยังไม่มีโน้ตให้ลบ');
      return;
    }
    pushUndoSnapshot(currentInkQId, doc);
    const emptyDoc = createEmptyNoteDoc(currentInkQId);
    saveNoteDoc(currentInkQId, emptyDoc);
    if (activeCardEl) {
      applyPadHeightToCard(activeCardEl, emptyDoc);
      redrawCardCanvas(activeCardEl, emptyDoc);
    }
    updateUndoRedoButtons();
    notify('ลบโน้ตข้อนี้แล้ว');
  }

  function clearAllQuizInkForMode() {
    const map = getActiveNoteMap();
    let nonEmpty = 0;
    map.forEach(function (doc) {
      if (!isNoteDocEmpty(doc)) nonEmpty += 1;
    });
    if (nonEmpty === 0) {
      notify('ยังไม่มีโน้ตที่บันทึกไว้ในโหมดนี้');
      return;
    }
    if (!window.confirm('ต้องการล้างรอยทดของทุกข้อในโหมดนี้ใช่ไหม?')) return;
    const done = function () {
      inkHistoryByQId.clear();
      redrawAllVisibleCards();
      updateUndoRedoButtons();
      updateTopbarNoteButton();
      notify('ลบโน้ตทั้งหมด (' + nonEmpty + ' ข้อ) เรียบร้อย');
    };
    if (currentScope === 'exam') {
      examNotesCache.clear();
      try { sessionStorage.removeItem(SIM_SESSION_STORAGE_KEY); } catch (e) {}
      done();
    } else {
      clearAllPracticeNotesDb().then(done);
    }
  }

  function syncWorkspace(opts) {
    currentScope = opts && opts.isExam ? 'exam' : 'practice';
    currentCardsRoot = (opts && opts.container) || null;
    if (opts && typeof opts.onToast === 'function') toastCallback = opts.onToast;
    activeDrawState = null;

    if (!currentCardsRoot) return;
    const cards = currentCardsRoot.querySelectorAll('.question-card[data-ink-qid]');
    cards.forEach(mountInkOnCard);

    if (cards.length > 0) {
      const preferred = opts && opts.activeQId
        ? currentCardsRoot.querySelector('.question-card[data-ink-qid="' + CSS.escape(opts.activeQId) + '"]')
        : null;
      activateCard(preferred || cards[0]);
    } else {
      activeCardEl = null;
      currentInkQId = '';
    }
    updateToolbarUI();
  }

  function hideWorkspace() {
    activeDrawState = null;
    updateEraserCursor(0, 0, false);
    const palette = document.getElementById('inkPalette');
    if (palette) palette.classList.remove('is-open');
    document.body.classList.remove('quiz-note-open');
  }

  function initToolbarBindings() {
    const btnMore = document.getElementById('inkMoreMenu');
    if (btnMore) {
      document.addEventListener('pointerdown', function (ev) {
        if (btnMore.open && !btnMore.contains(ev.target)) {
          btnMore.open = false;
        }
      });
    }
    window.addEventListener('resize', scheduleResizeRedraw, { passive: true });
    window.addEventListener('keydown', function (e) {
      const quizView = document.getElementById('quizView');
      if (!quizView || quizView.classList.contains('hidden')) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && inkTool !== 'hand') {
        e.preventDefault();
        undoQuizInk();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z')) && inkTool !== 'hand') {
        e.preventDefault();
        redoQuizInk();
      }
    });
    preloadNotes();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initToolbarBindings);
  } else {
    initToolbarBindings();
  }

  window.MaxUpsInk = {
    syncWorkspace: syncWorkspace,
    hideWorkspace: hideWorkspace,
    toggleNoteMode: toggleQuizNoteMode,
    setTool: setQuizInkTool,
    setColor: setQuizInkColor,
    setHighlightColor: setQuizInkHighlightColor,
    onSizeSlider: onQuizInkSizeSlider,
    setPresetSize: setQuizInkPresetSize,
    toggleVisibility: toggleQuizInkVisibility,
    undo: undoQuizInk,
    redo: redoQuizInk,
    addSpace: addQuizInkSpace,
    shrinkSpace: shrinkQuizInkSpace,
    clearCurrent: clearCurrentQuestionInk,
    clearAll: clearAllQuizInkForMode,
    isDrawingActive: function () { return toolbarVisible && inkTool !== 'hand'; }
  };

  // Global aliases matching PLE CC Quiz markup
  window.toggleQuizNoteMode = toggleQuizNoteMode;
  window.setQuizInkTool = setQuizInkTool;
  window.setQuizInkColor = setQuizInkColor;
  window.setQuizInkHighlightColor = setQuizInkHighlightColor;
  window.onQuizInkSizeSlider = onQuizInkSizeSlider;
  window.setQuizInkPresetSize = setQuizInkPresetSize;
  window.toggleQuizInkVisibility = toggleQuizInkVisibility;
  window.undoQuizInk = undoQuizInk;
  window.redoQuizInk = redoQuizInk;
  window.addQuizInkSpace = addQuizInkSpace;
  window.shrinkQuizInkSpace = shrinkQuizInkSpace;
  window.clearCurrentQuestionInk = clearCurrentQuestionInk;
  window.clearAllQuizInkForMode = clearAllQuizInkForMode;
})();
