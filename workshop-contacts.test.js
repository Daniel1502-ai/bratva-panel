const {parse,displayName}=require('./workshop-contacts')
const a='111111111111111111',b='222222222222222222'
const msg='nume: Alex\nprenume: Test\ncnp: 345\nnr.telefon: 0700 123 456\nluni in oras: 5\nPoza buletin: <@'+a+'>\n\nprenume: ion\ncnp: 999\nnr.telefon: 0711111111\nPoza buletin: <@!'+b+'>'
const parsed=parse(msg)
if(parsed.length!==2||parsed[0].name!=='Alex Test'||parsed[0].id!==a||parsed[0].phone!=='0700123456'||parsed[1].id!==b||parsed[1].phone!=='0711111111'||parsed[1].name!=='ion'||'cnp' in parsed[0])throw Error('Fișe multiple')
if(displayName({name:'Pop Ion | 999'},parsed[1])!=='Pop Ion')throw Error('Nume incomplet')
if(parse('Nume: Test\nPoza buletin: <@'+a+'> <@'+b+'>').length||parse('Nume: Test\nCNP: 123').length)throw Error('Tag ambiguu')
if(parse('**Nume:** Pop\nPrenume: Vasile\nNr. de telefon: 0700-100-100\nPoză buletin: <@'+a+'>')[0].phone!=='0700100100')throw Error('Telefon')
