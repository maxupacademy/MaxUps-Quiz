async function sendQuestionAdminRequest(payload, { signal } = {}) {
  const login = pokemonCloudLogin();
  if (!login || !isUserAllowedAdmin(login.username)) throw Error('กรุณาเข้าสู่ระบบ Cloud ด้วยบัญชี Admin');
  const id = String(payload.questionId || payload.sourceQuestionId || '');
  const category = id.split('::')[0];
  const original = (allQuestionsMap[category] || []).find(q=>String(q.id) === id)
    || (id && Object.values(allQuestionsMap).flat().find(q=>String(q.id) === id));
  const response = await fetch(window.QUIZ_GAS_WEBAPP_URL, {
    method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'}, cache:'no-store', signal,
    body:JSON.stringify({expectedQuestion:original?.question, expectedStem:original?.caseStem,
      expectedItem:original?.itemNo, expectedChoices:original?.choices, ...payload,
      username:login.username, token:login.token})
  });
  if (!response.ok) throw Error('เชื่อมต่อ Google Sheet ไม่สำเร็จ');
  const result = await response.json();
  if (!result.success) {
    const error = new Error(result.error || result.message || 'บันทึกไม่สำเร็จ');
    error.code = result.code;
    if (error.code === 'EDIT_CONFLICT') window.showPaperEditorConflict?.();
    throw error;
  }
  return result;
}

async function openQuestionHistory() {
  if (!browseAdminMode || !isUserAllowedAdmin(currentUser?.username)) return;
  const dialog = document.getElementById('questionHistoryDialog');
  const search = document.getElementById('historySearch');
  const rows = document.getElementById('historyRows');
  const more = document.getElementById('historyMore');
  if (!dialog.open) dialog.showModal();
  let offset = 0;
  let generation = 0;
  async function load(reset) {
    const seq = ++generation;
    more.hidden = true;
    if (reset) { offset = 0; rows.textContent = 'กำลังโหลด…'; }
    try {
      const result = await sendQuestionAdminRequest({action:'questionHistory', search:search.querySelector('input').value, offset});
      if (seq !== generation || !dialog.open) return;
      if (reset) rows.textContent = result.total ? '' : 'ไม่พบรายการ';
      for (const [id,time,user,action,uuid,category,before,after,,status,parent,eligible] of result.rows) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        const labels = {updateQuestion:'แก้ไข',deleteQuestion:'ลบ',moveQuestion:'ย้าย',addQuestion:'เพิ่ม',undoQuestion:'ย้อนรายการ'};
        summary.textContent = [new Date(time).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}),user,labels[action],category,status==='done'?'':'รอตรวจสอบ'].filter(Boolean).join(' · ');
        details.append(summary);
        const pre = document.createElement('pre');
        pre.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere';
        pre.textContent = ['รหัสข้อสอบ '+uuid,parent && 'ย้อนรายการ '+parent,'ก่อนเปลี่ยน',before || '—','หลังเปลี่ยน',after || '—'].filter(Boolean).join('\n');
        details.append(pre);
        let detailLoaded = false;
        details.ontoggle = async () => {
          if (!details.open || detailLoaded) return;
          detailLoaded = true;
          try {
            const snapshots = await sendQuestionAdminRequest({action:'questionHistoryDetail',event:id});
            const content = document.createDocumentFragment();
            for (const [label,cells] of [['ก่อนเปลี่ยน',snapshots.before],['หลังเปลี่ยน',snapshots.after]]) {
              const heading = document.createElement('h4');
              heading.textContent = label;
              content.append(heading);
              for (const cell of cells || []) {
                const line = document.createElement('div');
                line.style.whiteSpace = 'pre-wrap';
                line.textContent = [cell.label,cell.text,cell.note].filter(Boolean).join(' · ');
                content.append(line);
                if (cell.image && /^https:\/\//i.test(cell.image)) {
                  const image = document.createElement('img');
                  image.src = cell.image;
                  image.alt = cell.label;
                  image.referrerPolicy = 'no-referrer';
                  image.style.cssText = 'max-width:100%;max-height:300px';
                  content.append(image);
                }
              }
            }
            const metadata = document.createElement('div');
            metadata.textContent = ['รหัสข้อสอบ '+uuid,parent && 'ย้อนรายการ '+parent].filter(Boolean).join(' · ');
            pre.replaceChildren(metadata,content);
          } catch (e) { detailLoaded = false; showToast(e.message); }
        };
        if (eligible) {
          const undo = document.createElement('button');
          undo.textContent = 'ย้อนรายการ';
          undo.onclick = async () => {
            if (!confirm('ยืนยันการย้อนรายการนี้?')) return;
            undo.disabled = true;
            try {
              const done = await sendQuestionAdminRequest({action:'undoQuestion',event:id});
              await load(true);
              const live = await fetchLiveSheetQuestions(done.sheet);
              if (!Array.isArray(live)) throw Error('ย้อนสำเร็จแล้ว กรุณาซิงค์ข้อมูลคลัง');
              allQuestionsMap[done.sheet] = live;
              const cat = categories.find(c=>c.name===done.sheet);
              if (cat) cat.count = live.length;
              deleteAdminLocalOverride(done.questionId);
              renderBrowseList(true);
              showToast('ย้อนรายการแล้ว');
            } catch (e) { showToast(e.message); undo.disabled = false; }
          };
          details.append(undo);
        }
        rows.append(details);
      }
      offset += result.rows.length;
      more.hidden = offset >= result.total;
    } catch (e) { if (seq === generation) rows.textContent = e.message; }
  }
  search.onsubmit = e => { e.preventDefault(); load(true); };
  more.onclick = () => load(false);
  await load(true);
}
