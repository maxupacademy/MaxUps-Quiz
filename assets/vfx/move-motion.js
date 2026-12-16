// Keep the move's timeline. Add trajectories and shapes absent from the compact asset.
const moveMotion = (() => {
  const colors = {
    normal:'#ffdc91', fire:'#ff7029', water:'#32cbff', grass:'#7ee750', ground:'#eaa14b',
    rock:'#d39d73', fighting:'#ff684d', flying:'#9feaff', poison:'#ce64ff', electric:'#ffe142',
    ice:'#94fcff', dragon:'#9f77ff', bug:'#b9ec47', steel:'#bbd7fa', dark:'#9776cd',
    ghost:'#a374ff', fairy:'#ff8cbf', psychic:'#ff67ae'
  };
  const beams = {
    flamethrower:'#ff6621', hyperbeam:'#ffb331', icebeam:'#59eeff', solarbeam:'#abff43',
    hydropump:'#1fafff', flashcannon:'#b2c5ff', dragonbreath:'#ad63ff', watergun:'#32cbff',
    thundershock:'#ffde27', discharge:'#fdda35', thunderwave:'#ffea55'
  };
  const custom = {
    tailslap:[['leftslash','d','d',0,220,1.4],['rightslash','d','d',160,380,1.5],['leftslash','d','d',330,560,1.6],['impact','d','d',440,700,1.4]],
    milkdrink:[['consume','a','a',0,340,1.2],['heart','a','a',180,570,1.6],['shine','a','a',350,740,1.1]],
    ragingfury:[['firewheel','a','a',0,330,1.55],['fireball','a','d',165,520,1.7],['fireball','a','d',270,610,1.3],['impact','d','d',490,790,1.9]],
    sandattack:[['sand','a','d',0,610,1]],
    helpinghand:[['heart','a','a',0,550,1.7],['shine','a','a',160,680,1.2]],
    quickattack:[['dash','a','d',0,265,1],['impact','d','d',195,495,1.7]],
    scratch:[['clawattack','d','d',0,380,1.65]],
    peck:[['dash','a','d',0,180,.6],['impact','d','d',120,350,.85],['impact','d','d',300,520,1.1]],
    growl:[['sound','a','d',0,430,1.5],['sound','a','d',150,590,2]],
    tailwhip:[['leftslash','a','a',0,300,1.6],['rightslash','a','a',210,500,1.6],['shake','d','d',310,610,1.4]],
    babydolleyes:[['heart','a','d',0,460,1.3],['heart','a','d',120,600,1]],
    ember:[['fireball','a','d',0,420,1.25],['fireball','d','d',355,615,.72]],
    dragonclaw:[['clawattack','d','d',0,430,2.2],['leftslash','d','d',190,580,1.7]],
    metalclaw:[['clawattack','a','d',0,320,1.4],['shine','d','d',260,580,1.7]],
    bugbite:[['bite','d','d',0,310,1.5],['bite','d','d',235,550,1.15],['leaf1','d','a',340,740,.8]],
    recover:[['shine','a','a',0,600,1.4],['heart','a','a',140,740,1.6]],
    synthesis:[['shine','a','a',0,710,2],['leaf1','a','a',50,690,1],['leaf2','a','a',180,790,1]]
  };
  // Newly learned moves can come from outside the local timeline library.
  const families = [
    [/punch|hammer/,'megapunch'], [/kick|stomp/,'doublekick'], [/fang|bite|crunch/,'bite'],
    [/slash|blade|cut|claw/,'slash'], [/voice|song|screech|howl|echo/,'roar'],
    [/heal|recover|rest$|wish$/,'recover'], [/powder|spore/,'sleeppowder'],
    [/shield|guard|protect/,'protect'], [/beam|cannon/,'hyperbeam'],
    [/wing|fly$|dive$/,'wingattack'], [/dance/,'swordsdance']
  ];
  const family = key => families.find(([pattern])=>pattern.test(key))?.[1];
  const duplicates = new Set();
  function index(db) {
    const seen = new Map();
    duplicates.clear();
    for (const [key,entry] of Object.entries(db)) {
      const id=JSON.stringify(entry.s);
      if(seen.has(id)){duplicates.add(key);duplicates.add(seen.get(id));}
      else seen.set(id,key);
    }
  }
  function prepare(key,type,steps,exact) {
    let seed=0;
    for(const ch of key) seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0;
    const varied=!exact||duplicates.has(key);
    const tint=colors[type]||'#ffe396';
    const arc=varied?((seed%13)-6)*.42:0;
    const timeline=(custom[key]||steps).map(([fx,from,to,start,end,scale],i)=>{
      // Instantaneous events and simultaneous copies otherwise collapse to one tiny flash.
      if(end<=start){
        start+=i*32;
        end=start+410;
        if(from===to && steps.length>1) return [fx,from,to,start,end,scale,'spiral'];
      }
      return [fx,from,to,start,end,scale];
    });
    return {timeline,seed,varied,tint,arc};
  }
  function stroke(ctx,color,width,points){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.stroke();
  }
  function accent(ctx,key,motion,a,d,p,r){
    if(p>=1)return;
    const {seed,tint,varied}=motion;
    const color=beams[key]||(/beam|cannon/.test(key)?tint:null);
    const dx=d.x-a.x,dy=d.y-a.y;
    ctx.save();
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.globalAlpha=Math.min(1,p*9,(1-p)*6);
    if(color){
      const spark=/^thunder|discharge/.test(key);
      const head=Math.min(1,p*3.1), tail=Math.max(0,p*4-3);
      const path=Array.from({length:21},(_,i)=>{
        const t=tail+(head-tail)*i/20;
        const ripple=spark?Math.sin(i*73+Math.floor(p*18))*r:
          Math.sin(t*15-p*23)*r*(key==='flamethrower' ? .36:.13);
        return [a.x+dx*t,a.y+dy*t+ripple*Math.sin(Math.PI*t)];
      });
      const w=r*(spark ? .3:key==='watergun' ? .42:.95);
      ctx.shadowBlur=14;ctx.shadowColor=color;
      stroke(ctx,color,w*1.65,path);stroke(ctx,'#ffffdd',w*.55,path);
    }else if(key==='sandattack'){
      for(let i=0;i<52;i++){
        const t=Math.min(1.2,Math.max(0,p*1.55-(i%10)*.051));
        const x=a.x+dx*t+Math.cos(i*41)*r*t;
        const y=a.y+dy*t+Math.sin(i*7)*r*t*1.8-r*Math.sin(t*Math.PI)*1.7;
        ctx.fillStyle=['#fff4bd','#e3a54d','#995321'][i%3];
        ctx.fillRect(x,y,3+i%5,3+i%4);
      }
    }else if(key==='vinewhip'){
      for(const sign of [-1,1]){
        ctx.beginPath();ctx.moveTo(a.x,a.y);
        const t=Math.min(1,p*2.5);
        ctx.quadraticCurveTo(a.x+dx*.55,a.y+dy*.55+sign*r*5*Math.sin(p*Math.PI*2),a.x+dx*t,a.y+dy*t);
        ctx.lineWidth=7;ctx.strokeStyle='#186a39';ctx.stroke();
        ctx.lineWidth=3;ctx.strokeStyle='#bdff6f';ctx.stroke();
      }
    }else if(varied||/^(helpinghand|synthesis|recover|earthquake|surf)$/.test(key)){
      const count=5+seed%7;
      const halo=a.x===d.x&&a.y===d.y;
      const t=halo?p:Math.max(0,(p-.32)/.68);
      const size=r*(halo?2.6:3.4)*Math.sqrt(t);
      ctx.translate(d.x,d.y);
      ctx.scale(1,key==='earthquake' ? .38:1);
      for(let i=0;i<count;i++){
        const angle=seed%360+i*2*Math.PI/count+(halo?p*2:0);
        const x=Math.cos(angle)*size,y=Math.sin(angle)*size;
        stroke(ctx,i%2?tint:'#fffcea',r*.17,[[x*.69,y*.69],[x,y]]);
      }
    }
    ctx.restore();
  }
  return {prepare,index,accent,family};
})();
