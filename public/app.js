import {shapes} from './icons.js'
import {stages,routes,sent,active,preparing,decided,today,iso,plus,delta,events,parseImport,csv} from './model.js'

const $=s=>document.querySelector(s), root=$('#root'), drawer=$('#drawer'), toast=$('#toast')
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const icon=(s,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes[s]||''}</svg>`
const btn=(a,t,i='',cl='',id='',tip='')=>`<button type="button" class="${cl}" data-a="${a}" data-id="${h(id)}" ${tip?'aria-label="'+h(tip)+'" title="'+h(tip)+'"':''}>${i?icon(i):''}${h(t)}</button>`
const logo='<div class="brand"><img src="logo.svg" alt="">HEMS</div>'
const fmt=(d,options={day:'numeric',month:'short',year:'numeric'})=>d?new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{...options,timeZone:'UTC'}):'—'
const delay=date=>{const n=delta(date);return n<0?(-n)+'d ago':n===0?'Today':n===1?'Tomorrow':'In '+n+' days'}
const opts=(list,v)=>[...new Set(list.filter(Boolean))].map(a=>`<option ${a===v?'selected':''}>${h(a)}</option>`).join('')
const isUrl=url=>/^https?:\/\/[^\s]+$/i.test(url)
const url=(s,t)=>isUrl(s)?`<a href="${h(s)}" target="_blank" rel="noreferrer">${h(t)}${icon('ArrowUpRight',16)}</a>`:''
const empty=msg=>'<div class="empty">'+icon('Inbox',30)+h(msg)+'</div>'
let rows=[],rev=0,busy=false,view='Overview',kind='All dates',month=today().slice(0,7),day='',query='',stage='',country='',route='',sort='',timer,preview,mode='',current='',stale=false
const find=id=>rows.find(r=>r.id===id)
const groups={
 Overview:['LayoutDashboard',active],
 Programmes:['GraduationCap',active],
 Calendar:['CalendarDays',active],
 Pinned:['Star',r=>active(r)&&r.pinned],
 Watchlist:['Bookmark',r=>active(r)&&r.status==='Watching'],
 Preparing:['ClipboardList',r=>active(r)&&preparing(r)],
 Submitted:['Send',r=>active(r)&&sent(r)],
 Decisions:['CircleCheck',r=>active(r)&&decided(r)],
 Archive:['Archive',r=>!r.deleted&&r.status==='Archived'],
 Bin:['Trash2',r=>r.deleted]
}
function notify(msg,undo=''){
 clearTimeout(timer)
 toast.innerHTML=h(msg)+(undo?btn('restore','Undo','','',undo):'')
 toast.className='show'
 timer=setTimeout(()=>toast.className='',5500)
}
async function request(action,params={}){
 const resp=await fetch('/api/tracker',{method:'POST',headers:{'Content-Type':'application/json','X-HEMS':'1'},body:JSON.stringify({action,...params})})
 const data=await resp.json()
 if(!resp.ok)throw Object.assign(Error(data.error||'Request failed'),{status:resp.status})
 return data
}
function unlock(message=''){
 drawer.close();rows=[];rev=0
 root.innerHTML=`<main class="gate"><section><div class="scenery">${logo}</div><form id="login"><h1>Welcome back</h1><p>Unlock your application tracker.</p>
 <label>Access code<input type="password" name="pass" required autocomplete="current-password" autofocus></label>
 <div class="error">${h(message)}</div><button class="primary">Unlock tracker ${icon('ArrowRight')}</button>
 <small>${icon('LockKeyhole',14)} You’ll stay signed in on this device.</small></form></section></main>`
 $('#login input').focus()
}
async function start(pass){
 try{
  const data=await request(pass?'login':'read',{pass})
  rows=data.items;rev=data.revision;stale=false;render()
 }catch(e){unlock(!pass&&e.status===401?'':e.message)}
}
async function save(next,msg,undo=''){
 if(busy)return
 busy=true
 try{
  const data=await request('save',{items:next,revision:rev})
  rows=next;rev=data.revision;drawer.close();stale=false;render();notify(msg,undo)
 }catch(e){
  if(e.status===401)unlock(e.message)
  if(e.status===409)stale=true
  if(drawer.open){$('#warn').textContent=e.message;drawer.scrollTop=0}
  else notify(e.message)
 }finally{busy=false}
}
const modify=(r,patch,msg,undo)=>save(rows.map(a=>a===r?{...a,...patch}:a),msg,undo)
const nav=keys=>keys.map(k=>`<button class="${k===view?'selected':''}" data-a="nav" data-id="${k}">${icon(groups[k][0],19)}${k}${['Overview','Calendar'].includes(k)?'':'<em>'+rows.filter(groups[k][1]).length+'</em>'}</button>`).join('')
function render(){
 const heading=view==='Overview'?fmt(today(),{weekday:'long',month:'long',day:'numeric',year:'numeric'}):view==='Calendar'?'Openings, deadlines and personal targets':rows.filter(groups[view][1]).length+' programmes'
 root.innerHTML=`<div class="shell">
 <div class="shade" data-a="menu"></div><aside>${logo}
 <nav>${nav(['Overview','Programmes','Calendar','Pinned'])}<small>Applications</small>${nav(['Watchlist','Preparing','Submitted','Decisions'])}<small>Library</small>${nav(['Archive','Bin'])}</nav>
 <div class="bottom">${btn('import','Import & export','ArrowDownToLine')}${btn('refresh','Refresh','RefreshCw')}<div class="profile"><b>MH</b><div>My workspace<small>Pakistan time</small></div>${btn('logout','','LogOut','icon','','Sign out')}</div></div></aside>
 <main class="workspace"><div class="mobile">${btn('menu','','Menu','icon','','Navigation')}${logo}${btn('add','','Plus','icon','','Add programme')}</div>
 <header><div><h1>${view}</h1><p>${heading}</p></div><div class="actions">${btn('import','Import','Upload','outline')}${btn('add','Add programme','Plus','primary')}</div></header>
 <section id="body"></section></main>
 <div class="mobile foot">${['Overview','Programmes','Calendar','Pinned'].map(k=>btn('nav',k,groups[k][0],view===k?'on':'',k)).join('')}</div></div>`
 if(view==='Overview')overview()
 else if(view==='Calendar')calendar()
 else catalogue()
}
const when=(r)=>r.estimated?'<small class="verify" title="Confirm this date with the university">Verify</small>':''
const line=(r)=>`<div class="title"><strong>${h(r.program)}</strong><span>${h(r.university)}</span></div>`
const pin=r=>btn('pin','','Star','icon pin '+(r.pinned?'lit':''),r.id,r.pinned?'Unpin':'Pin programme')
function eventLine({r,date,type}){
 return `<article class="event"><button class="line" data-a="detail" data-id="${h(r.id)}"><time>${fmt(date,{day:'2-digit'})}<small>${fmt(date,{month:'short'})}</small></time>
 ${line(r)}<span class="badge ${type}">${icon(type==='Opening'?'CalendarPlus':type==='Deadline'?'Clock3':'CalendarCheck',14)}${type}</span>
 <span class="remaining">${delay(date)}${when(r)}</span>${icon('ChevronRight',16)}</button></article>`
}
function overview(){
 const all=events(rows),up=all.filter(e=>e.date>=today()),late=all.filter(e=>e.type!=='Opening'&&e.date<today())
 const next=up.find(e=>e.type==='Deadline')||up[0]
 const r=next?.r
 const tabs=['All dates','Deadlines','Openings','Follow-ups','Past due']
 const list=kind==='Past due'?late.reverse():up.filter(e=>kind==='All dates'||kind===e.type+'s')
 $('#body').innerHTML=`<section class="hero"><div><small>${icon('CalendarClock',16)} ${r?(r.estimated?'Verify '+next.type.toLowerCase():'Next '+next.type.toLowerCase())+' · '+fmt(next.date):'Application tracker'}</small>
 <h2>${h(r?r.program:'No upcoming dates')}</h2><p>${h(r?r.university:'Add a date to see it here.')}</p>
 ${r?btn('detail','View details','ArrowRight','light',r.id):btn('add','Add programme','Plus','light')}</div></section>
 <div class="metrics">${[['Preparing','In preparation'],['Submitted','Submitted'],['Decisions','Decisions']].map(([k,t],i)=>`<button data-a="nav" data-id="${k}"><i>${icon(groups[k][0],21)}</i><div><span>${t}</span><strong>${rows.filter(groups[k][1]).length}</strong></div>${icon('ChevronRight',16)}</button>`).join('')}</div>
 <div class="sectionHead"><h2>Coming up</h2>${btn('nav','Calendar','CalendarDays','link','Calendar')}</div>
 <div class="tabs">${tabs.map(t=>btn('kind',t+(t==='Past due'&&late.length?' ('+late.length+')':''),'',kind===t?'on':'',t)).join('')}</div>
 <section class="panel">${list.slice(0,8).map(eventLine).join('')||empty('No dates in this view.')}${list.length>8?btn('more','Show all '+list.length+' dates','ChevronRight','more'):''}</section>`
}
function calendar(){
 const start=month+'-01',date=new Date(start),offset=(date.getUTCDay()+6)%7
 const agendaItems=events(rows),all=agendaItems.filter(e=>e.date.startsWith(day||month))
 let cells=''
 for(let i=-offset;i<42-offset;i++){
   const d=plus(start,i),out=!d.startsWith(month)
   if(out&&i>26&&(i+offset)%7===0)break
   const agenda=agendaItems.filter(e=>e.date===d)
   cells+=out?'<div></div>':`<button class="${day===d?'picked':''} ${d===today()?'today':''}" data-a="day" data-id="${d}">${i+1}<div>${[...new Set(agenda.map(e=>e.type))].map(t=>'<i class="'+t+'"></i>').join('')}</div></button>`
 }
 $('#body').innerHTML=`<section class="panel cal"><div class="sectionHead">${btn('prev','','ChevronLeft','icon','','Previous month')}<h2>${fmt(start,{month:'long',year:'numeric'})}</h2>${btn('next','','ChevronRight','icon','','Next month')}</div><div class="grid">${'Mon Tue Wed Thu Fri Sat Sun'.split(' ').map(d=>'<b>'+d+'</b>').join('')}${cells}</div></section>
 <div class="sectionHead"><h2>${day?fmt(day):'This month'}</h2>${btn(day?'allMonth':'today',day?'Full month':'Today','','link')}</div>
 <div class="panel">${all.map(eventLine).join('')||empty('No dates scheduled.')}</div>`
}
const dropdown=(key,title,values,val)=>`<select id="${key}" aria-label="${title}"><option value="">${title}</option>${opts(values,val)}</select>`
function catalogue(){
 const all=rows.filter(groups[view][1])
 $('#body').innerHTML=`<div class="filters"><label class="search">${icon('Search')}<input id="query" placeholder="Search programmes, notes or universities" aria-label="Search programmes" value="${h(query)}"></label>
 ${dropdown('stage','All statuses',stages,stage)}${dropdown('country','All countries',all.map(r=>r.country).sort(),country)}
 ${dropdown('route','All routes',all.map(r=>r.route).sort(),route)}${dropdown('sort','Next date',['University','Programme','Recently submitted','Review flags'],sort)}
 ${btn('clear','Reset','','link')}</div><div id="results"></div>`
 results()
}
const status=r=>`<span class="badge s${stages.indexOf(r.status)}">${h(r.status)}</span>`
function results(){
 let data=rows.filter(groups[view][1]).filter(r=>(!stage||stage===r.status)&&(!country||country===r.country)&&(!route||route===r.route)&&(!query||Object.values(r).join(' ').toLowerCase().includes(query.toLowerCase())))
 const soon=new Map()
 for(const e of events(data))if(e.date>=today()&&!soon.has(e.r))soon.set(e.r,e)
 const upcoming=r=>soon.get(r)
 const value=r=>sort==='University'?r.university:sort==='Programme'?r.program:sort==='Recently submitted'?(r.submittedOn||''):sort==='Review flags'?r.review?'0':'1':upcoming(r)?.date||'9999'
 data.sort((a,b)=>value(a).localeCompare(value(b))*(sort==='Recently submitted'?-1:1))
 $('#results').innerHTML=`<p class="total">${data.length} results</p><div class="panel">${data.map(r=>{
   const e=upcoming(r), date=e?.date||r.submittedOn||r.deadline
   return `<article class="record">${r.deleted?'':pin(r)}<button data-a="detail" data-id="${h(r.id)}" class="line"><div class="title"><strong>${h(r.program)}</strong><span>${h([r.university,r.country].filter(Boolean).join(' · '))}</span>${r.review?'<small class="flag">'+h(r.review)+'</small>':''}</div>${status(r)}<div class="date">${date?fmt(date):'—'}<small>${e?.type||(r.submittedOn?'Submitted':date?'Deadline':'')}${e?when(r):''}</small></div></button>
   ${r.deleted?btn('restore','','RotateCcw','icon',r.id,'Restore'):btn('edit','','Pencil','icon',r.id,'Edit programme')}</article>`
 }).join('')||empty('No matching programmes.')}</div>`
}
function panel(title,content,which,id=''){
 mode=which;current=id
 drawer.innerHTML=`<div class="panelHead"><h2 id="panelTitle">${h(title)}</h2>${btn('close','','X','icon','','Close')}</div><div class="inner"><div id="warn" class="error"></div>${content}</div>`
 if(!drawer.open)drawer.showModal()
 drawer.scrollTop=0
}
function details(r){
 const field=(title,s)=>s?'<h4>'+title+'</h4><p class="copy">'+h(s)+'</p>':''
 const dates=[['Opens',r.opens],['Deadline',r.deadline],['Follow-up',r.target],['Submitted',r.submittedOn]]
 panel('Programme details',`
 <div class="spread">${status(r)}${r.deleted?'':pin(r)}</div><h2>${h(r.program)}</h2><p>${h(r.university)}</p><p>${h([r.country,r.intake].filter(Boolean).join(' · '))}</p>
 ${r.review?'<p class="notice">'+h(r.review)+'</p>':''}
 ${r.deleted?btn('restore','Restore','RotateCcw','primary',r.id):`<div class="actions">${btn('edit','Edit','Pencil','primary',r.id)}${url(r.link,'Open portal')}</div>`}
 ${active(r)&&!sent(r)&&!decided(r)?btn('submitted','Mark submitted today','CircleCheck','link',r.id):''}
 ${field('Next step',r.next)}
 <div class="dates">${dates.map(([k,v])=>'<div><span>'+k+'</span><b>'+(k==='Submitted'&&!v&&sent(r)?'Yes':fmt(v))+'</b></div>').join('')}</div>
 ${r.estimated?'<p class="notice">Verify dates and requirements before applying. These are from earlier research.</p>':''}
 ${field('Date details',r.dateNote)}${field('Application route',r.route)}${field('Route details',r.routeNote)}${field('Fees',r.fees)}${field('Requirements',r.requirements)}${field('Contact',r.contact)}${field('Notes',r.notes)}
 ${url(r.source,'Eligibility source')}${field('Record source',r.origin)}
 ${r.deleted?'':`<div class="spread tail">${btn('archive',r.status==='Archived'?'Unarchive':'Archive','Archive','outline',r.id)}${btn('remove','Remove','Trash2','danger',r.id)}</div>`}`,'detail',r.id)
}
function edit(r={}){
 const input=(key,t,type='text',required='')=>`<label>${h(t)}<input type="${type}" name="${key}" ${required} value="${h(r[key])}"></label>`
 const area=(key,t)=>`<label>${t}<textarea name="${key}" rows="3">${h(r[key])}</textarea></label>`
 const check=(key,t)=>`<label class="check"><input type="checkbox" name="${key}" ${r[key]?'checked':''}>${t}</label>`
 panel(r.id?'Edit programme':'Add programme',`<form id="entry">
 ${input('university','University or consortium','text','required')}${input('program','Programme','text','required')}
 <div class="pair">${input('country','Country')}${input('intake','Intake')}</div>
 <label>Status<select name="status">${opts([...stages,r.status],r.status)}</select></label>
 ${input('next','Next step')}
 <div class="pair">${input('opens','Opens','date')}${input('deadline','Deadline','date')}${input('target','Follow-up','date')}${input('submittedOn','Submitted','date')}</div>
 ${check('estimated','Dates need verification')}${check('submitted','Count as submitted without a date')}
 <label>Application route<select name="route">${opts([...routes,r.route],r.route)}</select></label>
 ${input('link','Application URL','url')}${area('notes','Notes')}
 <details ${r.review?'open':''}><summary>Requirements, contacts & more</summary>
 ${input('fees','Fees')}${input('contact','Contact')}${area('requirements','Requirements')}${area('dateNote','Date details')}${input('source','Eligibility source','url')}${area('routeNote','Route details')}${input('review','Review flag')}</details>
 ${check('pinned','Pin this programme')}
 <div class="savebar">${r.id?btn('remove','','Trash2','danger',r.id,'Remove programme'):''}${btn('close','Cancel','','outline')}<button class="primary">Save programme</button></div></form>`,'edit',r.id)
}
function importer(){
 preview=null
 panel('Import & export',`<h3>Add programmes</h3><p>Choose a CSV or JSON backup, or paste rows from a spreadsheet. Existing programmes are kept.</p>
 <label>File<input id="file" type="file" accept=".csv,.tsv,.json,.txt"></label>
 <label>Paste CSV, JSON or tab-separated rows<textarea rows="5" id="paste" placeholder="University,Programme,Country,Deadline,Link,Notes"></textarea></label>
 <p>Only university and programme are required. Use YYYY-MM-DD for dates.</p><div class="actions">${btn('preview','Preview import','Upload','primary')}${btn('template','CSV template','','link')}</div><div id="preview"></div>
 <hr><h3>Save a backup</h3><p>Includes all ${rows.length} records, including archived and removed items. Keep this file private.</p>
 <div class="actions">${btn('json','Full JSON','Download','outline')}${btn('csv','CSV','Download','outline')}</div>`,'import')
}
function download(type){
 const data=type==='template'?'University,Programme,Country,Deadline,Link,Notes\n':type==='json'?JSON.stringify({version:1,items:rows},null,2):csv(rows)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type:type==='json'?'application/json':'text/csv;charset=utf-8'}))
 a.download='HEMS-'+(type==='template'?'template':today())+(type==='json'?'.json':'.csv')
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function reset(){country=route=query=sort=stage=''}
function navigate(v){
 reset();view=v;day='';render();window.scrollTo(0,0)
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-a]')
 if(!b||busy)return
 const a=b.dataset.a,id=b.dataset.id,r=find(id)
 switch(a){
 case 'menu':$('.shell').classList.toggle('open');break
 case 'nav':navigate(id);break
 case 'clear':reset();catalogue();break
 case 'refresh':await start();break
 case 'logout':try{await request('logout');unlock()}catch{notify('Could not sign out. Retry.')}break
 case 'kind':kind=id;overview();break
 case 'more':{
  const all=events(rows), list=kind==='Past due'?all.filter(e=>e.type!=='Opening'&&e.date<today()).reverse():all.filter(e=>e.date>=today()&&(kind==='All dates'||kind===e.type+'s'))
  b.parentElement.innerHTML=list.map(eventLine).join('');break
 }
 case 'prev':case 'next':{
  const d=new Date(month+'-01');d.setUTCMonth(d.getUTCMonth()+(a==='prev'?-1:1));month=iso(d).slice(0,7);day='';calendar();break
 }
 case 'day':day=day===id?'':id;calendar();break
 case 'allMonth':day='';calendar();break
 case 'today':month=today().slice(0,7);day=today();calendar();break
 case 'close':drawer.close();break
 case 'add':edit();break
 case 'detail':details(r);break
 case 'edit':edit(r);break
 case 'pin':await modify(r,{pinned:!r.pinned},r.pinned?'Unpinned':'Pinned');break
 case 'submitted':edit({...r,status:'Applied',submittedOn:today(),submitted:true}); break
 case 'archive':await modify(r,r.status==='Archived'?{status:r.previous||'Watching'}:{previous:r.status,status:'Archived'},r.status==='Archived'?'Unarchived':'Archived');break
 case 'remove':await modify(r,{deleted:true},'Moved to bin',id);break
 case 'restore':await modify(r,{deleted:false},'Programme restored');break
 case 'import':importer();break
 case 'json':case 'csv':case 'template':download(a);break
 case 'preview':{
  $('#preview').innerHTML='';$('#warn').textContent=''
  try{
   preview=parseImport($('#paste').value,rows)
   const {items,skipped,errors}=preview
   $('#preview').innerHTML=`<h3>${items.length} new · ${skipped.length} duplicate${skipped.length===1?'':'s'} · ${errors.length} invalid</h3>
    <p class="error">${errors.map(h).join('<br>')}</p>
    <div class="sample">${items.map(line).join('')}</div>
    ${skipped.length?'<details><summary>Skipped duplicates</summary>'+skipped.map(line).join('')+'</details>':''}
    ${items.length?btn('apply','Import '+items.length+(items.length===1?' programme':' programmes'),'Check','primary'):''}`
   $('#preview').scrollIntoView({block:'nearest'})
  }catch(e){$('#warn').textContent=e.message}
  break
 }
 case 'apply':if(preview?.items.length)await save([...rows,...preview.items],preview.items.length+(preview.items.length===1?' programme imported':' programmes imported'));break
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='query'){query=e.target.value;results()}
 if(e.target.id==='paste'){$('#preview').innerHTML='';preview=null}
})
document.addEventListener('change',async e=>{
 const {id,value}=e.target
 if(id==='file'&&e.target.files.length){
  const f=e.target.files[0]
  if(f.size>4000000){$('#warn').textContent='Choose a file under 4 MB.';return}
  $('#paste').value=await f.text();$('#preview').innerHTML='';preview=null;$('#warn').textContent=''
 }
 if(['country','stage','sort','route'].includes(id)){
  if(id==='country')country=value
  if(id==='stage')stage=value
  if(id==='sort')sort=value
  if(id==='route')route=value
  results()
 }
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 if(busy)return
 drawer.scrollTop=0
 const form=e.target,data=Object.fromEntries(new FormData(form))
 if(form.id==='login'){form.querySelector('button').disabled=true;await start(data.pass);return}
 if(form.id!=='entry')return
 for(const k in data)data[k]=data[k].trim()
 if(!data.program||!data.university){$('#warn').textContent='Enter a university and programme.';return}
 if(data.opens&&data.deadline&&data.deadline<data.opens){$('#warn').textContent='Deadline precedes opening date.';return}
 for(const k of ['source','link'])if(data[k]&&!isUrl(data[k])){$('#warn').textContent='Enter a web URL starting with https://';return}
 for(const k of ['submitted','estimated','pinned'])data[k]=Boolean(data[k])
 if(!current&&parseImport(JSON.stringify([data]),rows).skipped.length){$('#warn').textContent='Already saved for this intake. Check the archive or bin too.';return}
 if(current)await modify(find(current),data,'Changes saved')
 else await save([...rows,{id:crypto.randomUUID(),origin:'Added manually',...data}],'Programme added')
})
drawer.addEventListener('click',e=>{if(e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)drawer.close()})
drawer.addEventListener('close',()=>{if(stale)start()})
document.addEventListener('visibilitychange',async()=>{
 if(!document.hidden&&$('#body')&&!busy&&!drawer.open){
  try{const data=await request('read');if(!busy&&!drawer.open&&data.revision>rev){rows=data.items;rev=data.revision;render()}}
  catch(e){if(e.status===401)unlock()}
 }
})
start()
