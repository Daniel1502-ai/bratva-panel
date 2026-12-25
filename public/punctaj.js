const el=id=>document.getElementById(id)
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let data,tab='Clasament',busy=false
async function logout(){await fetch('/logout',{method:'POST'});location.href='/'}
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length?'':'<p>Nu există înregistrări pentru această selecție.</p>')
function render(){
 const {id,rows,can,admin,entries,start,selected,labels}=data
 const now=start===selected
 const mine=rows.find(m=>m.id===id)
 const pending=entries.filter(e=>e.state==='pending')
 const tile=(title,value,detail,ratio)=>'<section class="box"><small>'+title+'</small><strong>'+esc(value)+'</strong>'+esc(detail)+(ratio==null?'':'<progress max="1" value="'+Math.max(0,Math.min(1,ratio))+'"></progress>')+'</section>'
 el('stats').innerHTML=mine?tile('Punctajul meu · '+mine.rank,mine.total+' p',mine.status)+tile('Menținere',mine.min?mine.min+' p':'Scutit',mine.days+' zile de învoire',mine.min?mine.total/mine.min:null)+tile('Avansare',mine.target?mine.target+' p':'—',mine.target?Math.max(0,mine.target-mine.total)+' p rămase':'Knyaz',mine.target?mine.total/mine.target:null)+tile('Fond lunar',mine.counts[0]+'/4 · '+mine.counts[1]+'/4','Metale · Sticluțe'):tile('Efectiv',rows.length,'Membri Sputnik')+tile('Eligibili',rows.filter(r=>r.status==='Eligibil').length,'Pentru task de avansare')+tile('Sub minim',rows.filter(r=>r.status==='Sub minim').length,'Săptămâna selectată')
 const tabs=['Clasament','Fond','Istoric']
 if(can&&now)tabs.push('Validări')
 if(admin&&now)tabs.push('Administrare')
 if(!tabs.includes(tab))tab=tabs[0]
 el('tabs').innerHTML=tabs.map(t=>'<button data-tab="'+t+'" class="'+(tab===t?'active':'')+'">'+t+(t==='Validări'?' · '+pending.length:'')+'</button>').join('')
 const matches=s=>s.toLowerCase().includes(el('search').value.toLowerCase())
 const members=rows.filter(m=>matches(m.name+' '+m.rank))
 const name=uid=>esc(rows.find(m=>m.id===uid)?.name||uid)
 const view=el('view')
 if(tab==='Clasament')view.innerHTML=table(['#','Membru','Grad','Puncte','Minim','Avansare','Învoire','Situație'],members.map(m=>[rows.indexOf(m)+1,esc(m.name),m.rank,'<b>'+m.total+'</b>',m.min||'—',m.target||'—',m.days+' zile','<span class="'+(m.status==='Sub minim'?'bad':m.status==='Fond incomplet'?'warn':'yes')+'">'+m.status+'</span>']))
 if(tab==='Fond')view.innerHTML=table(['Membru','20 sulf + 20 cupru','5 din fiecare culoare','Obligație lunară'],members.map(m=>[esc(m.name),...m.counts.map(n=>n+'/4'),m.counts.every(Boolean)?'Îndeplinită':'Incompletă']))
 if(tab==='Administrare')view.innerHTML='<form id="fix"><select name="uid" required>'+members.map(m=>'<option value="'+m.id+'">'+esc(m.name)+'</option>').join('')+'</select><input name="qty" type="number" min="-500" max="500" required placeholder="+ / − puncte"><input name="note" required maxlength="250" placeholder="Motiv obligatoriu"><button class="active">Aplică modificarea</button></form><p>Corecțiile se adaugă separat în istoricul săptămânii curente.</p>'
 if(tab==='Validări'||tab==='Istoric'){
   const validating=tab==='Validări'
   const records=entries.filter(e=>(validating?e.state==='pending'||e.kind==='livrare'&&e.state==='ok'&&!e.paid:e.day>=selected&&e.day<nextWeek(selected))&&matches(name(e.uid)+' '+labels[e.kind]))
   view.innerHTML=table(['Data','Membru','Activitate','Puncte','Detalii','Status','Validat de','Acțiune'],records.map(e=>{
     const action=(a,t)=>'<button data-ref="'+esc(e.ref)+'" data-action="'+a+'">'+t+'</button>'
     const proof=e.message&&e.channel?'<a target="_blank" rel="noopener" href="https://discord.com/channels/'+data.guild+'/'+e.channel+'/'+e.message+'">Mesaj</a>':''
     return [e.day,name(e.uid),labels[e.kind],e.pts,esc(e.amount?e.qty+' buc. · '+e.amount+' $ · 10% = '+e.amount/10+' $'+(e.paid?' · Achitat':''):e.note||(e.qty?e.qty+' min':''))+' '+proof,({pending:'În așteptare',ok:'Confirmat',no:'Respins'})[e.state],esc(e.reviewer||e.author),!can||!now||id===e.uid?'':e.state==='pending'?action('ok','Aprobă')+' '+action('no','Respinge'):e.kind==='livrare'&&e.state==='ok'&&!e.paid?action('paid','Confirmă plata'):'']
   }))
 }
}
function nextWeek(s){return new Date(Date.parse(s)+604800000).toISOString().slice(0,10)}
async function load(body){
 if(busy)return
 busy=true
 try{
   if(body){
     const result=await fetch('/points',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
     if(!result.ok)throw Error((await result.json()).error)
   }
   const response=await fetch('/points?week='+el('week').value)
   if(!response.ok)throw Error(response.status===403?'Acces rezervat membrilor Sputnik, insignelor și conducerii.':'Sincronizare indisponibilă. Reîncearcă.')
   data=await response.json()
   el('navUsername').textContent=data.name
   if(data.showAdmin)el('adminLink').style.display=''
   el('week').innerHTML=[data.start,...data.weeks].map(w=>'<option value="'+w+'">'+(w===data.start?'Acum':'Arhivă')+' · '+w+'</option>').join('')
   el('week').value=data.selected
   el('sync').textContent='Luni, 00:00 · București'+(data.last?' · Sincronizat '+data.last:'')
   el('alert').textContent=[data.syncNote,data.bot].filter(Boolean).join(' · ')
   render()
 }catch(e){el('alert').textContent=e.message}
 finally{busy=false}
}
el('tabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;el('search').value='';render()}}
el('view').onclick=e=>{const {ref,action}=e.target.dataset;if(ref&&confirm(e.target.textContent+'?'))load({ref,action})}
el('view').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));if(confirm('Înregistrezi corecția de '+f.qty+' puncte?'))load({...f,qty:Number(f.qty),action:'corectie'})}
el('search').oninput=()=>{if(data)render()}
el('reload').onclick=el('week').onchange=()=>load()
load()
