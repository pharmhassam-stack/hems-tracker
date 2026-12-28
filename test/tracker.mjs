import test from 'node:test'
import assert from 'node:assert/strict'
import {valid,handle} from '../api/tracker.js'
import {parseImport,csv,events,plus} from '../public/model.js'
const r={id:'1',university:'College, A',program:'Biology',notes:'One "two"\nthree',deadline:'2027-03-10',status:'Watching',opens:'2027-01-01',target:'2027-01-20'}
test('import and export without losing notes or restoring removed records',()=>{
 const migrated=parseImport(csv([r])).items
 assert.equal(migrated[0].notes,r.notes)
 assert.equal(migrated[0].university,r.university)
 assert.equal(parseImport(csv([r]),[{...r,deleted:true}]).skipped.length,1)
 assert.equal(parseImport(JSON.stringify({items:[r,r]})).items.length,1)
 assert.equal(parseImport('School\tProgramme\nA\tB').items.length,1)
 assert.equal(parseImport('A,B,Italy,2027-02-29').errors.length,1)
 assert.ok(valid(migrated));assert.ok(!valid([r,r]))
})
test('submission hides opening and deadline but keeps follow-ups',()=>{
 assert.deepEqual(events([r]).map(e=>e.type),['Opening','Follow-up','Deadline'])
 assert.deepEqual(events([{...r,status:'Applied'}]).map(e=>e.type),['Follow-up'])
 assert.equal(events([{...r,deleted:true},{...r,status:'Archived'}]).length,0)
 assert.equal(plus('2026-12-31',1),'2027-01-01')
})
test('server checks code, rate limit, session and stale writes',async()=>{
 const headers={'x-hems':'1','content-type':'application/json'}
 let cookie,attempts=1
 const res={setHeader:(k,v)=>cookie=v,status(n){this.n=n;return this},json:v=>v}
 const call=(body)=>handle({method:'POST',headers,body},res,async sql=>{
  const t=sql.join('?')
  if(t.includes('login_window(attempts)'))return [{attempts}]
  if(t.includes('UPDATE devices'))return [{}]
  if(t.includes('SELECT revision,items FROM tracker WHERE id=1')&&!t.includes('FOR UPDATE'))return [{revision:0,items:[]}]
  return []
 },'testing-only')
 await call({action:'read'});assert.equal(res.n,401)
 await call({action:'login',pass:'bad'});assert.equal(res.n,401)
 attempts=6;await call({action:'login',pass:'testing-only'});assert.equal(res.n,429)
 attempts=1;await call({action:'login',pass:'testing-only'});assert.equal(res.n,200)
 assert.match(cookie,/HttpOnly; Secure; SameSite=Strict; Max-Age=34560000/)
 headers.cookie=cookie.split(';')[0]
 await call({action:'save',revision:2,items:[r]});assert.equal(res.n,409)
 await call({action:'logout'});assert.match(cookie,/Max-Age=0/)
})
