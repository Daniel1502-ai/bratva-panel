const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'})
const pad=n=>String(n).padStart(2,'0')
function parse(content,map){
 const plain=content.replace(/[*_~\x60]/g,'')
 const date=plain.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:20)?\d\d)\b/)
 if(!date)return []
 const day=(date[3].length===2?'20':'')+date[3]+'-'+pad(date[2])+'-'+pad(date[1])
 const stamp=new Date(day+'T00:00:00Z')
 if(!Number.isFinite(+stamp)||stamp.toISOString().slice(0,10)!==day)return []
 // Discord role mentions arrive as IDs. Also accept a literal group header.
 const tagged=plain.replace(/^[ \t]*@(BRATVA|SPUTNIK)(?=[ \t:\r\n]|$)/gim,
   (header,name)=>map[name.toUpperCase()]?'<@&'+map[name.toUpperCase()]+'>':header)
 const parts=tagged.split(/<@&(\d{17,20})>/)
 const result=[]
 for(let i=1;i<parts.length;i+=2){
   const org=['bratva','sputnik'].find(x=>map[x.toUpperCase()]===parts[i])
   if(!org)continue
   const ids=new Set(Array.from(parts[i+1].matchAll(/<@!?(\d{17,20})>/g),m=>m[1]))
   const total=parts[i+1].match(/\btotal\s*[:=-]?\s*(\d+)/i)
   result.push({org,day,ids,complete:ids.size>0&&(!total||Number(total[1])===ids.size)})
 }
 return result
}
function calendar({month,org,id,today,lists,leaves,joined}){
 const days={},byDate=new Map()
 for(const list of lists){
   if(list.org!==org||!list.day.startsWith(month+'-')||list.day>today)continue
   const old=byDate.get(list.day)||{present:false,complete:true}
   old.present ||= list.ids.has(id)
   old.complete &&= list.complete
   byDate.set(list.day,old)
 }
 const [y,m]=month.split('-').map(Number)
 for(let n=1;n<=new Date(Date.UTC(y,m,0)).getUTCDate();n++){
   const day=month+'-'+pad(n),record=byDate.get(day)
   if(day>today)break
   if(record?.present)days[day]='present'
   else if(leaves.some(l=>l.startDate<=day&&l.endDate>=day))days[day]='leave'
   else if(record?.complete&&(!joined||joined<=day))days[day]='absent'
 }
 return days
}

function install(app,db,{guild,bot,map,discord,channelId,rosterMember}){
 const get=path=>discord(path,{headers:{Authorization:'Bot '+bot}})
 let channel,expires=0
 const cache=new Map()
 async function fetchMonth(month){
   if(!channel||Date.now()>expires){
     const channels=await get('/guilds/'+guild+'/channels')
     const hits=channels.filter(c=>[0,5].includes(c.type)&&(channelId?c.id===channelId:c.name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')==='prezentazona'))
     if(hits.length!==1)return {lists:[],note:'Verifică numele camerei prezenta-zona și accesul botului.'}
     channel=hits[0].id
     expires=Date.now()+300000
   }
   const [y,m]=month.split('-').map(Number)
   const start=Date.UTC(y,m-1,1)-2*86400000
   const end=Math.min(Date.now()+60000,Date.UTC(y,m,1)+7*86400000)
   const lists=[]
   let before=String(BigInt(end-1420070400000)<<22n),seen=0,readable=false
   for(let page=0;page<20;page++){
     const messages=await get('/channels/'+channel+'/messages?limit=100&before='+before)
     if(!Array.isArray(messages))throw Error('Discord')
     for(const msg of messages){
       const stamp=Date.parse(msg.timestamp)
       if(!Number.isFinite(stamp))throw Error('Timestamp')
       if(stamp<start)continue
       seen++
       if(!msg.content)continue
       readable=true
       for(const entry of parse(msg.content,map))if(entry.day.startsWith(month+'-'))lists.push(entry)
     }
     if(messages.length<100||Date.parse(messages.at(-1).timestamp)<start){
       return {lists,note:seen&&!readable?'Mesaje fără conținut. Verifică Message Content Intent.':''}
     }
     before=messages.at(-1).id
   }
   throw Error('Incomplete history')
 }
 function sync(month){
   const old=cache.get(month)
   if(old&&old.until>Date.now())return old.pending
   for(const [key,value] of cache)if(value.until<Date.now())cache.delete(key)
   const item={until:Infinity}
   item.pending=fetchMonth(month).catch(()=>({lists:[],note:'Discord indisponibil. Verifică accesul la cameră și istoricul mesajelor.'})).finally(()=>{
     item.until=Date.now()+10000
   })
   cache.set(month,item)
   return item.pending
 }
 app.get('/zone-calendar',async(req,res)=>{
   res.set('Cache-Control','no-store')
   if(!req.session.discordId||!req.session.user||(req.session.user.org==='service'&&!(req.session.user.siteManager&&req.query.id===req.session.discordId&&req.query.org===req.session.user.rosterOrg)))return res.sendStatus(403)
   const {id,org,month}=req.query
   if(typeof id!=='string'||!/^\d{17,20}$/.test(id)||!['bratva','sputnik'].includes(org)||typeof month!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return res.sendStatus(400)
   const today=localDate.format(new Date())
   if(month>today.slice(0,7)||month<'2015-01')return res.json({days:{}})
   const member=await rosterMember(id,org)
   if(!member)return res.sendStatus(404)
   const leaves=db.prepare("SELECT i.startDate,i.endDate FROM invoiri i JOIN users u ON i.userId=u.id WHERE u.discordId=? AND COALESCE(i.org,'bratva')=? AND i.startDate<=? AND i.endDate>=?").all(id,org,month+'-31',month+'-01')
   const {lists,note}=await sync(month)
   const days=calendar({month,org,id,today,lists,leaves,joined:member.joinedAt?localDate.format(new Date(member.joinedAt)):null})
   const incomplete=lists.some(l=>l.org===org&&!l.complete)
   const missing=lists.length&&!lists.some(l=>l.org===org)
   res.json({days,note:note||(incomplete?'Listă incompletă. Verifică mențiunile și totalul.':missing?'Nu s-a identificat o listă pentru @'+org.toUpperCase()+' în această lună.':'')})
 })
 return sync
}
module.exports={install,calendar,parse}
