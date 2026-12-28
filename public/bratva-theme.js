(()=>{
const paths={
organizatie:'M3 4H21V20H3ZM7 9h10M7 14h6',
punctaj:'M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3v2a5 5 0 0 0 4 5m10-7h4v2a5 5 0 0 1-4 5M12 15v6m-5 0h10',
dashboard:'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z',
bratva:'M3 6l5 5 4-8 4 8 5-5-2 12H5ZM6 21h12',
sputnik:'M14 2 4 14h7l-1 8 10-13h-7Z',
task:'M7 5H4v16h16V5h-3M8 3h8v4H8ZM8 14l3 3 5-6',
calculator:'M5 2h14v20H5ZM8 6h8M9 11h.5m5 0h.5M9 15h.5m5 0h.5M9 19h.5m5 0h.5',
invoiri:'M3 5h18v16H3ZM7 3v5m10-5v5M3 11h18',
amenzi:'M12 3 2 21h20ZM12 10v4m0 3v.5',
locatii:'M12 22S4 14 4 10a8 8 0 1 1 16 0q0 4-8 12ZM9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
hack:'M2 4h20v14H2ZM8 22h8m-4-4v4M7 8l3 3-3 3m6 0h4',
admin:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 11l3 3 5-5',
user:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 7 0 0 1 16 0'}
for(const el of document.querySelectorAll('.sb-icon,.sb-user-icon,.hub .card-icon')){
 const url=el.closest('a')?.getAttribute('href')||'user'
 const key=Object.keys(paths).find(x=>url.includes(x))
 el.innerHTML='<svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[key]||paths.dashboard)+'"/></svg>'
}
function photo(host,url,lazy=false){
 if(!host||!url||!url.startsWith('https://cdn.discordapp.com/'))return
 const image=new Image()
 image.className='dc-photo'
 image.alt=''
 image.referrerPolicy='no-referrer'
 if(lazy)image.loading='lazy'
 image.onerror=()=>image.remove()
 image.src=url
 host.append(image)
}
async function pointBadge(info,id,org){
 if(!id||org!=='sputnik')return
 try{
   const data=await (await fetch('/points?brief=1')).json()
   const row=data.rows.find(r=>r.id===id)
   if(!row)return
   const a=document.createElement('a')
   a.href='/punctaj.html'
   a.style.cssText='display:block;color:#ff7685;margin-top:16px;font-weight:700'
   a.textContent=row.total+' p · '+row.status+' →'
   info.append(a)
 }catch{}
}
function addCard(info,id){
 const details=document.createElement('details')
 const summary=document.createElement('summary')
 summary.textContent='Buletin FiveM'
 details.append(summary)
 const area=document.createElement('div')
 details.append(area)
 let version=0,objectUrl
 function clear(){
   version++
   if(objectUrl)URL.revokeObjectURL(objectUrl)
   objectUrl=null
   area.replaceChildren()
 }
 details.ontoggle=async()=>{
   clear()
   if(!details.open||!details.isConnected)return
   const seq=version
   area.textContent='Se încarcă buletinul…'
   try{
     const response=await fetch('/fivem-card/'+encodeURIComponent(id),{cache:'no-store'})
     if(seq!==version)return
     if(!response.ok||response.redirected){
       const errors={403:'Nu ai acces la acest buletin.',404:'Mesajul original nu a fost găsit.',410:'Atașamentul a fost modificat. Reîncarcă profilul după sincronizare.',502:'Imaginea nu a putut fi descărcată de pe Discord.',503:'Botul nu a putut verifica mesajul. Verifică accesul la canal și istoricul.'}
       area.textContent=response.redirected?'Reconectează-te la panel.':(errors[response.status]||'Imagine indisponibilă.')+' ('+response.status+')'
       return
     }
     const blob=await response.blob()
     if(seq!==version)return
     const image=new Image()
     image.alt='Buletinul personajului FiveM'
     image.style.cssText='display:block;width:100%;margin-top:12px;border-radius:8px'
     image.onerror=()=>{if(seq===version)area.textContent='Imaginea primită nu poate fi afișată.'}
     objectUrl=URL.createObjectURL(blob)
     image.src=objectUrl
     area.replaceChildren(image)
   }catch{if(seq===version)area.textContent='Conexiune întreruptă. Închide și redeschide buletinul.'}
 }
 info.closest('dialog')?.addEventListener('close',clear,{once:true})
 summary.style.cssText='cursor:pointer;color:#ff8592;font-weight:700;padding:10px 0'
 info.append(details)
}
function portrait(info,url){
 if(!url)return
 const holder=document.createElement('div')
 holder.className='dc-portrait'
 info.querySelector('h2').before(holder)
 photo(holder,url)
}
const group=document.body.dataset.roster?.toLowerCase()
const avatarData=fetch('/member-avatars'+(group?'?org='+group:''),{cache:'no-store'})
 .then(r=>r.ok?r.json():{}).catch(()=>({}))
const account=document.querySelector('.sidebar .sb-user')
if(account){
 avatarData.then(data=>photo(account.querySelector('.sb-user-icon'),data.self))
 account.tabIndex=0
 account.setAttribute('role','button')
 account.setAttribute('aria-haspopup','dialog')
 account.setAttribute('aria-label','Deschide profilul meu')
 account.title='Profilul meu'
 const label=account.querySelector('.sb-user-label')
 if(label)label.textContent='Profilul meu'
 account.addEventListener('click',openMine)
 account.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();openMine()}
 })
}
async function personalPoints(sheet){
 const section=document.createElement('section')
 section.className='personal-points'
 section.innerHTML='<header><h3>Punctele mele</h3><a href="/punctaj.html">Vezi clasamentul →</a></header><div role="status">Se încarcă punctajul…</div>'
 sheet.lastElementChild.before(section)
 const box=section.lastElementChild
 try{
   const response=await fetch('/points?brief=1',{cache:'no-store'})
   if(!response.ok||response.redirected)throw Error()
   const data=await response.json()
   const row=data.rows.find(r=>r.id===data.id)
   if(!row){
     box.textContent='Punctajul va apărea după includerea în lista Sputnik.'
     return
   }
   const date=d=>d.split('-').reverse().join('.')
   const end=new Date(Date.parse(data.start)+6*86400000).toISOString().slice(0,10)
   box.innerHTML='<div class="points-week"><strong></strong><span></span></div><div class="points-goal"></div><small></small>'
   box.querySelector('strong').textContent=row.total+(row.total===1?' punct':' puncte')
   box.querySelector('span').textContent=date(data.start)+' – '+date(end)
   const goal=box.querySelector('.points-goal')
   goal.textContent=row.status
   if(row.target){
     goal.append(' · Minim '+row.min+' p · Avansare '+row.target+' p')
     const bar=document.createElement('progress')
     bar.max=row.target
     bar.value=Math.max(0,Math.min(row.total,row.target))
     bar.setAttribute('aria-label','Progres către pragul de avansare')
     goal.append(bar)
   }
   box.querySelector('small').textContent='Fond lunar · Metale '+row.counts[0]+'/4 · Sticluțe '+row.counts[1]+'/4'+(data.syncNote?' · '+data.syncNote:'')
 }catch{
   box.textContent='Punctaj indisponibil momentan. Redeschide profilul pentru a reîncerca.'
 }
}
async function personalFines(sheet){
 const section=document.createElement('section')
 section.className='personal-fines'
 section.innerHTML='<header><h3>Amenzile mele</h3><select aria-label="Filtrează amenzile mele"><option value="">Toate</option><option value="activa">Active</option><option value="platita">Achitate</option><option value="expirata">Expirate</option></select></header><div class="my-fine-summary" role="status">Se încarcă istoricul…</div><div class="my-fine-list"></div>'
 sheet.lastElementChild.before(section)
 const filter=section.querySelector('select'),summary=section.querySelector('.my-fine-summary'),list=section.querySelector('.my-fine-list')
 const money=n=>Number(n).toLocaleString('ro-RO')+' lei'
 const date=s=>String(s||'').slice(0,10).split('-').reverse().join('.')
 try{
   const res=await fetch('/amenzi-data/my',{cache:'no-store'})
   if(!res.ok)throw Error()
   const rows=await res.json()
   const active=rows.filter(a=>a.status==='activa')
   summary.textContent=rows.length?rows.length+' în istoric · '+active.length+' active · Total activ: '+money(active.reduce((sum,a)=>sum+Number(a.suma),0)):'Nu ai amenzi înregistrate.'
   filter.hidden=!rows.length
   function render(){
     list.replaceChildren()
     for(const a of rows){
       if(filter.value&&filter.value!==a.status)continue
       const item=document.createElement('article')
       const title=document.createElement('strong'),status=document.createElement('span'),reason=document.createElement('div'),detail=document.createElement('small')
       title.textContent=money(a.suma)+' · '+String(a.org).toUpperCase()+' #'+a.id
       status.className=a.status
       status.textContent=({activa:'Activă',platita:'Achitată',expirata:'Expirată'})[a.status]||'—'
       reason.textContent=a.motiv
       detail.textContent='Aplicată pe '+date(a.postedAt)+' · Termen '+date(a.termen)
       item.append(title,status,reason,detail)
       list.append(item)
     }
     if(rows.length&&!list.childElementCount)list.textContent='Nu ai amenzi cu acest status.'
   }
   filter.onchange=render
   render()
 }catch{summary.textContent='Istoricul nu a putut fi încărcat.';filter.hidden=true}
}
function careerPanel(sheet,id){
 const panel=document.createElement('section')
 panel.className='my-history'
 panel.innerHTML='<h3>Carieră</h3><div>Se încarcă…</div>'
 sheet.lastElementChild.before(panel)
 const content=panel.lastElementChild
 function add(tag,value){
   const el=document.createElement(tag);el.textContent=value;content.append(el)
 }
 fetch('/org-api/career'+(id?'?id='+encodeURIComponent(id):'')).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
   content.replaceChildren()
   add('small','În evidență din '+(data.since||'prima sincronizare')+' · istoricul începe la activarea funcției')
   for(const b of data.badges)add('strong','★ '+b.name+' · '+b.stamp)
   for(const r of data.timeline)add('article',r.stamp.replace('T',' ')+' · '+r.detail)
   if(data.tasks?.length)add('h3','Taskuri')
   for(const t of data.tasks||[])add('article',t.title+' · '+t.status)
   if(data.weeks?.length)add('h3','Punctaj săptămânal')
   for(const w of data.weeks||[])add('article',w.start+' · '+w.total+' p')
   if(!id){
     const a=document.createElement('a')
     a.href='/organizatie.html#warn';a.textContent='Avertismentele mele →';content.append(a)
   }
 }).catch(()=>{content.textContent='Carieră indisponibilă momentan.'})
 return panel
}
function profileSections(sheet){
 careerPanel(sheet)
 const history=document.createElement('section')
 history.className='my-history'
 history.innerHTML='<h3>Învoirile mele</h3><div role="status">Se încarcă…</div>'
 sheet.lastElementChild.before(history)
 const menu=document.createElement('nav')
 menu.className='profile-menu'
 menu.setAttribute('aria-label','Secțiuni profil')
 const panels=[...sheet.children].filter(el=>el.matches('.profile-columns,.personal-fines,.personal-points,.my-history'))
 for(const panel of panels){
   const b=document.createElement('button')
   b.textContent=panel.querySelector('h3')?.textContent||'Profil și prezențe'
   b.onclick=()=>{
     panels.forEach((p,i)=>{
       p.hidden=p!==panel
       menu.children[i].setAttribute('aria-pressed',String(p===panel))
     })
     sheet.scrollTop=0
     if(panel===history&&!history.dataset.loaded)loadHistory()
   }
   menu.append(b)
 }
 sheet.prepend(menu)
 menu.firstElementChild.click()
 async function loadHistory(){
   const list=history.lastElementChild
   history.dataset.loaded='1'
   try{
     const [me,rows]=await Promise.all(['/me','/invoiri'].map(async url=>{
       const r=await fetch(url,{cache:'no-store'})
       if(!r.ok||r.redirected)throw Error()
       return r.json()
     }))
     const own=rows.filter(r=>r.userId===me.id)
     list.textContent=own.length?'':'Nu ai învoiri în această facțiune.'
     const date=d=>d.split('-').reverse().join('.')
     for(const r of own){
       const entry=document.createElement('article'),note=document.createElement('small')
       entry.textContent=date(r.startDate)+' '+(r.startTime||r.ora||'')+' → '+date(r.endDate)+' '+(r.endTime||'')
       note.textContent=(r.activa?'Activă · ':'')+(r.motiv||'Fără motiv completat')
       entry.append(note);list.append(entry)
     }
   }catch{delete history.dataset.loaded;list.textContent='Istoricul este indisponibil momentan.'}
 }
}
async function openMine(){
 if(document.getElementById('myProfile'))return
 const sheet=document.createElement('dialog')
 sheet.className='member-sheet with-calendar my-profile'
 sheet.id='myProfile'
 sheet.setAttribute('aria-label','Profilul meu')
 sheet.innerHTML='<div class="profile-columns"><section class="profile-data"><div class="eyebrow">Profilul meu</div><h2>Se încarcă…</h2></section><section class="zone-cal"></section></div><button type="button">Închide</button>'
 const info=sheet.querySelector('.profile-data'),cal=sheet.querySelector('.zone-cal')
 sheet.querySelector('button').onclick=()=>sheet.close()
 sheet.onclose=()=>{sheet.remove();account.focus()}
 document.body.append(sheet)
 sheet.showModal()
 try{
   const res=await fetch('/my-profile',{cache:'no-store'})
   if(!res.ok||res.redirected)throw Error()
   const data=await res.json()
   if(!sheet.open)return
   if(data.org==='sputnik')personalPoints(sheet)
   personalFines(sheet)
   profileSections(sheet)
   portrait(info,data.avatar)
   info.querySelector('h2').textContent=data.name||'Membru'
   const fields=[['Organizație',({bratva:'Bratva',sputnik:'Sputnik',service:'Service'})[data.org]||'Fără organizație'],['Grad',data.rank],['CNP FiveM',data.cnp],['Telefon',data.phone]]
   if(data.discordName)fields.push(['Discord',data.discordName])
   if(data.siteManager&&data.rank!=='Manager Site')fields.push(['Acces','Manager Site'])
   for(const [key,value] of fields){
     const line=document.createElement('p'),v=document.createElement('b')
     v.textContent=value||'—'
     line.append(key,v)
     info.append(line)
   }
   if(data.hasCard)addCard(info,data.attendanceId)
   if(data.attendanceId)calendar(cal,data.attendanceId,data.org)
   else{
     cal.innerHTML='<div class="eyebrow">Prezențe</div><div class="cal-status"></div>'
     cal.lastElementChild.textContent=data.org==='service'?'Prezențele de zonă sunt disponibile pentru Bratva și Sputnik.':'Calendarul este disponibil după includerea în tabelul Bratva sau Sputnik.'
   }
 }catch{
   info.querySelector('h2').textContent='Profil indisponibil'
   cal.textContent='Verifică sesiunea și redeschide profilul.'
 }
}
const tbody=document.querySelector('[data-roster] #tableBody')
if(!tbody)return
const read=cell=>cell?.querySelector('input,select')?.value??cell?.textContent.trim()??''
function calendar(box,id,org){
 const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'})
 const today=clock.format(new Date())
 let [year,month]=today.split('-').map(Number)
 let version=0
 box.innerHTML='<div class="eyebrow">Prezență zonă</div><div class="cal-controls"><button type="button" aria-label="Luna anterioară">‹</button><select aria-label="Lună"></select><select aria-label="An"></select><button type="button" aria-label="Luna următoare">›</button></div><div class="cal-grid"></div><div class="cal-key"><span class="present">Prezent</span><span class="absent">Absent</span><span class="leave">Învoire</span><span>Fără date</span></div><div class="cal-status" role="status"></div>'
 {
   const stats=document.createElement('div')
   stats.className='my-totals'
   stats.innerHTML='<div><strong data-count="present">—</strong>Prezențe</div><div><strong data-count="absent">—</strong>Absențe</div><div><strong data-count="leave">—</strong>Învoiri</div>'
   box.querySelector('.cal-controls').after(stats)
 }
 const [months,years]=box.querySelectorAll('select')
 const [prev,next]=box.querySelectorAll('button')
 const grid=box.querySelector('.cal-grid'),note=box.querySelector('.cal-status')
 for(let m=1;m<=12;m++)months.add(new Option(new Date(2024,m-1,1).toLocaleString('ro-RO',{month:'long'}),m))
 const max=year+1
 for(let y=max;y>=2015;y--)years.add(new Option(y,y))
 const labels={present:'Prezent',absent:'Absent',leave:'Învoire'}
 function render(key,days,loaded=false){
   for(const count of box.querySelectorAll('[data-count]')){
     count.textContent=loaded?Object.values(days).filter(value=>value===count.dataset.count).length:'—'
   }
   const attended=Object.values(days).filter(v=>v==='present').length
   const recorded=attended+Object.values(days).filter(v=>v==='absent').length
   let ratio=box.querySelector('.attendance-ratio')
   if(!ratio){
     ratio=document.createElement('div')
     ratio.className='attendance-ratio'
     grid.before(ratio)
   }
   ratio.textContent=recorded?'Prezență lunară · '+Math.round(attended*100/recorded)+'% din '+recorded+' zile cu prezență sau absență':''
   grid.replaceChildren()
   for(const name of ['Lu','Ma','Mi','Jo','Vi','Sâ','Du']){
     const el=document.createElement('span');el.textContent=name;grid.append(el)
   }
   for(let d=1;d<=new Date(year,month,0).getDate();d++){
     const date=key+'-'+String(d).padStart(2,'0')
     const el=document.createElement('time')
     if(d===1)el.style.gridColumnStart=1+(new Date(year,month-1,1).getDay()+6)%7
     if(date===today)el.setAttribute('aria-current','date')
     const state=days[date]
     el.dateTime=date
     el.textContent=d
     if(labels[state])el.className=state
     el.title=date+' · '+(labels[state]||'Fără date')
     el.setAttribute('aria-label',el.title)
     grid.append(el)
   }
 }
 async function load(delta=0,background=false){
   const date=new Date(year,month-1+delta,1)
   year=date.getFullYear();month=date.getMonth()+1
   months.value=month;years.value=year
   prev.disabled=year===2015&&month===1
   next.disabled=year===max&&month===12
   const seq=++version,key=year+'-'+String(month).padStart(2,'0')
   if(!background)render(key,{})
   if(!id){note.textContent='Membrul nu are un cont Discord asociat.';return}
   if(!background)note.textContent='Se verifică listele…'
   try{
     const res=await fetch('/zone-calendar?'+new URLSearchParams({id,org,month:key}),{cache:'no-store'})
     if(!res.ok)throw Error()
     const data=await res.json()
     if(seq!==version)return
     render(key,data.days,!data.note||Object.keys(data.days).length>0)
     note.textContent=data.note||(!Object.keys(data.days).length?'Nu există date pentru această lună.':'')
   }catch{if(seq===version)note.textContent='Calendar indisponibil. Redeschide fișa pentru a reîncerca.'}
 }
 prev.onclick=()=>load(-1);next.onclick=()=>load(1)
 months.onchange=years.onchange=()=>{month=+months.value;year=+years.value;load()}
 load()
 if(id){
   const timer=setInterval(()=>{if(!document.hidden)load(0,true)},15000)
   box.closest('dialog').addEventListener('close',()=>{clearInterval(timer);version++},{once:true})
 }
}
function profile(row){
 const sheet=document.createElement('dialog')
 sheet.className='member-sheet'
 sheet.setAttribute('aria-label','Fișă membru')
 sheet.innerHTML='<div class="eyebrow">Fișă membru</div><h2></h2>'
 sheet.querySelector('h2').textContent=read(row.cells[1])
 for(const [label,value] of [['Organizație',document.body.dataset.roster],['Grad',read(row.querySelector('.grade-select,.grade-text')?.closest('td'))],['CNP FiveM',read(row.cells[2])],['Telefon',read(row.cells[3])],['Sursă',row.dataset.discordId?'Discord':'Manual']]){
   const line=document.createElement('p'),v=document.createElement('b')
   v.textContent=value||'—'
   line.append(label,v)
   sheet.append(line)
 }
 const columns=document.createElement('div'),info=document.createElement('section'),cal=document.createElement('section')
 columns.className='profile-columns'
 info.className='profile-data'
 cal.className='zone-cal'
 info.append(...sheet.childNodes)
 pointBadge(info,row.dataset.discordId,document.body.dataset.roster.toLowerCase())
 avatarData.then(data=>{
   const id=row.dataset.discordId
   portrait(info,data.avatars?.[id])
   if(data.cards?.includes(id))addCard(info,id)
 })
 columns.append(info,cal)
 sheet.classList.add('with-calendar')
 sheet.append(columns)
 calendar(cal,row.dataset.discordId,document.body.dataset.roster.toLowerCase())
 const close=document.createElement('button')
 close.textContent='Închide'
 close.onclick=()=>sheet.close()
 sheet.append(close)
 if(row.dataset.discordId){
   const details=document.createElement('details')
   details.className='member-career'
   details.innerHTML='<summary>Carieră și insigne</summary>'
   close.before(details)
   details.ontoggle=()=>{
     if(details.open&&!details.querySelector('section'))details.append(careerPanel(sheet,row.dataset.discordId))
   }
 }
 sheet.onclose=()=>sheet.remove()
 document.body.append(sheet)
 sheet.showModal()
}
function badges(){
 for(const row of tbody.querySelectorAll('tr[data-discord-id]')){
   const name=read(row.cells[1])
   if(!name||name==='—'||row.querySelector('.member-badge'))continue
   const badge=document.createElement('button')
   badge.className='member-badge'
   badge.type='button'
   badge.title='Fișa lui '+name
   badge.setAttribute('aria-label',badge.title)
   badge.textContent=name.split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join('').toUpperCase()
   if(row.dataset.discordId)avatarData.then(data=>photo(badge,data.avatars?.[row.dataset.discordId],true))
   badge.onclick=()=>profile(row)
   row.cells[0].prepend(badge)
 }
}
new MutationObserver(badges).observe(tbody,{childList:true})
badges()
})()