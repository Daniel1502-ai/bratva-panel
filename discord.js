const {randomBytes}=require('node:crypto')
const ranks=['Pakhan','Spetsnaz','Sovetnik','Brigadir','Obshchak','Vor V Zakone','Lider Sputnik','Knyaz','Polkovnik','Shestyorka','Svyaznoi','Krysha']
const serverNames={
 'Spetsnaz':'Spetsnaz CO-LIDER',
 'Sovetnik':'Sovetnik - COORDONATORI',
 'Vor V Zakone':'Vor v Zakone - INSIGNA',
 'Knyaz':'Knyaz - COORDONATOR SPUTNIK'
}
function access(ids,map){
  const found=ranks.filter(name=>map[name] && ids.includes(map[name]))
  const leaders=found.filter(name=>['Pakhan','Spetsnaz','Lider Sputnik'].includes(name))
  const rank=leaders[0] || found[0]
  if(!rank) return null
  return {rank,org:ranks.indexOf(rank)<6?'bratva':'sputnik',role:leaders.length?'leader':'member'}
}
module.exports={access,ranks,install}
function install(app,db,env=process.env){
 const {DISCORD_CLIENT_ID:client_id,DISCORD_CLIENT_SECRET:client_secret,DISCORD_BOT_TOKEN:bot,DISCORD_GUILD_ID:guild,APP_URL:url}=env
 const map=JSON.parse(env.DISCORD_ROLES||'{}')
 const valid=id=>typeof id==='string' && /^\d{17,20}$/.test(id)
 if(!valid(client_id)||!valid(guild)||!client_secret||!bot||!/^https:\/\/[^/]+$/.test(url||'')) throw Error('Verifică variabilele Discord și APP_URL')
 db.exec('CREATE TABLE IF NOT EXISTS discord_roles(guild TEXT, rank TEXT, roleId TEXT, PRIMARY KEY(guild,rank), UNIQUE(guild,roleId))')
 for(const row of db.prepare('SELECT rank,roleId FROM discord_roles WHERE guild=?').all(guild)){
   if(ranks.includes(row.rank) && !map[row.rank]) map[row.rank]=row.roleId
 }
 const normalize=name=>name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 let nextSync=0
 async function resolveRoles(){
   if(ranks.every(r=>valid(map[r])) || Date.now()<nextSync)return
   nextSync=Date.now()+60000
   const roles=await discord('/guilds/'+guild+'/roles',{headers:{Authorization:'Bot '+bot}})
   for(const rank of ranks){
     if(valid(map[rank]))continue
     const hits=roles.filter(r=>!r.managed && [rank,serverNames[rank]].filter(Boolean).some(name=>normalize(r.name)===normalize(name)))
     if(hits.length!==1 || !valid(hits[0].id) || Object.values(map).includes(hits[0].id)){
       console.warn('Unresolved Discord rank:',rank)
       continue
     }
     db.prepare('INSERT OR IGNORE INTO discord_roles VALUES (?,?,?)').run(guild,rank,hits[0].id)
     map[rank]=hits[0].id
   }
 }
 const redirect_uri=url+'/auth/discord/callback',api='https://discord.com/api/v10'
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS discord_link ON users(discordId)')
 const lookup=db.prepare('SELECT id,username,cnp FROM users WHERE discordId=?')
 async function discord(path,options={}){
   const response=await fetch(api+path,{signal:AbortSignal.timeout(8000),...options})
   if(response.status===404 && path.includes('/members/')) return null
   if(!response.ok) throw Error('Discord unavailable')
   return response.json()
 }
 const cache=new Map()
 async function profile(id,fresh=false){
   await resolveRoles()
   const hit=cache.get(id)
   if(!fresh && hit?.until>Date.now()) return hit.value
   const member=await discord('/guilds/'+guild+'/members/'+id,{headers:{Authorization:'Bot '+bot}})
   const rights=member&&!member.pending&&access(member.roles,map)
   if(!rights){cache.delete(id);return null}
   const value={...rights,discordId:id,displayName:member.nick||member.user.global_name||member.user.username}
   cache.set(id,{value,until:Date.now()+30000})
   return value
 }
 const wrap=fn=>async(req,res,next)=>{
   try{await fn(req,res,next)}catch{res.status(503).send('Conectarea nu este disponibilă. Reîncearcă din /login.')}
 }
 app.get('/auth/discord',(req,res)=>{
   const state=randomBytes(32).toString('hex')
   req.session.oauth={state,until:Date.now()+300000}
   res.redirect('https://discord.com/oauth2/authorize?'+new URLSearchParams({client_id,redirect_uri,response_type:'code',scope:'identify',state}))
 })
 app.get('/auth/discord/callback',wrap(async(req,res)=>{
   const oauth=req.session.oauth
   delete req.session.oauth
   if(!oauth||oauth.until<Date.now()||oauth.state!==req.query.state||typeof req.query.code!=='string') return res.redirect('/login?error=state')
   const token=await discord('/oauth2/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,redirect_uri,grant_type:'authorization_code',code:req.query.code})})
   const {id}=await discord('/users/@me',{headers:{Authorization:'Bearer '+token.access_token}})
   if(!valid(id)||!await profile(id,true)) return res.redirect('/login?error=role')
   await new Promise((ok,fail)=>req.session.regenerate(err=>err?fail(err):ok()))
   req.session.discordId=id
   res.redirect(lookup.get(id)?'/dashboard':'/login?cnp=1')
 }))
 app.post('/logout',(req,res)=>req.session.destroy(()=>res.send('OK')))
 app.use(wrap(async(req,res,next)=>{
   const id=req.session.discordId
   if(!id) return next()
   const p=await profile(id,req.path==='/auth/cnp')
   if(!p) return req.session.destroy(()=>res.status(403).send('Acces retras'))
   const row=lookup.get(id)
   if(!row){
     if(req.path==='/login' && req.method==='GET')return next()
     if(req.path==='/auth/cnp'){req.pending=p;return next()}
     if(req.path==='/me')return res.json(null)
     return res.redirect(303,'/bratva-login.html?cnp=1')
   }
   db.prepare('UPDATE users SET role=?,org=? WHERE id=? AND (role IS NOT ? OR org IS NOT ?)').run(p.role,p.org,row.id,p.role,p.org)
   req.session.user={...row,...p}
   const org=p.org
   if(req.method!=='GET' && req.method!=='HEAD'){
     if((/^\/sputnik/i.test(req.path)&&org!=='sputnik')||(/^\/(bratva|hack-leaderboard)/i.test(req.path)&&org!=='bratva'))return res.sendStatus(403)
   }
   next()
 }))
 app.post('/auth/cnp',(req,res)=>{
   const p=req.pending,cnp=req.body?.cnp
   if(!p)return res.sendStatus(403)
   if(typeof cnp!=='string'||! /^[1-9]\d{0,11}$/.test(cnp))return res.status(400).send('Introdu un CNP FiveM valid.')
   const exists=db.prepare("SELECT 1 FROM users WHERE ltrim(trim(cnp),'0')=? OR discordId=?").get(cnp,p.discordId)
   const roster=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().filter(t=>/^(bratva|sputnik\d*|service)$/.test(t.name))
   if(exists||roster.some(t=>db.prepare("SELECT 1 FROM "+t.name+" WHERE ltrim(trim(cnp),'0')=?").get(cnp))){
     if(!lookup.get(p.discordId)){
       db.prepare('INSERT OR REPLACE INTO discord_claims(discordId,cnp,org) VALUES (?,?,?)').run(p.discordId,cnp,p.org)
     }
     return res.status(409).send('CNP existent. Am trimis cererea conducerii pentru verificare. După aprobare, conectează-te din nou.')
   }
   db.prepare('DELETE FROM discord_claims WHERE discordId=?').run(p.discordId)
   db.prepare("INSERT INTO users(username,password,role,org,cnp,discordId) VALUES (?,'',?,?,?,?)").run('dc_'+p.discordId,p.role,p.org,cnp,p.discordId)
   expires=0
   res.send('OK')
 })
 app.get('/me',(req,res)=>res.json(req.session.user||null))
 db.exec('CREATE TABLE IF NOT EXISTS discord_claims(discordId TEXT PRIMARY KEY,cnp TEXT,org TEXT)')
 // Bootstrap an existing leader only for an operator-verified, pending claim.
 // The approval is private to the deployment and cannot be reused.
 if(env.APPROVED_LEADER_CLAIM){
   db.exec('CREATE TABLE IF NOT EXISTS discord_migrations(discordId TEXT PRIMARY KEY, appliedAt TEXT DEFAULT CURRENT_TIMESTAMP)')
   const [id,cnp,org,extra]=env.APPROVED_LEADER_CLAIM.split(':')
   const migrate=db.transaction(()=>{
     if(!valid(id)||! /^[1-9]\d{0,11}$/.test(cnp)||!['bratva','sputnik'].includes(org)||extra!==undefined)return 'invalid configuration'
     if(db.prepare('SELECT 1 FROM discord_migrations WHERE discordId=?').get(id))return 'already completed'
     if(lookup.get(id))return 'Discord ID already linked'
     if(!db.prepare('SELECT 1 FROM discord_claims WHERE discordId=? AND cnp=? AND org=?').get(id,cnp,org))return 'no matching pending request'
     const rows=db.prepare("SELECT id,org,discordId FROM users WHERE ltrim(trim(cnp),'0')=?").all(cnp)
     if(rows.length>1||rows[0]?.discordId||rows[0]?.org==='service')return 'conflict with existing account'
     const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().filter(t=>/^(bratva|sputnik\d*|service)$/.test(t.name))
     const groups=new Set(tables.filter(t=>db.prepare("SELECT 1 FROM "+t.name+" WHERE ltrim(trim(cnp),'0')=?").get(cnp)).map(t=>t.name.replace(/\d+$/,'')))
     if(rows.length ? (rows[0].org||'bratva')!==org : !groups.has(org))return 'organization mismatch'
     if(rows.length)db.prepare("UPDATE users SET discordId=? WHERE id=? AND discordId IS NULL").run(id,rows[0].id)
     else db.prepare("INSERT INTO users(username,password,role,org,cnp,discordId) VALUES (?,'','member',?,?,?)").run('dc_'+id,org,cnp,id)
     if(!lookup.get(id))throw Error('Link verification failed')
     db.prepare('DELETE FROM discord_claims WHERE discordId=?').run(id)
     db.prepare('INSERT INTO discord_migrations(discordId) VALUES (?)').run(id)
     return rows.length?'linked existing account':'linked existing roster entry'
   })
   try{console.log('Verified leader migration:',migrate.immediate())}
   catch{console.error('Leader migration rolled back')}
 }
 const leader=(req,res,next)=>req.session.discordId && req.session.user?.role==='leader'?next():res.sendStatus(403)
 const roster=require('./roster')(db)
 let list,expires=0,inflight
 async function refresh(){
   if(inflight)return inflight
   if(Date.now()<expires)return
   inflight=(async()=>{
     await resolveRoles()
     if(!ranks.every(r=>valid(map[r])))throw Error('Missing Discord roles')
     let after='0',members=[]
     for(;;){
       const page=await discord('/guilds/'+guild+'/members?limit=1000&after='+after,{headers:{Authorization:'Bot '+bot}})
       if(!Array.isArray(page)||page.some(m=>!valid(m.user?.id)||!Array.isArray(m.roles)))throw Error('Incomplete Discord page')
       members.push(...page.filter(m=>!m.pending&&!m.user.bot).map(m=>({id:m.user.id,name:m.nick||m.user.global_name||m.user.username,...access(m.roles,map)})))
       if(page.length<1000)break
       if(page.at(-1).user.id===after)throw Error('Invalid Discord cursor')
       after=page.at(-1).user.id
     }
     const next=members.filter(m=>m.rank)
     roster.sync(next)
     list=next
     expires=Date.now()+30000
   })().catch(err=>{
     console.warn('Roster refresh deferred:',err.message)
     expires=Date.now()+15000
     list=null
   }).finally(()=>{inflight=null})
   return inflight
 }
 app.use(async(req,res,next)=>{
   const route=req.path.toLowerCase().replace(/\/$/,'')
   if(!['GET','HEAD'].includes(req.method)&&/^\/sputnik(?:2|$|-data\/|-page\/)/.test(route))return res.status(409).send('Folosește tabelul unificat Sputnik.')
   const org=route==='/bratva'?'bratva':route==='/sputnik-all'?'sputnik':null
   if(!org)return next()
   if(!req.session.discordId||!req.session.user)return res.sendStatus(403)
   await refresh()
   res.set('Cache-Control','no-store')
   res.set('X-Discord-Sync',list?'ok':'cached')
   if(req.method==='POST'){
     if(req.session.user.role!=='leader'||req.session.user.org!==org)return res.sendStatus(403)
     const revision=roster.save(org,req.body,req.get('X-Roster-Version'))
     if(!revision)return res.status(409).send('Lista s-a schimbat. Reîncarcă pagina înainte de salvare.')
     res.set('X-Roster-Version',revision)
     return res.send('OK')
   }
   res.set('X-Roster-Version',roster.revision(org))
   next()
 })
 app.get('/discord-directory',leader,wrap(async(req,res)=>{
   const org=req.session.user.org
   await refresh()
   if(!list)return res.sendStatus(503)
   const claims=db.prepare('SELECT * FROM discord_claims WHERE org=?').all(org)
   res.json(list.filter(m=>m.org===org).map(m=>({...m,cnp:lookup.get(m.id)?.cnp,claim:claims.find(r=>r.discordId===m.id)?.cnp})))
 }))
 app.post('/discord-claims',leader,wrap(async(req,res)=>{
   const {id,cnp,approve}=req.body
   const org=req.session.user.org
   if(!valid(id)||id===req.session.discordId||typeof cnp!=='string')return res.sendStatus(400)
   const reviewer=await profile(req.session.discordId,true)
   if(reviewer?.org!==org||reviewer.role!=='leader')return res.sendStatus(403)
   if(approve===true && (await profile(id,true))?.org!==org)return res.sendStatus(403)
   const claim=db.prepare('SELECT * FROM discord_claims WHERE discordId=? AND cnp=? AND org=?').get(id,cnp,org)
   if(!claim||lookup.get(id))return res.sendStatus(409)
   if(approve===true){
     const rows=db.prepare("SELECT * FROM users WHERE ltrim(trim(cnp),'0')=?").all(cnp)
     if(rows.length>1||rows[0]?.discordId||rows[0]?.org==='service')return res.sendStatus(409)
     const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().filter(t=>/^(bratva|sputnik\d*|service)$/.test(t.name))
     const groups=new Set(tables.filter(t=>db.prepare("SELECT 1 FROM "+t.name+" WHERE ltrim(trim(cnp),'0')=?").get(cnp)).map(t=>t.name.replace(/\d+$/,'')))
     if(groups.size ? groups.size!==1||!groups.has(org) : rows[0]?.org!==org)return res.sendStatus(409)
     if(rows.length)db.prepare("UPDATE users SET discordId=?,org=?,role='member' WHERE id=?").run(id,org,rows[0].id)
     else db.prepare("INSERT INTO users(username,password,role,org,cnp,discordId) VALUES (?,'','member',?,?,?)").run('dc_'+id,org,cnp,id)
   }
   db.prepare('DELETE FROM discord_claims WHERE discordId=?').run(id)
   expires=0
   res.sendStatus(200)
 }))
}
