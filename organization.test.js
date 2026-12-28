const {attendance,validDate,proof}=require('./organization')
function check(ok){if(!ok)throw Error('Organization regression')}
check(validDate('2028-02-29T00:20'))
check(!validDate('2027-02-29T00:20'))
check(!validDate('2027-12-10T24:00'))
check(proof('https://example.org/test')==='https://example.org/test')
let denied=false
try{proof('javascript:void(0)')}catch(e){denied=e.safe}
check(denied)
const lists=['01','01','02','03'].map((day,i)=>({day,complete:i!==3,ids:new Set(i===1?['a']:[])}))
for(const rows of [lists,lists.slice().reverse()]){
 const a=attendance(rows,'a'),b=attendance(rows,'b')
 check(a.count===1&&a.total===2&&b.count===0&&b.total===2)
}
