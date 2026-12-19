(() => {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function normalize(value) {
    return String(value ?? '').replace(/\x0crac(?=\{)/g,'\\frac').replace(/\t(ext|imes)\b/g,'\\t$1').replace(/\neq\b/g,'\\neq').replace(/\\text\{([^{}]*?)\\cdot\s*([^{}]*?)\}/g,'\\mathrm{$1\\cdot $2}').replace(/(^|[\s$(])\/(text|sqrt|frac|times|div|cdot|leq|geq|pi|mathrm)\b/g,'$1\\$2')
      .replace(/\\\\(?=(?:text|frac|sqrt|mathrm|times|div|cdot|leq|geq|pi)\b)/g,'\\')
      .replace(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g,(_,a,b)=>'$'+(a??b)+'$')
      .replace(/\${2,}/g,()=>'$')
      .split('$').map((s,i)=>i%2?s:s.replace(/\\(?:[dt]?frac\{[^{}]+\}\{[^{}]+\}|(?:sqrt|text|mathrm|overline|vec)\{[^{}]+\}(?:[_^](?:\{[^{}]+\}|\w))?|(?:times|div|cdot|leq|geq|neq|pm|pi|theta|alpha|beta|rightarrow|infty)\b)|\b[a-zA-Z0-9]+\^(?:\{[-\d]+\}|-?\d+)/g,m=>'$'+m+'$')).join('$');
  }
  function math(el) {
    if (!el || !window.katex) return;
    const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while(walk.nextNode()){
      const n=walk.currentNode;
      if (/[$\\^]|\/(?:text|sqrt|frac)/.test(n.data) && !n.parentElement.closest('script,style,textarea,option,.katex,code,pre,.mx-invalid')) nodes.push(n);
    }
    for(const n of nodes){
      const parts=normalize(n.data).split(/\$([^$\n]+)\$/g);
      if(parts.length===1) continue;
      n.replaceWith(...parts.map((s,i)=>{
        if(!(i%2)) return s;
        const span=document.createElement('span');
        try { katex.render(s,span,{strict:false,trust:false,maxSize:12,maxExpand:400}); }
        catch { span.className='mx-invalid';span.textContent=s;span.title='ตรวจรูปแบบสมการ'; }
        return span;
      }));
    }
  }
  function table(value,format){
    value=String(value??'').replace(/\((ต้น\s*\$[^$]+\$\s*\|\s*ใบ\s*\$[^$]+\$(?:\s*;\s*ต้น\s*\$[^$]+\$\s*\|\s*ใบ\s*\$[^$]+\$)+)\)/g,(_,rows)=>
      '\n| ต้น | ใบ |\n| --- | --- |\n'+rows.split(';').map(line=>'| '+line.replace(/ต้น|ใบ/g,'')+' |').join('\n')+'\n');
    const lines=String(value??'').replace(/<br\s*\/?>/gi,'\n').split(/\r?\n/);
    const parts=[];
    let start=0;
    const cells=s=>s.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(v=>v.trim().replace(/\\\|/g,'|'));
    for(let i=0;i<lines.length-1;i++){
      if(!lines[i].includes('|') || !lines[i+1].includes('|')) continue;
      const head=cells(lines[i]), sep=cells(lines[i+1]);
      if(head.length<2||head.length!==sep.length||!sep.every(c=>/^:?-{2,}:?$/.test(c))) continue;
      if(i>start) parts.push(format(lines.slice(start,i).join('\n')));
      const row=(cs,t)=>'<tr>'+cs.map(c=>'<'+t+'>'+escape(normalize(c).replace(/\*\*/g,''))+'</'+t+'>').join('')+'</tr>';
      const body=[];
      i+=2;
      while(i<lines.length && lines[i].includes('|') && cells(lines[i]).length===head.length) body.push(row(cells(lines[i++]),'td'));
      parts.push('<div class="mx-gridwrap"><table><thead>'+row(head,'th')+'</thead><tbody>'+body.join('')+'</tbody></table></div>');
      start=i--;
    }
    if(!parts.length) return null;
    if(start<lines.length) parts.push(format(lines.slice(start).join('\n')));
    return parts.join('');
  }
  function diagram(raw){
    if(!raw) return '';
    try {
      const d=typeof raw==='string'?JSON.parse(raw):raw;
      const num=(v,min,max)=>Number.isFinite(+v)? Math.min(max,Math.max(min,+v)):min;
      let shape='';
      if(d.type==='geometry'){
        if(!Array.isArray(d.points)||d.points.length<2)return '';
        const pts=d.points.slice(0,36).map(([x,y,label])=>[num(x,10,310),num(y,18,188),escape(label||'')]);
        shape='<polygon fill="#eaf3ff" stroke="currentColor" stroke-width="2" points="'+pts.map(([x,y])=>x+','+y).join(' ')+'"/>'+pts.map(([x,y,l])=>'<text x="'+x+'" y="'+(y-5)+'" text-anchor="middle">'+l+'</text>').join('');
      } else if(d.type==='force'){
        const x=num(d.force,-100,100);
        shape='<path d="M10 132H310" stroke="currentColor"/><g class="mx-object"><rect x="136" y="82" width="48" height="48" fill="#aacfff"/><path d="M160 105h'+x+'l'+(-Math.sign(x)*7)+' -5m0 10l'+Math.sign(x)*7+' -5" stroke="#b84600" stroke-width="3" fill="none"/><text x="160" y="67">'+x+' N</text></g>';
      } else if(d.type==='cube'){
        return '<div class="mx-3d"><div class="mx-cube">'+Array.from({length:6},(_,i)=>'<span style="transform:rotate'+(i<4?'Y('+i*90:'X('+(i===4?90:-90))+'deg) translateZ(39px)">'+escape(d.faces?.[i]??i+1)+'</span>').join('')+'</div></div>';
      } else return '';
      return '<svg class="mx-diagram" viewBox="0 0 320 200" role="img" aria-label="'+escape(d.label||'รูปประกอบโจทย์')+'">'+shape+'</svg>';
    } catch {return '';}
  }
  function steps(q){
    return String(q.solutionSteps||q.explanation||'').split(/(?:\r?\n|<br\s*\/?>|⟶)/i).map(x=>x.replace(/<\/?(?:strong|b|em|p|div)>/gi,'').trim()).filter(Boolean);
  }
  function solve(el,q,correct){
    if(!el)return;
    const lines=steps(q), picture=diagram(q.diagram);
    const box=document.createElement('div');
    box.className='mx-solve';
    if(!correct){
      const reason=document.createElement('select');
      reason.setAttribute('aria-label','สาเหตุที่ตอบผิด');
      reason.innerHTML='<option value="">ผิดเพราะอะไร?</option>'+['จำสูตรไม่ได้','อ่านโจทย์ผิด','คำนวณผิด','ไม่เข้าใจเนื้อหา','ทำไม่ทัน','เดา'].map(x=>'<option>'+x+'</option>').join('');
      reason.value=read('reasons')[q.id]||'';
      reason.onchange=()=>save('reasons',{...read('reasons'),[q.id]:reason.value});
      box.append(reason);
    }
    if(picture){
      const fig=document.createElement('div');
      const spec=typeof q.diagram==='string'?JSON.parse(q.diagram):q.diagram;
      fig.innerHTML=picture+'<label>ปรับภาพ <input type="range" min="-180" max="180" value="0"></label>';
      const slider=fig.querySelector('input');
      if(spec.type==='force'){
        const mass=Math.max(0.1,Number(spec.mass)||1);
        const acc=Math.min(100,Math.max(-100,Number(spec.force)||0))/mass;
        slider.min=0;slider.max=100;slider.step=1;
        const output=document.createElement('output');
        const play=document.createElement('button');
        play.textContent='เริ่มจากหยุดนิ่ง';play.type='button';
        const draw=()=>{
          const t=Number(slider.value)/50;
          const dx=acc*t*t/2;
          fig.querySelector('.mx-object').setAttribute('transform','translate('+(dx*100/Math.max(1,2*Math.abs(acc)))+' 0)');
          output.textContent='เวลา '+t.toFixed(2)+' s · มวล '+mass+' kg · ความเร็ว '+(acc*t).toFixed(2)+' m/s · ตำแหน่ง '+dx.toFixed(2)+' m';
        };
        let frame;
        play.onclick=()=>{
          cancelAnimationFrame(frame);
          const start=performance.now();
          const tick=now=>{
            slider.value=(now-start)/20;draw();
            if(fig.isConnected&&Number(slider.value)<100)frame=requestAnimationFrame(tick);
          };
          frame=requestAnimationFrame(tick);
        };
        slider.oninput=()=>{cancelAnimationFrame(frame);draw()};
        fig.append(play,output);draw();
      }else if(spec.type==='geometry'){
        const [a,b,c]=spec.points;
        if(c){
          const angle=Math.abs(Math.atan2(a[1]-b[1],a[0]-b[0])-Math.atan2(c[1]-b[1],c[0]-b[0]))*180/Math.PI;
          const output=document.createElement('p');
          output.textContent='มุมที่จุด '+(b[2]||'ที่สอง')+' ตามพิกัดภาพ '+Math.min(angle,360-angle).toFixed(1)+'°';
          fig.append(output);
        }
      }else if(spec.type==='cube'){
        const unfold=document.createElement('button');
        unfold.type='button';unfold.textContent='คลี่กล่อง';
        unfold.onclick=()=>{
          const open=fig.querySelector('.mx-3d').classList.toggle('mx-open-net');
          unfold.textContent=open?'พับกลับ':'คลี่กล่อง';slider.disabled=open;
        };
        fig.append(unfold);
      }
      if(spec.type!=='force')slider.oninput=e=>{
        const v=+e.target.value;
        const cube=fig.querySelector('.mx-cube');
        if(cube)cube.style.transform='rotateX(-24deg) rotateY('+v+'deg)';
        else fig.querySelector('svg').style.transform='rotate('+v+'deg)';
      };
      box.append(fig);
    }
    if(lines.length>1||q.solutionSteps){
      let pos=0;
      const card=document.createElement('section');
      card.innerHTML='<button type="button">ย้อนกลับ</button> <b></b> <button type="button">ถัดไป</button><p></p>';
      const [back,next]=card.querySelectorAll('button');
      const draw=()=>{
        card.querySelector('b').textContent='ขั้นที่ '+(pos+1)+' / '+lines.length;
        card.querySelector('p').textContent=lines[pos]||'';
        math(card);back.disabled=!pos;next.disabled=pos>=lines.length-1;
      };
      back.onclick=()=>{pos--;draw()};next.onclick=()=>{pos++;draw()};draw();box.append(card);
    }
    if(box.childElementCount)el.prepend(box);
  }
  const key=name=>'mx.study.'+(currentUser?.username||'anonymous')+'.'+name;
  function read(k){try{return JSON.parse(localStorage.getItem(key(k)))||{}}catch{return {}}}
  function save(k,val){try{localStorage.setItem(key(k),JSON.stringify(val))}catch{window.showToast?.('พื้นที่เก็บประวัติเต็ม')}}
  function date(offset=0){const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
  function record(id,ok){
    const log=read('days'), today=date();
    log[today]=(log[today]||0)+1; save('days',log);
    const due=read('due');
    if(!ok||due[id]?.date<=today){
      const step=ok?due[id].step+1:0;
      if(step>=5) delete due[id];
      else due[id]={step,date:date([1,3,7,14,30][step])};
      save('due',due);
    }
  }
  function qr(questions,paperKey){
    const ids=questions.map(q=>q.id);
    if(!window.MaxQuizQR||ids.some(id=>id.includes(',')))return '';
    const url='https://maxupacademy.github.io/MaxUps-Quiz/paper.html#'+(paperKey?'set='+paperKey:'paper='+ids.map(encodeURIComponent).join(','));
    try{
      const m=MaxQuizQR.create(url,{errorCorrectionLevel:'M'}).modules;
      if(m.size>145)return '';
      const path=[];
      for(let y=0;y<m.size;y++)for(let x=0;x<m.size;x++)if(m.get(y,x))path.push('M'+x+' '+y+'h1v1h-1z');
      return '<a class="mx-paper-qr" href="'+escape(url)+'"><svg viewBox="-4 -4 '+(m.size+8)+' '+(m.size+8)+'" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path fill="#00142c" d="'+path.join('')+'"/></svg>สแกนทำชุดนี้</a>';
    }catch{return ''}
  }
  window.Study={qr,escape,math,normalize,table,diagram,solve,record,read,save,date};
})();
