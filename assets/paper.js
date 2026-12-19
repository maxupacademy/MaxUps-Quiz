(async()=>{
  const title=document.querySelector('h1'),stage=document.querySelector('#stage'),nav=document.querySelector('nav');
  const esc=Study.escape;
  const text=v=>Study.table(v,text)??esc(String(v||'').replace(/\*\*/g,'').replace(/<br\s*\/?>/ig,'\n').replace(/<\/?b>/ig,'')).replace(/\n/g,'<br>');
  const get=async url=>{
    const r=await fetch(url,{cache:'no-store'});
    if(!r.ok)throw Error('unavailable');
    return r.text();
  };
  try{
    let loading;
    async function loadID(){
      if(window.MaxUpID)return;
      await (loading??=new Promise((resolve,reject)=>{
        const sdk=document.createElement('script');
        sdk.src='vendor/maxup-id.js?v=2';sdk.onload=resolve;sdk.onerror=()=>{loading=null;reject(Error("offline"))};document.head.append(sdk);
      }));
    }
    let ids;
    if(location.hash.startsWith('#set=')||location.hash.startsWith('#paper=')){
      await loadID();
      const expectedUID=sessionStorage.getItem('mx.id.active');
      const user=expectedUID?await MaxUpID.restore().catch(()=>null):null;
      if(!user||user.uid!==expectedUID){
        sessionStorage.removeItem('mx.id.active');
        const form=document.getElementById('identity'),message=document.getElementById('message');
        document.getElementById('account').hidden=false;
        document.getElementById('who').textContent='เข้าสู่ระบบเพื่อเปิดชุดสอบจากเล่ม';
        document.getElementById('toggle').hidden=true;
        title.textContent='ชุดสอบสำหรับสมาชิก MaxUp ID';
        form.hidden=false;
        form.onsubmit=async e=>{
          e.preventDefault();
          const button=form.querySelector('button');
          if(button.disabled)return;
          button.disabled=true;
          message.textContent='กำลังตรวจสอบบัญชี…';
          try{
            const account=await MaxUpID.login(form.elements.username.value.trim(),form.elements.password.value);
            sessionStorage.setItem('mx.id.active',account.uid);
            location.reload();
          }catch{
            message.textContent='เข้าสู่ระบบไม่ได้ กรุณาตรวจสอบ MaxUp ID และรหัสผ่าน';
            button.disabled=false;
          }finally{form.elements.password.value=''}
        };
        return;
      }
      await MaxAccess.start(MaxUpID,user);
      ids=location.hash.startsWith('#set=')?await MaxUpID.readPaper(location.hash.slice(5)):location.hash.slice(7).split(',').map(decodeURIComponent);
    }else throw Error('invalid');
    if(!ids[0]||ids.length>600||new Set(ids).size!==ids.length)throw Error('invalid');
    const index=JSON.parse(await get('data/maxup/paper-index.json'));
    const files=new Set(ids.map(id=>index[id]));
    if((await MaxAccess.select([...files])).length!==files.size){
      title.textContent='ชุดนี้อยู่นอกคอร์สที่ลงทะเบียน';
      stage.textContent='กรุณาติดต่อสถาบันเพื่อตรวจสอบสิทธิ์ หรือเปลี่ยนบัญชี';
      const btn=document.createElement('button');
      btn.textContent='เปลี่ยนบัญชี';
      btn.onclick=async()=>{sessionStorage.removeItem('mx.id.active');await MaxUpID.logout();location.reload()};
      nav.append(btn);return;
    }
    const wanted=new Set(ids),byID=new Map();
    await Promise.all([...files].map(async file=>{
      if(typeof file!=='string'||!/^data\/maxup\/[\w-]+\.js\?h=[a-f0-9]+$/.test(file))throw Error('invalid');
      const data=await get(file);
      const rows=JSON.parse(data.slice(data.indexOf(',' )+1,data.lastIndexOf(')')));
      for(const q of Object.values(rows).flat())if(wanted.has(q.id))byID.set(q.id,q);
    }));
    if(byID.size!==ids.length)throw Error('missing');
    const questions=ids.map(id=>byID.get(id));
    const answers=Array(ids.length).fill(null);
    let pos=0,submitted=false;
    const norm=s=>String(s??'').trim().normalize('NFC').replace(/\s+/g,'');
    const right=(q,i)=>answers[i]!=null&&(q.choices.length?q.answer===answers[i]:(q.acceptedAnswers||[q.answerText]).some(v=>norm(v)===norm(answers[i])));
    function stem(q){
      const image=q.questionImage&&/^(https:\/\/|images\/|assets\/)/i.test(q.questionImage)?'<img alt="รูปโจทย์" src="'+esc(q.questionImage)+'">':'';
      return text(q.caseContext)+'<p>'+text(q.question)+'</p>'+image+Study.diagram(q.diagram);
    }
    const byId=id=>document.getElementById(id);
    const toggle=byId('toggle'),form=byId('identity'),who=byId('who'),message=byId('message');
    const save=byId('save'),retry=byId('retry'),key='mx.id.active';
    let session=null,result=null;
    function update(){
      who.textContent=session?'MaxUp ID · '+session.displayName:'ทำข้อสอบได้ทันที หรือเข้าสู่ระบบเพื่อเก็บคะแนน';
      toggle.textContent=session?'ออกจากระบบ':form.hidden?'เข้าสู่ระบบ MaxUp ID':'ยกเลิก';
      save.hidden=!(session&&result);
    }
    async function flush(){
      const s=session;
      if(!s||s.busy)return;
      s.busy=true;
      retry.hidden=true;
      clearTimeout(s.timer);
      try{
        MaxOutbox.readPending(s);
        if(!s.pending.size)return;
        message.textContent=s.full?'พื้นที่เต็ม กรุณาเปิดหน้านี้ไว้ระหว่างส่งคะแนน':'บันทึกในเครื่องแล้ว · กำลังส่งคะแนน';
        for(const [id,row] of s.pending){
          if(session!==s)return;
          await MaxUpID.put(s.uid,id,row);
          if(session!==s)return;
          localStorage.removeItem(s.prefix+id);
          s.pending.delete(id);
        }
        s.full=false;
        message.textContent='ซิงก์คะแนนแล้ว';
      }catch{
        if(session!==s)return;
        message.textContent=s.full?'พื้นที่เต็ม ยังส่งไม่สำเร็จ กรุณาอย่าปิดหน้านี้':'รอซิงก์คะแนน · ระบบจะลองส่งอีกครั้งอัตโนมัติ';
        retry.hidden=false;
        s.timer=setTimeout(flush,30000);
      }finally{s.busy=false}
    }
    function saveResult(){
      if(!session||!result)return;
      const batch=result.map(row=>[crypto.randomUUID(),row]);
      try{MaxOutbox.stage(session,batch)}catch{session.full=true}
      result=null;
      update();
      flush();
    }
    async function identify(expected){
      toggle.disabled=true;
      form.hidden=true;
      message.textContent='กำลังตรวจสอบบัญชี…';
      try{
        await loadID();
        const account=expected?await MaxUpID.restore():await MaxUpID.login(form.elements.username.value.trim(),form.elements.password.value);
        if(!account||(expected&&account.uid!==expected)){
          await MaxUpID.logout();
          throw Error('session');
        }
        sessionStorage.setItem(key,account.uid);
        session={...account,prefix:MaxOutbox.prefix(account.uid),pending:new Map()};
        message.textContent='';
        flush();
      }catch{
        sessionStorage.removeItem(key);
        form.hidden=!!expected;
        message.textContent=expected?'กรุณาเข้าสู่ระบบอีกครั้ง':'เข้าสู่ระบบไม่ได้ กรุณาตรวจสอบบัญชีและการเชื่อมต่อ';
      }finally{
        form.elements.password.value='';
        toggle.disabled=false;
        update();
      }
    }
    toggle.onclick=async()=>{
      if(session){
        if(session.full&&!confirm('ยังมีคะแนนที่บันทึกไม่ได้ ออกจากระบบและทิ้งรายการนี้หรือไม่?'))return;
        clearTimeout(session.timer);
        session=null;
        sessionStorage.removeItem(key);
        retry.hidden=true;
        message.textContent='';
        toggle.disabled=true;
        form.reset();
        update();
        try{await MaxUpID.logout();location.reload()}catch{message.textContent='ออกจากระบบไม่สำเร็จ กรุณาปิดแท็บนี้'}
        toggle.disabled=false;
      }else{
        form.hidden=!form.hidden;
        if(!form.hidden)form.elements.username.focus();
        else form.elements.password.value='';
        update();
      }
    };
    form.onsubmit=e=>{e.preventDefault();if(!toggle.disabled)identify()};
    save.onclick=saveResult;
    retry.onclick=flush;
    addEventListener('online',flush);
    byId('account').hidden=false;
    const expected=sessionStorage.getItem(key);
    if(expected)identify(expected);
    function submit(){
      const blanks=answers.filter(v=>v==null).length;
      if(submitted||!confirm((blanks?'ยังไม่ตอบ '+blanks+' ข้อ\n':'')+'ส่งคำตอบเพื่อตรวจคะแนนหรือไม่?'))return;
      submitted=true;
      const score=questions.filter(right).length;
      title.textContent='ได้ '+score+' / '+ids.length+' คะแนน';
      nav.replaceChildren();stage.replaceChildren();
      questions.forEach((q,i)=>{
        const el=document.createElement('details');
        const label=v=>v==null?'ไม่ได้ตอบ':q.choices.length?'กขคงจ'[v-1]+'. '+q.choices[v-1]:v;
        el.innerHTML='<summary>ข้อ '+(i+1)+' · '+(right(q,i)?'ถูกต้อง':'ทบทวน')+'</summary>'+stem(q)+'<p>ตอบ '+text(label(answers[i]))+'</p><b>เฉลย '+text(label(q.answer||q.answerText))+'</b><section>'+text(q.explanation)+'</section>';
        Study.solve(el.querySelector('section'),q,true);Study.math(el);stage.append(el);
      });
      const time=Date.now();
      result=questions.map((q,i)=>({kind:'answer',question:q.id,ok:right(q,i),choice:answers[i]??0,time}));
      result.push({kind:'exam',title:'ข้อสอบจากเล่ม',total:ids.length,score,time});
      if(session)saveResult();
      else if(!toggle.disabled)message.textContent='เข้าสู่ระบบแล้วกดบันทึกคะแนนก่อนปิดหน้านี้';
      window.scrollTo(0,0);
    }
    function count(){
      const n=answers.filter(x=>x!=null).length;
      title.textContent='ข้อ '+(pos+1)+' / '+ids.length+'　·　ตอบแล้ว '+n+' ข้อ';
      stage.querySelector('progress').value=n;
      nav.children[pos].classList.toggle('done',answers[pos]!=null);
    }
    function draw(){
      if(submitted)return;
      const q=questions[pos];
      stage.innerHTML='<progress max="'+ids.length+'"></progress><article>'+stem(q)+(q.choices.length?q.choices.map((v,i)=>'<button class="choice" aria-pressed="'+(answers[pos]===i+1)+'">'+'กขคงจ'[i]+'. '+text(v)+'</button>').join(''):'<input aria-label="คำตอบ" placeholder="พิมพ์คำตอบ" maxlength="350">')+'</article><footer><button id="prev">ย้อนกลับ</button><button class="primary" id="next">ถัดไป</button><button id="submit">ส่งคำตอบ</button></footer>';
      const choices=stage.querySelectorAll('.choice');
      choices.forEach((b,i)=>b.onclick=()=>{answers[pos]=i+1;choices.forEach(x=>x.setAttribute('aria-pressed',x===b));count()});
      const input=stage.querySelector('input');
      if(input){input.value=answers[pos]??'';input.oninput=()=>{answers[pos]=input.value.trim()||null;count()}}
      const prev=document.querySelector('#prev'),next=document.querySelector('#next');
      prev.disabled=pos===0;next.disabled=pos===ids.length-1;
      prev.onclick=()=>{pos--;draw()};next.onclick=()=>{pos++;draw()};
      document.querySelector('#submit').onclick=submit;
      nav.innerHTML=answers.map((a,i)=>'<button aria-pressed="'+(i===pos)+'" class="'+(a==null?'':'done')+'">'+(i+1)+'</button>').join('');
      [...nav.children].forEach((btn,i)=>btn.onclick=()=>{pos=i;draw()});
      count();Study.math(stage);window.scrollTo(0,0);
    }
    draw();
  }catch{title.textContent='เปิดชุดนี้ไม่ได้ กรุณาตรวจอินเทอร์เน็ตและสแกน QR จากเล่มอีกครั้ง';stage.replaceChildren();nav.replaceChildren()}
})();
