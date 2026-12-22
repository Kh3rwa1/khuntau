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
  const lastWrite=()=>sql.exec('SELECT changed FROM lifetime WHERE slot=1').toArray()[0]?.changed;
  function expire(now=Date.now()){
    const last=lastWrite();
    if(last==null)return false;
    if(last+lifetime>now){return false;}
    storage.transactionSync(()=>{
      sql.exec('DELETE FROM album');
      sql.exec('DELETE FROM building');
      sql.exec('DELETE FROM lifetime');
    });
    return true;
  }
  function alarm(){
    const last=lastWrite();
    if(last!=null)ctx.waitUntil(storage.setAlarm(last+lifetime));
  }
  function changed(){
    sql.exec('INSERT OR REPLACE INTO lifetime VALUES(1,?)',Date.now());
    alarm();
  }
  expire();
  return {
    buildings:()=>sql.exec('SELECT id,stage,author FROM building').toArray(),
    photos:()=>sql.exec('SELECT id,author,caption,pixels FROM album ORDER BY id DESC LIMIT 8').toArray(),
    build(id,stage,author) {
      sql.exec('INSERT OR REPLACE INTO building VALUES(?,?,?,?)',id,stage,author,Date.now());
      changed();
    },
    add(author,caption,pixels) {
      const id=storage.transactionSync(()=>{
        const {id}=sql.exec('INSERT INTO album(author,caption,pixels,at) VALUES(?,?,?,?) RETURNING id',author,caption,pixels,Date.now()).one();
        sql.exec('DELETE FROM album WHERE id NOT IN (SELECT id FROM album ORDER BY id DESC LIMIT 8)');
        return id;
      });
      changed();
      return id;
    },
    remove(id,author) {
      sql.exec('DELETE FROM album WHERE id=? AND author=?',id,author);
      changed();
    },
    expire,alarm
  };
}

