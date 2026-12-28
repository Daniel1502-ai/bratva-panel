const ranks={Krysha:[15,25],Svyaznoi:[15,25],Shestyorka:[25,30],Polkovnik:[25,30],Knyaz:[0,null]}
const labels={zona:'Prezență zonă',task:'Task predat',sedinta:'Ședință',razie:'Razie câștigată',eveniment:'Eveniment',bancomat:'Bancomat câștigat',jaf:'Prezență jaf',patrula:'Patrulă 00:20',prins:'Prins jefuitor',tinut:'Ținut craft/farm',ajutat:'Ajutat craft/farm',livrare:'Livrare',metale:'20 sulf + 20 cupru',sticle:'5 sticluțe din fiecare culoare',corectie:'Corecție'}
const funds=['metale','sticle']
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const clock=()=>local.format(new Date()).replace(',','')
const today=()=>clock().slice(0,10)
const shift=(day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
const week=d=>shift(d,-((new Date(d).getUTCDay()+6)%7))
function leaveDays(rows,start){
 const a=Date.parse(start),b=a+7*86400000
 const spans=rows.map(r=>[Date.parse(r.startDate+'T'+(r.startTime||'00:00')+'Z'),Date.parse(r.endDate+'T'+(r.endTime||'23:59')+'Z')]).filter(([x,y])=>y>x).sort((a,b)=>a[0]-b[0])
 const merged=[]
 for(const [x,y] of spans){
   const last=merged.at(-1)
   if(last&&x<=last[1])last[1]=Math.max(last[1],y)
   else merged.push([x,y])
 }
 let days=0
 for(const [x,y] of merged){
   const count=Math.floor((y-x)/86400000)
   days+=Math.max(0,Math.min(count,Math.ceil((b-x)/86400000))-Math.max(0,Math.ceil((a-x)/86400000)))
 }
 return days
}
function score(kind,n){
 if(funds.includes(kind)||['bancomat','jaf','prins'].includes(kind))return 2
 if(kind==='livrare')return Math.floor(n/100)
 if(['tinut','ajutat'].includes(kind))return Math.floor(n/30)
 return 1
}
function summary(member,total,days,counts,archive=null){
 const [base,goal]=ranks[member.rank]
 const target=archive?archive.target:goal
 const min=archive?archive.min:Math.ceil(base*(7-days)/7)
 const status=!base?'Scutit':days===7?'Învoit integral':total<min?'Sub minim':total<target?'Grad menținut':counts.every(Boolean)?'Eligibil':'Fond incomplet'
 return {...member,total,days,counts,min,target,status}
}
function install(app,db,{members,zone,notify,bot,guild,client_id,permission,ops,createBridge=require('./points-discord'),schedule=true}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS sp_log(
 ref TEXT PRIMARY KEY, uid TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, pts INTEGER NOT NULL,
 state TEXT NOT NULL, author TEXT NOT NULL, note TEXT DEFAULT '', qty INTEGER DEFAULT 0, amount INTEGER DEFAULT 0,
 reviewer TEXT, paid TEXT, evidence TEXT, channel TEXT, message TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, reviewed TEXT);
 CREATE INDEX IF NOT EXISTS sp_date ON sp_log(day,uid);
 CREATE TABLE IF NOT EXISTS sp_week(start TEXT PRIMARY KEY, roster TEXT NOT NULL, archive TEXT);
 `)
 const sql=q=>db.prepare(q)
 const find=ref=>sql('SELECT * FROM sp_log WHERE ref=?').get(ref)
 const admin=m=>!!(m?.siteManager||m?.manage?.includes('sputnik'))
 const judge=m=>admin(m)||m?.rosterOrg==='bratva'
 const allowed=m=>judge(m)||m?.rosterOrg==='sputnik'
 const fail=msg=>{throw Object.assign(Error(msg),{public:true})}
 let roster=[],syncNote='Se sincronizează prezențele…'
 async function refresh(){
   const people=await members()
   if(!people)fail('Lista Discord nu este disponibilă.')
   roster=people.filter(m=>m.rosterOrg==='sputnik'&&Object.hasOwn(ranks,m.rank)).map(({id,name,rank})=>({id,name,rank}))
   const start=week(today())
   sql('INSERT INTO sp_week(start,roster) VALUES(?,?) ON CONFLICT(start) DO UPDATE SET roster=excluded.roster').run(start,JSON.stringify(roster))
   return people
 }
 const member=id=>roster.find(m=>m.id===id)
 const auto=sql("INSERT INTO sp_log(ref,uid,day,kind,pts,state,author) VALUES(?,?,?,?,1,'ok',?) ON CONFLICT(ref) DO UPDATE SET state='ok',author=excluded.author,day=excluded.day WHERE state='off'")
 function task(id,on,actor){
   const d=today(),key='task-'+week(d)+'-'+id
   if(on)auto.run(key,id,d,'task',actor)
   else sql("UPDATE sp_log SET state='off',reviewer=? WHERE ref=?").run(actor,key)
 }
 function board(start,people,day){
   const monthly=day.slice(0,7)
   const logs=sql("SELECT uid,kind,day,pts FROM sp_log WHERE state='ok' AND day BETWEEN ? AND ?").all([start,monthly+'-01'].sort()[0],day)
   const leaves=sql("SELECT u.discordId AS uid,i.startDate,i.startTime,i.endDate,i.endTime FROM invoiri i JOIN users u ON u.id=i.userId WHERE i.org='sputnik' AND i.endDate>=? AND i.startDate<=?").all(start,shift(start,6))
   return people.map(m=>{
     const entries=logs.filter(e=>e.uid===m.id)
     const total=entries.reduce((s,e)=>s+(e.day>=start?e.pts:0),0)
     const counts=funds.map(k=>entries.filter(e=>e.kind===k&&e.day.startsWith(monthly)).length)
     return summary(m,total,leaveDays(leaves.filter(l=>l.uid===m.id),start),counts)
   }).sort((a,b)=>b.total-a.total)
 }
 const current=()=>board(week(today()),roster,today())
 const submit=db.transaction((actor,items)=>{
   const d=today()
   for(const {ref,uid,kind,qty=0,amount=0,note='',evidence='',direct=false} of items){
     if(!member(uid)||!Object.hasOwn(labels,kind)||['task','zona'].includes(kind))fail('Membru sau activitate invalidă.')
     if(kind==='livrare'){
       if(direct||!allowed(actor))fail('Livrarea necesită validare.')
     }else if(direct?(!judge(actor)||actor.id===uid&&kind!=='corectie'):actor.id!==uid)fail('Acces refuzat.')
     if(kind==='corectie'&&(!admin(actor)||!note.trim()||!Number.isInteger(qty)||!qty||Math.abs(qty)>500))fail('Introdu motivul și o corecție între -500 și 500.')
     if(kind==='patrula'&&clock().slice(11,16)<'00:20')fail('Prezența se confirmă după 00:20.')
     if(!Number.isSafeInteger(qty)||!Number.isSafeInteger(amount)||kind==='livrare'&&(amount<=0||qty<100)||['tinut','ajutat'].includes(kind)&&(qty<30||qty>1440))fail('Verifică durata, cantitatea și suma.')
     const pts=kind==='corectie'?qty:score(kind,qty)
     if(['sedinta','patrula'].includes(kind)&&sql("SELECT 1 FROM sp_log WHERE uid=? AND kind=? AND day BETWEEN ? AND ? AND state IN ('ok','pending')").get(uid,kind,kind==='sedinta'?week(d):d,d))fail('Prezență deja înregistrată pentru acest interval.')
     if(funds.includes(kind)&&sql("SELECT count(*) n FROM sp_log WHERE uid=? AND kind=? AND substr(day,1,7)=? AND state IN ('ok','pending')").get(uid,kind,d.slice(0,7)).n>=4)fail('Maximum patru contribuții de acest tip pe lună.')
     sql('INSERT INTO sp_log(ref,uid,day,kind,pts,state,author,note,qty,amount,evidence,reviewer,reviewed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(ref,uid,d,kind,pts,direct?'ok':'pending',actor.id,note,qty,amount,evidence,direct?actor.id:null,direct?clock():null)
   }
 })
 const decide=db.transaction((actor,ref,action)=>{
   const row=find(ref)
   if(!judge(actor)||!row||row.uid===actor.id)fail('Nu poți valida această solicitare.')
   if(action==='paid'&&row.kind==='livrare'&&row.state==='ok'&&!row.paid){
     sql('UPDATE sp_log SET paid=? WHERE ref=?').run(actor.id,ref)
   }else{
     if(!['ok','no'].includes(action)||row.state!=='pending')fail('Solicitarea a fost deja procesată.')
     if(action==='ok'){
       if(!member(row.uid))fail('Membrul nu mai este activ.')
       const start=week(row.day)
       const old=sql('SELECT archive FROM sp_week WHERE start=?').get(start)?.archive
       if(old){
         const rows=JSON.parse(old),m=rows.find(x=>x.id===row.uid)
         if(!m)fail('Membru absent din arhivă.')
         if(funds.includes(row.kind)&&row.day.slice(0,7)===shift(start,6).slice(0,7))m.counts[funds.indexOf(row.kind)]++
         Object.assign(m,summary(m,m.total+row.pts,m.days,m.counts,m))
         sql('UPDATE sp_week SET archive=? WHERE start=?').run(JSON.stringify(rows.sort((a,b)=>b.total-a.total)),start)
       }
     }
     sql('UPDATE sp_log SET state=?,reviewer=?,reviewed=? WHERE ref=?').run(action,actor.id,clock(),ref)
   }
   ops?.log('sputnik',actor,row.uid,'Punctaj',labels[row.kind]+' · '+row.pts+' p · '+row.state+' → '+action)
   ops?.message(row.uid,'sputnik',labels[row.kind]+' · '+({ok:'aprobat · +'+row.pts+' p',no:'respins',paid:'plată confirmată'})[action])
   return find(ref)
 })
 async function reconcile(start,people,end){
   const dates=new Set(), months=new Set([start.slice(0,7),end.slice(0,7)])
   for(const month of months){
     const {lists,note}=await zone(month)
     if(note){syncNote=note;return false}
     for(const l of lists)if(l.org==='sputnik'&&l.day>=start&&l.day<=end)
       for(const uid of l.ids)dates.add(l.day+'|'+uid)
   }
   db.transaction(()=>{
     const old=sql("SELECT ref,day,uid FROM sp_log WHERE kind='zona' AND state='ok' AND day BETWEEN ? AND ?").all(start,end)
     for(const r of old)if(!dates.has(r.day+'|'+r.uid))sql("UPDATE sp_log SET state='off' WHERE ref=?").run(r.ref)
     for(const key of dates){
       const [day,id]=key.split('|')
       if(people.some(p=>p.id===id))auto.run('zona-'+key,id,day,'zona','calendar')
     }
   })()
   syncNote=''
   return true
 }
 let busy=false,last=''
 async function tick(){
   if(busy)return
   busy=true
   try{
     await refresh()
     const d=today(),start=week(d)
     for(const row of sql('SELECT * FROM sp_week WHERE archive IS NULL AND start<? ORDER BY start').all(start)){
       const people=JSON.parse(row.roster),end=shift(row.start,6)
       if(!await reconcile(row.start,people,end))continue
       const result=board(row.start,people,end)
       const counts={}
       for(const r of result)counts[r.status]=(counts[r.status]||0)+1
       if(sql('UPDATE sp_week SET archive=? WHERE start=? AND archive IS NULL').run(JSON.stringify(result),row.start).changes)
         notify('admin','sputnik','Raport Sputnik · '+row.start+' – '+end,Object.entries(counts).map(([k,v])=>k+' · '+v).join('\n')+'\nTop 3\n'+result.slice(0,3).map((r,i)=>(i+1)+'. '+r.name+' · '+r.total+' p').join('\n'))
     }
     await reconcile(start,roster,d)
     last=clock()
   }catch{syncNote='Sincronizare amânată. Datele salvate sunt păstrate.'}
   finally{busy=false}
 }
 if(schedule){
 setTimeout(tick,4000)
 setInterval(tick,120000)
 setInterval(()=>{if(clock().slice(11)==='00:00'&&!last.startsWith(today()))tick()},15000)
 }
 const bridge=createBridge({ops,bot,guild,client_id,permission,link:(ref,c,m)=>sql('UPDATE sp_log SET channel=?,message=? WHERE ref=?').run(c,m,ref),refresh,labels,current,member,judge,allowed,find,submit,decide,fail})
 app.get('/punctaj',(req,res)=>res.redirect('/punctaj.html'))
 app.use('/points',async(req,res,next)=>{
   res.set('Cache-Control','no-store')
   const id=req.session.discordId
   if(!id||!req.session.user)return res.sendStatus(403)
   try{
     const actor=(await refresh()).find(m=>m.id===id)
     if(!allowed(actor))return res.sendStatus(403)
     req.actor=actor
     next()
   }catch{res.sendStatus(503)}
 })
 app.get('/points',(req,res)=>{
   const a=req.actor,can=judge(a),start=week(today())
   const weeks=sql('SELECT start FROM sp_week WHERE archive IS NOT NULL ORDER BY start DESC').all().map(r=>r.start)
   const selected=weeks.includes(req.query.week)?req.query.week:start
   const rows=selected===start?current():JSON.parse(sql('SELECT archive FROM sp_week WHERE start=?').get(selected).archive)
   const entries=req.query.brief?[]:sql("SELECT * FROM sp_log WHERE (day BETWEEN ? AND ? OR state='pending' OR (kind='livrare' AND state='ok' AND paid IS NULL)) AND state!='off' AND (uid=? OR ?=1) ORDER BY rowid DESC").all(selected,shift(selected,6),a.id,Number(can))
   res.json({guild,showAdmin:!!a.manage?.length,id:a.id,name:a.name,can,admin:admin(a),labels,rows,entries,weeks,start,selected,syncNote,last,bot:bridge.status()})
 })
 app.post('/points',async(req,res)=>{
   try{
     const {action,ref,uid,qty,note}=req.body||{}
     if(action==='corectie'){
       if(!admin(req.actor)||typeof note!=='string'||note.length>250)fail('Corecție invalidă.')
       submit(req.actor,[{ref:require('node:crypto').randomUUID(),uid,qty,note,kind:action,direct:true}])
       ops?.log('sputnik',req.actor,uid,'Corecție',qty+' p · '+note)
       ops?.message(uid,'sputnik','Corecție punctaj · '+qty+' p')
     }else{
       if(typeof ref!=='string')fail('Cerere invalidă.')
       const result=decide(req.actor,ref,action)
       await bridge.update(result)
     }
     res.json({ok:true})
   }catch(e){res.status(400).json({error:e.public?e.message:'Operațiunea a eșuat.'})}
 })
 return {task,tick,current,refresh}
}
module.exports={install,summary,leaveDays,score,week,shift}
