import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
const hash = value => createHash('sha256').update(value).digest()
const age = 34560000
const cookie = (token,life=age) => '__Host-hems='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+life

export function valid(items){
  return Array.isArray(items) && items.length<=3000 && JSON.stringify(items).length<=2400000 &&
    items.every(i=>i && typeof i.id==='string' && i.id && typeof i.program==='string' && i.program.trim() &&
      typeof i.university==='string' && i.university.trim() &&
      Object.values(i).every(v=>typeof v==='boolean'||typeof v==='string')) &&
    new Set(items.map(i=>i.id)).size===items.length
}

export async function handle(req,res,sql,code){
  const send=(status,data)=>res.status(status).json(data)
  if(req.method!=='POST'||req.headers['x-hems']!=='1'||!req.headers['content-type']?.includes('application/json'))
    return send(403,{error:'Unsupported request.'})
  const {action,revision,items,pass}=req.body||{}
  const token = req.headers.cookie?.match(/(?:^|; )__Host-hems=([a-f0-9]{64})(?:;|$)/)?.[1]
  let digest = token && hash(token).toString('hex')
  if(action==='logout'){
    if(digest) await sql`DELETE FROM devices WHERE digest=${digest}`
    res.setHeader('Set-Cookie',cookie('',0))
    return send(200,{ok:true})
  }
  if(action==='login'){
    const [limit]=await sql`INSERT INTO login_window(attempts) VALUES (1)
      ON CONFLICT(singleton) DO UPDATE SET
        attempts=CASE WHEN login_window.started < now()-interval '15 minutes' THEN 1 ELSE login_window.attempts+1 END,
        started=CASE WHEN login_window.started < now()-interval '15 minutes' THEN now() ELSE login_window.started END
      RETURNING attempts`
    if(limit.attempts>5)return send(429,{error:'Too many attempts. Try again in 15 minutes.'})
    if(!code||typeof pass!=='string'||!timingSafeEqual(hash(pass),hash(code)))return send(401,{error:'Incorrect access code.'})
    const id=randomBytes(32).toString('hex')
    digest=hash(id).toString('hex')
    await sql`WITH cleanup AS (DELETE FROM devices WHERE expires<=now()),
      reset AS (UPDATE login_window SET attempts=0, started=now())
      INSERT INTO devices VALUES (${digest}, now()+interval '400 days')`
    res.setHeader('Set-Cookie',cookie(id))
  }else{
    if(!digest)return send(401,{error:'Unlock to continue.'})
    const [device]=await sql`UPDATE devices SET expires=now()+interval '400 days'
      WHERE digest=${digest} AND expires>now() RETURNING expires`
    if(!device)return send(401,{error:'Unlock to continue.'})
    res.setHeader('Set-Cookie',cookie(token))
  }
  if(action==='save'){
    if(!Number.isInteger(revision)||!valid(items))return send(400,{error:'Invalid records or backup too large.'})
    const [saved]=await sql`WITH before AS (SELECT revision,items FROM tracker WHERE id=1 AND revision=${revision} FOR UPDATE),
      history AS (INSERT INTO snapshots(revision,items) SELECT revision,items FROM before ON CONFLICT DO NOTHING),
      prune AS (DELETE FROM snapshots WHERE revision>0 AND revision < (SELECT revision-50 FROM before))
      UPDATE tracker SET items=${JSON.stringify(items)}::jsonb, revision=tracker.revision+1
      FROM before WHERE id=1 AND tracker.revision=before.revision RETURNING tracker.revision`
    return saved ? send(200,saved) : send(409,{error:'Another device saved changes. Refresh before retrying.'})
  }
  const [data]=await sql`SELECT revision,items FROM tracker WHERE id=1`
  return send(200,data)
}
export default async function tracker(req,res){
  res.setHeader('Cache-Control','private, no-store')
  try{
    const {neon}=await import('@neondatabase/serverless')
    return await handle(req,res,neon(process.env.DATABASE_URL),process.env.ACCESS_CODE)
  }catch{
    return res.status(503).json({error:'Could not reach your tracker. Retry in a moment.'})
  }
}
