(()=>{
const paths={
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
const tbody=document.querySelector('[data-roster] #tableBody')
if(!tbody)return
const read=cell=>cell?.querySelector('input,select')?.value??cell?.textContent.trim()??''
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
 const close=document.createElement('button')
 close.textContent='Închide'
 close.onclick=()=>sheet.close()
 sheet.append(close)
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
   badge.onclick=()=>profile(row)
   row.cells[0].prepend(badge)
 }
}
new MutationObserver(badges).observe(tbody,{childList:true})
badges()
})()