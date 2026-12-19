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
    async function loadID(){
      if(window.MaxUpID)return;
      await new Promise((resolve,reject)=>{
        const sdk=document.createElement('script');
        sdk.src='vendor/maxup-id.js?v=1';sdk.onload=resolve;sdk.onerror=reject;document.head.append(sdk);
      });
    }
    let ids;
    if(location.hash.startsWith('#set=')){
      await loadID();
      ids=await MaxUpID.readPaper(location.hash.slice(5));
    }else if(location.hash.startsWith('#paper=')){
      ids=location.hash.slice(7).split(',').map(decodeURIComponent);
    }else throw Error('invalid');
    if(!ids[0]||ids.length>600||new Set(ids).size!==ids.length)throw Error('invalid');
    const index=JSON.parse(await get('data/maxup/paper-index.json'));
    const files=new Set(ids.map(id=>index[id]));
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
      if(sessionStorage.getItem('mx.id.active')){
        const notice=document.createElement('p');
        notice.textContent='กำลังส่งคะแนนไปยัง MaxUp ID';
        title.after(notice);
        const time=Date.now();
        const records=questions.map((q,i)=>({kind:'answer',question:q.id,ok:right(q,i),choice:answers[i]??0,time}));
        records.push({kind:'exam',title:'ข้อสอบจากเล่ม',total:ids.length,score,time});
        const batch=records.map(row=>[crypto.randomUUID(),row]);
        const owner=sessionStorage.getItem('mx.id.active');
        const sync=async()=>{
          try {
            await loadID();
            const user=await MaxUpID.restore();
            if(!user || (owner&&owner!==user.uid))throw Error('wrong account');
            await Promise.all(batch.map(([k,row])=>MaxUpID.put(owner,k,row)));
            notice.textContent='ซิงก์คะแนนแล้ว';
          }catch{
            const retry=document.createElement('button');
            retry.textContent='ส่งคะแนนอีกครั้ง';
            retry.onclick=()=>{retry.disabled=true;sync()};
            notice.textContent='ยังไม่ส่งคะแนน ';notice.append(retry);
          }
        };
        sync();
      }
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
