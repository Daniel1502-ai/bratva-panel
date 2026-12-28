const clean=s=>s.normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-zA-Z0-9]/g,'').toLowerCase()
function parse(content){
 const rows=[]
 let entry={}
 for(const raw of content.split(/\r?\n/)){
   const line=raw.replace(/[*_~\x60]/g,'').trim()
   const field=line.match(/^([^:：]{1,40})[:：]\s*(.*)$/)
   if(!field)continue
   const label=clean(field[1]),value=field[2].trim()
   if(label==='pozabuletin'||label==='pozadebuletin'){
     const mentions=Array.from(value.matchAll(/<@!?(\d{17,20})>/g))
     if(mentions.length===1){
       const name=[entry.nume,entry.prenume].filter(Boolean).join(' ')
       if(name||entry.phone)rows.push({id:mentions[0][1],name,full:!!(entry.nume&&entry.prenume),phone:entry.phone||''})
     }
     entry={}
   }else if(label==='nume'||label==='prenume'){
     if(entry[label]||entry.phone||label==='nume'&&entry.prenume)entry={}
     if(/^[\p{L}\p{M}][\p{L}\p{M} .’'-]{0,59}$/u.test(value))entry[label]=value.replace(/\s+/g,' ')
   }else if(/^(?:(?:nr|numar)(?:de)?)?(?:telefon|tel|tlf)$/.test(label)){
     const number=value.replace(/[\s.()-]/g,'')
     if(/^\d{6,15}$/.test(number))entry.phone=number
   }
 }
 return rows
}
function displayName(m,record){
 if(!record?.name)return m.name
 if(record.full)return record.name
 const nick=m.name.replace(/\s*(?:[|/•#-]\s*)?\d+\s*$/,'').trim()
 const parts=nick.split(/\s+/)
 return parts.length===2&&parts.some(v=>clean(v)===clean(record.name))?nick:record.name
}
function create({db,guild,bot,discord,roster}){
 db.exec("CREATE TABLE IF NOT EXISTS workshop_contacts(uid TEXT PRIMARY KEY,name TEXT,full INTEGER,phone TEXT)")
 const save=db.prepare('INSERT INTO workshop_contacts(uid,name,full,phone) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET name=excluded.name,full=excluded.full,phone=excluded.phone')
 const read=db.prepare('SELECT * FROM workshop_contacts WHERE uid=?')
 const get=p=>discord(p,{headers:{Authorization:'Bot '+bot}})
 let room,until=0,pending=false,fullAt=0,note='Se verifică evidențele Discord…'
 async function sync(){
   if(pending)return
   pending=true
   try{
     if(!room||Date.now()>=until){
       const channels=await get('/guilds/'+guild+'/channels')
       const hits=channels.filter(c=>c.type===0&&clean(c.name)==='evidenteangajati')
       if(hits.length!==1){note='Verifică numele și accesul la ✉️┊evidente-angajati.';return}
       room=hits[0].id
       until=Date.now()+600000
     }
     const staff=await roster()
     const found=new Map(),deep=Date.now()>=fullAt
     let before='',readable=false,seen=false
     do{
       const page=await get('/channels/'+room+'/messages?limit=100'+before)
       if(!Array.isArray(page))throw Error('Discord')
       for(const msg of page){
         if(msg.author?.bot||msg.webhook_id)continue
         seen=true
         if(!msg.content)continue
         readable=true
         for(const row of parse(msg.content).reverse()){
           if(!staff.has(row.id))continue
           const newer=found.get(row.id)
           if(!newer)found.set(row.id,row)
           else if(!newer.phone)newer.phone=row.phone
         }
       }
       if(!deep||page.length<100)break
       const next='&before='+page.at(-1).id
       if(next===before)throw Error('Cursor')
       before=next
       await new Promise(resolve=>setTimeout(resolve,1100))
     }while(true)
     if(!readable){
       note=seen?'Verifică Message Content Intent și mesajele din evidențe.':'Verifică istoricul mesajelor din evidente-angajati.'
       return
     }
     db.transaction(()=>{
       for(const row of found.values()){
         const old=read.get(row.id)
         const name=row.name||old?.name||'',phone=row.phone||old?.phone||'',full=row.name?Number(row.full):old?.full||0
         if(old?.name!==name||old?.phone!==phone||old?.full!==full)save.run(row.id,name,full,phone)
       }
     })()
     if(deep)fullAt=Date.now()+3600000
     note=''
   }catch{room=null;note='Sincronizare amânată. Verifică accesul botului la canal și istoricul mesajelor.'}
   finally{pending=false}
 }
 setTimeout(sync,9000)
 setInterval(sync,120000)
 return {note:()=>note}
}
module.exports={parse,displayName,create}
