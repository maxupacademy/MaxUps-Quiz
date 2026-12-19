const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function device(cloud){
  const data=new Map();
  const storage={get length(){return data.size},getItem:key=>data.get(key),setItem:(k,v)=>data.set(k,v),key:i=>[...data.keys()][i],removeItem:k=>data.delete(k)};
  const api={
    login:async name=>({uid:name,displayName:name}),
    put:async(uid,id,event)=>{
      if(cloud.offline)throw Error('offline');
      cloud.rows.set(uid+'/'+id,event);
      for(const f of cloud.listeners)f();
    },
    watch:(uid,receive)=>{
      const send=()=>receive([...cloud.rows].filter(([k])=>k.startsWith(uid+'/')).map(([k,v])=>({...v,eventId:k.split('/')[1]})));
      cloud.listeners.add(send);send();return ()=>cloud.listeners.delete(send)
    },
    logout:async()=>{}
  };
  const ctx={crypto,Event,clearTimeout,setTimeout,TextEncoder,localStorage:storage,sessionStorage:storage,
    window:{MaxUpID:api,QUIZ_OFFLINE_DB:[{id:'A',category:'math'}],dispatchEvent(){}},
    document:{createElement:()=>({}),head:{append:x=>x.onload()},getElementById:()=>null},
    addEventListener(){},Study:{save(){}},currentUser:null,sessionToken:null,showApp(){},
    getProgressStorageKey:()=>ctx.currentUser.username+'progress',getExamHistoryStorageKey:()=>ctx.currentUser.username+'hist'};
  vm.runInNewContext(fs.readFileSync('assets/maxup-outbox.js','utf8'),ctx);
  vm.runInNewContext(fs.readFileSync('assets/maxup-sync.js','utf8'),ctx);
  return {storage,outbox:ctx.window.MaxOutbox,sync:ctx.window.MaxSync,progress:()=>JSON.parse(data.get(ctx.getProgressStorageKey())),history:()=>JSON.parse(data.get(ctx.getExamHistoryStorageKey()))};
}
test('two devices merge answers, retry, remove, isolate users',async()=>{
  const cloud={rows:new Map(),listeners:new Set()},a=device(cloud),b=device(cloud);
  await a.sync.connect('user');await b.sync.connect('user');
  cloud.offline=true;
  a.sync.queue({kind:'answer',question:'A',choice:1,ok:false});
  await a.sync.flush();assert.equal(cloud.rows.size,0);
  cloud.offline=false;
  b.sync.queue({kind:'answer',question:'A',choice:2,ok:true});
  await b.sync.flush();await a.sync.flush();await a.sync.flush();
  assert.equal(b.progress().A.attempts,2);assert.equal(a.progress().A.wrongCount,1);
  const id=crypto.randomUUID();
  a.sync.queue({kind:'exam',score:8,total:10,title:'quiz'},id);await a.sync.flush();
  assert.equal(b.history()[0].percentage,80);
  b.sync.queue({kind:'remove',target:id});await b.sync.flush();assert.equal(a.history().length,0);
  await b.sync.disconnect();await b.sync.connect('User');
  assert.deepEqual(b.progress(),{});assert.deepEqual(b.history(),[]);
  await a.sync.disconnect();await b.sync.disconnect();
});

test('paper rows survive reload and drain only for the matching ID',async()=>{
  const cloud={rows:new Map(),listeners:new Set()},a=device(cloud);
  const session={prefix:a.outbox.prefix('A'),pending:new Map()};
  const id=crypto.randomUUID();
  a.outbox.stage(session,[[id,{kind:'exam',score:1,total:2,time:Date.now(),title:'paper'}]]);
  session.pending.clear();
  await a.sync.connect('B');
  assert.equal(cloud.rows.size,0);
  await a.sync.disconnect();
  await a.sync.connect('A');
  await a.sync.flush();
  assert.equal(cloud.rows.size,1);
  assert.equal(a.history()[0].percentage,50);
  assert.equal(a.storage.getItem(session.prefix+id),undefined);
  await a.sync.disconnect();
});

test('course gate filters every source, keeps level boundaries, denies missing enrollment',async()=>{
  const files=['math_junior_ipst','math_junior_mock','math_senior_mock','biology_junior_mock','unknown'].map(f=>'data/maxup/'+f+'.js?h=123');
  for(const [subjects,admin,indexes] of [[[],false,[]],[['math_junior'],false,[0,1]],[['math_senior','biology_junior'],false,[2,3]],[[],true,[0,1,2,3,4]]]){
    const ctx={window:{}};
    vm.runInNewContext(fs.readFileSync('assets/maxup-access.js','utf8'),ctx);
    const gate=ctx.window.MaxAccess;
    const result=gate.select(files);
    await gate.start({access:async()=>({subjects,monitor:()=>()=>{}})},{uid:'qa',admin});
    assert.deepEqual(await result,indexes.map(i=>files[i]));
  }
});
