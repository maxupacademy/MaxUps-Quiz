// Shared by both practice layouts. Keep rewards separate from scoring and cloud saves.
(() => {
  const names = ['ทักทาย','สู้ ๆ','กระโดดดีใจ','หัวเราะปรบมือ','ปิ๊งไอเดีย','สอบผ่าน A+','ดีใจสุดขีด','อ่านหนังสือ','จดโน้ต','กินคุกกี้','ส่งกำลังใจ','ง่วงนอน','ชานมไข่มุก','ตื่นเต้น','ฉลองจบชุด','พัมคินทอง'];
  const lines = [
    'เริ่มกันเลย น้องพัมคินพร้อมแล้ว|ดีใจที่ได้ติวด้วยกันนะ|มาลุยข้อต่อไปกัน|พร้อมพิชิตโจทย์หรือยังครับ',
    'เก่งมากเลยครับ!|ทำได้แล้ว เห็นไหม!|จังหวะดีมาก ไปต่อเลย|น้องพัมคินเชียร์อยู่ตรงนี้',
    'เย้! ทำได้อีกแล้ว|ขอกระโดดดีใจด้วยคน|วันนี้มาแรงจริง ๆ|ก้าวไปอีกขั้นแล้วนะ',
    'ขอเสียงปรบมือหน่อย!|ทำได้ดีมากครับ|ปรบมือให้ความตั้งใจเลย|ข้อนี้เยี่ยมมาก!',
    'ปิ๊ง! คิดออกแล้ว|แม่นขนาดนี้ต้องยกให้เลย|ข้อนี้เอาอยู่!|สมองแล่นสุด ๆ เลยครับ',
    'ขอมอบใบ A+ ให้เลย|วันนี้คุณคือแชมป์|เก่งจนต้องชูใบ A+ ให้|ยกให้เป็นดาวเด่นวันนี้',
    'ดีใจสุดขีดเลย!|รับรางวัลความตั้งใจเลย|มาไกลมากแล้วนะ|น้องพัมคินภูมิใจมากครับ',
    'มาอ่านเฉลยด้วยกันนะ|ค่อย ๆ ดูทีละขั้นตอน|ลองดูเหตุผลของข้อนี้กัน|เราเรียนรู้จากข้อนี้ได้',
    'จดจุดสำคัญไว้สักนิด|เก็บข้อนี้ไว้ทบทวนกัน|ค่อย ๆ เก็บไปทีละเรื่อง|ลองจดสิ่งที่เพิ่งรู้ไว้นะ',
    'พักกินคุกกี้สักชิ้นไหม|เติมพลังแล้วค่อยไปต่อ|ให้ตัวเองพักสักครู่นะ|หายใจลึก ๆ กันสักรอบ',
    'ค่อย ๆ ไปด้วยกันนะ|ไม่ต้องรีบ น้องพัมคินอยู่ด้วย|ผิดได้ เรากำลังฝึกกันอยู่|ส่งกำลังใจให้เต็มที่เลย',
    'ดึกแล้ว พักได้เสมอนะ|พักสายตากันสักนิดไหม|ง่วงแล้วก็พักก่อนนะ|พรุ่งนี้ค่อยมาต่อก็ได้',
    'พักจิบชานมไข่มุกสักหน่อย|ได้เวลายืดเส้นยืดสาย|พักสายตาสักครู่นะ|ทำมาเยอะแล้ว พักกันไหม',
    'ตื่นเต้นสุด ๆ เลย!|ตามมาส่งกำลังใจครับ|น้องพัมคินมารายงานตัว|ขอเชียร์อยู่ข้าง ๆ นะ',
    'จบชุดแล้ว เก่งมากครับ!|อีกก้าวของคนเก่ง MaxUp Academy|ใบนี้มอบให้ความตั้งใจ|ยินดีด้วยกับอีกหนึ่งก้าว',
    'วันนี้ดาวทองเป็นของคุณ!|น้องพัมคินทองมาเยี่ยมแล้ว|ขอมอบดาวทองให้เลย|วันพิเศษของคนขยัน'
  ].map(s => s.split('|'));
  const settingsKey = 'maxup.buddy.v1';
  const defaults = {enabled:true, gif:'auto', frequency:'normal', sound:false, comfort:true, special:true, weather:true};
  const read = key => {try {return JSON.parse(localStorage.getItem(key)) || {}} catch {return {}}};
  const write = (key,value) => {try {localStorage.setItem(key,JSON.stringify(value))} catch {}};
  const prefs = {...defaults,...read(settingsKey)};
  const art = i => 'assets/kaitun/' + String(i).padStart(2,'0') + '.gif';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const panel = document.getElementById('buddySettings');
  const toast = document.createElement('aside');
  toast.id = 'buddyReaction';
  toast.setAttribute('role','status');
  toast.hidden = true;
  document.body.append(toast);
  const pick = list => list[Math.floor(Math.random()*list.length)];
  let lastLine, lastPose, hideTimer, pending, audio, lastTime=0, lastComfort=0, started=0, lastAnswer=0;
  let seen=new Map(), streak=0, misses=0, first=true;
  // Weather has its own lifetime so navigating to the next card keeps the mood.
  const sky = document.createElement('div');
  sky.id='buddyWeather';
  sky.setAttribute('aria-hidden','true');
  document.body.append(sky);
  let weatherTimer;
  function clearWeather(){
    clearTimeout(weatherTimer);
    sky.removeAttribute('data-sky');
    sky.removeAttribute('data-power');
    sky.className='';
  }
  function weather(kind,power=1,preview=false) {
    clearWeather();
    if(!kind || !prefs.weather || reduced.matches || appQuizMode==='exam' ||
       (!preview && (!prefs.enabled || !practice() || document.hidden))) return;
    const header=document.querySelector('#quizMainTopbar')?.getBoundingClientRect();
    const nav=document.querySelector('.quiz-sticky-actions')?.getBoundingClientRect();
    sky.style.setProperty('--buddy-top',(!preview && header?.height ? Math.max(0,header.bottom) : 0)+'px');
    sky.style.setProperty('--buddy-bottom',(!preview && nav?.height && nav.top>innerHeight*.58 ? Math.max(0,innerHeight-nav.top) : 0)+'px');
    sky.className=preview?'buddy-demo':'';
    sky.dataset.sky=kind;
    sky.dataset.power=power;
    weatherTimer=setTimeout(clearWeather,preview?3200:kind==='sun'?3600:5500+power*1000);
  }
  function updateWeather(ok,priorMiss) {
    if(ok && priorMiss>=2) return weather('sun');
    const quiet=prefs.frequency==='low';
    const count=ok?streak:misses;
    if(count < (ok ? (quiet?10:3) : (quiet?5:2))) return clearWeather();
    const power=ok ? (count>=10?3:count>=5?2:1) : (count>=5?3:count>=3?2:1);
    weather(ok?'fire':'rain',power);
  }
  function stop() {hide();clearWeather()}
  function hide() {
    clearTimeout(hideTimer);
    clearTimeout(pending);
    toast.hidden=true;
    toast.replaceChildren();
  }
  function clearRound(answers={}) {
    stop();
    seen=new Map(Object.entries(answers).map(([id,a])=>[id,!!a?.isCorrect]));
    streak=misses=0;
    started=lastAnswer=Date.now();
    first=!seen.size;
    lastComfort=0;
  }
  function practice() {
    return currentAppMode==='quiz' && ['practice','scroll'].includes(appQuizMode) &&
      !battleState.enabled && !document.body.classList.contains('pokemon-mode-active');
  }
  function chime(level) {
    if (!prefs.sound || battleState.muted) return;
    try {
      audio ||= new AudioContext();
      if (audio.state==='suspended') audio.resume().catch(()=>{});
      [523.25,659.25,784,1046.5].slice(0,level+1).forEach((hz,i)=>{
        evoPlayTone(audio,hz,.14,'triangle',.035,i*.085);
      });
    } catch { /* Sound is optional on mobile browsers. */ }
  }
  function placeBuddy() {
    if(toast.hidden) return;
    const popup=document.querySelector('#explanationModal.show');
    const nav=popup ? document.querySelector('#explanationModal .exp-modal-footer') : document.querySelector('.quiz-sticky-actions');
    const bounds=nav?.getBoundingClientRect();
    const gap=bounds?.height && bounds.top>innerHeight*.5 && bounds.top<innerHeight ? innerHeight-bounds.top+10 : 14;
    toast.style.bottom='max('+gap+'px,calc(12px + env(safe-area-inset-bottom)))';
  }
  window.addEventListener('resize',placeBuddy);
  function show(pose,label,level,preview=false) {
    hide();
    if (appQuizMode==='exam' || (!preview && (!prefs.enabled || !practice()))) return;
    if (!prefs.special) level=1;
    const text = pick(lines[pose].filter(s=>s!==lastLine));
    lastLine=text;lastPose=pose;
    const bubble=document.createElement('div');
    const title=document.createElement('strong');
    title.textContent=label;
    bubble.append(title,document.createTextNode(text));
    toast.dataset.level=level;
    toast.className = preview ? 'buddy-demo' : '';
    const mascot=document.createElement('span');
    mascot.className='buddy-mascot';
    mascot.setAttribute('aria-hidden','true');
    mascot.style.backgroundPosition=(pose%4 * 100/3)+'% '+(Math.floor(pose/4)*100/3)+'%';
    toast.append(bubble,mascot);
    const lifetime=[0,3000,3600,4200][level];
    const animated=false; // Use crisp 4x4 Professor Meow sprite sheet (poses.webp)
    if(animated) {
      const img=new Image();
      img.alt='';
      img.onload=()=>{
        if(!mascot.isConnected || !img.naturalWidth) return;
        mascot.style.backgroundImage='none';
        img.hidden=false;
        clearTimeout(hideTimer);
        hideTimer=setTimeout(hide,lifetime);
      };
      img.onerror=()=>img.remove();
      img.hidden=true;
      mascot.append(img);
      img.src=art(pose);
    }
    if(level===3 && !reduced.matches) {
      for(let i=0;i<12;i++){
        const confetti=document.createElement('i');
        confetti.style.setProperty('--x',((i%2?1:-1)*(26+i*5))+'px');
        confetti.style.setProperty('--y',(-46-(i%4)*18)+'px');
        confetti.style.animationDelay=(i%3)*.08+'s';
        toast.append(confetti);
      }
    }
    toast.hidden=false;
    placeBuddy();
    chime(level);
    hideTimer=setTimeout(hide,lifetime);
  }
  function sync(){
    for (const input of panel.querySelectorAll('[data-pref]')) {
      const key=input.dataset.pref;
      if(input.type==='checkbox') input.checked=prefs[key]; else input.value=prefs[key];
      input.disabled=key!=='enabled' && !prefs.enabled;
    }
    for(const option of gallery.options) {
      option.disabled=isNaN(Number(option.value)) && (!prefs.weather || reduced.matches);
    }
    if(gallery.selectedOptions[0]?.disabled) gallery.selectedIndex=0;
    document.getElementById('buddyBadge').textContent=prefs.enabled?'เปิด':'ปิด';
    panel.hidden=appQuizMode==='exam';
  }
  panel.addEventListener('change',e=>{
    const key=e.target.dataset.pref;
    if (!key) return;
    prefs[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;
    if(key==='enabled') streak=misses=0;
    write(settingsKey,prefs); stop(); sync();
  });
  const gallery=panel.querySelector('select[data-example]');
  names.forEach((name,i)=>gallery.add(new Option(name,i)));
  for (const [value,label] of [['rain','ฝนตก'],['fire','ไฟลุก'],['sun','ฟ้าหลังฝน']]) {
    gallery.add(new Option(label,value));
  }
  panel.querySelector('[data-play]').onclick=()=>{
    stop();
    const pose=Number(gallery.value);
    if(!Number.isInteger(pose)) {
      weather(gallery.value,3,true);
      return;
    }
    show(pose,'น้องพัมคิน · '+names[pose],[5,6,14,15].includes(pose)?3:2,true);

  };
  function daily(id){
    const key='ple-mcq.buddy.day.'+getProgressStorageKey();
    const date=getBangkokDateString();
    const saved=read(key);
    const day=saved.date===date ? saved : {date,ids:[]};
    if(day.ids.includes(id)) return 0;
    day.ids.push(id);
    write(key,day);
    return day.ids.length;
  }
  function decide(ok,corrected,total,now,priorMiss){
    const quiet=prefs.frequency==='low', fun=prefs.frequency==='fun';
    const celebrate=(poses,label,level=2)=>{
      const choices=poses.filter(p=>p!==lastPose);
      return [pick(choices.length ? choices : poses),label,level];
    };
    const encourage=prefs.comfort&&!quiet;
    const hour=(new Date().getUTCHours()+7)%24;
    const complete=activeQuizQuestions.length>=5 && seen.size>=activeQuizQuestions.length && activeQuizQuestions.every(q=>seen.get(String(q.id)));
    if(ok && complete && prefs.special) return [14,'ถูกครบทั้งชุด '+activeQuizQuestions.length+' ข้อ!',3];
    if(ok && streak>=5 && streak%(quiet?10:5)===0){
      const poses=streak>=100?[15]:streak>=50?[14,6]:streak>=30?[6]:streak>=20?[5]:streak===10?[4,2]:[1,2,3];
      return celebrate(poses,'ถูกติดกัน '+streak+' ข้อ!',streak>=20?3:2);
    }
    if(!ok && encourage && [2,3,5,7].includes(misses))
      return [({2:7,3:10,5:9,7:8})[misses],'น้องพัมคินอยู่ข้าง ๆ นะ',1];
    if(ok && priorMiss>=2 && !quiet) return [2,'กลับมาตอบถูกแล้ว!',2];
    if(ok && corrected && !quiet) return [3,'ข้อนี้แก้ได้แล้ว!',2];
    const milestones={10:0,25:1,50:6,75:12,100:5,150:12,200:6,300:15};
    if(prefs.special && total in milestones && (!quiet||total>=50) && (ok||prefs.comfort))
      return [milestones[total],'วันนี้ฝึกครบ '+total+' ข้อ',total>=100?3:2];
    if(quiet || (!ok&&!prefs.comfort)) return;
    if(prefs.special && now-started>=1800000){started=now;return [9,'ฝึกมา 30 นาทีแล้ว',1]}
    if(ok && streak===3 && fun) return [3,'ถูกสามข้อติด!',1];
    if(!ok&&misses===1&&Math.random()<(fun ? .7 : .23)) return [pick([7,10]),'ลองดูเฉลยกันนะ',1];
    if(first && prefs.special && (hour>=22||hour<5)) return [11,'น้องพัมคินมานั่งเป็นเพื่อน',1];
    if(first && prefs.special && hour>=5&&hour<10) return [0,'สวัสดีตอนเช้า',1];
    if(ok && prefs.special && Math.random()<(fun ? .2 : .035)) return [Math.random()<.1?15:13,'น้องพัมคินมาแล้ว!',2];
    if(ok && fun && Math.random()<.24) return celebrate([0,1,3],'ตอบถูกแล้ว!',1);
  }
  function answer(questionId,ok,corrected,category,progress){
    const id=String(questionId);
    if(!practice()) { stop();return }
    if(seen.has(id)) return;
    seen.set(id,ok);
    if(!prefs.enabled) {streak=misses=0;return}
    const now=Date.now(),prior=misses;
    if(now-lastAnswer>300000) started=now;
    lastAnswer=now;
    streak=ok?streak+1:0; misses=ok?0:misses+1;
    updateWeather(ok,prior);
    const total=daily(id);
    let reaction=decide(ok,corrected,total,now,prior);
    const bank=allQuestionsMap[category];
    if(prefs.special && ok && bank?.length && bank.every(item=>progress[item.id]?.timestamp)) {
      const key='ple-mcq.buddy.done.'+getProgressStorageKey();
      const done=read(key);
      if(!done[category]) {
        done[category]=true;
        write(key,done);
        reaction=[14,'ฝึกครบหมวดนี้แล้ว!',3];
      }
    }
    first=false;
    if(!reaction) return;
    const comfort = !ok && [2,3,5,7].includes(misses);
    if(reaction[2]===1 && now-(comfort?lastComfort:lastTime)<(prefs.frequency==='fun'?6500:20000)) return;
    hide();
    pending=setTimeout(()=>{
      if(!practice()||!prefs.enabled||document.hidden||document.querySelector('.modal-overlay.show:not(#explanationModal),.ann-modal-backdrop.show'))return;
      lastTime=Date.now();
      if (comfort) lastComfort=lastTime;
      show(...reaction);
    },240);
  }
  document.addEventListener('pointerdown',e=>e.pointerType==='pen' ? stop() : hide(),true);
  document.addEventListener('touchmove',hide,{passive:true});
  document.addEventListener('wheel',hide,{passive:true});
  document.addEventListener('keydown',hide,true);
  document.addEventListener('visibilitychange',stop);
  reduced.addEventListener?.('change',()=>{stop();sync()});
  window.studyBuddy={sync,hide:stop,clearRound,answer};
  sync();
})();
