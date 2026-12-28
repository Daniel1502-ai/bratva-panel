const {week,shift}=require('./points')
const ladder=['Krysha','Svyaznoi','Shestyorka','Polkovnik','Knyaz']
const ro=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const clock=()=>ro.format(new Date()).replace(' ','T')
const today=()=>clock().slice(0,10)
const groups=['bratva','sputnik']
const validDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'Z'))&&new Date(d+'Z').toISOString().slice(0,16)===d
const fail=message=>{throw Object.assign(Error(message),{safe:true})}
const str=(v,max=300)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail('Completează câmpurile obligatorii.');return v.trim()}
function proof(v){
 const link=str(v,500)
 if(!/^https:\/\/[^\s]+$/i.test(link))fail('Folosește un link HTTPS pentru dovadă.')
 return link
}
function attendance(entries,uid){
 const days=new Map()
 for(const l of entries){
   if(l.ids.has(uid))days.set(l.day,true)
   else if(l.complete&&!days.has(l.day))days.set(l.day,false)
 }
 return {count:[...days.values()].filter(Boolean).length,total:days.size}
}
function install(app,db,{points,zone,notify,map,bot,guild,discord,expire}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS org_log(id INTEGER PRIMARY KEY,stamp TEXT,org TEXT,actor TEXT,who TEXT,uid TEXT,kind TEXT,detail TEXT);
 CREATE INDEX IF NOT EXISTS org_log_member ON org_log(uid,kind);
 CREATE TABLE IF NOT EXISTS org_career(uid TEXT PRIMARY KEY,org TEXT,rank TEXT,since TEXT,active INTEGER);
 CREATE TABLE IF NOT EXISTS org_warn(id INTEGER PRIMARY KEY,uid TEXT,org TEXT,reason TEXT,proof TEXT,author TEXT,created TEXT,expires TEXT,revoked INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS org_exam(id INTEGER PRIMARY KEY,uid TEXT,grade TEXT,title TEXT,due TEXT,created TEXT,state TEXT,proof TEXT DEFAULT '',review TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS org_event(id INTEGER PRIMARY KEY,org TEXT,title TEXT,body TEXT,due TEXT,author TEXT,cancelled INTEGER DEFAULT 0,reminded TEXT);
 CREATE TABLE IF NOT EXISTS org_rsvp(event INTEGER,uid TEXT,answer TEXT,PRIMARY KEY(event,uid));
 CREATE TABLE IF NOT EXISTS org_badge(uid TEXT,name TEXT,stamp TEXT,PRIMARY KEY(uid,name));
 CREATE TABLE IF NOT EXISTS org_once(tag TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS org_report(start TEXT,org TEXT,body TEXT,PRIMARY KEY(start,org));
 CREATE TABLE IF NOT EXISTS org_week(start TEXT,org TEXT,people TEXT,PRIMARY KEY(start,org));
 `)
 const q=s=>db.prepare(s)
 function log(org,actor,uid,kind,detail){
   if(groups.includes(org))q('INSERT INTO org_log(stamp,org,actor,who,uid,kind,detail) VALUES(?,?,?,?,?,?,?)').run(clock(),org,actor?.id||'',actor?.name||'Sistem',uid||'',kind,String(detail).slice(0,600))
 }
 function message(id,org,text,key){
   const u=q('SELECT id FROM users WHERE discordId=?').get(id)
   if(!u||key&&!q('INSERT OR IGNORE INTO org_once VALUES(?)').run(key).changes)return
   q('INSERT INTO notifications(userId,message,org) VALUES(?,?,?)').run(u.id,text,org)
 }
 function badge(m,name){
   if(q('INSERT OR IGNORE INTO org_badge VALUES(?,?,?)').run(m.id,name,today()).changes)
     message(m.id,m.rosterOrg,'Insignă nouă · '+name)
 }
 const career=q('SELECT * FROM org_career WHERE uid=?')
 const track=db.transaction(people=>{
   const active=new Set()
   for(const m of people){
     active.add(m.id)
     const prev=career.get(m.id)
     if(prev?.active&&prev.rank===m.rank&&prev.org===m.rosterOrg)continue
     const since=prev?.active&&prev.org===m.rosterOrg?prev.since:today()
     q('INSERT OR REPLACE INTO org_career VALUES(?,?,?,?,1)').run(m.id,m.rosterOrg,m.rank,since)
     log(m.rosterOrg,null,m.id,'Carieră',prev?.active?prev.rank+' → '+m.rank:'Înregistrat în evidență · '+m.rank)
   }
   for(const m of q('SELECT * FROM org_career WHERE active=1').all())if(!active.has(m.uid)){
     q('UPDATE org_career SET active=0 WHERE uid=?').run(m.uid)
     log(m.org,null,m.uid,'Carieră','Ieșire din evidență · '+m.rank)
   }
 })
 const warnCount=(id,org)=>q("SELECT count(*) n FROM org_warn WHERE uid=? AND org=? AND revoked=0 AND (expires='' OR expires>=?)").get(id,org,today()).n
 function respond(id,uid,org,answer){
   const e=q('SELECT * FROM org_event WHERE id=?').get(id)
   if(!e||!groups.includes(org)||e.org!=='all'&&e.org!==org||e.cancelled||e.due<=clock()||!['yes','no'].includes(answer))fail('Eveniment închis sau indisponibil.')
   q('INSERT OR REPLACE INTO org_rsvp VALUES(?,?,?)').run(id,uid,answer)
 }
 const managed=u=>groups.filter(g=>u.manage?.includes(g))
 const members=async()=> (await points.refresh()).filter(m=>m.rosterOrg)
 function history(m){
   const id=m.id
   const c=career.get(id)
   const timeline=q("SELECT stamp,detail FROM org_log WHERE uid=? AND kind='Carieră' ORDER BY id DESC LIMIT 50").all(id)
   const badges=q('SELECT name,stamp FROM org_badge WHERE uid=? ORDER BY stamp DESC').all(id)
   return {since:c?.since,timeline,badges}
 }
 app.use((req,res,next)=>{
   const u=req.session.user
   const match=req.path.match(/^\/(tasks|amenzi-data|invoiri)(?:\/(\d+))?(?:\/platita)?\/?$/)
   if(u&&match&&['POST','PATCH','DELETE'].includes(req.method)){
     const org=match[1]==='amenzi-data'?((req.method==='POST'?req.body?.faction:req.query.faction)??u.org):u.org
     if(!groups.includes(org))return next()
     const actor={id:req.session.discordId,name:u.displayName||u.username}
     const table=match[1]==='amenzi-data'?'amenzi':match[1]
     const summary=r=>r?[r.nume||r.title,r.status,r.suma,r.startDate,r.endDate].filter(Boolean).join(' · '):''
     const before=match[2]?summary(q('SELECT * FROM '+table+' WHERE id=? AND org=?').get(match[2],org)):''
     res.on('finish',()=>{
       if(res.statusCode<200||res.statusCode>=300)return
       try{log(org,actor,null,table+' · '+({POST:'adăugare',PATCH:'modificare',DELETE:'ștergere'})[req.method],
         (match[2]?'#'+match[2]+' · ':'')+before+' → '+(req.method==='DELETE'?'șters':match[1]==='amenzi-data'&&match[2]?'achitată':summary(req.body)))}
       catch{console.warn('Jurnal indisponibil')}
     })
   }
   next()
 })
 const api=require('express').Router()
 app.use('/org-api',api)
 api.use(async(req,res,next)=>{
   res.set('Cache-Control','private, no-store')
   const u=req.session.user,id=req.session.discordId
   if(!id||!u||!groups.includes(u.org))return res.sendStatus(403)
   req.actor={id,name:u.displayName||u.username,org:u.org,rosterOrg:u.rosterOrg,manage:managed(u)}
   req.people=await members()
   next()
 })
 api.get('/agenda',(req,res)=>{
   const org=req.actor.org
   const events=q("SELECT title,due FROM org_event WHERE org IN (?, 'all') AND due>? AND cancelled=0 ORDER BY due LIMIT 3").all(org,clock())
   const recent=q("SELECT uid,detail FROM org_log WHERE org=? AND kind='Carieră' AND detail LIKE '%→%' ORDER BY id DESC LIMIT 3").all(org)
   const ranks=recent.map(r=>{const m=req.people.find(m=>m.id===r.uid&&m.rosterOrg===org);return m?m.name+' · '+m.rank:null}).filter(Boolean)
   res.json({events,ranks})
 })
 api.get('/career',(req,res)=>{
   const m=req.people.find(m=>m.id===(req.query.id||req.actor.id))
   if(!m)return res.sendStatus(404)
   const result=history(m)
   if(m.id===req.actor.id){
     result.tasks=q("SELECT title,status FROM tasks WHERE org=? AND assignedTo IN (?, 'all') ORDER BY id DESC LIMIT 15").all(m.rosterOrg,req.session.user.username)
     result.weeks=archives().map(w=>({start:w.start,total:w.rows.find(r=>r.id===m.id)?.total})).filter(w=>w.total!=null)
   }
   res.json(result)
 })
 function archives(){return q('SELECT start,archive FROM sp_week WHERE archive IS NOT NULL ORDER BY start DESC LIMIT 12').all().map(r=>({start:r.start,rows:JSON.parse(r.archive)}))}
 api.get('/data',(req,res)=>{
   const {actor:a,people}=req,admin=a.manage.includes(a.org)
   const org=a.org
   const can=g=>g==='all'?a.manage.length===2:a.manage.includes(g)
   const events=q("SELECT * FROM org_event WHERE cancelled=0 AND due>=? ORDER BY due").all(shift(today(),-14)).filter(e=>e.org==='all'||e.org===a.rosterOrg||can(e.org)).map(e=>{
     const votes=new Map(q('SELECT uid,answer FROM org_rsvp WHERE event=?').all(e.id).map(r=>[r.uid,r.answer]))
     const replies=people.filter(m=>e.org==='all'||m.rosterOrg===e.org).map(m=>({name:m.name,answer:votes.get(m.id)||'waiting'}))
     return {...e,answer:votes.get(a.id),can:can(e.org),replies:can(e.org)?replies:null,yes:replies.filter(r=>r.answer==='yes').length,no:replies.filter(r=>r.answer==='no').length,waiting:replies.filter(r=>r.answer==='waiting').length}
   })
   const warns=q('SELECT * FROM org_warn ORDER BY id DESC').all().filter(w=>w.uid===a.id||can(w.org))
   const exams=can('sputnik')?q('SELECT * FROM org_exam ORDER BY id DESC').all():q('SELECT * FROM org_exam WHERE uid=? ORDER BY id DESC').all(a.id)
   const reports=q('SELECT * FROM org_report ORDER BY start DESC LIMIT 40').all().filter(r=>can(r.org))
   const scores=can('sputnik')?points.current():[]
   const previous=can('sputnik')?archives()[0]:null
   const team=people.filter(m=>a.manage.includes(m.rosterOrg)).map(m=>({id:m.id,name:m.name,org:m.rosterOrg,rank:m.rank,warns:warnCount(m.id,m.rosterOrg)}))
   const logs=a.manage.flatMap(g=>q('SELECT * FROM org_log WHERE org=? ORDER BY id DESC LIMIT 500').all(g)).sort((a,b)=>b.id-a.id)
   res.json({a,team,events,exams,warns,reports,scores,previous,logs,now:clock(),ladder})
 })
 const changing=new Set()
 async function rankChange(a,m,next){
   const uid=m.id
   if(changing.has(uid))fail('Există deja o modificare în curs.')
   const pos=ladder.indexOf(m.rank),dest=ladder.indexOf(next)
   if(pos<0||dest<0||Math.abs(pos-dest)!==1)fail('Este permis un singur nivel.')
   const exam=dest>pos?q("SELECT * FROM org_exam WHERE uid=? AND grade=? AND state='Finalizat' ORDER BY id DESC LIMIT 1").get(uid,m.rank):null
   if(dest>pos&&!exam)fail('Finalizează întâi taskul de avansare.')
   changing.add(uid)
   const headers={Authorization:'Bot '+bot,'X-Audit-Log-Reason':encodeURIComponent('Panel '+a.id+' / '+m.rank+' -> '+next)}
   const path='/guilds/'+guild+'/members/'+uid
   const change=async(method,role)=>{
     const response=await fetch('https://discord.com/api/v10'+path+'/roles/'+role,{method,headers,signal:AbortSignal.timeout(8000)})
     if(response.status!==204)throw Error('Discord')
   }
   try{
     const [fresh,roles]=await Promise.all([discord(path,{headers}),discord('/guilds/'+guild+'/roles',{headers})])
     const safeRole=grade=>{
       const role=roles.find(r=>r.id===map[grade])
       const name=role?.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')
       return role&&!role.managed&&(name===grade.toLowerCase()||grade==='Knyaz'&&name==='knyazcoordonatorsputnik')&&!(BigInt(role.permissions)&(8n|32n|268435456n))
     }
     if(!safeRole(m.rank)||!safeRole(next))fail('Verifică numele și permisiunile gradelor Sputnik în Discord.')
     const old=map[m.rank],target=map[next]
     if(!target||!old||!fresh?.roles.includes(map.SPUTNIK)||!fresh.roles.includes(old)||ladder.filter(k=>fresh.roles.includes(map[k])).length!==1)fail('Gradele s-au schimbat sau sunt multiple. Verifică Discord.')
     try{
       await change('PUT',target)
       try{await change('DELETE',old)}
       catch(error){
         const check=await discord(path,{headers})
         if(check?.roles.includes(old))await change('DELETE',target)
         throw error
       }
     }catch{
       log('sputnik',a,uid,'Verificare Discord',m.name+' · '+m.rank+' → '+next)
       fail('Schimbare neconfirmată. Verifică gradele, permisiunea Manage Roles și ierarhia botului.')
     }
     if(exam)q("UPDATE org_exam SET state='Avansat' WHERE id=?").run(exam.id)
     log('sputnik',a,uid,'Grad',m.name+' · '+m.rank+' → '+next)
     message(uid,'sputnik','Grad nou · '+next)
   }finally{expire(uid);changing.delete(uid)}
 }
 api.post('/action',async(req,res)=>{
   const {actor:a,people}=req
   const b=req.body||{},op=b.op,id=Number.isSafeInteger(b.id)?b.id:0
   const can=g=>g==='all'?a.manage.length===2:a.manage.includes(g)
   const need=g=>{if(!can(g))fail('Nu ai acces la această facțiune.')}
   const person=uid=>{
     const m=people.find(m=>m.id===uid)
     if(!m||m.id===a.id)fail('Alege un alt membru activ.')
     need(m.rosterOrg);return m
   }
   if(op==='event'){
     need(b.org)
     if(!validDate(b.due)||b.due<=clock())fail('Alege o dată viitoare, ora României.')
     const title=str(b.title,100),body=str(b.body,800)
     const event=q('INSERT INTO org_event(org,title,body,due,author) VALUES(?,?,?,?,?)').run(b.org,title,body,b.due,a.name).lastInsertRowid
     const org=b.org==='all'?a.org:b.org
     for(const m of people)if(b.org==='all'||m.rosterOrg===org)message(m.id,m.rosterOrg,'Eveniment · '+title+' · '+b.due)
     notify('general',org,(b.org==='all'?'Bratva + Sputnik · ':'')+title,body+'\n'+b.due.replace('T',' ')+' · ora României',null,event)
     log(org,a,null,'Eveniment nou','#'+event+' · '+title)
   }else if(op==='vote')respond(id,a.id,people.find(m=>m.id===a.id)?.rosterOrg,b.answer)
   else if(['cancelEvent','remind'].includes(op)){
     const e=q('SELECT * FROM org_event WHERE id=? AND cancelled=0').get(id)
     if(!e)fail('Eveniment inexistent.')
     need(e.org)
     const org=e.org==='all'?a.org:e.org
     if(op==='cancelEvent'){
       q('UPDATE org_event SET cancelled=1 WHERE id=?').run(id)
       notify('general',org,'Eveniment anulat',e.title)
     }else{
       if(e.due<=clock()||e.reminded===today())fail('Eveniment închis sau reminder trimis deja azi.')
       q('UPDATE org_event SET reminded=? WHERE id=?').run(today(),id)
       for(const m of people)if((e.org==='all'||e.org===m.rosterOrg)&&!q('SELECT 1 FROM org_rsvp WHERE event=? AND uid=?').get(id,m.id))message(m.id,m.rosterOrg,'Confirmă participarea · '+e.title)
     }
     log(org,a,null,op==='remind'?'Reminder':'Anulare eveniment',e.title)
   }else if(op==='warn'){
     const m=person(b.uid),g=m.rosterOrg,reason=str(b.reason)
     const end=b.end||''
     if(end&&(!validDate(end+'T23:59')||end<today()))fail('Expirare invalidă.')
     const nr=q('INSERT INTO org_warn(uid,org,reason,proof,author,created,expires) VALUES(?,?,?,?,?,?,?)').run(m.id,g,reason,b.proof?proof(b.proof):'',a.name,clock(),end).lastInsertRowid
     const n=warnCount(m.id,g)
     log(g,a,m.id,'Avertisment','#'+nr+' · '+m.name+' · '+n+'/3')
     message(m.id,g,'Avertisment '+n+'/3 · '+reason)
     if(n>=3)notify('admin',g,'Prag de avertismente',m.name+' · '+n+'/3 · Verifică situația în panel.')
   }else if(op==='restore'){
     const w=q('SELECT * FROM org_warn WHERE id=? AND revoked=1').get(id)
     if(!w||w.expires&&w.expires<today())fail('Avertismentul nu mai poate fi reactivat.')
     need(w.org)
     if(w.uid===a.id)fail('Nu poți modifica propriul avertisment.')
     q('UPDATE org_warn SET revoked=0 WHERE id=?').run(id)
     log(w.org,a,w.uid,'Avertisment restabilit','#'+id)
     message(w.uid,w.org,'Avertisment restabilit · #'+id)
     if(warnCount(w.uid,w.org)>=3)notify('admin',w.org,'Prag de avertismente','Verifică avertismentele pentru <@'+w.uid+'>.')
   }else if(op==='revoke'){
     const w=q('SELECT * FROM org_warn WHERE id=? AND revoked=0').get(id)
     if(!w)fail('Avertisment inactiv.')
     need(w.org)
     if(w.uid===a.id)fail('Nu poți modifica propriul avertisment.')
     q('UPDATE org_warn SET revoked=1 WHERE id=?').run(id)
     log(w.org,a,w.uid,'Avertisment retras','#'+id)
     message(w.uid,w.org,'Avertisment retras · #'+id)
   }else if(['assign','keep','rank'].includes(op)){
     need('sputnik')
     const m=person(b.uid)
     if(m.rosterOrg!=='sputnik'||m.rank!==b.grade)fail('Actualizează lista de grade.')
     if(op==='rank')await rankChange(a,m,b.next)
     if(op==='keep')log('sputnik',a,m.id,'Menținere',m.name+' · '+m.rank)
     if(op==='assign'){
       const row=points.current().find(r=>r.id===m.id)
       const prev=q('SELECT archive FROM sp_week WHERE start=?').get(shift(week(today()),-7))?.archive
       const eligible=r=>r?.rank===m.rank&&r.status==='Eligibil'
       if(!eligible(row)&&!(prev&&eligible(JSON.parse(prev).find(r=>r.id===m.id))))fail('Nu este eligibil în săptămâna curentă sau cea precedentă.')
       if(!validDate(b.due)||b.due<=clock())fail('Termen invalid.')
       if(q("SELECT 1 FROM org_exam WHERE uid=? AND grade=? AND state IN ('Atribuit','În lucru','În verificare','Finalizat')").get(m.id,m.rank))fail('Există deja un task de avansare.')
       const title=str(b.title)
       q('INSERT INTO org_exam(uid,grade,title,due,created,state) VALUES(?,?,?,?,?,?)').run(m.id,m.rank,title,b.due,clock(),'Atribuit')
       log('sputnik',a,m.id,'Task avansare',m.name+' · '+title)
       message(m.id,'sputnik','Task de avansare · '+title)
       notify('general','sputnik','Task de avansare','Verifică panelul · termen '+b.due.replace('T',' '),m.id)
     }
   }else if(['start','submit','pass','redo','cancel'].includes(op)){
     const t=q('SELECT * FROM org_exam WHERE id=?').get(id)
     if(t&&changing.has(t.uid))fail('Gradul se actualizează. Reîncearcă.')
     if(!t)fail('Task inexistent.')
     const personal=['start','submit'].includes(op)
     if(personal){
       if(t.uid!==a.id||a.rosterOrg!=='sputnik'||!['Atribuit','În lucru'].includes(t.state)||t.due<=clock())fail('Task indisponibil.')
     }else{
       need('sputnik')
       if(t.uid===a.id||op!=='cancel'&&t.state!=='În verificare'||['Avansat','Anulat'].includes(t.state))fail('Decizie indisponibilă.')
     }
     const state={start:'În lucru',submit:'În verificare',pass:'Finalizat',redo:'În lucru',cancel:'Anulat'}[op]
     const review=op==='redo'?str(b.reason):t.review
     q('UPDATE org_exam SET state=?,proof=?,review=? WHERE id=?').run(state,op==='submit'?proof(b.proof):t.proof,review,id)
     log('sputnik',a,t.uid,'Task #'+id,t.state+' → '+state)
     message(t.uid,'sputnik','Task avansare #'+id+' · '+state)
     if(op==='submit')notify('admin','sputnik','Dovadă de verificat',a.name+' · task #'+id)
   }else fail('Acțiune necunoscută.')
   res.sendStatus(204)
 })
 api.use((e,req,res,next)=>{if(!e.safe)console.warn('Organizație',e.code||e.name);res.status(e.safe?409:503).send(e.safe?e.message:'Operațiune indisponibilă. Reîncearcă.')})
 async function lists(start,end){
   const out=[]
   for(const month of new Set([start.slice(0,7),end.slice(0,7)])){
     const result=await zone(month)
     if(result.note)return null
     out.push(...result.lists.filter(l=>l.day>=start&&l.day<=end))
   }
   return out
 }
 async function reports(people,d){
   const start=week(d)
   for(const org of groups){
     const rows=people.filter(m=>m.rosterOrg===org).map(({id,name,rank})=>({id,name,rank}))
     q('INSERT OR REPLACE INTO org_week VALUES(?,?,?)').run(start,org,JSON.stringify(rows))
   }
   const due=q('SELECT w.* FROM org_week w LEFT JOIN org_report r ON w.start=r.start AND w.org=r.org WHERE r.start IS NULL AND w.start<?').all(start)
   for(const w of due){
     const end=shift(w.start,6),team=JSON.parse(w.people)
     const all=await lists(w.start,end)
     if(!all)continue
     const events=all.filter(l=>l.org===w.org&&l.complete)
     const stats=team.map(m=>({...m,...attendance(events,m.id)}))
     const n=stats.reduce((v,r)=>v+r.total,0)
     const low=stats.filter(r=>r.total&&r.count/r.total<0.5).map(r=>r.name+' '+r.count+'/'+r.total)
     const leaves=q("SELECT COUNT(DISTINCT userId) n FROM invoiri WHERE org=? AND startDate<=? AND endDate>=?").get(w.org,end,w.start).n
     const fines=q("SELECT count(*) n FROM amenzi WHERE org=? AND status!='platita'").get(w.org).n
     const changes=q("SELECT count(*) n FROM org_log WHERE org=? AND kind='Grad' AND substr(stamp,1,10) BETWEEN ? AND ?").get(w.org,w.start,end).n
     const body=['Membri · '+team.length,'Prezență pe liste complete · '+(n?Math.round(stats.reduce((v,r)=>v+r.count,0)*100/n)+'%':'fără date'),'Învoiri · '+leaves,'Amenzi neachitate la generare · '+fines,'Schimbări de grad din panel · '+changes]
     if(w.org==='bratva'){
       const tasked=q('SELECT discordId,taskSaptamanal FROM bratva WHERE discordId IS NOT NULL').all()
       const required=team.filter(m=>!['Pakhan','Spetsnaz','Sovetnik'].includes(m.rank))
       body.push('Task bifat la generare · '+required.filter(m=>tasked.some(t=>t.discordId===m.id&&t.taskSaptamanal==='Da')).length+'/'+required.length)
     }else{
       const snapshot=q('SELECT archive FROM sp_week WHERE start=?').get(w.start)?.archive
       if(!snapshot)continue
       const score=JSON.parse(snapshot)
       body.push('Eligibili · '+score.filter(m=>m.status==='Eligibil').length+' · Sub minim · '+score.filter(m=>m.status==='Sub minim').length)
     }
     if(low.length)body.push('Prezență sub 50% · '+low.join(', '))
     if(q('INSERT OR IGNORE INTO org_report VALUES(?,?,?)').run(w.start,w.org,body.join('\n')).changes)
       notify('admin',w.org,'Activitate · '+w.start+' – '+end,body.join('\n'))
   }
 }
 let running=false,lastDay=''
 async function tick(){
   if(running)return
   running=true
   try{
     const people=await members(),d=today()
     track(people)
     for(const e of q("SELECT * FROM org_exam WHERE state IN ('Atribuit','În lucru') AND due<=?").all(clock())){
       q("UPDATE org_exam SET state='Expirat' WHERE id=?").run(e.id)
       message(e.uid,'sputnik','Task de avansare expirat · #'+e.id)
       log('sputnik',null,e.uid,'Task expirat','#'+e.id)
     }
     await reports(people,d)
     for(const fine of q("SELECT a.id,a.org,u.discordId FROM amenzi a JOIN users u ON a.cnp=u.cnp WHERE a.status='activa' AND a.termen=? AND u.discordId IS NOT NULL AND a.org IN ('bratva','sputnik')").all(shift(d,1)))
       message(fine.discordId,fine.org,'Mâine expiră amenda #'+fine.id,'fine:'+fine.id)
     for(const m of points.current()){
       const key=week(d)+':'+m.id
       if(m.status==='Eligibil')message(m.id,'sputnik','Ești eligibil pentru taskul de avansare.','eligible:'+key)
       if(d>=shift(week(d),5)&&m.total<m.min)message(m.id,'sputnik','Îți mai trebuie '+(m.min-m.total)+' puncte pentru minim.','minimum:'+key)
     }
     if(lastDay===d)return
     const first=d.slice(0,7)+'-01',end=shift(first,-1),all=await lists(shift(d,-7),d),month=await lists(end.slice(0,7)+'-01',end)
     const hist=archives()
     for(const m of people){
       const g=m.rosterOrg,since=career.get(m.id)?.since
       if(since&&since<=shift(d,-90))badge(m,'Veteran')
       if(since&&since<=shift(d,-30)&&!q('SELECT 1 FROM amenzi a JOIN users u ON a.cnp=u.cnp WHERE u.discordId=? AND a.org=? AND substr(a.postedAt,1,10)>=?').get(m.id,g,shift(d,-30)))badge(m,'Disciplinat')
       if(all){
         const dates=new Set(all.filter(l=>l.org===g&&l.ids.has(m.id)).map(l=>l.day))
         if([0,-1].some(offset=>Array.from({length:7},(_,i)=>shift(d,offset-i)).every(day=>dates.has(day))))badge(m,'Activ')
       }
       if(month){
         const entries=month.filter(l=>l.org===g)
         const a=attendance(entries,m.id)
         if(entries.every(e=>e.complete)&&a.total&&a.count===a.total)badge(m,'Exemplu')
       }
       if(g==='sputnik'){
         if(hist.some(w=>w.rows[0]?.id===m.id&&w.rows[0].total>0))badge(m,'MVP')
         if(hist.length>=4&&hist.slice(0,4).every((w,i)=>w.start===shift(week(d),-7*(i+1))&&w.rows.some(r=>r.id===m.id&&r.min>0&&r.total>=r.min)))badge(m,'Perseverent')
       }
     }
     if(month&&all)lastDay=d
   }catch(e){console.warn('Actualizare organizație amânată',e.code||e.name)}
   finally{running=false}
 }
 setTimeout(tick,18000)
 setInterval(tick,120000)
 return {log,message,respond,track}
}
module.exports={install,attendance,validDate,proof}
