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
   const match=line.normalize('NFC').match(/^(nume(?:\s*(?:complet|[sșş]i\s*prenume))?|(?:(?:nr\.?|num[aă]r(?:ul)?)\s*)?(?:de\s*)?(?:telefon|tel|tlf)\.?)(?:\s*[:=-]\s*|\s+)(.+)$/iu)
   if(!match)continue
   const label=match[1].normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[\s.]/g,'')
   if(['nume','numecomplet','numesiprenume'].includes(label))names.push(match[2].trim().replace(/\s+/g,' ').replaceAll("'",'’'))
   if(/^(?:nr|numar|numarul)?(?:de)?(?:tel|telefon|tlf)$/.test(label))phones.push(match[2].replace(/[\s().-]/g,''))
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
function imageType(b){
 if(b.length<12)return null
 if([137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png'
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg'
 if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp'
 return null
}
async function download(file,request){
 for(const source of new Set([file.url,file.proxy_url])){
   if(!source)continue
   try{
     const url=new URL(source)
     if(!['https://cdn.discordapp.com','https://media.discordapp.net'].includes(url.origin)||
        url.username||url.password||!/^\/attachments\/\d+\/\d+\/[^/]+$/.test(url.pathname))continue
     const response=await request(url,{redirect:'error',signal:AbortSignal.timeout(9000)})
     if(!response.ok||!response.body)continue
     const chunks=[]
     let size=0
     for await(const chunk of response.body){
       size+=chunk.length
       if(size>10485760)throw Error('Oversize')
       chunks.push(chunk)
     }
     const bytes=Buffer.concat(chunks)
     const type=imageType(bytes)
     if(type)return {type,bytes}
   }catch{continue}
 }
 return null
}
function installEvidence(app,db,{profile,discord,bot,request=fetch}){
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
     const path='/channels/'+ref.channel+'/messages'
     const options={headers:{Authorization:'Bot '+bot}}
     let msg
     try{msg=await discord(path+'/'+ref.messageId,options)}
     catch{
       const page=await discord(path+'?around='+ref.messageId+'&limit=3',options)
       msg=page.find(m=>m.id===ref.messageId)
     }
     if(!msg||msg.id!==ref.messageId||msg.channel_id!==ref.channel||msg.author?.id!==id)return res.sendStatus(404)
     const file=attachment(msg)
     if(file?.id!==ref.attachmentId||!parseEvidence(msg,ref.channel))return res.sendStatus(410)
     const result=await download(file,request)
     if(!result)return res.sendStatus(502)
     return res.type(result.type).send(result.bytes)
   }catch{return res.sendStatus(503)}
 })
 return reference
}
module.exports={parseEvidence,applyEvidence,installEvidence}
