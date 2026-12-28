const el=id=>document.getElementById(id)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=d=>esc(d?.replace('T',' ')||'—')
let data,busy=false
const titles={events:'Anunțuri',tasks:'Taskuri de avansare',warn:'Avertismente',grades:'Grade Sputnik',reports:'Rapoarte',log:'Jurnal',inbox:'Notificări'}
const btn=(op,id,title,value='',cls='')=>'<button type="button" class="'+cls+'" data-op="'+op+'" data-id="'+id+'" data-value="'+esc(value)+'">'+esc(title)+'</button>'
const box=(title,body)=>'<article class="box"><h2>'+esc(title)+'</h2>'+body+'</article>'
const field=(name,title,type='text',extra='required')=>'<label>'+title+'<input type="'+type+'" name="'+name+'" '+extra+'></label>'
const form=(op,inside,label,id=0)=>'<form data-op="'+op+'" data-id="'+id+'">'+inside+'<button class="active">'+label+'</button></form>'
const text=(name,title,max=300)=>'<label>'+title+'<textarea name="'+name+'" required maxlength="'+max+'"></textarea></label>'
const url=v=>/^https:\/\//i.test(v)?'<a href="'+esc(v)+'" target="_blank" rel="noopener noreferrer">Deschide dovada ↗</a>':''
const who=id=>esc(data.team.find(m=>m.id===id)?.name||(id===data.a.id?'Eu':id))
const empty='<p>Nu există înregistrări.</p>'
function events(){
 const scopes=data.a.manage.slice()
 if(scopes.length===2)scopes.push('all')
 const add=scopes.length?box('Anunț nou',form('event','<label>Destinatari<select name="org">'+scopes.map(g=>'<option value="'+g+'">'+(g==='all'?'Ambele facțiuni':g.toUpperCase())+'</option>').join('')+'</select></label>'+field('title','Titlu','text','required maxlength="100"')+field('due','Data și ora · București','datetime-local')+text('body','Mesaj',800),'Publică pe site și Discord')+'<small>Canalul de notificări Discord este comun. Selecția limitează participarea în panel.</small>'):''
 return add+(data.events.map(e=>{
   const open=e.due>data.now
   const canVote=data.a.rosterOrg&&(e.org==='all'||e.org===data.a.rosterOrg)
   const answers={yes:'Particip',no:'Nu particip',waiting:'Fără răspuns'}
   let actions=''
   if(open&&canVote)for(const k of ['yes','no'])actions+=btn('vote',e.id,answers[k],k,e.answer===k?'active':'')
   if(open&&e.can)actions+=btn('remind',e.id,'Reamintește în panel')+btn('cancelEvent',e.id,'Anulează evenimentul')
   return box(e.title,'<small>'+date(e.due)+' · '+esc(e.author)+' · '+(e.org==='all'?'Ambele facțiuni':e.org.toUpperCase())+'</small><p>'+esc(e.body)+'</p><div class="line">'+actions+'</div><b>'+e.yes+' participă · '+e.no+' nu participă · '+e.waiting+' fără răspuns</b>'+(e.replies?'<details><summary>Lista răspunsurilor</summary>'+Object.entries(answers).map(([v,k])=>'<p>'+k+' · '+e.replies.filter(r=>r.answer===v).map(r=>esc(r.name)).join(', ')+'</p>').join('')+'</details>':''))
 }).join('')||empty)
}
function warnings(){
 const choices=data.team.filter(m=>m.id!==data.a.id)
 const add=choices.length?box('Acordă avertisment',form('warn','<label>Membru<select name="uid" required><option value="">Alege membrul</option>'+choices.map(m=>'<option value="'+m.id+'">'+esc(m.name)+' · '+m.org+' · '+m.warns+'/3</option>').join('')+'</select></label>'+field('end','Expirare opțională','date','')+field('proof','Dovadă opțională','url','placeholder="https://"')+text('reason','Motiv'),'Acordă avertisment')):''
 const active=w=>!w.revoked&&(!w.expires||w.expires>=data.now.slice(0,10))
 return add+box('Avertismentele mele', '<strong>'+data.warns.filter(w=>w.uid===data.a.id&&active(w)).length+' / 3 active</strong><small>La trei avertismente, conducerea primește o alertă.</small>')+data.warns.map(w=>box(whoText(w.uid)+' · '+(active(w)?'Activ':w.revoked?'Retras':'Expirat'),'<small>'+date(w.created)+' · '+esc(w.author)+' · '+date(w.expires)+'</small><p>'+esc(w.reason)+'</p>'+url(w.proof)+(w.uid!==data.a.id&&data.a.manage.includes(w.org)?active(w)?btn('revoke',w.id,'Retrage avertismentul'):w.revoked?btn('restore',w.id,'Restabilește'):'' :''))).join('')
}
function whoText(id){return data.team.find(m=>m.id===id)?.name||(id===data.a.id?'Eu':id)}
function exams(){
 return data.exams.map(t=>{
   let actions=''
   if(t.uid===data.a.id&&['Atribuit','În lucru'].includes(t.state)&&t.due>data.now){
     if(t.state==='Atribuit')actions=btn('start',t.id,'Începe')
     actions+=form('submit',field('proof','Link către dovadă','url'),'Trimite pentru verificare',t.id)
   }
   if(data.a.manage.includes('sputnik')&&t.uid!==data.a.id){
     if(t.state==='În verificare')actions+=btn('pass',t.id,'Aprobă dovada')+form('redo',field('reason','Ce trebuie corectat?'),'Cere refacere',t.id)
     if(!['Avansat','Anulat','Expirat'].includes(t.state))actions+=btn('cancel',t.id,'Anulează taskul')
   }
   return box(whoText(t.uid)+' · '+t.state,'<small>'+esc(t.grade)+' · Termen '+date(t.due)+'</small><p>'+esc(t.title)+'</p>'+url(t.proof)+'<p>'+esc(t.review)+'</p>'+actions)
 }).join('')||empty
}
function grades(){
 const old=new Map((data.previous?.rows||[]).map(r=>[r.id,r]))
 return '<p>Se afișează săptămâna curentă și ultimul raport închis. Recomandările nu schimbă automat rolurile. Knyaz trece în Bratva manual.</p>'+data.scores.map(m=>{
   const prev=old.get(m.id),pos=data.ladder.indexOf(m.rank)
   const completed=data.exams.some(e=>e.uid===m.id&&e.grade===m.rank&&e.state==='Finalizat')
   const eligible=m.status==='Eligibil'||prev?.rank===m.rank&&prev.status==='Eligibil'
   const suggest=completed?'Pregătit pentru avansare':eligible?'Poate primi task':prev?.rank===m.rank&&prev.status==='Sub minim'?'Verifică activitatea':m.status
   let actions=''
   if(m.id!==data.a.id){
     if(pos<4&&eligible&&!completed)actions+='<details><summary>Atribuie task de avansare</summary>'+form('assign','<input type="hidden" name="uid" value="'+m.id+'"><input type="hidden" name="grade" value="'+m.rank+'">'+field('title','Cerință')+field('due','Termen','datetime-local'),'Atribuie')+'</details>'
     actions+='<div class="line">'+btn('keep',0,'Menține gradul',m.id)
     if(pos<4&&completed)actions+=btn('rank',0,'Avansează la '+data.ladder[pos+1],m.id+'|'+data.ladder[pos+1],'active')
     if(pos>0)actions+=btn('rank',0,'Retrogradează la '+data.ladder[pos-1],m.id+'|'+data.ladder[pos-1])
     actions+='</div>'
   }
   return box(m.name+' · '+m.rank,'<b>'+esc(suggest)+'</b><p>'+m.total+' p · minim '+m.min+' · avansare '+(m.target??'—')+' · fond '+m.counts.join(' / ')+'</p><p>Ultimul raport · '+(prev?prev.total+' p · '+esc(prev.status):'—')+'</p>'+actions)
 }).join('')
}
function render(){
 const tabs=['events','tasks','warn','inbox']
 if(data.a.manage.includes('sputnik'))tabs.push('grades')
 if(data.a.manage.length)tabs.push('reports','log')
 const tab=tabs.includes(location.hash.slice(1))?location.hash.slice(1):'events'
 el('tabs').innerHTML=tabs.map(t=>'<a class="'+(tab===t?'active':'')+'" href="#'+t+'">'+titles[t]+'</a>').join('')
 el('view').innerHTML=({events,tasks:exams,warn:warnings,grades,
   reports:()=>data.reports.map(r=>box(r.org.toUpperCase()+' · '+r.start,'<p>'+esc(r.body)+'</p>')).join('')||'<p>Primul raport se generează luni, după închiderea săptămânii.</p>',
   log:()=>data.logs.map(r=>'<article class="log"><small>'+date(r.stamp)+' · '+esc(r.org)+'</small><div>'+esc(r.who)+' · <b>'+esc(r.kind)+'</b><p>'+esc(r.detail)+' '+(r.uid?' · '+who(r.uid):'')+'</p></div></article>').join('')||empty,
   inbox:()=>'<div class="line">'+btn('readAll',0,'Marchează toate ca citite')+'</div>'+data.inbox.map(r=>'<article class="log"><small>'+date(r.createdAt)+'</small><div>'+esc(r.message)+' '+(r.read?'':btn('read',r.id,'Citită'))+'</div></article>').join('')
 })[tab]()
 el('search').value=''
}
async function load(body){
 if(busy)return
 busy=true
 el('status').textContent='Se actualizează…'
 let saved=false
 try{
   if(body){
     const read=['readAll','read'].includes(body.op)
     const r=await fetch(read?(body.op==='read'?'/notifications/'+body.id+'/read':'/notifications/read-all'):'/org-api/action',{method:body.op==='read'?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
     if(!r.ok||r.redirected)throw Error(r.redirected?'Reia conectarea.':await r.text())
     saved=true
   }
   const [r,n]=await Promise.all([fetch('/org-api/data'),fetch('/notifications')])
   if(!r.ok||r.redirected)throw Error('Nu am putut încărca datele. Verifică sesiunea și conexiunea Discord.')
   data=await r.json();data.inbox=n.ok?await n.json():[]
   el('navUsername').textContent=data.a.name
   if(data.a.manage.length)el('adminLink').style.display=''
   render()
   el('status').textContent=saved?'Modificare salvată.':'Actualizat · '+date(data.now)
 }catch(e){el('status').textContent=(saved?'Salvat. ':'')+e.message}
 finally{busy=false}
}
function ask(message){
 const dialog=el('decision')
 dialog.querySelector('p').textContent=message
 dialog.returnValue='cancel'
 dialog.showModal()
 return new Promise(resolve=>{dialog.onclose=()=>resolve(dialog.returnValue==='ok')})
}
el('view').onsubmit=async e=>{
 e.preventDefault()
 const form=e.target
 if(!await ask(form.querySelector('button').textContent+'?'))return
 load({...Object.fromEntries(new FormData(form)),op:form.dataset.op,id:Number(form.dataset.id)})
}
el('view').onclick=async e=>{
 const b=e.target.closest('button[data-op]')
 if(!b)return
 const {op,id,value}=b.dataset,body={op,id:Number(id)}
 let question=b.textContent+'?'
 if(op==='rank'||op==='keep'){
   const [uid,next]=value.split('|'),m=data.scores.find(r=>r.id===uid)
   Object.assign(body,{uid,next,grade:m.rank})
   question=m.name+' · '+m.rank+' · '+b.textContent+(next?' pe Discord?':'?')
 }
 if(op==='vote')body.answer=value
 if(['vote','read'].includes(op)||await ask(question))load(body)
}
el('search').oninput=e=>{
 const q=e.target.value.toLowerCase().trim()
 for(const row of el('view').querySelectorAll('article'))row.hidden=!row.textContent.toLowerCase().includes(q)
}
el('reload').onclick=()=>load()
window.onhashchange=()=>{if(data)render()}
async function logout(){await fetch('/logout',{method:'POST'});location.href='/login'}
load()
