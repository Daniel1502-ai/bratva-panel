module.exports=function bridge({ops,bot,guild,client_id,permission,link,refresh,labels,current,member,judge,allowed,find,submit,decide,fail}){
 let ready=false,rooms={},registered=false
 const normal=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')
 const names=['punctaj-sputnik','evidenta-bancomate']
 const status=()=>!ready?'Bot punctaj deconectat':!registered?progress:names.filter(n=>!rooms[n]).map(n=>'Verifică #'+n).join(' · ')
 async function api(path,body,method=body?'POST':'GET',auth=true){
   const headers={'Content-Type':'application/json'}
   if(auth)headers.Authorization='Bot '+bot
   const response=await fetch('https://discord.com/api/v10'+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(9000)})
   if(!response.ok){
     const err=Error('Discord '+response.status)
     if(response.status===429){
       const data=await response.json().catch(()=>({}))
       err.delay=Math.ceil(1000*(Number(data.retry_after||response.headers.get('retry-after'))||5))+300
     }
     throw err
   }
   if(response.status!==204)return response.json()
 }
 const choice=keys=>({type:3,name:'tip',description:'Selectează activitatea',required:true,choices:keys.map(value=>({name:labels[value],value}))})
 const proof={type:11,name:'dovada',description:'Atașează dovada'}
 const integer=(name,description,min_value,max_value)=>({type:4,name,description,min_value,max_value,required:true})
 const group=['sedinta','eveniment','jaf','patrula','razie']
 const commands=[
   ['punctaj','Progresul meu săptămânal'],
   ['clasament','Top Sputnik'],
   ['activitate','Solicită validare',[choice(['razie','prins','tinut','ajutat','eveniment','jaf']),{...integer('minute','Durată craft/farm',30,1440),required:false},proof]],
   ['fond','Contribuție la fond',[choice(['metale','sticle']),proof]],
   ['livrare','Înregistrează livrarea unui membru Sputnik',[{type:6,name:'livrator',description:'Membrul Sputnik care a livrat și primește punctele',required:true},integer('cantitate','Bucăți livrate',100,10000000),integer('valoare','Valoare totală în dolari',1,1000000000000),proof]],
   ['bancomat','Confirmare cutie predată',[proof]],
   ['prezenta','Confirmă o activitate colectivă ca insignă',[choice(group)]]
 ].map(([name,description,options=[]])=>({name,description,options}))
 let configuring=false,progress='Înregistrare comenzi în curs',retryAt=0
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 async function commandApi(path,body){
   for(let attempt=0;;attempt++){
     if(retryAt>Date.now())await sleep(retryAt-Date.now())
     try{return await api(path,body)}
     catch(e){
       if(!e.delay)throw e
       retryAt=Date.now()+e.delay
       if(attempt>=2)throw e
     }
   }
 }
 // Discord may reorder keys, omit false flags or include extra default fields.
 function matches(expected,actual){
   if(Array.isArray(expected))return Array.isArray(actual)&&expected.length===actual.length&&expected.every((v,i)=>matches(v,actual[i]))
   if(expected&&typeof expected==='object')return Object.entries(expected).every(([k,v])=>matches(v,actual?.[k]??(k==='required'?false:undefined)))
   return expected===actual
 }
 async function setup(){
   if(configuring)return
   configuring=true
   try{
     const channels=await api('/guilds/'+guild+'/channels')
     for(const name of names){
       const hits=channels.filter(c=>c.type===0&&normal(c.name)===normal(name))
       rooms[name]=hits.length===1?hits[0].id:null
     }
   }catch(e){console.warn('Camere punctaj',e.message)}
   try{
     const path='/applications/'+client_id+'/guilds/'+guild+'/commands'
     let existing=await commandApi(path)
     const lookup=cmd=>existing.find(c=>c.name===cmd.name&&c.type===1)
     const pending=commands.filter(cmd=>{
       const old=lookup(cmd)
       return !old||!matches(cmd,{...old,options:old.options||[]})
     }).sort((a,b)=>Number(!!lookup(a))-Number(!!lookup(b)))
     for(const cmd of pending){
       try{await commandApi(path,cmd)}
       catch(e){console.warn('Comandă /'+cmd.name,e.message)}
     }
     if(pending.length)existing=await commandApi(path)
     const missing=commands.filter(c=>!lookup(c)).map(c=>'/'+c.name)
     registered=!missing.length
     progress=registered?'Comenzi înregistrate':'Lipsesc în Discord: '+missing.join(', ')
   }catch(e){progress='Verificare comenzi amânată';console.warn(progress,e.message)}
   finally{configuring=false}
 }
 const safe={allowed_mentions:{parse:[]}}
 const button=(label,style,action,r)=>({type:2,style,label,custom_id:'sp:'+action+':'+r.ref})
 function card(r){
   const pending=r.state==='pending'
   const buttons=pending?[button('Aprobă',3,'ok',r),button('Respinge',4,'no',r)]:[]
   let content='**'+labels[r.kind]+'** · <@'+r.uid+'> · +'+r.pts+' p · '+r.day
   if(r.kind==='livrare'){
     content+='\nÎnregistrată de <@'+r.author+'>'
     content+='\n'+r.qty+' buc. · '+r.amount+' $ · 10% = '+(r.amount/10)+' $'
     if(r.state==='ok'&&!r.paid)buttons.push(button('Confirmă plata',3,'paid',r))
     if(r.paid)content+=' · Achitat de <@'+r.paid+'>'
   }else if(r.qty)content+=' · '+r.qty+' min'
   if(r.kind==='bancomat')content+='\nConfirmă doar dacă ai primit cutia și ai dat banii.'
   if(r.kind==='prins')content+='\nConfirmă doar dacă ai vorbit cu Order.'
   if(r.evidence)content+='\n[Dovadă]('+r.evidence+')'
   content+='\n'+(pending?'În așteptare':(r.state==='ok'?'Aprobat':'Respins')+' de <@'+r.reviewer+'>')
   return {...safe,content,components:buttons.length?[{type:1,components:buttons}]:[]}
 }
 async function update(r){
   if(r.message)try{await api('/channels/'+r.channel+'/messages/'+r.message,card(r),'PATCH')}catch{console.warn('Mesaj punctaj neactualizat')}
 }
 async function handle(i){
   if(i.guild_id!==guild||!(i.type===2&&commands.some(c=>c.name===i.data.name)||i.type===3&&i.data.custom_id?.startsWith('sp:')))return
   const id=i.member.user.id,cmd=i.data.name,parts=i.data.custom_id?.split(':')||[]
   const callback='/interactions/'+i.id+'/'+i.token+'/callback'
   const reply=body=>api('/webhooks/'+client_id+'/'+i.token+'/messages/@original',{...safe,...body},'PATCH',false)
   await api(callback,{type:5,data:{flags:64}},'POST',false)
   try{
     const actor={id,...permission(i.member.roles)}
     if(!allowed(actor))fail('Acces refuzat.')
     if(parts[1]==='event'){
       if(!actor.rosterOrg)fail('Ai nevoie de un grad activ.')
       ops.respond(Number(parts[2]),id,actor.rosterOrg,parts[3])
       return await reply({content:'Răspuns salvat · '+(parts[3]==='yes'?'Particip':'Nu particip')})
     }
     const room=names[Number(cmd==='bancomat'||find(parts[2]||'')?.kind==='bancomat')]
     if(!rooms[room])await setup()
     if(i.channel_id!==rooms[room])fail('Folosește camera #'+room+'.')
     const people=await refresh()
     const fresh=people.find(m=>m.id===id)
     if(!allowed(fresh)||judge(actor)&&!judge(fresh))fail('Rol indisponibil.')
     const opts=Object.fromEntries((i.data.options||[]).map(o=>[o.name,o.value]))
     if(parts[1]==='group'){
       const [, ,kind,owner,stamp]=parts
       if(owner!==id||!judge(actor)||!group.includes(kind)||Date.now()-Number(stamp)>300000)fail('Selecție expirată.')
       const ids=[...new Set(i.data.values)]
       if(ids.includes(id))fail('Nu te poți valida singur.')
       submit(actor,ids.map(uid=>({ref:i.message.id+'-'+uid,uid,kind,direct:true})))
       await reply({content:'Confirmat · '+labels[kind]+' · '+ids.length+' membri.'})
       return
     }
     if(i.type===3){
       const r=decide(actor,parts[2],parts[1])
       await update(r)
       await reply({content:'Înregistrat.'})
       return
     }
     if(cmd==='clasament')return await reply({content:current().slice(0,10).map((m,n)=>(n+1)+'. <@'+m.id+'> · '+m.total+' p').join('\n')||'Niciun membru.'})
     if(cmd==='punctaj'){
       const m=current().find(m=>m.id===id)
       if(!m)fail('Punctajul este exclusiv Sputnik.')
       return await reply({content:m.rank+' · '+m.total+' p · '+m.status+'\nMinim '+m.min+' · Avansare '+(m.target??'—')+' · Învoire '+m.days+' zile\nMetale '+m.counts[0]+'/4 · Sticluțe '+m.counts[1]+'/4'})
     }
     if(cmd==='prezenta'){
       if(!judge(actor))fail('Doar insignele și conducerea.')
       return await reply({content:labels[opts.tip]+' · selectează membrii confirmați o singură dată.'+(opts.tip==='patrula'?' Confirmă doar cei rămași pe zonă după 00:20.':''),components:[{type:1,components:[{type:5,custom_id:'sp:group:'+opts.tip+':'+id+':'+Date.now(),min_values:1,max_values:25}]}]})
     }
     const kind=opts.tip||cmd
     if(['tinut','ajutat'].includes(kind)&&!opts.minute)fail('Completează minutele.')
     const evidence=i.data.resolved?.attachments?.[opts.dovada]?.url||''
     const uid=cmd==='livrare'?opts.livrator:id
     if(cmd==='livrare'&&(!uid||!member(uid)))fail('Selectează la livrator un membru activ din lista Sputnik.')
     submit(actor,[{ref:i.id,uid,kind,qty:opts.cantitate||(['tinut','ajutat'].includes(kind)?opts.minute:0),amount:opts.valoare||0,evidence}])
     try{
       const message=await api('/channels/'+i.channel_id+'/messages',card(find(i.id)))
       link(i.id,i.channel_id,message.id)
     }catch{return await reply({content:'Cerere salvată în panel. Nu am putut publica mesajul.'})}
     await reply({content:'Cerere trimisă pentru validare.'})
   }catch(e){await reply({content:e.public?e.message:'Verifică selecția și dacă cererea a fost deja trimisă.'})}
 }
 let session,seq=null,resume
 function connect(){
   const socket=new WebSocket((resume||'wss://gateway.discord.gg')+'/?v=10&encoding=json')
   let heartbeat,waiting=false
   const send=(op,d)=>{if(socket.readyState===1)socket.send(JSON.stringify({op,d}))}
   function beat(){
     if(waiting)return socket.close()
     send(1,seq)
     waiting=true
   }
   socket.onmessage=({data})=>{
     const {op,t,s,d}=JSON.parse(data)
     if(s!=null)seq=s
     if(op===10){
       heartbeat=setInterval(beat,d.heartbeat_interval)
       if(session)send(6,{token:bot,session_id:session,seq})
       else send(2,{token:bot,intents:0,properties:{os:process.platform,browser:'bratva',device:'bratva'}})
     }
     if(op===1)send(1,seq)
     if(op===11)waiting=false
     if(op===7||op===9){
       if(op===9&&!d){session=resume=null;seq=null}
       socket.close()
     }
     if(t==='READY'){session=d.session_id;resume=d.resume_gateway_url;ready=true;setup()}
     if(t==='RESUMED')ready=true
     if(t==='INTERACTION_CREATE')handle(d).catch(()=>console.warn('Interacțiune punctaj indisponibilă'))
   }
   socket.onerror=()=>console.warn('Gateway punctaj indisponibil')
   socket.onclose=({code})=>{
     clearInterval(heartbeat)
     ready=false
     if([4007,4009].includes(code)){session=resume=null;seq=null}
     if(![4004,4010,4011,4012,4013,4014].includes(code))setTimeout(connect,6500)
   }
 }
 if(typeof WebSocket==='function'){
   connect()
   setInterval(()=>{if(ready)setup()},300000)
 }else console.warn('Punctaj Discord necesită Node 22+')
 return {status,update}
}
