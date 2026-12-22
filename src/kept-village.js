// Only an explicitly created, unlisted village has a book. Neither the
// invitation nor the per-village authorship key ever goes into public rosters.
const lifetime=30*86400000;
export function credentials(request) {
  const protocol=request.headers.get('Sec-WebSocket-Protocol')||'';
  const pair=/^sohrai\.([a-f0-9]{32})\.([a-f0-9]{32})$/.exec(protocol);
  if(pair && pair[1]!==pair[2])return {protocol,invite:pair[1],member:pair[2]};
}

export function villageBook(ctx) {
  const storage=ctx.storage, sql=storage.sql;
  sql.exec('CREATE TABLE IF NOT EXISTS building (id TEXT PRIMARY KEY, stage INTEGER, author TEXT, at INTEGER)');
  sql.exec('CREATE TABLE IF NOT EXISTS album (id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT, caption TEXT, pixels TEXT, at INTEGER)');
  sql.exec('CREATE TABLE IF NOT EXISTS lifetime (slot INTEGER PRIMARY KEY, changed INTEGER)');
  // One instance serves a single Durable Object. A local deadline lets an open
  // room check expiry before reading or extending a book even if its alarm is late.
  let last=sql.exec('SELECT changed FROM lifetime WHERE slot=1').toArray()[0]?.changed;
  function expire(now=Date.now()){
    if(last==null || last+lifetime>now)return false;
    storage.transactionSync(()=>{
      sql.exec('DELETE FROM album');
      sql.exec('DELETE FROM building');
      sql.exec('DELETE FROM lifetime');
    });
    last=undefined;
    return true;
  }
  function alarm(){
    if(last!=null)ctx.waitUntil(storage.setAlarm(last+lifetime));
  }
  function change(write){
    const now=Date.now();
    const result=storage.transactionSync(()=>{
      const value=write(now);
      sql.exec('INSERT OR REPLACE INTO lifetime VALUES(1,?)',now);
      return value;
    });
    last=now;
    alarm();
    return result;
  }
  expire();
  return {
    buildings:()=>sql.exec('SELECT id,stage,author FROM building').toArray(),
    photos:()=>sql.exec('SELECT id,author,caption,pixels FROM album ORDER BY id DESC LIMIT 8').toArray(),
    build(id,stage,author) {
      change(now=>{sql.exec('INSERT OR REPLACE INTO building VALUES(?,?,?,?)',id,stage,author,now);});
    },
    add(author,caption,pixels) {
      return change(now=>{
        const {id}=sql.exec('INSERT INTO album(author,caption,pixels,at) VALUES(?,?,?,?) RETURNING id',author,caption,pixels,now).one();
        sql.exec('DELETE FROM album WHERE id NOT IN (SELECT id FROM album ORDER BY id DESC LIMIT 8)');
        return id;
      });
    },
    remove(id,author) {
      change(()=>{sql.exec('DELETE FROM album WHERE id=? AND author=?',id,author);});
    },
    expire,alarm
  };
}
