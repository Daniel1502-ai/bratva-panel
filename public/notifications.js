(()=>{
const css=document.createElement('style')
css.textContent=`
#notifBell{position:relative;display:flex;align-items:center;gap:15px;width:100%;height:44px;background:none;border:0;flex:none;color:#e3dee5;padding:0 16px;cursor:pointer;font:600 14px system-ui;letter-spacing:0;text-transform:none;border-radius:10px}
#notifBell:hover,#notifBell[aria-expanded=true]{background:#ff344519;color:#ff7781}
#notifBell svg,.nc svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
#notifBadge{position:absolute;left:28px;top:2px;min-width:17px;padding:2px 4px;border-radius:14px;color:white;background:#d61936;font:700 10px system-ui;box-shadow:0 0 0 2px #101014}
#notifBadge:empty{display:none}
#notifDropdown{position:fixed;inset:0 0 0 auto;margin:0;padding:0;width:min(436px,100vw);height:100vh;height:100dvh;max-height:none;max-width:100%;border:0;border-left:1px solid #38333b;background:#101014;color:white;box-shadow:-20px 0 70px #0007;overflow:hidden}
#notifDropdown[open]{display:flex;flex-direction:column;animation:ncIn .2s ease-out}
#notifDropdown::backdrop{background:#04040999;backdrop-filter:blur(3px)}
@keyframes ncIn{from{transform:translateX(40px);opacity:0}}
@media(prefers-reduced-motion:reduce){#notifDropdown[open]{animation:none}}
body:has(#notifDropdown[open]){overflow:hidden}
.nc,#panel .nc{font:14px/1.5 system-ui;color:#faf8fa;letter-spacing:0;text-transform:none;min-height:0}
.nc *{box-sizing:border-box}
.nc .nc-head,.nc .nc-tools,.nc .nc-item,.nc .nc-foot,.nc .nc-meta{display:flex;align-items:center;gap:10px}
.nc .nc-head{padding:26px 20px 18px;font-size:23px;font-weight:750;letter-spacing:-.7px;background:radial-gradient(ellipse at top left,#51172277,transparent 75%)}
.nc .nc-head svg{color:#ff5468}
.nc .nc-tools{padding:12px 0;gap:6px;flex-wrap:wrap}
#notifDropdown .nc-tools{padding:10px 16px 16px;border-bottom:1px solid #ffffff12}
.nc button,#panel .nc button,.nc .nc-foot{display:inline-flex;align-items:center;justify-content:center;gap:5px;font:600 12px system-ui;letter-spacing:0;text-transform:none;background:#ffffff08;color:#cecbd4;border:1px solid #ffffff13;border-radius:10px;cursor:pointer;padding:9px;text-decoration:none;min-height:34px}
.nc button:hover,#panel .nc button:hover,.nc .nc-foot:hover{color:white;background:#ffffff16}
.nc button[aria-pressed=true],#panel .nc button[aria-pressed=true]{background:#39161e;color:#ff9da7;border-color:#712433}
.nc .nc-head button,.nc button[data-nc=all],#panel .nc button[data-nc=all]{margin-left:auto;background:none;border:0}
.nc button:disabled{opacity:.5;cursor:default}
.nc .nc-scroll{overflow:auto;overscroll-behavior:contain;flex:1;padding:0 16px 20px;scrollbar-width:thin;scrollbar-color:#51434d transparent}
.nc .nc-group{font:bold 11px system-ui;text-transform:uppercase;letter-spacing:1.4px;color:#a6a0ad;margin:20px 2px 10px}
.nc article.nc-item,#panel .nc article.nc-item{padding:14px 12px;margin:0 0 7px;border-radius:14px;border:1px solid #ffffff0f;background:#18181e;align-items:flex-start}
.nc article.nc-item.fresh,#panel .nc article.nc-item.fresh{background:linear-gradient(115deg,#30171e,#1b171e);border-color:#58242f}
.nc .nc-icon{border-radius:11px;width:36px;height:36px;flex:none;display:grid;place-items:center;background:color-mix(in srgb,currentColor 12%,transparent)}
.nc .nc-copy{flex:1;min-width:0;overflow-wrap:anywhere;font-size:13px;color:#e2dee6}
.nc .nc-copy a{display:block;color:inherit;text-decoration:none}
.nc .nc-copy a:hover{text-decoration:underline}
.nc .nc-meta{margin-bottom:5px;font-weight:700;color:white;flex-wrap:wrap;gap:4px 10px}
.nc time{font:11px system-ui;color:#b1acbb}
.nc .nc-foot{margin:12px 16px max(16px,env(safe-area-inset-bottom));padding:14px;color:#ff9ba7;background:#39161e}
.nc .nc-empty{text-align:center;color:#bbb5c3;padding:42px 10px}
.nc .nc-note:not(:empty){padding:10px 16px;color:#ffabb2}
.nc button[data-nc=one],#panel .nc button[data-nc=one]{color:#ff8594;padding:6px}
.nc button svg{width:16px;height:16px}
#panel .nc .nc-scroll{padding:0}
#panel .nc{max-width:860px}
`
document.head.append(css)
const paths={bell:'M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4',check:'m5 12 4 4L19 6',close:'M6 6l12 12M6 18 18 6',calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15h3',task:'M4 4h16v16H4zM8 12l3 3 5-6',alert:'M12 3 2 21h20ZM12 10v4m0 3v.1',grade:'m4 14 8-6 8 6M4 20l8-6 8 6'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const service=location.pathname.includes('service')
function item(n,d){
 const msg=String(n.message).replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u,'')
 const [label,key,color]=n.amendaId||/amend/i.test(msg)?['Amenzi','alert','#ffb46f']:/învoir/i.test(msg)?['Învoiri','calendar','#92bbff']:/avertism/i.test(msg)?['Avertismente','alert','#ff8698']:n.taskId||/task/i.test(msg)?['Taskuri','task','#65d9bf']:/punct|grad|insign/i.test(msg)?['Progres','grade','#c4a4ff']:['Organizație','bell','#ff8795']
 const id=Number(n.id)
 const url=n.amendaId?(service?'service-amenzi.html':'/amenzi')+'#amenda-'+Number(n.amendaId):n.taskId?'task.html#task-'+Number(n.taskId):null
 return '<article class="nc-item '+(n.read?'':'fresh')+'"><span class="nc-icon" style="color:'+color+'">'+icon(key)+'</span><div class="nc-copy"><div class="nc-meta">'+label+'<time title="'+esc(d.toLocaleString('ro-RO'))+'">'+d.toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'})+'</time></div>'+(url?'<a data-link="'+id+'" href="'+url+'">'+esc(msg)+' ↗</a>':esc(msg))+'</div>'+(n.read?'':'<button data-nc="one" data-id="'+id+'" title="Marchează ca citită" aria-label="Marchează ca citită">'+icon('check')+'</button>')+'</article>'
}
let dialog,bell,rows=[],more=false,count=0,revision=0
const shell='<div class="nc-tools"></div><div class="nc-note" role="status"></div><div class="nc-scroll"></div>'
function draw(root){
 const unread=root.dataset.filter==='new',list=root.querySelector('.nc-scroll'),top=list.scrollTop
 root.querySelector('.nc-tools').innerHTML='<button data-nc="recent" aria-pressed="'+!unread+'">Toate</button><button data-nc="new" aria-pressed="'+unread+'">Necitite · '+count+'</button><button data-nc="all" '+(!count?'disabled':'')+'>'+icon('check')+'Marchează toate citite</button>'
 const today=new Date(),y=new Date();y.setDate(y.getDate()-1)
 const q=root===dialog?'':document.getElementById('search')?.value.trim().toLowerCase()||''
 let last='',html=''
 for(const n of rows){
   if(unread&&n.read)continue
   const d=new Date(/^\d{4}-\d\d-\d\d /.test(n.createdAt)?n.createdAt.replace(' ','T')+'Z':n.createdAt)
   const day=d.toDateString()===today.toDateString()?'Astăzi':d.toDateString()===y.toDateString()?'Ieri':d.toLocaleDateString('ro-RO',{day:'numeric',month:'long',year:'numeric'})
   if(q&&!(day+' '+n.message+' '+n.createdAt).toLowerCase().includes(q))continue
   if(day!==last)html+='<div class="nc-group">'+day+'</div>'
   last=day;html+=item(n,d)
 }
 list.innerHTML=(html||'<div class="nc-empty">'+(q?'Niciun rezultat în mesajele încărcate.':unread&&!count?'Ești la zi. Nu ai notificări necitite.':more?'Nicio potrivire în această pagină.':'Nu ai notificări.')+'</div>')+(more&&(!unread||count>rows.filter(n=>!n.read).length)?'<button data-nc="more">Încarcă mai multe ↓</button>':'')
 list.scrollTop=top
}
function badge(){
 const b=document.getElementById('notifBadge')
 if(b)b.textContent=count?count>99?'99+':count:''
 bell?.setAttribute('aria-label','Notificări, '+count+' necitite')
}
function render(){
 badge()
 document.querySelectorAll('[data-center]').forEach(draw)
}
async function request(path='',method='GET'){
 const r=await fetch('/notifications'+path,{method,keepalive:method==='PATCH',cache:'no-store'})
 if(!r.ok||r.redirected)throw Error()
 if(method==='GET')return r.json()
}
function error(){
 document.querySelectorAll('.nc-note').forEach(e=>e.innerHTML='Actualizarea a eșuat. <button data-nc="retry">Reîncearcă</button>')
}
async function refresh(append=false){
 const v=++revision
 try{
 const [page,c]=await Promise.all([request(append&&rows.length?'?before='+Number(rows.at(-1).id):''),request('/count')])
 if(v!==revision)return
 rows=append?rows.concat(page):page;more=page.length===30;count=c.count
 document.querySelectorAll('.nc-note').forEach(e=>e.textContent='')
 render()
 }catch{error()}
}
async function read(id){
 try{
 await request(id?'/'+Number(id)+'/read':'/read-all',id?'PATCH':'POST')
 revision++
 for(const n of rows)if(!n.read&&(!id||n.id===Number(id))){n.read=1;count=Math.max(0,count-1)}
 if(!id)count=0
 render()
 }catch{error()}
}
document.addEventListener('click',e=>{
 const root=e.target.closest('[data-center]')
 if(!root)return
 const link=e.target.closest('[data-link]')
 if(link){read(link.dataset.link);return}
 const b=e.target.closest('[data-nc]')
 if(!b)return
 const action=b.dataset.nc
 if(action==='close')dialog.close()
 else if(action==='one'||action==='all')read(b.dataset.id)
 else if(action==='more'||action==='retry')refresh(action==='more')
 else{root.dataset.filter=action;draw(root);root.querySelector('[data-nc="'+action+'"]').focus()}
})
function mount(root,page){
 if(Array.isArray(page)){rows=page;more=page.length===30;count=Math.max(count,page.filter(n=>!n.read).length)}
 root.innerHTML='<div class="nc" data-center>'+shell+'</div>'
 draw(root.firstElementChild)
 if(!page)refresh()
}
function toggle(){
 if(!dialog)return
 if(dialog.open)return dialog.close()
 dialog.showModal();bell.setAttribute('aria-expanded','true');draw(dialog);refresh()
}
window.NotifSystem={mount,toggle,markOne:read,markAll:()=>read(),search:()=>{const r=document.querySelector('#view [data-center]');if(r)draw(r)}}
function init(){
 const nav=document.querySelector('.sb-nav')
 if(!nav)return
 nav.insertAdjacentHTML('afterbegin','<button id="notifBell" aria-haspopup="dialog" aria-expanded="false">'+icon('bell')+'<span class="sb-label">Notificări</span><span id="notifBadge"></span></button>')
 bell=document.getElementById('notifBell');bell.onclick=toggle
 dialog=document.createElement('dialog');dialog.id='notifDropdown';dialog.className='nc';dialog.dataset.center=''
 dialog.setAttribute('aria-label','Notificări')
 dialog.innerHTML='<div class="nc-head">'+icon('bell')+'Notificări<button data-nc="close" aria-label="Închide">'+icon('close')+'</button></div>'+shell+(service?'':'<a class="nc-foot" href="/organizatie.html#inbox">Deschide centrul de notificări →</a>')
 document.body.append(dialog)
 dialog.onclose=()=>bell.setAttribute('aria-expanded','false')
 dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left||e.target.closest('.nc-foot'))dialog.close()}
 async function poll(){
 if(document.hidden)return
 try{
 const v=revision,c=await request('/count')
 if(v!==revision)return
 if(count!==c.count&&(dialog.open||document.querySelector('#view [data-center]')))return refresh()
 count=c.count;render()
 }catch{}
 }
 poll();setInterval(poll,30000)
 document.addEventListener('visibilitychange',poll)
  if(window.location.pathname.includes('task.html') && window.location.hash){
    const targetId = window.location.hash.substring(1);
    setTimeout(() => {
      const el = document.getElementById(targetId);
      if(el){
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.outline = '2px solid #c0392b';
        setTimeout(() => el.style.outline = '', 2000);
      }
    }, 800);
  }
}

if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();