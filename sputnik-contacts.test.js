const {parseContact,createReader,applyContact}=require('./sputnik-contacts')
async function test(){
 const id='100000000000000001',other='100000000000000002'
 const msg=(content,n=1)=>({content,id:'20000000000000000'+n,author:{id}})
 const tag='<@'+id+'>'
 const first=msg('Demo | '+tag+' | 12345 | Pop Andrei | 0700 123 456')
 const second=msg('demo/ '+tag+' 12345 /12345/ Nume Nou/0786 072 178',2)
 function equal(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify([a,b]))}
 equal(parseContact(first),{name:'Pop Andrei',phone:'0700123456'})
 equal(parseContact(second),{name:'Nume Nou',phone:'0786072178'})
 equal(parseContact({...first,author:{id:other}}),null)
 equal(parseContact(msg('Demo | '+tag+' | 12345 | Fără Telefon')),null)
 equal(parseContact(msg('Demo | '+tag+' | 12345 | <img> | 0700111222')),null)
 const expected={name:'Pop Andrei',phone:'0700123456'}
 for(const line of [
   'Demo/ '+tag+' / 12345 / / Pop Andrei / 0700123456',
   'Demo '+tag+' 12345 Pop Andrei 0700123456',
   'Demo '+tag+' 12345 Pop Andrei 0700123456\\',
   'Demo '+tag+' Pop Andrei 0700 123 456',
   'Demo/'+tag+'/12345/Pop Andrei/0700 123 456',
   'Demo | '+tag+' |12345| Pop Andrei|0700123456',
   'Demo (Test) '+tag+' /12345/Pop Andrei/0700123456',
   'Demo <@!'+id+'> 12345 Pop Andrei 0700123456'
 ])equal(parseContact(msg(line)),expected)
 equal(parseContact(msg('Demo '+tag+' 12345 Pop Andrei')),null)
 equal(parseContact(msg('Demo '+tag+' <@'+other+'> 12345 Pop Andrei 0700123456')),null)
 const old=msg('Demo '+tag+' 12345 Pop Andrei 0700123456')
 const recent=Array.from({length:100},()=>msg('Mesaj fără date',3))
 const historyReader=createReader({guild:'guild',discord:async path=>path.includes('/guilds/')?[{name:'🥷┊membri',type:0,id:'123'}]:path.includes('before=')?[old]:recent})
 equal((await historyReader([{id,rosterOrg:'sputnik'}])).get(id),{...expected,messageId:old.id})
 const read=createReader({guild:'guild',discord:async path=>path.includes('/guilds/')?[{name:'🥷┊membri',type:0,id:'123'}]:[second,first]})
 equal((await read([{id,rosterOrg:'bratva'}])).size,0)
 const contact=(await read([{id,rosterOrg:'sputnik'}])).get(id)
 const row={nume:'nick',cnp:'',vesta:1}
 const history={}
 applyContact({org:'sputnik',contact},history,row)
 equal(row,{nume:'Nume Nou',cnp:'',vesta:1,telefon:'0786072178'})
 row.cnp='987'
 applyContact({org:'sputnik',contact:{...parseContact(first),messageId:first.id}},history,row)
 equal(row.telefon,'0786072178')
 applyContact({org:'sputnik',contact:{...contact,phone:'0700111222'}},history,row)
 equal(row.telefon,'0700111222')
 equal(row.cnp,'987')
 const bratva={nume:'nick'}
 applyContact({org:'bratva',contact},history,bratva)
 equal(bratva,{nume:'nick'})
}
module.exports=test()
