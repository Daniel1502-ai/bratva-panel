const {applyEvidence}=require('./bratva-evidence')
const {applyContact}=require('./sputnik-contacts')
const {createHash}=require('node:crypto')
const common=['nume','cnp','telefon','grad','discordId']
const fields={
  bratva:common.concat('masca','bandana','manusa','sindicat','taskSaptamanal','recuperare','retired'),
  sputnik:common.concat('vesta','task','taskAvansari','invoire','prezenta')
}
const flags=new Set(['vesta','masca','bandana','manusa','sindicat','recuperare','retired'])
const defaults={taskSaptamanal:'Nu',task:'Nu',invoire:'Nu',prezenta:'Nu'}
function project(row,org){
  return Object.fromEntries(fields[org].map(k=>[k,flags.has(k)?Number(!!row[k]):
    k==='discordId'?row[k]||null:String(row[k]??defaults[k]??'')]))
}
const hash=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex')
const norm=v=>String(v||'').trim().replace(/^0+/,'')
const table=n=>n===1?'sputnik':'sputnik'+Number(n)
module.exports=function createRoster(db){
  const pages=()=>db.prepare('SELECT page_num FROM sputnik_pages ORDER BY page_num').all().map(r=>r.page_num)
  const tables=org=>org==='bratva'?['bratva']:pages().map(table)
  function ensure(t){
    const columns=db.prepare('PRAGMA table_info('+t+')').all().map(c=>c.name)
    if(t!=='bratva' && !columns.includes('vesta'))db.exec('ALTER TABLE '+t+' ADD COLUMN vesta INTEGER NOT NULL DEFAULT 0')
    if(!columns.includes('discordId'))db.exec('ALTER TABLE '+t+' ADD COLUMN discordId TEXT')
  }
  db.transaction(()=>{
    db.exec('CREATE TABLE IF NOT EXISTS roster_history(discordId TEXT PRIMARY KEY, detail TEXT NOT NULL)')
    for(const t of ['bratva',...tables('sputnik')]){
      ensure(t)
      db.exec('CREATE TABLE IF NOT EXISTS initial_'+t+' AS SELECT * FROM '+t)
    }
    // Archive pre-migration manual rows once, across all Sputnik pages.
    db.exec('CREATE TABLE IF NOT EXISTS sputnik_legacy_archive(version INTEGER PRIMARY KEY, snapshot TEXT NOT NULL)')
    if(!db.prepare('SELECT 1 FROM sputnik_legacy_archive WHERE version=1').get()){
      const legacy=tables('sputnik').map(t=>({
        table:t,rows:db.prepare("SELECT * FROM "+t+" WHERE COALESCE(discordId,'')=''").all()
      }))
      db.prepare('INSERT INTO sputnik_legacy_archive(version,snapshot) VALUES(1,?)').run(JSON.stringify(legacy))
      for(const {table:t,rows} of legacy){
        const moved=db.prepare("DELETE FROM "+t+" WHERE COALESCE(discordId,'')=''").run().changes
        if(moved!==rows.length)throw Error('Sputnik archive count mismatch')
      }
    }
  }).immediate()
  function read(org){
    return tables(org).flatMap(t=>db.prepare('SELECT * FROM '+t+' ORDER BY id').all().map(r=>project(r,org)))
  }
  function write(org,rows){
    const keys=fields[org]
    if(org==='sputnik'){
      const nums=pages()
      while(nums.length*35<rows.length){
        const n=Math.max(2,...nums)+1
        db.prepare('INSERT INTO sputnik_pages(page_num,title) VALUES(?,?)').run(n,'Pagina '+n)
        db.exec('CREATE TABLE IF NOT EXISTS '+table(n)+' (id INTEGER PRIMARY KEY,nume TEXT,cnp TEXT,telefon TEXT,grad TEXT,task TEXT,taskAvansari TEXT,invoire TEXT,prezenta TEXT,discordId TEXT)')
        nums.push(n)
      }
    }
    const stmts=tables(org).map(t=>{
      ensure(t)
      db.exec('DELETE FROM '+t)
      return db.prepare('INSERT INTO '+t+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')')
    })
    rows.forEach((r,i)=>stmts[org==='bratva'?0:Math.floor(i/35)].run(...keys.map(k=>r[k])))
  }
  const sync=db.transaction((members,complete)=>{
    if((!complete&&!members.length)||new Set(members.map(m=>m.id)).size!==members.length)throw Error('Incomplete Discord roster')
    const before={bratva:read('bratva'),sputnik:read('sputnik')}
    const history=new Map(db.prepare('SELECT * FROM roster_history').all().map(r=>[r.discordId,JSON.parse(r.detail)]))
    const manual=[],seen=new Set(),result={bratva:[],sputnik:[]}
    for(const [org,rows] of Object.entries(before))for(const r of rows){
      if(!r.discordId){manual.push({org,r});continue}
      if(seen.has(r.discordId))throw Error('Duplicate Discord ID')
      seen.add(r.discordId)
      const h=history.get(r.discordId)||{}
      h[org]=r;h.last=org;history.set(r.discordId,h)
    }
    const linked=new Map(db.prepare('SELECT discordId,cnp FROM users WHERE discordId IS NOT NULL').all().map(r=>[r.discordId,r.cnp]))
    const archive=db.prepare('INSERT OR REPLACE INTO roster_history VALUES (?,?)')
    const used=new Set()
    for(const m of members){
      const org=m.org,id=m.id,cnp=linked.get(id)||''
      const h=history.get(id)||{}
      const matches=norm(cnp)?manual.filter(x=>!used.has(x)&&norm(x.r.cnp)===norm(cnp)):[]
      if(matches.length===1){
        const x=matches[0]
        if(!h.original)h.original=x.r
        h[x.org]={...h[x.org],...x.r}
        h.last=x.org
        used.add(x)
      }
      const prior=h[h.last]||{}
      const name=String(m.name||'').replace(/[<>"'&\p{Cc}]/gu,' ').trim()||'Discord '+id.slice(-5)
      const row=project({...h[org],discordId:id,nume:name,cnp,grad:m.rank,telefon:prior.telefon??h[org]?.telefon??''},org)
      if(!h[org]&&h.last&&h.last!==org){
        if(org==='bratva')row.taskSaptamanal=prior.task||'Nu'
        else row.task=prior.taskSaptamanal||'Nu'
      }
      if(org==='bratva'&&h.last==='sputnik'&&h.sputnikContact&&h.sputnikContact.phone===prior.telefon)
        row.telefon=h.bratva?.telefon||''
      if(org==='sputnik'&&h.last==='bratva'&&h.bratvaContact&&h.bratvaContact.phone===prior.telefon)
        row.telefon=h.sputnik?.telefon||''
      applyEvidence(m,h,row)
      applyContact(m,h,row)
      h[org]=row;h.last=org;history.set(id,h)
      result[org].push(row)
    }
    for(const x of manual)if(!used.has(x))result[x.org].push(x.r)
    for(const [id,h] of history)archive.run(id,JSON.stringify(h))
    for(const org of Object.keys(result)){
      if(hash(before[org])!==hash(result[org]))write(org,result[org])
    }
  })
  const save=db.transaction((org,body,revision,audit)=>{
    const rows=read(org)
    if(!Array.isArray(body)||revision!==hash(rows))return false
    const managed=new Map(rows.filter(r=>r.discordId).map(r=>[r.discordId,r]))
    const output=[],changes=[]
    for(const entry of body){
      const r=project(entry,org)
      if(r.discordId){
        const old=managed.get(r.discordId)
        if(!old)return false
        if(org==='sputnik' && entry.vesta==null)r.vesta=old.vesta
        if(org==='sputnik'&&old.task!==r.task)changes.push([r.discordId,r.task==='Da'])
        managed.delete(r.discordId)
        for(const key of ['nume','cnp','grad'])r[key]=old[key]
      }
      output.push(r)
    }
    if(managed.size)return false
    if(audit){
      const count=entries=>entries.filter(e=>!e.discordId&&(e.nume.trim()||e.cnp.trim()||e.telefon.trim())).length
      audit.removed=Math.max(0,count(rows)-count(output))
    }
    for(const args of changes)audit?.onTask?.(...args)
    write(org,output)
    return hash(output)
  })
  return {sync:(members,complete=false)=>sync.immediate(members,complete),revision:org=>hash(read(org)),save:(...args)=>save.immediate(...args)}
}
