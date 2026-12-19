(()=>{
  const subject=file=>file.match(/(?:^|\/)(math|physics|chemistry|biology|earth)_(junior|senior)_/)?.slice(1).join('_');
  let unlock;
  const ready=new Promise(resolve=>{unlock=resolve});
  window.MaxAccess={
    async start(api,user){
      const access=await api.access(user.uid);
      const allows=file=>!!user.admin||access.subjects.includes(subject(file));
      const stop=access.monitor(()=>location.reload());
      unlock(allows);
      return {allows,stop};
    },
    async select(chunks){const allows=await ready;return chunks.filter(allows)}
  };
})();