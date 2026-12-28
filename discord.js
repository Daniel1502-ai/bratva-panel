const {deletion}=require('./panel-notifications')
const {randomBytes}=require('node:crypto')
const ranks=['Pakhan','Spetsnaz','Sovetnik','Brigadir','Obshchak','Vor V Zakone','Lider Sputnik','Knyaz','Polkovnik','Shestyorka','Svyaznoi','Krysha']
const serverNames={
 'Spetsnaz':'Spetsnaz CO-LIDER',
 'Sovetnik':'Sovetnik - COORDONATORI',
 'Vor V Zakone':'Vor v Zakone - INSIGNA',
 'Knyaz':'Knyaz - COORDONATOR SPUTNIK'
}
const requiredRoles=[...ranks,'BRATVA','SPUTNIK']
const knownRoles=[...requiredRoles,'Manager Site']
const sections=['bratva','sputnik']
function access(ids,map){
  const has=name=>!!map[name] && ids.includes(map[name])
  const b=ranks.slice(0,6).find(has),s=ranks.slice(7).find(has)
  const rosterOrg=b&&has('BRATVA')?'bratva':s&&has('SPUTNIK')?'sputnik':null
  const siteManager=has('Manager Site')
  const manage=[]
  if(has('Pakhan')||has('Spetsnaz'))manage.push('bratva')
  if(has('Lider Sputnik'))manage.push('sputnik')
  // Keep login separate from the stricter rules for displaying a row.
  if(siteManager)manage.splice(0,manage.length,...sections)
  if(!b&&!s&&!manage.length)return null
  const org=rosterOrg||(b||(!s&&siteManager)?'bratva':'sputnik')
  const rank=org==='bratva'?(b||'Manager Site'):s||'Lider Sputnik'
  return {rank,org,rosterOrg,manage,siteManager,editSputnik:siteManager||has('Pakhan')||has('Lider Sputnik'),role:manage.includes(org)?'leader':'member'}
}
module.exports={access,ranks,requiredRoles,install}
function install(app,db,env=process.env,notifyPanel=()=>{}){
 const {DISCORD_CLIENT_ID:client_id,DISCORD_CLIENT_SECRET:client_secret,DISCORD_BOT_TOKEN:bot,DISCORD_GUILD_ID:guild,APP_URL:url}=env
 const map=JSON.parse(env.DISCORD_ROLES||'{}')
 const valid=id=>typeof id==='string' && /^\d{17,20}$/.test(id)
 if(!valid(client_id)||!valid(guild)||!client_secret||!bot||!/^https:\/\/[^/]+$/.test(url||'')) throw Error('Verifică variabilele Discord și APP_URL')
 db.exec('CREATE TABLE IF NOT EXISTS discord_roles(guild TEXT, rank TEXT, roleId TEXT, PRIMARY KEY(guild,rank), UNIQUE(guild,roleId))')
 for(const row of db.prepare('SELECT rank,roleId FROM discord_roles WHERE guild=?').all(guild)){
   if(knownRoles.includes(row.rank) && !map[row.rank]) map[row.rank]=row.roleId
 }
 const normalize=name=>name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 let nextSync=0
 async function resolveRoles(){
   if(Date.now()<nextSync)return
   nextSync=Date.now()+60000
   const roles=await discord('/guilds/'+guild+'/roles',{headers:{Authorization:'Bot '+bot}}).catch(err=>{
     if(requiredRoles.every(k=>valid(map[k])))return null
     throw err
   })
   if(!roles)return
   const configured=JSON.parse(env.DISCORD_ROLES||'{}')
   for(const rank of ['Knyaz','SPUTNIK']){
     if(configured[rank]||!valid(map[rank])||roles.some(r=>r.id===map[rank]))continue
     const hits=roles.filter(r=>!r.managed&&[rank,serverNames[rank]].filter(Boolean).some(n=>normalize(n)===normalize(r.name)))
     if(hits.length!==1||!valid(hits[0].id)||Object.values(map).includes(hits[0].id))continue
     if(db.prepare('UPDATE discord_roles SET roleId=? WHERE guild=? AND rank=? AND roleId=?').run(hits[0].id,guild,rank,map[rank]).changes)map[rank]=hits[0].id
   }
   for(const rank of knownRoles){
     if(valid(map[rank]))continue
     const hits=roles.filter(r=>!r.managed && (rank==='Manager Site' ? r.name==='Manager Site' : [rank,serverNames[rank]].filter(Boolean).some(name=>normalize(r.name)===normalize(name))))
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
 function avatarUrl(member){
   const u=member.user
   if(!valid(u?.id))return null
   const cdn='https://cdn.discordapp.com/'
   const hash=value=>typeof value==='string'&&/^(?:a_)?[a-f0-9]{32}$/i.test(value)
   if(hash(member.avatar))return cdn+'guilds/'+guild+'/users/'+u.id+'/avatars/'+member.avatar+'.webp?size=128'
   if(hash(u.avatar))return cdn+'avatars/'+u.id+'/'+u.avatar+'.webp?size=128'
   const index=Number(u.discriminator)>0?Number(u.discriminator)%5:Number((BigInt(u.id)>>22n)%6n)
   return cdn+'embed/avatars/'+index+'.png'
 }
 async function profile(id,fresh=false){
   await resolveRoles()
   const hit=cache.get(id)
   if(!fresh && hit?.until>Date.now()) return hit.value
   const member=await discord('/guilds/'+guild+'/members/'+id,{headers:{Authorization:'Bot '+bot}})
   if(member&&await atelier.isMechanic(member.roles)){
     cache.delete(id)
     return null
   }
   const rights=member&&!member.pending&&access(member.roles,map)
   if(!rights){cache.delete(id);return null}
   const value={...rights,avatar:avatarUrl(member),discordId:id,displayName:member.nick||member.user.global_name||member.user.username}
   cache.set(id,{value,until:Date.now()+30000})
   return value
 }
 const wrap=fn=>async(req,res,next)=>{
   try{await fn(req,res,next)}catch{res.status(503).send('Conectarea nu este disponibilă. Reîncearcă din /login.')}
 }
 const atelier=require('./workshop').install(app,db,{guild,bot,discord})
 app.get(['/auth/discord','/auth/service'],(req,res)=>{
   const state=randomBytes(32).toString('hex')
   req.session.oauth={state,workshop:req.path==='/auth/service',until:Date.now()+300000}
   res.redirect('https://discord.com/oauth2/authorize?'+new URLSearchParams({client_id,redirect_uri,response_type:'code',scope:'identify',state}))
 })
 app.get('/auth/discord/callback',wrap(async(req,res)=>{
   const oauth=req.session.oauth
   delete req.session.oauth
   if(!oauth||oauth.until<Date.now()||oauth.state!==req.query.state||typeof req.query.code!=='string') return res.redirect(oauth?.workshop?'/service-login?error=state':'/login?error=state')
   try{
   const token=await discord('/oauth2/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,redirect_uri,grant_type:'authorization_code',code:req.query.code})})
   const {id}=await discord('/users/@me',{headers:{Authorization:'Bearer '+token.access_token}})
   if(oauth.workshop){
     if(!valid(id))return res.redirect('/service-login?error=state')
     return await atelier.login(req,res,id)
   }
   if(!valid(id)||!await profile(id,true)) return res.redirect('/login?error=role')
   await new Promise((ok,fail)=>req.session.regenerate(err=>err?fail(err):ok()))
   req.session.discordId=id
   res.redirect(lookup.get(id)?'/dashboard':'/login?cnp=1')
   }catch(err){if(oauth.workshop)return res.redirect('/service-login?error=discord');throw err}
 }))
 app.post('/logout',(req,res)=>req.session.destroy(()=>res.send('OK')))
 app.use(wrap(async(req,res,next)=>{
   const id=req.session.discordId
   if(!id) return next()
   const p=await profile(id,req.panelPage||!['GET','HEAD'].includes(req.method))
   if(!p) return req.session.destroy(()=>res.status(403).send('Acces retras'))
   const row=lookup.get(id)
   if(!row){
     if(req.path==='/login' && req.method==='GET')return next()
     if(req.path==='/auth/cnp'){req.pending=p;return next()}
     if(req.path==='/me')return res.json(null)
     return res.redirect(303,'/bratva-login.html?cnp=1')
   }
   db.prepare('UPDATE users SET role=?,org=? WHERE id=? AND (role IS NOT ? OR org IS NOT ?)').run(p.role,p.org,row.id,p.role,p.org)
   if(!p.siteManager)delete req.session.managerSection
   const org=p.siteManager && sections.includes(req.session.managerSection)?req.session.managerSection:p.org
   req.session.user={...row,...p,org}
   if(req.method!=='GET' && req.method!=='HEAD'){
     if((/^\/sputnik/i.test(req.path)&&!(p.manage.includes('sputnik') || (p.editSputnik && /^\/sputnik-(all|hidden)\/?$/i.test(req.path))))||(/^\/(bratva|hack-leaderboard)/i.test(req.path)&&!p.manage.includes('bratva')))return res.sendStatus(403)
   }
   next()
 }))
 const attempts=new Map()
 app.post('/auth/cnp',wrap(async(req,res)=>{
   const p=req.pending,cnp=req.body?.cnp
   if(!p)return res.sendStatus(403)
   if(typeof cnp!=='string'||! /^[1-9]\d{0,11}$/.test(cnp))return res.status(400).send('Introdu un CNP FiveM valid.')
   const accounts=db.prepare("SELECT id,username,password,org,discordId FROM users WHERE ltrim(trim(cnp),'0')=?").all(cnp)
   const exists=accounts.length>0
   if(accounts.some(r=>r.discordId||r.org==='service')||accounts.length>1)
     return res.status(422).send('CNP rezervat sau deja asociat. Contactează conducerea pentru verificare.')
   if(req.body.oldPassword){
     const keys=['user:'+p.discordId,'cnp:'+cnp]
     const now=Date.now()
     for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k)
     if(keys.some(k=>attempts.get(k)?.count>=5))return res.status(429).send('Prea multe încercări. Încearcă din nou în 15 minute sau așteaptă aprobarea.')
     for(const k of keys){
       const entry=attempts.get(k)||{count:0,until:now+900000}
       entry.count++;attempts.set(k,entry)
     }
     const old=accounts[0]
     if(!old||typeof req.body.oldPassword!=='string'||req.body.oldPassword.length>256||old.username!==req.body.oldUsername||
        !old.password||!await require('bcrypt').compare(req.body.oldPassword,old.password))
       return res.status(401).send('Nu am putut verifica datele vechi. Poți aștepta aprobarea conducerii.')
     const linked=db.transaction(()=>{
       if(lookup.get(p.discordId))return false
       const changed=db.prepare("UPDATE users SET discordId=?,org=?,role=? WHERE id=? AND discordId IS NULL AND password=? AND ltrim(trim(cnp),'0')=? AND COALESCE(org,'bratva')!='service'").run(p.discordId,p.org,p.role,old.id,old.password,cnp)
       if(!changed.changes)return false
       db.prepare('DELETE FROM discord_claims WHERE discordId=? OR cnp=?').run(p.discordId,cnp)
       return true
     }).immediate()
     if(!linked)return res.status(422).send('Cont deja asociat. Reia conectarea.')
     expires=0
     return res.send('OK')
   }
   const roster=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().filter(t=>/^(bratva|sputnik\d*|service)$/.test(t.name))
   if(exists||roster.some(t=>db.prepare("SELECT 1 FROM "+t.name+" WHERE ltrim(trim(cnp),'0')=?").get(cnp))){
     if(!lookup.get(p.discordId)){
       const existing=db.prepare('SELECT 1 FROM discord_claims WHERE discordId=?').get(p.discordId)
       db.prepare('INSERT OR REPLACE INTO discord_claims(discordId,cnp,org) VALUES (?,?,?)').run(p.discordId,cnp,p.org)
       if(!existing)notifyPanel('admin',p.org,'Cerere de asociere','<@'+p.discordId+'> • Verifică cererea în Admin.')
     }
     return res.status(409).json({legacy:exists,message:'Cererea a fost trimisă conducerii. După aprobare, reconectează-te cu Discord.'})
   }
   db.prepare('DELETE FROM discord_claims WHERE discordId=?').run(p.discordId)
   db.prepare("INSERT INTO users(username,password,role,org,cnp,discordId) VALUES (?,'',?,?,?,?)").run('dc_'+p.discordId,p.role,p.org,cnp,p.discordId)
   expires=0
   res.send('OK')
 }))
 app.post('/manager-section',(req,res)=>{
   if(!req.session.discordId || !req.session.user?.siteManager)return res.sendStatus(403)
   if(!req.is('application/json')||!sections.includes(req.body?.org))return res.sendStatus(400)
   req.session.managerSection=req.body.org
   res.sendStatus(204)
 })
 app.get('/me',(req,res)=>res.set('Cache-Control','no-store').json(req.session.user||null))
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
 const leader=(req,res,next)=>req.session.discordId && req.session.user?.manage?.length?next():res.sendStatus(403)
 const roster=require('./roster')(db)
 db.exec('CREATE TABLE IF NOT EXISTS sputnik_hidden(discordId TEXT PRIMARY KEY, name TEXT, hiddenBy TEXT)')
 function visible(members){
   const hidden=new Set(db.prepare('SELECT discordId FROM sputnik_hidden').all().map(r=>r.discordId))
   return members.filter(m=>m.rosterOrg && !(m.rosterOrg==='sputnik'&&hidden.has(m.id)))
 }
 const readContacts=require('./sputnik-contacts').createReader({guild,bot,discord,channelId:env.DISCORD_MEMBERS_CHANNEL_ID})
 const evidence=require('./bratva-evidence')
 const readEvidence=require('./sputnik-contacts').createReader({guild,bot,discord,channelId:env.DISCORD_EVIDENCE_CHANNEL_ID,org:'bratva',exact:'✉️┊evidenta',slug:'evidenta',parse:evidence.parseEvidence})
 const cardRef=evidence.installEvidence(app,db,{profile,discord,bot})
 let list,expires=0,inflight
 async function refresh(){
   if(inflight)return inflight
   if(Date.now()<expires)return
   inflight=(async()=>{
     await resolveRoles()
     if(!requiredRoles.every(r=>valid(map[r])))throw Error('Missing Discord roles')
     let after='0',members=[]
     for(;;){
       const page=await discord('/guilds/'+guild+'/members?limit=1000&after='+after,{headers:{Authorization:'Bot '+bot}})
       if(!Array.isArray(page)||page.some(m=>!valid(m.user?.id)||!Array.isArray(m.roles)))throw Error('Incomplete Discord page')
       members.push(...page.filter(m=>!m.pending&&!m.user.bot).map(m=>({id:m.user.id,avatar:avatarUrl(m),joinedAt:m.joined_at,name:m.nick||m.user.global_name||m.user.username,...access(m.roles,map)})))
       if(page.length<1000)break
       if(page.at(-1).user.id===after)throw Error('Invalid Discord cursor')
       after=page.at(-1).user.id
     }
     const next=members.filter(m=>m.rank)
     const active=visible(next)
     const [contacts,records]=await Promise.all([readContacts(active),readEvidence(active)])
     for(const m of next){
       const contact=(m.org==='bratva'?records:contacts).get(m.id)
       if(contact)Object.defineProperty(m,'contact',{value:contact})
     }
     roster.sync(visible(next),members.length>0)
     for(const m of next)db.prepare('UPDATE discord_claims SET org=? WHERE discordId=? AND org<>?').run(m.org,m.id,m.org)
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
     if(org==='sputnik' ? !req.session.user.editSputnik : !req.session.user.manage.includes(org))return res.sendStatus(403)
     const audit={onTask:(id,on)=>points.task(id,on,req.session.discordId)}
     const revision=roster.save(org,req.body,req.get('X-Roster-Version'),audit)
     if(!revision)return res.status(409).send('Lista s-a schimbat. Reîncarcă pagina înainte de salvare.')
     if(audit.removed)notifyPanel('admin',org,'Ștergere din tabel',deletion(req,'Rânduri manuale eliminate: '+audit.removed))
     ops.log(org,{id:req.session.discordId,name:req.session.user.displayName},null,'Tabel actualizat',req.body.length+' rânduri · eliminate '+(audit.removed||0))
     res.set('X-Roster-Version',revision)
     return res.send('OK')
   }
   res.set('X-Roster-Version',roster.revision(org))
   next()
 })
 app.get('/member-avatars',async(req,res)=>{
   res.set('Cache-Control','private, no-store')
   const u=req.session.user
   if(!u)return res.sendStatus(401)
   const {org}=req.query
   if(!org||!req.session.discordId||u.org==='service')return res.json({self:u.avatar,avatars:{}})
   if(!['bratva','sputnik'].includes(org))return res.sendStatus(400)
   await refresh()
   const rows=list?visible(list).filter(m=>m.rosterOrg===org):[]
   const cards=org==='bratva'?rows.filter(m=>(u.manage?.includes('bratva')||m.id===req.session.discordId)&&cardRef(m.id)).map(m=>m.id):[]
   res.json({cards,self:u.avatar,names:org==='sputnik'?Object.fromEntries(rows.map(m=>[m.id,m.name])):{},avatars:Object.fromEntries(rows.map(m=>[m.id,m.avatar]))})
 })
 app.get('/my-profile',async(req,res)=>{
   res.set('Cache-Control','private, no-store')
   const u=req.session.user
   if(!u)return res.sendStatus(401)
   const id=req.session.discordId
   if(!id){
     if(u.org!=='service')return res.sendStatus(403)
     const staff=u.cnp?db.prepare('SELECT nume,grad,telefon FROM service WHERE cnp=?').get(u.cnp):null
     return res.json({name:staff?.nume||u.username,org:'service',rank:staff?.grad||(u.role==='leader'?'Lider':'Membru'),cnp:u.cnp,phone:staff?.telefon})
   }
   const org=u.rosterOrg
   let row
   if(org==='bratva'||org==='sputnik'){
     await refresh()
     const tables=org==='bratva'?['bratva']:db.prepare('SELECT page_num FROM sputnik_pages ORDER BY page_num').all().map(({page_num:n})=>Number(n)===1?'sputnik':'sputnik'+Number(n))
     for(const table of tables){
       row=db.prepare('SELECT nume,telefon FROM '+table+' WHERE discordId=?').get(id)
       if(row)break
     }
   }
   res.json({avatar:u.avatar,name:row?.nume||u.displayName,discordName:u.displayName,org,rank:u.rank,cnp:u.cnp,phone:row?.telefon,
     hasCard:org==='bratva'&&!!row&&!!cardRef(id),attendanceId:row?id:null,siteManager:u.siteManager})
 })
 const zone=require('./zone-calendar').install(app,db,{
   guild,bot,map,discord,channelId:env.DISCORD_ZONE_CHANNEL_ID,
   rosterMember:async(id,org)=>{
     await refresh()
     return list&&visible(list).find(m=>m.id===id&&m.rosterOrg===org)
   }
 })
 const ops={}
 const points=require('./points').install(app,db,{
   ops,guild,bot,client_id,zone,notify:notifyPanel,permission:roles=>access(roles,map),
   members:async()=>{
     await refresh()
     return list&&[...visible(list),...list.filter(m=>!m.rosterOrg)]
   }
 })
 Object.assign(ops,require('./organization').install(app,db,{points,zone,notify:notifyPanel,map,bot,guild,discord,expire:id=>{expires=0;cache.delete(id)}}))
 app.get('/sputnik-hidden',leader,(req,res)=>{
   if(!req.session.user.editSputnik)return res.sendStatus(403)
   res.json(db.prepare('SELECT discordId,name FROM sputnik_hidden ORDER BY name').all())
 })
 app.post('/sputnik-hidden',leader,wrap(async(req,res)=>{
   const {id,hide}=req.body
   if(!valid(id)||typeof hide!=='boolean')return res.sendStatus(400)
   if(!(await profile(req.session.discordId,true))?.editSputnik)return res.sendStatus(403)
   await refresh()
   if(!list)return res.sendStatus(503)
   const member=list.find(m=>m.id===id&&m.rosterOrg==='sputnik')
   if(hide&&!member)return res.sendStatus(409)
   let removed=false
   db.transaction(()=>{
     if(hide)removed=db.prepare('INSERT OR IGNORE INTO sputnik_hidden VALUES (?,?,?)').run(id,member.name,req.session.discordId).changes>0
     else db.prepare('DELETE FROM sputnik_hidden WHERE discordId=?').run(id)
     roster.sync(visible(list),true)
   }).immediate()
   if(removed)notifyPanel('admin','sputnik','Membru exclus din tabel',deletion(req,'Membru: <@'+id+'>'))
   res.sendStatus(200)
 }))
 app.get('/discord-directory',leader,wrap(async(req,res)=>{
   const manage=req.session.user.manage
   expires=0
   await refresh()
   if(!list)return res.sendStatus(503)
   const hidden=new Set(db.prepare('SELECT discordId FROM sputnik_hidden').all().map(r=>r.discordId))
   const claims=db.prepare('SELECT * FROM discord_claims').all()
   res.json(list.filter(m=>manage.includes(m.org)&&(m.rosterOrg||claims.some(c=>c.discordId===m.id))).map(m=>({...m,hidden:m.rosterOrg==='sputnik'&&hidden.has(m.id),tableName:m.contact?.name,cnp:lookup.get(m.id)?.cnp,claim:claims.find(r=>r.discordId===m.id)?.cnp})))
 }))
 app.post('/discord-claims',leader,wrap(async(req,res)=>{
   const {id,cnp,approve,transfer}=req.body||{}
   let old,from
   const stop=(error,status=409)=>res.status(status).json({error})
   if(typeof approve!=='boolean'||!valid(id)||typeof cnp!=='string')return stop('Cerere invalidă.',400)
   const org=db.prepare('SELECT org FROM discord_claims WHERE discordId=?').get(id)?.org
   if(!org)return stop('Cererea nu mai există. Actualizează lista.')
   if(id===req.session.discordId)return stop('Nu îți poți aproba propria cerere.',403)
   const reviewer=await profile(req.session.discordId,true)
   if(!reviewer?.manage.includes(org))return stop('Nu ai acces la cererile acestei facțiuni.',403)
   const target=approve?await profile(id,true):null
   if(approve===true && target?.org!==org)return stop('Gradul sau facțiunea Discord s-a schimbat. Actualizează lista.',403)
   const claim=db.prepare('SELECT * FROM discord_claims WHERE discordId=? AND cnp=? AND org=?').get(id,cnp,org)
   if(!claim)return stop('Cererea s-a schimbat. Actualizează lista.')
   if(lookup.get(id))return stop('Acest Discord are deja un cont asociat.')
   if(approve===true){
     const rows=db.prepare("SELECT * FROM users WHERE ltrim(trim(cnp),'0')=?").all(cnp)
     if(rows.length>1)return stop('Mai multe conturi au acest CNP. Verifică duplicatele.')
     if(rows[0]?.discordId)return stop('CNP-ul este deja asociat altui cont Discord.')
     if(rows[0]?.org==='service')return stop('CNP rezervat unui cont Service.')
     const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().filter(t=>/^(bratva|sputnik\d*|service)$/.test(t.name))
     const groups=new Set(tables.filter(t=>db.prepare("SELECT 1 FROM "+t.name+" WHERE ltrim(trim(cnp),'0')=?").get(cnp)).map(t=>t.name.replace(/\d+$/,'')))
     if(groups.size>1||groups.has('service'))return stop('CNP prezent în mai multe facțiuni sau în Service. Verifică tabelele.')
     if(groups.size&&!groups.has(org))return stop('CNP-ul figurează în tabelul '+[...groups][0]+', iar cererea este pentru '+org+'. Verifică vechea înregistrare.')
     if(!groups.size&&!rows.length&&target.rosterOrg!==org)return stop('Înregistrarea veche nu mai există. Membrul poate relua conectarea cu același CNP.')
     old=rows[0]
     if(old&&old.org!==org){
       from=old.org
       if(!['bratva','sputnik'].includes(from)||!['bratva','sputnik'].includes(org))return stop('Facțiunea veche necesită verificare manuală.')
       if(!reviewer.manage.includes(from))return stop('Transferul necesită Manager Site sau administrarea ambelor facțiuni.',403)
       if(target.rosterOrg!==org)return stop('Verifică rolul de bază '+org.toUpperCase()+' și gradul Discord înainte de transfer.')
       const key=JSON.stringify([req.session.discordId,id,cnp,old.id,from,org])
       if(transfer===undefined){
         const token=randomBytes(24).toString('hex')
         req.session.claimTransfer={key,token,until:Date.now()+180000}
         return res.status(409).json({transfer:token,from,to:org})
       }
       const pending=req.session.claimTransfer
       if(!pending||pending.key!==key||pending.token!==transfer||pending.until<=Date.now())return stop('Confirmarea a expirat sau datele s-au schimbat. Reia aprobarea.')
     }else if(transfer!==undefined)return stop('Contul s-a schimbat. Reia aprobarea.')
   }else if(transfer!==undefined)return stop('Cerere invalidă.',400)
   db.transaction(()=>{
     if(approve){
       if(old){
         const result=db.prepare("UPDATE users SET discordId=?,org=?,role='member' WHERE id=? AND org=? AND COALESCE(discordId,'')='' AND ltrim(trim(cnp),'0')=?").run(id,org,old.id,old.org,cnp)
         if(result.changes!==1)throw Error('Cont modificat')
       }else db.prepare("INSERT INTO users(username,password,role,org,cnp,discordId) VALUES (?,'','member',?,?,?)").run('dc_'+id,org,cnp,id)
     }
     if(db.prepare('DELETE FROM discord_claims WHERE discordId=? AND cnp=? AND org=?').run(id,cnp,org).changes!==1)throw Error('Cerere modificată')
   }).immediate()
   delete req.session.claimTransfer
   notifyPanel('admin',org,from?'Transfer aprobat · '+from+' → '+org:approve?'Asociere aprobată':'Asociere respinsă','Cont Discord: <@'+id+'> · Decizie: <@'+req.session.discordId+'>')
   expires=0
   res.sendStatus(200)
 }))
}
