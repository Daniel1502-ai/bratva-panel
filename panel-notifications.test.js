const {channelFor,payload}=require('./panel-notifications')
const id='100000000000000001',admin='100000000000000002'
const channels=[{id,name:'🔔┊notificari-panel',type:0},{id:admin,name:'🔔┊notificari-panel-administratie',type:0}]
function check(ok){if(!ok)throw Error('Incorrect notification routing')}
check(channelFor(channels,'general')===id)
check(channelFor(channels,'admin')===admin)
for(const list of [[channels[0]],[...channels,channels[1]]]){
 let rejected=false
 try{channelFor(list,'admin')}catch{rejected=true}
 check(rejected)
}
const fine=payload('general','bratva','Amendă','@everyone',id)
check(fine.content==='<@'+id+'>')
check(!fine.allowed_mentions.parse.length&&fine.allowed_mentions.users.join()===id)
check(!payload('admin','sputnik','Cerere','test',id).content)
check(!payload('general','sputnik','Task','test','@everyone').content)
