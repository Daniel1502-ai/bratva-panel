const app=document.querySelector('#app'),toast=document.querySelector('#toast')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>'$'+n.toLocaleString('ro-RO')
const date=s=>s.slice(0,10).split('-').reverse().join('.')+' '+s.slice(11)
const svg=d=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
const brand='<div class="brand">'+svg('M12 2 3 7v10l9 5 9-5V7ZM7 15l5-5a3 3 0 0 1 4-4l-2 2 2 2 2-2a3.5 3.5 0 0 1-4 4l-5 5Z')+'<div>SERVICE<small>ATELIER AUTO</small></div></div>'
const car='<svg class="blueprint" viewBox="0 0 460 214" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><defs><pattern id="grid" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M0 23V0H23" opacity=".16"/></pattern></defs><rect width="460" height="214" fill="url(#grid)"/><path d="M10 166H450M54 38v149m341-149v149M70 46h310M38 138l6-27 53-11 60-44q50-13 123-3l62 39 61 14 17 20v20l-14 4h-29a37 37 0 0 0-73 0H142a37 37 0 0 0-73 0l-28-3Z M120 97l43-34 51-5v36ZM224 58l52 3 48 31-100 2ZM120 99l5 8 268-7m-171 0 1 40m-81-1h161m-100-30h-17m123 0h-17m89 0 22 4 9 10h-23ZM42 117h29l-9 9H41"/><circle cx="106" cy="139" r="27"/><circle cx="106" cy="139" r="15"/><circle cx="340" cy="139" r="27"/><circle cx="340" cy="139" r="15"/></svg>'
function themeButton(){
 const dark=document.documentElement.dataset.theme==='dark'
 return '<button type="button" id="theme" aria-label="Mod întunecat" aria-pressed="'+dark+'">'+(dark?'☀ Mod luminos':'☾ Mod întunecat')+'</button>'
}
const pages={
 panel:['Acasă','M3 10 12 3l9 7v11h-7v-7h-4v7H3Z'],
 evidenta:['Echipă','M3 21v-2a6 6 0 0 1 12 0v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M17 4q6 3 0 7m0 3q5 1 4 7'],
 pontaje:['Pontaje','M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2'],
 invoiri:['Învoiri','M3 5h18v16H3ZM7 3v5m10-5v5M3 11h18'],
 amenzi:['Amenzi','M12 3 2 21h20ZM12 10v4m0 3v.5'],
 demisii:['Demisii','M5 3h10l4 4v14H5ZM14 3v6h5M9 13h6m-6 4h4'],
 admin:['Administrare','M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6'],
 profil:['Profilul meu','']
}
let page=location.pathname.split('service-').pop().replace('.html','')
if(page==='dashboard')page='panel'
let data,me,staff,active,openFines,busy=false,timer
function say(msg){clearTimeout(timer);toast.textContent=msg;toast.hidden=false;timer=setTimeout(()=>toast.hidden=true,5000)}
function login(){
 const q=new URLSearchParams(location.search)
 const error={resigned:'Demisia a fost aprobată. Accesul la Service s-a încheiat.',role:'Ai nevoie de un grad Service pe serverul Discord.',state:'Autorizarea a expirat. Reîncearcă.',discord:'Nu am putut verifica rolurile Discord. Reîncearcă.'}[q.get('error')]
 app.className='auth'
 app.innerHTML='<section><div class="row">'+brand+themeButton()+'</div><div class="box"><span class="eyebrow">Acces personal</span>'+
 (q.has('cnp')?'<h1>Profil Service</h1><p>Introdu CNP-ul personajului FiveM. Vei face acest pas o singură dată.</p><form data-form="cnp"><label>CNP FiveM<input name="cnp" inputmode="numeric" pattern="[1-9][0-9]{0,11}" maxlength="12" required autofocus></label><button class="primary">Finalizează profilul</button></form><a href="/auth/service">Schimbă contul Discord</a>':'<h1>Intră în atelier</h1><p>Conectează-te cu Discord pentru a vedea echipa, orele lucrate și învoirile.</p>'+(error?'<p role="alert">'+error+'</p>':'')+'<a class="button primary" href="/auth/service">Continuă cu Discord →</a>')+
 '</div><a class="back" href="/">← Înapoi la selecție</a></section>'
}
const link=(k,t,cls='')=>'<a class="'+cls+'" data-page="'+k+'" href="/service-'+k+'">'+t+'</a>'
const face=m=>m.avatar?'<img loading="lazy" decoding="async" class="face" alt="" src="'+esc(m.avatar)+'">':'<span class="face">'+esc(m.name[0])+'</span>'
const person=m=>'<div class="person">'+face(m)+'<div><b>'+esc(m.name)+'</b><small>'+esc(m.rank)+'</small></div></div>'
const pill=(v,c='')=>'<span class="pill '+c+'">'+esc(v)+'</span>'
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td class="'+(heads[i]==='Motiv'?'note':'')+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length?'':'<p style="padding:18px">Nicio înregistrare.</p>')
const metric=(k,title,val,sub)=>link(k,'<span>'+title+'</span><strong>'+esc(val)+'</strong><small>'+esc(sub)+'</small>','metric')
const box=(title,body,extra='')=>'<section class="box"><div class="row"><h2>'+title+'</h2>'+extra+'</div>'+body+'</section>'
const filter='<input id="filter" type="search" aria-label="Caută în tabel" placeholder="Caută în tabel…">'
const action=(a,id,label)=>'<button data-action="'+a+'" data-id="'+id+'" class="'+(a==='paid'||a==='approve'?'':'danger')+'">'+label+'</button>'
const input=(label,name,type,attrs='')=>'<label>'+label+'<input type="'+type+'" name="'+name+'" '+attrs+' required></label>'
const edit=(m,k)=>k==='hours'?'<div class="inline"><input aria-label="Ore '+esc(m.name)+'" data-hour="'+m.id+'" type="number" step="0.01" min="0" max="10000" required value="'+m.hours+'"><small role="status"></small></div>':'<form class="inline" data-form="'+k+'" data-uid="'+m.id+'"><input aria-label="'+(k==='phone'?'Telefon':'Ore')+'" name="'+k+'" '+(k==='phone'?'type="tel" inputmode="numeric" pattern="[0-9]{0,15}"':'required type="number" step="0.01" min="0" max="10000"')+' value="'+esc(m[k])+'"><button>Salvează</button></form>'
function setup(){
 active=new Set(data.leaves.filter(l=>l.start<=data.now&&data.now<l.finish).map(l=>l.uid))
 openFines=data.fines.filter(f=>!f.paid)
 const sorted=[...data.staff].filter(m=>m.hours>0).sort((a,b)=>b.hours-a.hours)
 const positions=new Map(sorted.map((m,i)=>[m.id,i]))
 staff=data.staff.map(m=>{
   const pos=positions.get(m.id)??-1,bonus=[1000000,800000,600000,400000,200000][pos]||0,base=m.hours>=25?500000:0
   return {...m,bonus,base,total:bonus+base}
 })
 me=staff.find(m=>m.id===data.id)
}
function resignations(){
 const rows=data.resignations||[]
 const state={pending:'În așteptare',withdrawn:'Retrasă',approved:'Aprobată',rejected:'Respinsă'}
 const results={requested:'Kick neconfirmat · verifică Discord',unknown:'Rezultat incert · verifică Discord',failed:'Kick eșuat · verifică Discord',permission:'Kick refuzat · verifică permisiunea și ierarhia botului',missing:'Membru sau server negăsit',done:'Kick efectuat'}
 const pending=rows.some(r=>r.state==='pending')
 const form=data.director?box('Decizii director','<p>Aprobarea închide accesul la Service și scoate angajatul din echipă. Opțiunea de kick îl elimină de pe întregul server Discord, inclusiv din celelalte facțiuni. Istoricul se păstrează.</p>'):
 pending?box('Cerere trimisă','<p>Poți retrage cererea până la decizia directorului.</p>'):
 box('Cerere de demisie','<p>După aprobare pierzi accesul la Service. Directorul poate decide și eliminarea ta de pe întregul server Discord, inclusiv din celelalte facțiuni.</p><form class="grid" data-form="resign"><label>Motivul demisiei<input name="reason" maxlength="500" required placeholder="Scrie motivul…"></label><button class="primary">Trimite cererea</button></form>')
 return form+box(data.director?'Cereri de demisie':'Cererile mele',table(['Angajat','Depusă','Motiv','Status','Decizie','Acțiuni'],rows.map(r=>{
   const buttons=r.state!=='pending'?'—':data.director?'<div class="inline">'+action('approve',r.id,'Aprobă')+action('kick',r.id,'Aprobă și dă kick')+action('reject',r.id,'Respinge')+'</div>':action('withdraw',r.id,'Retrage')
   return [esc(r.name)+'<small>'+esc(r.grade)+'</small>',date(r.created),esc(r.reason),pill(state[r.state],r.state==='pending'?'warn':r.state==='approved'?'ok':'')+(results[r.kick]?'<small>'+results[r.kick]+'</small>':''),r.reviewed?esc(r.reviewer)+'<small>'+date(r.reviewed)+'</small>':'—',buttons]
 })),filter)
}
function content(){
 if(page==='demisii')return resignations()
 const {director,leaves,fines,now}=data
 const day=now.slice(0,10)
 const ranked=[...staff].sort((a,b)=>b.hours-a.hours)
 const metrics='<div class="metrics">'+metric('evidenta','Echipă',staff.length,'Angajați în Discord')+metric('pontaje','Pontajul meu',me.hours+' h',me.hours>=25?'Prag atins':'Prag de bază · 25 h')+metric('invoiri','Învoiți acum',active.size,'Învoirile echipei')+metric('amenzi',director?'Amenzi active':'Amenzile mele',openFines.length,'Restant · '+money(openFines.reduce((n,f)=>n+f.amount,0)))+'</div>'
 if(page==='panel')return '<section class="welcome">'+car+'<div><span class="eyebrow">'+esc(me.rank)+'</span><h2>Salut, '+esc(me.name)+'!</h2><p>Salariu estimat · '+money(me.total)+'</p>'+link('profil','Profilul meu →','button')+'</div></section>'+metrics+
 box('Top pontaje',table(['Loc','Angajat','Ore','Bonus'],ranked.filter(m=>m.hours>0).slice(0,5).map((m,i)=>[i+1,person(m),m.hours+' h',money(m.bonus)])),link('pontaje','Toate pontajele →','button'))
 if(page==='profil')return box('Date personale',person(me)+'<p>CNP FiveM · '+esc(me.cnp)+'</p><p>Telefon în joc</p>'+edit(me,'phone'))+metrics+box('Salariul meu','<p>Bază '+money(me.base)+' + bonus '+money(me.bonus)+' = <b>'+money(me.total)+'</b></p><progress value="'+me.hours+'" max="25"></progress>')
 if(page==='evidenta')return box('Personal · '+staff.length,(data.contactNote?'<p role="status">'+esc(data.contactNote)+'</p>':'')+table(['Nume și prenume','CNP FiveM','Telefon','Pontaj','Învoire'],staff.map(m=>[person(m),esc(m.cnp||'—'),director?edit(m,'phone'):esc(m.phone||'—'),m.hours+' h',active.has(m.id)?pill('Învoit','warn'):'—'])),filter)
 if(page==='pontaje')return box('Ore și salarii','<p>Orele se salvează automat. Salariu de bază de $500.000 la 25 h. Primii cinci angajați cu ore înregistrate primesc bonus de clasament.</p>'+table(['Loc','Angajat','Ore','Bază','Bonus','Total'],ranked.map((m,i)=>[m.hours?i+1:'—',person(m),director?edit(m,'hours'):m.hours+' h',money(m.base),money(m.bonus),'<b>'+money(m.total)+'</b>'])),filter)
 if(page==='invoiri')return box('Învoire nouă','<form data-form="leave" class="grid">'+input('Început · ora României','start','datetime-local','value="'+now+'"')+input('Sfârșit','finish','datetime-local')+'<label>Motiv opțional<input name="reason" maxlength="300"></label><button class="primary">Postează</button></form>')+
 box('Învoiri · ultimele 90 de zile și programări',table(['Angajat','Început','Sfârșit','Status','Motiv',''],leaves.map(l=>[esc(l.name),date(l.start),date(l.finish),l.finish<=now?pill('Expirată'):l.start>now?pill('Programată','warn'):pill('Activă','ok'),esc(l.reason||'—'),director||l.uid===me.id?action('cancel',l.id,'Anulează'):''])),filter)
 if(page==='amenzi')return (director?box('Amendă nouă','<form data-form="fine" class="grid"><label>Angajat<select name="uid" required><option value="">Selectează</option>'+staff.map(m=>'<option value="'+m.id+'">'+esc(m.name)+' · '+esc(m.cnp)+'</option>').join('')+'</select></label>'+input('Sumă ($)','amount','number','min="1"')+input('Scadență','due','date','min="'+day+'"')+input('Motiv','reason','text','maxlength="300"')+'<button class="primary">Aplică amendă</button></form>'):'')+
 box(director?'Registru amenzi':'Amenzile mele',table(['Angajat','Sumă','Scadență','Motiv','Status','Emisă de',''],fines.map(f=>[esc(f.name),money(f.amount),date(f.due),esc(f.reason),f.paid?pill('Achitată','ok'):pill(f.due<day?'Restantă':'Activă','warn'),esc(f.author),director?(!f.paid?action('paid',f.id,'Achitată')+' ':'')+action('remove',f.id,'Șterge'):''])),filter)
 if(page==='admin'&&director)return box('Roluri Discord','<p>Gradele se modifică pe Discord. Accesul de administrare revine directorului.</p>'+data.ranks.map(r=>'<p>'+r+' · '+(data.missing.includes(r)?pill('Rol negăsit','warn'):pill(staff.filter(m=>m.rank===r).length+' membri','ok'))+'</p>').join(''))+box('Ultimele 50 de modificări',table(['Data','Autor','Acțiune'],data.log.map(r=>[date(r.created),esc(r.actor),esc(r.action)])),filter)
 return ''
}
function render(){
 app.className=""
 if(!pages[page]||page==='admin'&&!data.director)page='panel'
 document.title=pages[page][0]+' · Service'
 app.innerHTML='<aside>'+brand+'<nav>'+Object.entries(pages).filter(([k])=>k!=='profil'&&(k!=='admin'||data.director)).map(([k,[title,d]])=>link(k,svg(d)+title+(k==='demisii'&&data.director&&data.resignations?.some(r=>r.state==='pending')?'<em>'+data.resignations.filter(r=>r.state==='pending').length+'</em>':k==='amenzi'&&openFines.length?'<em>'+openFines.length+'</em>':''),page===k?'selected':'')).join('')+'</nav><footer>'+link('profil',person(me),'profile')+'<button id="logout">Deconectare</button></footer></aside><div class="content"><header><div><span class="eyebrow">Service auto · '+date(data.now)+'</span><h1>'+pages[page][0]+'</h1></div><div class="row">'+themeButton()+'<button id="reload">↻ Actualizează</button></div></header>'+content()+'</div>'
}
async function request(path,body){
 const res=await fetch('/atelier/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 if(res.status===410){
   app.replaceChildren()
   location.replace('/service-login?error=resigned')
   throw Error('Acces Service încheiat.')
 }
 if(res.status===401||res.status===428||res.status===403&&path==='data'){
   location.replace('/service-login'+(res.status===428?'?cnp=1':res.status===403?'?error=role':''))
   throw Error('Verifică autentificarea.')
 }
 if(!res.ok)throw Error(res.status===403?'Nu ai acces la această operațiune.':await res.text())
 return res.status===204?null:res.json()
}
async function load(change){
 if(busy)return
 generation++
 busy=true
 const top=window.scrollY
 let saved=false
 try{
   if(change){await request(change.resignation?'resign':'change',change);saved=true}
   const next=await request('data')
   if(drafts.size)return
   data=next
   lastLoad=Date.now();setup();render()
   window.scrollTo(0,top)
   if(change){
     const result=change.action==='kick'?data.resignations.find(r=>r.id===change.id)?.kick:null
     say(result?(result==='done'?'Demisie aprobată. Kick efectuat.':'Accesul Service a fost retras. Verifică rezultatul Discord în tabel.'):'Modificare salvată.')
   }
 }catch(err){
   if(!data)app.innerHTML='<div class="auth"><section><div class="box"><h2>Atelier indisponibil</h2><p>Verifică sesiunea și conexiunea Discord.</p><button id="reload">Reîncearcă</button><a href="/auth/service">Conectare Discord</a></div></section></div>'
   say(saved?'Salvat. Actualizează lista pentru a vedea schimbarea.':err.message)
 }finally{busy=false}
}
const drafts=new Map()
let generation=0,polling=false
const editing=()=>document.activeElement?.matches('[data-hour],#filter')
function repaintHours(rebuild=false){
 if(page!=='pontaje')return
 const ranked=[...staff].sort((a,b)=>b.hours-a.hours)
 const byId=new Map(ranked.map((m,i)=>[m.id,{m,i}]))
 for(const input of app.querySelectorAll('[data-hour]')){
   if(!byId.has(input.dataset.hour))continue
   const {m,i}=byId.get(input.dataset.hour)
   const cells=input.closest('tr').cells
   cells[0].textContent=m.hours?i+1:'—'
   cells[3].textContent=money(m.base)
   cells[4].textContent=money(m.bonus)
   cells[5].firstElementChild.textContent=money(m.total)
 }
 if(!editing()&&!drafts.size){
   if(!rebuild){
     const rows=[...app.querySelectorAll('[data-hour]')].map(input=>({tr:input.closest('tr'),pos:byId.get(input.dataset.hour).i}))
     rows.sort((a,b)=>a.pos-b.pos).forEach(({tr})=>tr.parentNode.append(tr))
     return
   }
   const scroll=app.querySelector('.scroll')
   const left=scroll.scrollLeft,top=window.scrollY
   const filter=document.getElementById('filter').value
   render()
   const field=document.getElementById('filter')
   field.value=filter
   field.dispatchEvent(new Event('input',{bubbles:true}))
   app.querySelector('.scroll').scrollLeft=left
   window.scrollTo(0,top)
 }
}
function queueHour(input,delay){
 const id=input.dataset.hour
 generation++
 const draft=drafts.get(id)||{input,id}
 drafts.set(id,draft)
 clearTimeout(draft.timer)
 draft.version=generation
 draft.valid=input.validity.valid&&input.value!==''
 const status=input.nextElementSibling
 status.textContent=draft.valid?'În așteptare…':'Verifică orele'
 if(draft.valid)draft.timer=setTimeout(()=>saveHour(draft),delay)
}
function saveHour(d){
 if(d.running)return d.promise
 if(!d.valid||drafts.get(d.id)!==d)return
 d.promise=commitHour(d)
 return d.promise
}
async function commitHour(d){
 const row=data.staff.find(m=>m.id===d.id)
 const version=d.version,hours=Number(d.input.value),status=d.input.nextElementSibling
 d.running=true
 status.textContent='Se salvează…'
 try{
   if(hours!==row.hours||d.uncertain){
     const result=await request('change',{action:'hours',uid:d.id,hours,revision:row.revision})
     d.uncertain=false
     row.hours=result?.hours??hours
     row.revision=result?.revision??(row.revision+1)
     setup()
   }
   if(version===d.version){
     drafts.delete(d.id)
     status.textContent='✓ Salvat'
   }
   repaintHours()
 }catch(err){
   d.uncertain=true
   status.textContent='Nesalvat'
   say(err.message+' Enter pentru a reîncerca sau Actualizează pentru a reciti pontajul.')
 }finally{
   d.running=false
   if(version!==d.version&&d.valid)return saveHour(d)
 }
}
app.addEventListener('focusout',e=>{
 if(!e.target.dataset.hour)return
 const d=drafts.get(e.target.dataset.hour)
 if(d&&d.valid&&d.input.nextElementSibling.textContent!=='Nesalvat'){
   clearTimeout(d.timer);saveHour(d)
 }
 setTimeout(()=>{if(!drafts.size&&!editing())repaintHours()},250)
})
app.addEventListener('keydown',e=>{
 if(e.target.dataset.hour&&e.key==='Enter'){
   e.preventDefault()
   queueHour(e.target,0)
 }
})
window.addEventListener('beforeunload',e=>{
 if(drafts.size){e.preventDefault();e.returnValue=''}
})
async function refreshHours(){
 if(page!=='pontaje'||!data||document.hidden||busy||polling||drafts.size||editing())return
 const stamp=generation
 polling=true
 try{
   const next=await request('data')
   if(page!=='pontaje'||busy||drafts.size||editing()||generation!==stamp)return
   if(JSON.stringify(data.staff)!==JSON.stringify(next.staff)||data.director!==next.director){
     data=next;setup();repaintHours(true)
   }
   lastLoad=Date.now()
 }catch{say('Actualizare amânată. Verifică conexiunea.')}
 finally{polling=false}
}
setInterval(refreshHours,20000)
document.addEventListener('visibilitychange',refreshHours)
app.addEventListener('input',e=>{
 if(e.target.dataset.hour){queueHour(e.target,800);return}
 if(e.target.id!=='filter')return
 const q=e.target.value.toLowerCase().trim()
 for(const tr of app.querySelectorAll('tbody tr'))tr.hidden=!(tr.textContent+' '+(tr.querySelector('input')?.value||'')).toLowerCase().includes(q)
})
app.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target,action=form.dataset.form
 const values=Object.fromEntries(new FormData(form))
 const button=form.querySelector('button')
 button.disabled=true
 try{
   if(action==='cnp'){await request('cnp',values);location.replace('/service-panel');return}
   if(action==='resign'){
     if(confirm('Trimiți cererea de demisie către Director Service?'))await load({resignation:true,action:'submit',reason:values.reason})
     return
   }
   if(form.dataset.uid){values.uid=form.dataset.uid;values.revision=staff.find(m=>m.id===values.uid).revision}
   if(action==='hours')values.hours=Number(values.hours)
   if(action==='fine'){
     values.amount=Number(values.amount)
     if(!confirm('Aplici amenda de '+money(values.amount)+' pentru '+staff.find(m=>m.id===values.uid).name+'?'))return
   }
   await load({action,...values})
 }catch(err){say(err.message)}
 finally{button.disabled=false}
})
app.addEventListener('click',async e=>{
 const el=e.target.closest('a,button')
 if(!el)return
 if(el.id==='theme'){
   const root=document.documentElement
   const dark=root.dataset.theme!=='dark'
   root.dataset.theme=dark?'dark':'light'
   try{localStorage.setItem('service.theme',root.dataset.theme)}catch{}
   el.textContent=dark?'☀ Mod luminos':'☾ Mod întunecat'
   el.setAttribute('aria-pressed',String(dark))
   return
 }
 if(drafts.size&&(el.id==='logout'||el.id==='reload'||el.dataset.page)){
   e.preventDefault()
   await Promise.all([...drafts.values()].map(saveHour))
   if(drafts.size){
     if(el.id!=='reload'||!confirm('Renunți la orele nesalvate și reîncarci tabelul?'))return
     drafts.clear()
   }
 }
 if(el.id==='logout'){await fetch('/logout',{method:'POST'});location.replace('/service-login')}
 if(el.id==='reload')load()
 if(['withdraw','reject','approve','kick'].includes(el.dataset.action)){
   const id=Number(el.dataset.id),action=el.dataset.action
   const r=data.resignations.find(item=>item.id===id)
   if(!r||busy)return
   if(!confirm(el.textContent+' · '+r.name+' ('+r.uid+')?'))return
   if(action==='kick'&&!confirm('ATENȚIE! '+r.name+' ('+r.uid+') va fi eliminat de pe ÎNTREGUL server Discord, inclusiv din Bratva sau Sputnik dacă are aceste roluri. Confirmi kick-ul?'))return
   await load({resignation:true,action,id,confirmUid:action==='kick'?r.uid:undefined})
   return
 }
 if(el.dataset.action&&confirm(el.textContent+' · confirmi operațiunea?'))load({action:el.dataset.action,id:Number(el.dataset.id)})
 if(el.dataset.page&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
   e.preventDefault()
   if(busy)return
   page=el.dataset.page
   history.pushState({page},'',el.href)
   render();window.scrollTo(0,0)
   if(page==='demisii'||Date.now()-lastLoad>45000)load()
 }
})
let lastLoad=0
window.onpopstate=()=>{if(drafts.size){history.pushState({},'','/service-pontaje');say('Verifică orele nesalvate.');return}if(data){page=location.pathname.split('service-').pop().replace('.html','');render()}}
if(page==='login')login()
else load()
setInterval(()=>{
 if(!document.hidden&&data&&!data.director&&page!=='login')request('session').catch(()=>{})
},30000)
