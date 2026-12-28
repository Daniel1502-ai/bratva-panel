function install(api,db,{guild,bot,get,roleMap,employee,today}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS workshop_resignations(
   id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, name TEXT NOT NULL,
   grade TEXT NOT NULL, reason TEXT NOT NULL, created TEXT NOT NULL,
   state TEXT NOT NULL DEFAULT 'pending', reviewer TEXT, reviewerId TEXT, reviewed TEXT,
   kick TEXT NOT NULL DEFAULT 'none');
 CREATE UNIQUE INDEX IF NOT EXISTS workshop_resign_open ON workshop_resignations(uid)
 WHERE state IN ('pending','approved');
 `)
 const sql=q=>db.prepare(q)
 const blocked=id=>!!sql("SELECT 1 FROM workshop_resignations WHERE uid=? AND state='approved'").get(id)
 const excluded=()=>new Set(sql("SELECT uid FROM workshop_resignations WHERE state='approved'").all().map(r=>r.uid))
 const list=req=>req.director?sql("SELECT * FROM workshop_resignations ORDER BY (state='pending') DESC,id DESC").all():
   sql('SELECT * FROM workshop_resignations WHERE uid=? ORDER BY id DESC').all(req.me.id)
 const record=(who,msg)=>sql('INSERT INTO workshop_log(actor,action,created) VALUES(?,?,?)').run(who,msg,today())
 const current=id=>sql('SELECT * FROM workshop_resignations WHERE id=?').get(id)
 api.post('/resign',async(req,res)=>{
   const {action,id,reason,confirmUid}=req.body||{}
   const me=req.me
   const fail=msg=>res.status(409).send(msg)
   const denied=()=>res.sendStatus(403)
   if(action==='submit'){
     if(req.director)return denied()
     if(typeof reason!=='string'||!reason.trim()||reason.length>500)return res.status(400).send('Scrie motivul demisiei în maximum 500 de caractere.')
     const result=sql("INSERT OR IGNORE INTO workshop_resignations(uid,name,grade,reason,created) VALUES(?,?,?,?,?)").run(me.id,me.name,me.rank,reason.trim(),today())
     if(!result.changes)return fail('Ai deja o cerere înregistrată.')
     record(me.name,'Demisie depusă #'+result.lastInsertRowid)
     return res.sendStatus(204)
   }
   if(!Number.isSafeInteger(id)||!['withdraw','approve','reject','kick'].includes(action))return res.sendStatus(400)
   const row=current(id)
   if(!row||row.state!=='pending')return fail('Cererea nu mai este în așteptare. Actualizează lista.')
   if(action==='withdraw'){
     if(me.id!==row.uid)return denied()
   }else if(!req.director||me.id===row.uid)return denied()
   const kick=action==='kick'
   if(kick&&confirmUid!==row.uid)return fail('Confirmarea nu corespunde angajatului.')
   if(kick||action==='approve'){
     const [roles,account,applicant]=await Promise.all([get('/roles'),get('/members/'+me.id),get('/members/'+row.uid)])
     const ids=roleMap(roles)
     if(employee(account,ids)?.rank!=='Director Service'||blocked(me.id))return denied()
     if(applicant&&(!ids.has('Director Service')||applicant.roles.includes(ids.get('Director Service'))))return fail('Un director nu poate fi exclus prin această cerere.')
     if(kick&&(!employee(applicant,ids)||applicant.user.id!==row.uid||!/^\d{17,20}$/.test(row.uid)))return fail('Angajatul nu mai are un grad Service activ. Poți aproba fără kick.')
   }
   const state={withdraw:'withdrawn',reject:'rejected',approve:'approved',kick:'approved'}[action]
   const changed=db.transaction(()=>{
     const result=sql("UPDATE workshop_resignations SET state=?,reviewer=?,reviewerId=?,reviewed=?,kick=? WHERE id=? AND uid=? AND state='pending'").run(state,me.name,me.id,today(),kick?'requested':'none',id,row.uid)
     if(!result.changes)return false
     record(me.name,'Demisie #'+id+' · '+row.name+' · '+({withdraw:'retrasă',reject:'respinsă',approve:'aprobată',kick:'aprobată cu solicitare de kick'})[action])
     return true
   }).immediate()
   if(!changed)return fail('Cererea a fost deja procesată.')
   if(kick){
     let status='unknown'
     try{
       const response=await fetch('https://discord.com/api/v10/guilds/'+guild+'/members/'+row.uid,{
         method:'DELETE',signal:AbortSignal.timeout(9000),
         headers:{Authorization:'Bot '+bot,'X-Audit-Log-Reason':encodeURIComponent('Demisie Service #'+id+' aprobata de '+me.id)}
       })
       status=response.status===204?'done':response.status===403?'permission':response.status===404?'missing':'failed'
     }catch{}
     sql('UPDATE workshop_resignations SET kick=? WHERE id=?').run(status,id)
     record(me.name,'Discord · demisie #'+id+' · '+status)
   }
   res.sendStatus(204)
 })
 return {blocked,excluded,list}
}
module.exports={install}
