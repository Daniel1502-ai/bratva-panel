// Run only after verifying ownership of both identities.
const Database=require('better-sqlite3')
const [cnp,id,org]=process.argv.slice(2)
if(!/^\d{1,12}$/.test(cnp||'')||!/^\d{17,20}$/.test(id||'')||!['bratva','sputnik'].includes(org))throw Error('node link-account.js CNP DISCORD_ID bratva|sputnik')
const path=process.env.DB_PATH||require('path').join(process.env.RAILWAY_VOLUME_MOUNT_PATH||__dirname,'database.db')
const db=new Database(path,{fileMustExist:true})
db.transaction(()=>{
 const accounts=db.prepare("SELECT id,discordId,org FROM users WHERE trim(cnp)=?").all(cnp)
 if(accounts.length>1||accounts[0]?.discordId||accounts[0]?.org==='service')throw Error('Verifică manual contul existent')
 if(accounts.length)db.prepare("UPDATE users SET discordId=?,org=?,role='member' WHERE id=?").run(id,org,accounts[0].id)
 else{
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().filter(t=>org==='sputnik'?/^sputnik\d*$/.test(t.name):t.name==='bratva')
 if(!tables.some(t=>db.prepare("SELECT 1 FROM "+t.name+" WHERE trim(cnp)=?").get(cnp)))throw Error('CNP absent din evidență')
 db.prepare("INSERT INTO users(username,password,role,org,cnp,discordId) VALUES (?,'','member',?,?,?)").run('dc_'+id,org,cnp,id)
 }
}).immediate()
db.close()
console.log('Asociere salvată')
