export const stages=['Watching','Preparing files','Ready to submit','Applied','Interview / test','Admitted','Rejected','On hold','Archived']
export const routes=['Route to confirm','Direct university portal','uni-assist application','VPD + university portal','Email submission','Supervisor first','Consortium portal','Other']
export const sent=r=>Boolean(r.submitted||r.submittedOn||stages.slice(3,6).includes(r.status))
export const active=r=>!r.deleted&&r.status!=='Archived'
export const preparing=r=>stages.slice(1,3).includes(r.status)
export const decided=r=>['Admitted','Rejected'].includes(r.status)
export const iso=d=>d.toISOString().slice(0,10)
export const today=()=>iso(new Date(Date.now()+5*3600000))
export const plus=(date,n)=>iso(new Date(Date.parse(date)+86400000*n))
export const delta=(date,from=today())=>Math.round((Date.parse(date)-Date.parse(from))/86400000)
export const fields=['university','program','country','intake','status','route','link','routeNote','opens','deadline','target','submittedOn','submitted','source','dateNote','next','notes','fees','contact','requirements','pinned','estimated','origin','review','deleted','previous','id']
export const isDate=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&iso(new Date(v))===v
export function events(rows){
  let list=[]
  for(const r of rows.filter(active)){
    if(decided(r))continue
    if(!sent(r)&&r.status!=='On hold'){
      if(isDate(r.opens))list.push({r,date:r.opens,type:'Opening'})
      if(isDate(r.deadline))list.push({r,date:r.deadline,type:'Deadline'})
    }
    if(isDate(r.target))list.push({r,date:r.target,type:'Follow-up'})
  }
  return list.sort((a,b)=>a.date.localeCompare(b.date)||a.type.localeCompare(b.type))
}
const simple=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'')
const key=r=>[r.university,r.program,r.intake].map(simple).join('|')
const alias={
 universityorconsortium:'university',institution:'university',school:'university',programme:'program',programname:'program',programmename:'program',degree:'program',
 applicationroute:'route',applicationlink:'link',url:'link',routedetails:'routeNote',openingdate:'opens',officialdeadline:'deadline',personaltargetdate:'target',targetdate:'target',datesubmitted:'submittedOn',submissiondate:'submittedOn',countassubmitted:'submitted',dateseligibilitysource:'source',datedetails:'dateNote',nextstep:'next',notesmemory:'notes',semester:'intake',applicationfee:'fees'
}
for(const key of fields)alias[simple(key)]=key
function parseTable(text){
 const sep=text.split('\n')[0].includes('\t')?'\t':','
 let table=[],row=[],field='',quote=false
 for(let i=0;i<text.length;i++){
   let c=text[i]
   if(c==='"'&&quote&&text[i+1]==='"'){field+='"';i++}
   else if(c==='"'&&(quote||!field))quote=!quote
   else if(quote)field+=c
   else if(c===sep){row.push(field);field=''}
   else if(c==='\n'||c==='\r'){
     row.push(field);if(row.some(v=>v.trim()))table.push(row)
     row=[];field=''
   }else field+=c
 }
 if(quote)throw Error('Unclosed quote in the file.')
 row.push(field);if(row.some(v=>v.trim()))table.push(row)
 if(!table.length)throw Error('The file is empty.')
 let headers=table[0].map(s=>alias[simple(s)])
 if(headers.includes('university')&&headers.includes('program'))table.shift()
 else headers=['university','program','country','deadline','link','notes']
 return table.map(row=>Object.fromEntries(row.map((v,i)=>[headers[i]||('column '+(i+1)),v])))
}
export function parseImport(text,existing=[]){
 text=text.trim()
 let data=/^[\[{]/.test(text)?JSON.parse(text):parseTable(text)
 data=data.items||data.applications||data
 if(!Array.isArray(data))data=[data]
 if(!data.length)throw Error('No programmes found.')
 let keys=new Set(existing.map(key)),ids=new Set(existing.map(r=>r.id))
 const skipped=[],items=[],errors=[]
 data.forEach((raw,i)=>{
   const r={status:stages[0],route:routes[0],origin:'Import'}
   const unknown=[]
   for(const [k,v] of Object.entries(raw||{})){
     const f=alias[simple(k)]
     const val=String(v??'').trim()
     if(!val)continue
     if(!f){unknown.push(k+': '+val);continue}
     if(['submitted','pinned','estimated','deleted'].includes(f))r[f]=/^(yes|true|1|y)$/i.test(val)
     else r[f]=val
   }
   if(unknown.length)r.notes=[r.notes,...unknown].filter(Boolean).join('\n')
   const problem=msg=>errors.push('Row '+(i+1)+' · '+msg)
   if(!r.university||!r.program)return problem('University and programme are required')
   for(const k of ['opens','target','deadline','submittedOn'])if(r[k]&&!isDate(r[k]))return problem('Use YYYY-MM-DD for '+k)
   r.status=stages.find(s=>simple(s)===simple(r.status))||r.status
   if(!stages.includes(r.status))return problem('Unknown status '+r.status)
   if(!r.id)r.id=crypto.randomUUID()
   if(ids.has(r.id)||keys.has(key(r))){skipped.push(r);return}
   ids.add(r.id);keys.add(key(r));items.push(r)
 })
 return {items,skipped,errors}
}
export function csv(rows){
 const cell=value=>'"'+String(value??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"'
 return [fields,...rows.map(r=>fields.map(k=>r[k]))].map(row=>row.map(cell).join(',')).join('\r\n')
}
