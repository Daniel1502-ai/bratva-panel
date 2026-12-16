// Snapshot the current database, including committed WAL pages, before changing schema.
const fs = require('node:fs')
module.exports = function snapshot(db, file, Database) {
  if (file === ':memory:' || !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table'").get()) {
    if (process.env.RAILWAY_VOLUME_MOUNT_PATH) throw Error('Empty production database. Check volume path.')
    return
  }
  const target = file + '.pre-discord.sqlite'
  function verify(name) {
    const copy = new Database(name, {readonly:true, fileMustExist:true})
    try {
      if (copy.prepare('PRAGMA integrity_check').pluck().get() !== 'ok') throw Error('Backup integrity check failed')
    } finally { copy.close() }
  }
  if (fs.existsSync(target)) return verify(target)
  const tmp = target + '.' + Date.now()
  db.prepare('VACUUM INTO ?').run(tmp)
  verify(tmp)
  fs.renameSync(tmp, target)
  console.log('Verified pre-Discord SQLite backup')
}
