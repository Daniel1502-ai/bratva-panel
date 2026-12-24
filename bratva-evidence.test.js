const {parseEvidence,applyEvidence,installEvidence}=require('./bratva-evidence')
const {createReader}=require('./sputnik-contacts')
async function test(){
 const check=ok=>{if(!ok)throw Error('Evidence test failed')}
 const id='100000000000000001',channel='100000000000000002',other='100000000000000003'
 const msg={id:'200000000000000001',author:{id},content:'nume: Test Exemplu\ncnp: 987\nnr de telefon: 0700 123 456'}
 msg.channel_id=channel
 const parsed=parseEvidence(msg,channel)
 check(parsed.name==='Test Exemplu'&&parsed.phone==='0700123456'&&!('cnp' in parsed))
 check(!parseEvidence({...msg,content:'cnp: 123'},channel))
 msg.content=msg.content.replace('nr de telefon','nr tel')
 msg.attachments=[{id:'300000000000000001',content_type:'image/png',size:500}]
 for(const label of ['nr telefon','numar de telefon','nr de telefon','nr de tlf','nr tlf','Nr. tel.','NUMĂR DE TELEFON']){
   for(const sep of [' ',': ', ' - ', '=']){
     const content='nume'+sep+'Test Pop-Ionescu\ncnp 987\n'+label+sep+'0700 123 456'
     const result=parseEvidence({...msg,content},channel)
     check(result?.name==='Test Pop-Ionescu'&&result.phone==='0700123456'&&result.attachmentId===msg.attachments[0].id&&!('cnp' in result))
   }
 }
 check(!parseEvidence({...msg,content:'nume Test Exemplu\ncnp 12345678'},channel))
 msg.content='nume Test Exemplu\ncnp 987\nnr tlf 0700123456'
 const read=createReader({guild:'guild',org:'bratva',exact:'✉️┊evidenta',slug:'evidenta',parse:parseEvidence,discord:async path=>path.includes('/guilds/')?[{name:'✉️┊evidenta',type:0,id:channel}]:[msg]})
 check(!(await read([{id,rosterOrg:'sputnik'}])).size)
 const contact=(await read([{id,rosterOrg:'bratva'}])).get(id)
 check(contact.attachmentId===msg.attachments[0].id)
 const row={cnp:'123'},history={}
 applyEvidence({org:'bratva',contact},history,row)
 check(row.cnp==='123'&&row.nume==='Test Exemplu'&&row.telefon==='0700123456')
 let handler,code
 installEvidence({get:(url,fn)=>handler=fn},{prepare:()=>({get:()=>({detail:JSON.stringify(history)})})},{profile:async()=>({manage:[],rosterOrg:'bratva'}),discord:async()=>({...msg,author:{id:other}})})
 const res={set(){},sendStatus:n=>code=n}
 await handler({session:{discordId:other,user:{}},params:{id}},res)
 check(code===403)
 await handler({session:{discordId:id,user:{}},params:{id}},res)
 check(code===404)
 const file=msg.attachments[0]
 file.url='https://cdn.discordapp.com/attachments/'+channel+'/'+file.id+'/card.png?ex=123'
 file.proxy_url='https://media.discordapp.net/attachments/'+channel+'/'+file.id+'/card.png?ex=123'
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
 let type,bytes,calls=0
 const request=async url=>{
   calls++
   if(url.origin==='https://cdn.discordapp.com')return {ok:false}
   return {ok:true,body:[png]}
 }
 installEvidence({get:(url,fn)=>handler=fn},{prepare:()=>({get:()=>({detail:JSON.stringify(history)})})},{profile:async()=>({manage:['bratva']}),discord:async()=>msg,request})
 res.type=mime=>{type=mime;return res}
 res.send=b=>{bytes=b}
 await handler({session:{discordId:other,user:{}},params:{id}},res)
 check(calls===2&&type==='image/png'&&bytes.length===png.length)
 file.url=file.proxy_url='https://example.org/attachments/123/456/card.png'
 await handler({session:{discordId:id,user:{}},params:{id}},res)
 check(code===502&&calls===2)
}
module.exports=test()
