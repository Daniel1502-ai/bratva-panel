// Read only self-submitted FiveM names and phones. Never use the numeric
// character field as an identity key or return it to the caller.
function parseContact(message){
 const {author,content}=message
 if(!author||author.bot||message.webhook_id||typeof content!=='string')return null
 const text=content.replace(/[*\x60~\u200b-\u200d\ufeff]/g,'').trim()
 const parts=text.match(/^([^<>]*)<@!?(\d{17,20})>([^<>]+)$/u)
 if(!parts||parts[2]!==author.id||!parts[1].replace(/[|/\\\s]/g,''))return null
 // Discord sends the mention as an ID, without the nickname or its digits.
 // Only consider fields after it; separators may be repeated or omitted.
 const fields=parts[3].replace(/[|/\\\s]+/gu,' ').trim()
 const match=fields.match(/^(?:(\d{1,12}) (?:\1 )?)?([\p{L}][\p{L}\p{M} .’'\-]{1,79}?) (\+?\d[\d ().-]*\d)$/u)
 if(!match)return null
 const name=match[2].trim().replaceAll("'",'’')
 const phone=match[3].replace(/[ ().-]/g,'')
 if(!/^[\p{L}\p{M}][\p{L}\p{M} .’\-]{1,79}$/u.test(name)||!/^\+?\d{7,15}$/.test(phone))return null
 return {name,phone}
}
function createReader({guild,bot,discord,channelId,org="sputnik",exact="🥷┊membri",slug="membri",parse=parseContact}){
 const get=path=>discord(path,{headers:{Authorization:'Bot '+bot}})
 let channel,expires=0,cursor='',retry=0
 return async function read(members){
   const contacts=new Map()
   const eligible=new Set(members.filter(m=>m.rosterOrg===org).map(m=>m.id))
   if(!eligible.size||Date.now()<retry)return contacts
   try{
     if(!channel||Date.now()>=expires){
       const channels=await get('/guilds/'+guild+'/channels')
       const text=channels.filter(c=>[0,5].includes(c.type))
       let hits=text.filter(c=>channelId?c.id===channelId:c.name===exact)
       if(!channelId&&!hits.length)hits=text.filter(c=>c.name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')===slug)
       if(hits.length!==1)throw Error('Channel unavailable')
       if(channel!==hits[0].id)cursor=''
       channel=hits[0].id
       expires=Date.now()+600000
     }
     // Always check recent posts. Rotate through older pages for edits and backfill.
     let before=''
     for(let i=0;i<3;i++){
       const page=await get('/channels/'+channel+'/messages?limit=100'+(before?'&before='+before:''))
       if(!Array.isArray(page))throw Error('Invalid response')
       for(const msg of page){
         const id=msg.author?.id
         if(!eligible.has(id)||contacts.has(id)||!/^\d{17,20}$/.test(msg.id))continue
         const parsed=parse(msg,channel)
         if(parsed)contacts.set(id,{...parsed,messageId:msg.id})
       }
       if(page.length<100){cursor='';break}
       before=i===0&&cursor?cursor:page.at(-1).id
       if(i>0)cursor=before
     }
   }catch{
     retry=Date.now()+60000
     channel=null
     console.warn('Verifică accesul botului la canalul '+slug)
   }
   return contacts
 }
}
function applyContact(member,history,row){
 if(member.org!=='sputnik')return
 const previous=history.sputnikContact
 const incoming=member.contact
 if(history.last==='bratva'&&previous)row.telefon=history.sputnik?.telefon||previous.phone
 if(incoming&&(!previous||BigInt(incoming.messageId)>=BigInt(previous.messageId))){
   if(!row.telefon||!previous||previous.phone!==incoming.phone||previous.messageId!==incoming.messageId)row.telefon=incoming.phone
   history.sputnikContact=incoming
 }
 if(history.sputnikContact){
   row.nume=history.sputnikContact.name
 }
}
module.exports={parseContact,createReader,applyContact}
