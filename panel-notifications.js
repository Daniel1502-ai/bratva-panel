const channels={general:'notificari-panel',admin:'notificari-panel-administratie'}
const valid=id=>typeof id==='string'&&/^\d{17,20}$/.test(id)
function channelFor(list,route){
 const hits=list.filter(c=>c.type===0&&c.name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/^[^a-z0-9]+/,'')===channels[route])
 if(hits.length!==1||!valid(hits[0].id))throw Error('Canal lipsă sau ambiguu')
 return hits[0].id
}
function payload(route,org,title,details,ping){
 const target=route==='general'&&valid(ping)?ping:null
 return {
   ...(target?{content:'<@'+target+'>'}:{}),
   allowed_mentions:{parse:[],users:target?[target]:[]},
   embeds:[{title:title.slice(0,240),color:route==='admin'?0xeab354:0xd81a2b,
     author:{name:org.toUpperCase()+' • '+(route==='admin'?'Administrație':'Panel')},
     description:String(details).slice(0,1800),timestamp:new Date().toISOString()}]
 }
}
function deletion(req,details){
 const {user,discordId}=req.session
 const name=String(user.displayName||user.username||'').replace(/[\x00-\x1f<>@*_~\x60|\[\]\\]/g,' ').trim().slice(0,90)
 const account=valid(discordId)?' · <@'+discordId+'>':''
 return details+'\n**Șters de:** '+(name||'Cont #'+user.id)+account
}
function createNotifications(db,env=process.env,request=fetch){
 const api='https://discord.com/api/v10'
 const headers={Authorization:'Bot '+env.DISCORD_BOT_TOKEN,'Content-Type':'application/json'}
 db.exec('CREATE TABLE IF NOT EXISTS panel_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, route TEXT, body TEXT, retry INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0)')
 const pending=db.prepare('SELECT * FROM panel_outbox WHERE retry<=? ORDER BY id LIMIT 1')
 const add=db.prepare('INSERT INTO panel_outbox(route,body) VALUES(?,?)')
 const remove=db.prepare('DELETE FROM panel_outbox WHERE id=?')
 const defer=db.prepare('UPDATE panel_outbox SET retry=?, attempts=attempts+1 WHERE id=?')
 let busy=false
 async function drain(){
   if(busy)return
   busy=true
   try{
     let list
     for(let i=0;i<8;i++){
       const item=pending.get(Date.now())
       if(!item)break
       let delay=Math.min(300000,5000*2**item.attempts)
       try{
         if(!list){
           const response=await request(api+'/guilds/'+env.DISCORD_GUILD_ID+'/channels',{headers,signal:AbortSignal.timeout(8000)})
           if(!response.ok)throw Error('Canale HTTP '+response.status)
           list=await response.json()
         }
         const channel=channelFor(list,item.route)
         const body={...JSON.parse(item.body),nonce:'panel-'+item.id,enforce_nonce:true}
         const result=await request(api+'/channels/'+channel+'/messages',{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(8000)})
         if(!result.ok){
           if(result.status===429)delay=Math.max(delay,1000*Number((await result.json()).retry_after||5))
           throw Error('Mesaj HTTP '+result.status)
         }
         remove.run(item.id)
       }catch(err){
         console.warn('Discord panel',item.route,'#'+item.id,err.message)
         if(item.attempts>=15)remove.run(item.id)
         else defer.run(Date.now()+delay,item.id)
         if(!list||err.message.includes('429'))break
       }
     }
   }finally{busy=false}
 }
 function flush(){drain().catch(()=>console.warn('Discord panel: coada nu este disponibilă'))}
 setInterval(flush,5000).unref()
 return (route,org,title,details,ping,event)=>{
   if(!['bratva','sputnik'].includes(org)||!Object.hasOwn(channels,route))return
   try{
     const body=payload(route,org,title,details,ping)
     if(event&&route==='general')body.components=[{type:1,components:['yes','no'].map((answer,i)=>({type:2,style:i?4:3,label:i?'Nu particip':'Particip',custom_id:'sp:event:'+event+':'+answer}))}]
     add.run(route,JSON.stringify(body))
     flush()
   }catch{console.warn('Discord panel: notificare nesalvată')}
 }
}
module.exports={deletion,createNotifications,channelFor,payload}
