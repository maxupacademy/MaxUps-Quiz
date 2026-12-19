(()=>{
  'use strict';
  const owner=uid=>'mid:'+Array.from(new TextEncoder().encode(uid),b=>b.toString(16).padStart(2,'0')).join('');
  const prefix=uid=>'mx.queue.'+owner(uid)+'.';
  function stage(s,entries){
    for(const [id,row] of entries)s.pending.set(id,row);
    for(const [id,row] of entries)localStorage.setItem(s.prefix+id,JSON.stringify(row));
  }
  function readPending(s){
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(key?.startsWith(s.prefix)){
        const value=localStorage.getItem(key);
        if(value){try{s.pending.set(key.slice(s.prefix.length),JSON.parse(value))}catch{/* Skip damaged local entries. */}}
      }
    }
  }
  window.MaxOutbox={owner,prefix,stage,readPending};
})();
