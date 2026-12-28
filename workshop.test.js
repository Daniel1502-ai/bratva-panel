const {mechanic,employee,roleMap,dateOK}=require('./workshop')
const eq=(a,b)=>{if(a!==b)throw Error('Service: '+a+' diferit de '+b)}
const roles=['🔧 Ucenic','Mecanic','Mecanic Profesionist','Director Service','Manager Site','Pakhan'].map((name,id)=>({name,id:String(id+1)}))
const ids=roleMap(roles)
const member=(...roles)=>employee({roles,user:{id:'10',username:'Test'}},ids)
eq(member('5','6'),null)
eq(member('1','6').rank,'Ucenic')
eq(member('1','2').rank,'Mecanic')
eq(member('2','3').rank,'Mecanic Profesionist')
eq(member('2','3','4').rank,'Director Service')
eq(employee({pending:true,roles:['4']},ids),null)
eq(dateOK('2026-02-29T10:00'),false)
eq(dateOK('2028-02-29T10:00'),true)
eq(dateOK('2026-12-25T24:00'),false)

for(const grade of ['1','2','3']){
 eq(mechanic([grade,'5','6'],ids),true)
 eq(mechanic([grade,'4'],ids),true)
}
eq(mechanic(['4','6'],ids),false)
eq(mechanic(['5','6'],ids),false)
