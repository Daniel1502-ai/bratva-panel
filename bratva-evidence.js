const types=new Set(['image/png','image/jpeg','image/webp'])
const valid=id=>typeof id==='string'&&/^\d{17,20}$/.test(id)
function attachment(msg){
 const files=msg.attachments||[]
 if(files.length!==1)return null
 const file=files[0]
 if(!types.has(file.content_type)||!valid(file.id)||!(file.size>0&&file.size<=10*1024*1024))return null
 return file
}
function parseEvidence(msg,channel){
 if(!msg.author||msg.author.bot||msg.webhook_id||typeof msg.content!=='string')return null
 const lines=msg.content.replace(/[*\x60~]/g,'').split(/\r?\n/).map(x=>x.trim())
 const names=[],phones=[]
 for(const line of lines){
   const match=line.match(/^([^:=-]+?)\s*[:=-]\s*(.+)$/u)
   if(!match)continue
   const label=match[1].normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[\s.]/g,'')
   if(['nume','numecomplet','numesiprenume'].includes(label))names.push(match[2].trim().replace(/\s+/g,' ').replaceAll("'",'’'))
   if(/^(?:nr|numar|numarul)?(?:de)?(?:tel|telefon)$/.test(label))phones.push(match[2].replace(/[\s().-]/g,''))
 }
 if(names.length!==1||phones.length!==1)return null
 const [name]=names,[phone]=phones
 if(!/^\p{L}[\p{L}\p{M} .’\-]{1,79}$/u.test(name)||!/^\+?\d{7,15}$/.test(phone))return null
 const file=attachment(msg)
 return file?{name,phone,channel,attachmentId:file.id}:{name,phone}
}
function applyEvidence(member,history,row){
 if(member.org!=='bratva')return
 const old=history.bratvaContact,entry=member.contact
 if(history.last==='sputnik'&&old)row.telefon=history.bratva?.telefon||old.phone
 if(entry&&(!old||BigInt(entry.messageId)>=BigInt(old.messageId))){
   if(!old||old.messageId!==entry.messageId||old.phone!==entry.phone||!row.telefon)row.telefon=entry.phone
   history.bratvaContact=entry
 }
 if(history.bratvaContact)row.nume=history.bratvaContact.name
}
function installEvidence(app,db,{profile,discord,bot}){
 const find=db.prepare('SELECT h.detail FROM roster_history h JOIN bratva b ON h.discordId=b.discordId WHERE h.discordId=?')
 function reference(id){
   const row=find.get(id)
   if(!row)return null
   const data=JSON.parse(row.detail).bratvaContact
   return data&&valid(data.messageId)&&valid(data.channel)&&valid(data.attachmentId)?data:null
 }
 app.get('/fivem-card/:id',async(req,res)=>{
   res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'})
   const viewer=req.session.discordId,id=req.params.id
   if(!valid(id)||!viewer||!req.session.user)return res.sendStatus(403)
   try{
     const rights=await profile(viewer,true)
     if(!rights||!(rights.manage.includes('bratva')||(viewer===id&&rights.rosterOrg==='bratva')))return res.sendStatus(403)
     const ref=reference(id)
     if(!ref)return res.sendStatus(404)
     const msg=await discord('/channels/'+ref.channel+'/messages/'+ref.messageId,{headers:{Authorization:'Bot '+bot}})
     const file=attachment(msg)
     if(msg.author?.id!==id||file?.id!==ref.attachmentId||!parseEvidence(msg,ref.channel))return res.sendStatus(404)
     const url=new URL(file.url)
     if(url.origin!=='https://cdn.discordapp.com'||!url.pathname.startsWith('/attachments/'+ref.channel+'/'+file.id+'/'))return res.sendStatus(404)
     const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000)})
     if(!response.ok||response.headers.get('content-type')?.split(';')[0]!==file.content_type)return res.sendStatus(502)
     const bytes=Buffer.from(await response.arrayBuffer())
     if(bytes.length!==file.size)return res.sendStatus(502)
     res.type(file.content_type).send(bytes)
   }catch{return res.sendStatus(502)}
 })
 return reference
}
module.exports={parseEvidence,applyEvidence,installEvidence}
