(() => {
  'use strict';
  let active=null,loading;
  const status=message=>{
    const label=document.getElementById('mxCloudStatus');
    if(label)label.textContent=message;
  };
  const sdk=()=>loading??=new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src='vendor/maxup-id.js?v=2';
    tag.onload=()=>resolve(window.MaxUpID);
    tag.onerror=()=>{loading=null;reject(Error('offline'))};
    document.head.append(tag);
  });
  const {owner,prefix,readPending,stage}=window.MaxOutbox;
  const valid=s=>s && active===s && currentUser?.username===s.name;
  function project(s){
    if(!valid(s))return;
    const events=new Map(s.remote);
    for(const [id,row] of s.pending)events.set(id,row);
    const sorted=[...events].sort(([a,x],[b,y])=>x.time-y.time||a.localeCompare(b));
    const progress=Object.create(null),history=new Map(),removed=new Set(),days={};
    const bank=new Map((window.QUIZ_OFFLINE_DB||[]).map(q=>[q.id,q]));
    for(const [id,row] of sorted){
      const date=new Date(row.time);
      if(!Number.isFinite(date.valueOf()))continue;
      const timestamp=date.toISOString();
      if(row.kind==='remove'){removed.add(row.target);continue}
      if(row.kind==='exam'){
        const {score,total}=row;
        if(!Number.isInteger(score)||!Number.isInteger(total)||total<1||score<0||score>total)continue;
        history.set(id,{id,user:s.label,username:s.name,category:String(row.title).replace(/[<>&"']/g,''),score,total,percentage:Math.round(score*100/total),mode:'exam',timestamp});
      }
      if(row.kind!=='answer')continue;
      const q=bank.get(row.question);
      if(!q)continue;
      const prev=progress[q.id],ok=row.ok===true;
      progress[q.id]={category:q.category,selected:row.choice,isCorrect:ok,timestamp,
        attempts:(prev?.attempts||0)+1,wrongCount:(prev?.wrongCount||0)+(ok?0:1),
        lastWrongAt:ok?prev?.lastWrongAt||null:timestamp};
      const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
      days[day]=(days[day]||0)+1;
    }
    for(const id of removed)history.delete(id);
    if(bank.size){
      localStorage.setItem(getProgressStorageKey(),JSON.stringify(progress));
      Study.save('days',days);
    }
    localStorage.setItem(getExamHistoryStorageKey(),JSON.stringify([...history.values()].reverse()));
    window.dispatchEvent(new Event('maxup-synced'));
  }
  async function flush(){
    const s=active;
    if(!valid(s)||s.busy)return;
    s.busy=true;
    try{
      readPending(s);
      for(const [id,data] of s.pending){
        if(!valid(s))break;
        await s.api.put(s.uid,id,data);
        if(!valid(s))break;
        s.remote.set(id,data);
        s.pending.delete(id);
        localStorage.removeItem(s.prefix+id);
      }
      if(valid(s)&&s.ready)status('MaxUp ID · ซิงก์แล้ว');
    }catch{
      if(valid(s)){
        status('บันทึกในเครื่อง · รอซิงก์');
        clearTimeout(s.retry);s.retry=setTimeout(flush,30000);
      }
    }finally{s.busy=false}
  }
  function queue(row,id=crypto.randomUUID()){
    const s=active;
    if(!valid(s))return;
    const data={...row,time:Date.now()};
    try{stage(s,[[id,data]]);status('กำลังซิงก์…')}catch{status('พื้นที่บันทึกเต็ม')}
    clearTimeout(s.timer);s.timer=setTimeout(flush,300);
  }
  async function connect(name,pass){
    const api=await sdk();
    const account=name?await api.login(name,pass):await api.restore();
    if(!account||(!name&&account.uid!==sessionStorage.getItem('mx.id.active'))){
      await api.logout();
      throw Error('session');
    }
    const gate=window.MaxAccess?await window.MaxAccess.start(api,account):null;
    if(gate)await window.QUIZ_OFFLINE_READY;
    const username=owner(account.uid);
    const s={api,gate,admin:account.admin,uid:account.uid,name:username,label:account.displayName,prefix:prefix(account.uid),pending:new Map(),remote:new Map()};
    active=s;
    currentUser={username,displayName:account.displayName};
    sessionToken=null;
    sessionStorage.setItem('mx.id.active',account.uid);
    readPending(s);
    status('MaxUp ID · กำลังดึงประวัติ');
    s.stop=api.watch(s.uid,rows=>{
      if(!valid(s))return;
      s.remote=new Map(rows.map(({eventId,...data})=>[eventId,data]));
      s.ready=true;
      project(s);
      status(s.pending.size?'กำลังซิงก์…':'MaxUp ID · ซิงก์แล้ว');
    },()=>{if(valid(s))status('อ่านประวัติไม่ได้ · โปรดเข้าสู่ระบบใหม่')});
    showApp();
    flush();
  }
  async function disconnect(){
    const s=active;
    if(!s)return;
    active=null;s.stop?.();s.gate?.stop();clearTimeout(s.retry);clearTimeout(s.timer);
    sessionStorage.removeItem('mx.id.active');
    await s.api.logout();
  }
  addEventListener('online',flush);
  addEventListener('offline',()=>{if(active)status('ออฟไลน์ · รอซิงก์')});
  addEventListener('quiz-offline-ready',()=>{if(active?.ready)project(active)});
  window.MaxSync={canPublish:()=>!!active?.admin,publish:ids=>active.api.publishPaper(ids),connect,disconnect,queue,flush,isActive:()=>!!active};
})();
