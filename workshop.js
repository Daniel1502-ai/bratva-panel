const ranks=['Director Service','Mecanic Profesionist','Mecanic','Ucenic']
const normalize=s=>s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')
function roleMap(roles){
 const ids=new Map()
 for(const rank of ranks){
   const matches=roles.filter(r=>!r.managed&&normalize(r.name)===normalize(rank))
   if(matches.length>1)throw Error('Rol duplicat: '+rank)
   if(matches.length)ids.set(rank,matches[0].id)
 }
 return ids
}
function mechanic(roleIds,ids){
 return ranks.slice(1).some(rank=>ids.has(rank)&&roleIds.includes(ids.get(rank)))
}
function employee(m,ids){
 if(!m||m.pending||m.user.bot)return null
 const rank=ranks.find(r=>ids.has(r)&&m.roles.includes(ids.get(r)))
 if(!rank)return null
 const {id,avatar}=m.user
 return {id,rank,name:m.nick||m.user.global_name||m.user.username,avatar:avatar?'https://cdn.discordapp.com/avatars/'+id+'/'+avatar+'.webp?size=64':''}
}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).replace(' ','T')
const dateOK=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'Z'))&&new Date(s+'Z').toISOString().slice(0,16)===s
function install(app,db,{guild,bot,discord}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS workshop_people(uid TEXT PRIMARY KEY,cnp TEXT UNIQUE,phone TEXT DEFAULT '',hours REAL DEFAULT 0,revision INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS workshop_leave(id INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT,name TEXT,start TEXT,finish TEXT,reason TEXT);
 CREATE TABLE IF NOT EXISTS workshop_fines(id INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT,name TEXT,amount INTEGER,due TEXT,reason TEXT,author TEXT,paid INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS workshop_log(id INTEGER PRIMARY KEY,actor TEXT,action TEXT,created TEXT);
 CREATE INDEX IF NOT EXISTS workshop_fine_owner ON workshop_fines(uid);
 CREATE INDEX IF NOT EXISTS workshop_leave_end ON workshop_leave(finish);
 `)
 const sql=q=>db.prepare(q)
 const get=path=>discord('/guilds/'+guild+path,{headers:{Authorization:'Bot '+bot}})
 let cachedRoles,roleExpiry=0,roleJob,crew,expiry=0,job
 async function roles(){
   if(Date.now()<roleExpiry)return cachedRoles
   if(!roleJob)roleJob=get('/roles').then(data=>{
     cachedRoles=roleMap(data);roleExpiry=Date.now()+60000;return cachedRoles
   }).finally(()=>{roleJob=null})
   return roleJob
 }
 async function roster(){
   if(Date.now()<expiry)return crew
   if(!job)job=(async()=>{
     const ids=await roles(),people=new Map()
     let after='0'
     for(;;){
       const page=await get('/members?limit=1000&after='+after)
       for(const entry of page){
         const m=employee(entry,ids)
         if(m)people.set(m.id,m)
       }
       if(page.length<1000)break
       if(after===page.at(-1).user.id)throw Error('Discord')
       after=page.at(-1).user.id
     }
     crew=people;expiry=Date.now()+45000
     return people
   })().finally(()=>{job=null})
   return job
 }
 async function fresh(id){
   const [m,ids]=await Promise.all([get('/members/'+id),roles()])
   return employee(m,ids)
 }
 const {create,displayName}=require('./workshop-contacts')
 const contacts=create({db,guild,bot,discord,roster})
 const lookup=id=>sql('SELECT * FROM workshop_people WHERE uid=?').get(id)
 async function login(req,res,id){
   if(resign.blocked(id))return res.redirect('/service-login?error=resigned')
   const me=await fresh(id)
   if(!me)return res.redirect('/service-login?error=role')
   await new Promise((ok,fail)=>req.session.regenerate(err=>err?fail(err):ok()))
   req.session.workshopId=id
   expiry=0
   res.redirect(lookup(id)?.cnp?'/service-panel':'/service-login?cnp=1')
 }
 const api=require('express').Router()
 app.use('/atelier',api)
 api.get('/session',(req,res)=>{
   res.set('Cache-Control','no-store')
   const id=req.session.workshopId
   res.sendStatus(!id?401:resign.blocked(id)?410:204)
 })
 api.use(async(req,res,next)=>{
   res.set('Cache-Control','private, no-store')
   const id=req.session.workshopId
   if(!id)return res.sendStatus(401)
   const me=req.method==='GET'?(await roster()).get(id):await fresh(id)
   if(resign.blocked(id))return res.status(410).send('Demisie aprobată.')
   if(!me)return res.sendStatus(403)
   req.me=me
   req.director=me.rank===ranks[0]
   if(!lookup(id)?.cnp&&req.path!=='/cnp')return res.status(428).send('Completează CNP-ul FiveM.')
   next()
 })
 const resign=require('./workshop-resign').install(api,db,{guild,bot,get,roleMap,employee,today})
 api.post('/cnp',(req,res)=>{
   const cnp=req.body?.cnp
   if(typeof cnp!=='string'||!/^[1-9]\d{0,11}$/.test(cnp))return res.status(400).send('Introdu CNP-ul personajului FiveM, doar cifre.')
   if(lookup(req.me.id)?.cnp)return res.status(409).send('Profilul este deja configurat.')
   if(sql('SELECT 1 FROM workshop_people WHERE cnp=?').get(cnp))return res.status(409).send('CNP deja folosit în Service. Contactează directorul.')
   sql('INSERT INTO workshop_people(uid,cnp) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET cnp=excluded.cnp,revision=revision+1').run(req.me.id,cnp)
   res.sendStatus(204)
 })
 api.get('/data',async(req,res)=>{
   const records=new Map(sql('SELECT * FROM workshop_people').all().map(r=>[r.uid,r]))
   const details=new Map(sql('SELECT * FROM workshop_contacts').all().map(r=>[r.uid,r]))
   const people=await roster()
   const former=resign.excluded()
   if(former.has(req.me.id))return res.sendStatus(410)
   const staff=Array.from(people.values()).filter(m=>!former.has(m.id)).map(m=>{
     const r=records.get(m.id)
     return {...m,name:displayName(m,details.get(m.id)),cnp:r?.cnp||'',phone:r?.phone||details.get(m.id)?.phone||'',hours:r?.hours||0,revision:r?.revision||0}
   }).sort((a,b)=>ranks.indexOf(a.rank)-ranks.indexOf(b.rank)||a.name.localeCompare(b.name,'ro'))
   const now=today()
   const leaves=sql('SELECT * FROM workshop_leave WHERE finish>=? ORDER BY start DESC').all(new Date(Date.now()-90*86400000).toISOString().slice(0,10)).filter(r=>!former.has(r.uid)||r.finish<=now)
   const fines=req.director?sql('SELECT * FROM workshop_fines ORDER BY id DESC').all():sql('SELECT * FROM workshop_fines WHERE uid=? ORDER BY id DESC').all(req.me.id)
   const log=req.director?sql('SELECT * FROM workshop_log ORDER BY id DESC LIMIT 50').all():[]
   res.json({resignations:resign.list(req),contactNote:req.director?contacts.note():undefined,staff,now,leaves,fines,log,id:req.me.id,director:req.director,ranks,missing:ranks.filter(r=>!cachedRoles.has(r))})
 })
 api.post('/change',async(req,res)=>{
   const {action,uid,id,start,finish,due,amount,phone,hours,revision}=req.body||{}
   const reason=typeof req.body?.reason==='string'?req.body.reason.trim().slice(0,300):''
   const me=req.me,own=me.id===uid
   if(!req.director&&!['leave','cancel'].includes(action)&&!(action==='phone'&&own))return res.sendStatus(403)
   const invalid=()=>res.status(400).send('Verifică datele introduse.')
   const stale=()=>res.status(409).send('Datele s-au schimbat. Actualizează pagina.')
   const log=msg=>sql('INSERT INTO workshop_log(actor,action,created) VALUES(?,?,?)').run(me.name,msg,today())
   if(action==='leave'){
     if(!dateOK(start)||!dateOK(finish)||start>=finish)return invalid()
     if(sql('SELECT 1 FROM workshop_leave WHERE uid=? AND start<? AND finish>?').get(me.id,finish,start))return res.status(409).send('Ai deja o învoire în acest interval.')
     sql('INSERT INTO workshop_leave(uid,name,start,finish,reason) VALUES(?,?,?,?,?)').run(me.id,me.name,start,finish,reason)
     log('Învoire · '+start+' – '+finish)
   }else if(['cancel','paid','remove'].includes(action)){
     if(!Number.isSafeInteger(id))return invalid()
     const table=action==='cancel'?'workshop_leave':'workshop_fines'
     const row=sql('SELECT * FROM '+table+' WHERE id=?').get(id)
     if(!row)return stale()
     if(!req.director&&row.uid!==me.id)return res.sendStatus(403)
     if(action==='paid'){
       if(!sql('UPDATE workshop_fines SET paid=1 WHERE id=? AND paid=0').run(id).changes)return stale()
     }else sql('DELETE FROM '+table+' WHERE id=?').run(id)
     log(({cancel:'Învoire anulată',paid:'Amendă achitată',remove:'Amendă ștearsă'})[action]+' #'+id+' · '+row.name)
   }else{
     if(!['fine','phone','hours'].includes(action)||typeof uid!=='string'||!/^\d{17,20}$/.test(uid))return invalid()
     const target=own?me:await fresh(uid)
     if(!target||resign.blocked(uid)||resign.blocked(me.id))return stale()
     if(action==='fine'){
       if(!reason||!Number.isSafeInteger(amount)||amount<=0||amount>1e12||!dateOK(due+'T00:00')||due<today().slice(0,10))return invalid()
       sql('INSERT INTO workshop_fines(uid,name,amount,due,reason,author) VALUES(?,?,?,?,?,?)').run(uid,target.name,amount,due,reason,me.name)
       log('Amendă · '+target.name+' · $'+amount)
     }else{
       if(action==='phone'?(typeof phone!=='string'||!/^\d{0,15}$/.test(phone)):(!Number.isFinite(hours)||hours<0||hours>10000))return invalid()
       if((lookup(uid)?.revision||0)!==revision)return stale()
       const value=action==='phone'?phone:Math.round(hours*100)/100
       sql('INSERT INTO workshop_people(uid,'+action+',revision) VALUES(?,?,1) ON CONFLICT(uid) DO UPDATE SET '+action+'=excluded.'+action+',revision=revision+1').run(uid,value)
       log((action==='phone'?'Telefon actualizat':'Pontaj · '+value+' h')+' · '+target.name)
       if(action==='hours')return res.json({hours:value,revision:lookup(uid).revision})
     }
   }
   res.sendStatus(204)
 })
 api.use((err,req,res,next)=>{console.warn('Service',err.code||err.name);res.status(503).send('Service indisponibil temporar. Reîncearcă.')})
 return {login,isMechanic:async roleIds=>mechanic(roleIds,await roles())}
}
module.exports={install,mechanic,employee,roleMap,dateOK}
