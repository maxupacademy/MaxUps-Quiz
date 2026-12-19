(() => {
  const themes={
    'คณิตศาสตร์':['#0c2241','#1068b8','#ff8422','π','√x','Σ','∫','x²'],
    'ฟิสิกส์':['#211841','#6748c4','#ffc54b','Δt','F','λ','ω','v²'],
    'เคมี':['#063532','#00877e','#ffb340','H₂','O₂','Na','Cl','pH'],
    'ชีววิทยา':['#0b322a','#378343','#ffbd52','A','T','G','C','DNA'],
    'วิทย์โลกฯ':['#331e3a','#b04455','#ffd173','N','S','E','W','☉'],
    'รวมวิชา':['#102349','#2c5982','#ff8629','π','λ','Σ','∫','H₂']
  };
  const motifs=[
    '<path d="M5 86H122M65 10V118M22 16Q65 162 108 16"/><path d="M4 115L65 10L124 115Z" opacity=".28"/>',
    '<ellipse cx="65" cy="63" rx="57" ry="18"/><ellipse cx="65" cy="63" rx="57" ry="18" transform="rotate(60 65 63)"/><ellipse cx="65" cy="63" rx="57" ry="18" transform="rotate(-60 65 63)"/><circle cx="65" cy="63" r="6"/>',
    '<path d="M40 5H88M48 5V47L16 108Q11 118 26 118H104Q120 118 114 108L81 47V5M34 77Q57 65 74 76T98 77"/><circle cx="50" cy="93" r="4"/><circle cx="72" cy="56" r="4"/>',
    '<path d="M23 5C23 63 103 63 103 121M103 5C103 63 23 63 23 121M27 17H99M36 32H90M45 45H81M45 83H81M36 96H90M27 110H99"/>',
    '<circle cx="62" cy="60" r="42"/><ellipse cx="62" cy="60" rx="66" ry="14" transform="rotate(-31 62 60)"/><path d="M90 4V26M79 15H101"/>'
  ];
  const art=(t,accent)=>'<svg class="book-art" viewBox="0 0 840 1188" aria-hidden="true"><defs><pattern id="mesh" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M38 0H0V38" fill="none" stroke="white" opacity=".09"/></pattern></defs><path fill="url(#mesh)" d="M0 0H840V1188H0Z"/><g fill="none" stroke-linejoin="round"><path d="M-30 390L133 553L-30 716M870 390L707 553L870 716" stroke="'+t[1]+'" stroke-width="56"/><path d="M-12 398L155 565L-12 732M852 398L685 565L852 732" stroke="#87dbff" opacity=".7" stroke-width="2"/><path d="M-25 785L70 690M865 348L775 438M-4 612L55 553L-4 494M844 612L785 553L844 494" stroke="'+accent+'" stroke-width="24"/><path d="M0 134L148 282L295 134M840 894L609 1125" stroke="'+t[1]+'" stroke-width="75" opacity=".35"/><g stroke="#8bd6ff" stroke-width="3" transform="translate(675 155) scale(.92)">'+(motifs[Object.values(themes).indexOf(t)]||motifs[0])+'</g><g transform="translate(45 162) rotate(-16 60 55)" stroke="#8bd6ff" stroke-width="6"><path d="M15 115L66 24L110 115M38 75H93M66 24V2"/><circle cx="66" cy="24" r="10" fill="'+accent+'"/></g></g><g fill="#94d9ff" font-family="Georgia" font-style="italic" font-size="45">'+[[163,495],[645,495],[162,664],[622,684],[118,945]].map(([x,y],i)=>'<text x="'+x+'" y="'+y+'">'+t[i+3]+'</text>').join('')+'</g></svg>';
  window.examCover=(qs,opts,topics,edition)=>{
    const esc=Study.escape;
    const subjects=[...new Set(qs.map(q=>q.track))];
    const subject=subjects.length===1?subjects[0]:'รวมวิชา';
    const t=themes[subject]||themes['รวมวิชา'];
    const levels=[...new Set(qs.map(q=>q.levelGroup))];
    const level=levels.length===1?levels[0]:'ทุกระดับชั้น';
    const title=opts.docTitle?.startsWith('ชุดข้อสอบ')?(topics.size===1?[...topics.keys()][0]:'รวม '+topics.size+' บทเรียน'):opts.docTitle||[...topics.keys()][0];
    const qr=Study.qr(qs,opts.paperKey);
    const stats=[['จำนวนข้อสอบ',qs.length+' ข้อ','M6 4H22V26H6ZM10 10H18M10 15H18M10 20H16'],['ครอบคลุมบทเรียน',topics.size+' เรื่อง','M14 7Q8 3 2 6V24Q9 21 14 25Q20 21 26 24V6Q20 3 14 7V25'],['เวลาสอบ',opts.minutes+' นาที','M14 7A10 10 0 1 1 13.99 7M14 11V17L19 20M10 3H18']];
    return '<section class="book" style="--deep:'+t[0]+';--light:'+t[1]+';--hot:'+t[2]+'">'+art(t,t[2])+
      '<div class="book-head"><img src="assets/brand/maxup-tight.png" alt="MaxUp"><div><b>'+esc(opts.courseTag||subject)+'</b><br><span>'+esc(edition.split(' (Student')[0])+'</span></div></div>'+
      '<div class="book-title"><small>MAXUPS　<em>/</em>　EXAM SERIES　<em>•</em>　'+esc(opts.code)+'</small><h1>ชุดข้อสอบ<em>'+esc(subject)+'</em></h1><h2 style="font-size:'+(title.length>90?13:title.length>45?17:22)+'pt">'+esc(title)+'<br>'+esc(level)+'</h2></div>'+
      '<div class="book-code">'+(qr||'<b>MAXUP<br>ACADEMY</b>')+'</div>'+
      '<div class="book-stats">'+stats.map(([name,n,path])=>'<div><svg viewBox="0 0 28 30"><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><div>'+name+'<strong>'+n+'</strong></div></div>').join('')+'</div>'+
      '<div class="book-label"><span>ชื่อ–นามสกุล</span><i></i><br><span>ระดับชั้น / ห้อง</span><i></i><span>คะแนน</span><i></i><b>/ '+qs.length+'</b></div>'+
      '<div class="book-end">MaxUp Academy　—　Mathematics &amp; Science Learning Center</div></section>';
  };
})();
