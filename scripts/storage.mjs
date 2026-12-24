import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export function openStore(dir) {
  const local = Boolean(dir);
  if (local) mkdirSync(join(dir,'photos'), {recursive:true, mode:0o700});
  const db = new DatabaseSync(local ? join(dir, 'ecotrack.sqlite') : ':memory:');
  db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
  for (const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()) {
    if (db.prepare('SELECT name FROM migrations WHERE name=?').get(name)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(readFileSync(join('drizzle',name),'utf8'));
      db.prepare('INSERT INTO migrations VALUES (?)').run(name);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  let secret = randomBytes(32).toString('hex');
  if(local){
    const keyFile = join(dir,'desk.key');
    if (existsSync(keyFile)) secret = readFileSync(keyFile,'utf8').trim();
    else if (db.prepare('SELECT id FROM admin_login').get()) throw Error('Restore desk.key from your backup.');
    else writeFileSync(keyFile,secret,{mode:0o600,flag:'wx'});
    if(!/^[a-f0-9]{64}$/.test(secret)) throw Error('Invalid desk.key. Restore the original file.');
  }
  const photos = new Map();
  function filename(k) {
    if(!/^[a-f0-9-]{36}$/.test(k)) throw Error('Invalid image key');
    return join(dir,'photos',k+'.jpg');
  }
  return { close:()=>db.close(), env:{
    DESK_KEY:secret,
    BUCKET:{
      put(k,v){ if(local) writeFileSync(filename(k),v,{mode:0o600,flag:'wx'}); else photos.set(k,v) },
      get(k){
        const body=local?(existsSync(filename(k))?readFileSync(filename(k)):null):photos.get(k);
        return body ? {body} : null;
      }
    },
    DB:{prepare(sql){
      const q=db.prepare(sql);let args=[];
      return {bind(...a){args=a;return this},run(){return {meta:q.run(...args)}},first(){return q.get(...args)},all(){return {results:q.all(...args)}}};
    }}
  }};
}
