const {parse,calendar}=require('./zone-calendar')
const map={SPUTNIK:'100000000000000001',BRATVA:'100000000000000002'}
const id='200000000000000001',other='200000000000000002'
const opts={month:'2026-12',today:'2026-12-23',org:'sputnik',id,leaves:[]}
const key='2026-12-23'
function check(value,expected){
 if(value!==expected)throw Error(String(value)+' != '+String(expected))
}
const status=(text,extra={})=>calendar({...opts,lists:parse(text,map),...extra})[key]
const text='**23.12.2026**\n<@&'+map.SPUTNIK+'> : <@'+other+'>\nTOTAL 1'
const present=text.replace(other,id)
const leaves=[{startDate:'2026-12-22',endDate:key}]
check(status(text),'absent')
check(status(text,{leaves}),'leave')
check(status(present,{leaves}),'present')
check(status(text,{org:'bratva'}),undefined)
check(status(present.replace(map.SPUTNIK,map.BRATVA),{org:'bratva'}),'present')
check(status('Orice titlu\n'+present),'present')
check(status(text+'\n'+present),'present')
check(status(text.replace('TOTAL 1','TOTAL 3')),undefined)
check(status(text,{joined:'2026-12-24'}),undefined)
check(status(text,{today:'2026-12-22'}),undefined)
check(status(''),undefined)
check(parse(text.replace('23.12','31.02'),map).length,0)
check(parse(text.replace('23.12.2026','29.02.2024'),map).length,1)

const group=(count)=>Array.from({length:count},(_,i)=>'<@'+(BigInt(id)+BigInt(i))+'>').join(' ')
const b='Prezența Zona\n23.12.26:\n<@&'+map.BRATVA+'>\n'+group(25)+'\nTotal: 25'
const sp='prezenta zona\n23.12.2026\n<@&'+map.SPUTNIK+'> : '+group(23)+'\nTOTAL 23'
check(status(b,{org:'bratva'}),'present')
check(status(b.replace('<@&'+map.BRATVA+'>','@BRATVA'),{org:'bratva'}),'present')
check(status(b,{org:'bratva',id:'300000000000000000'}),'absent')
check(status(b),undefined)
check(status(sp),'present')
check(status(sp,{org:'bratva'}),undefined)
check(parse(b.replace('23.12.26','29.02.26'),map).length,0)
check(parse(b.replace('23.12.26','23.12.226'),map).length,0)
