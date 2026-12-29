import './design.jsx'
import {createClient} from '@supabase/supabase-js'
import {extract,media} from './media.js'
const $=id=>document.getElementById(id), val=id=>$(id).value.trim(), put=(id,t)=>$(id).textContent=t
let previewURL,db,uid,bucket,rows=[],selected,revision=0
const table=()=>db.from('library')
const path=r=>uid+'/'+r.id
function notify(t=''){put('notice',t);$('notice').hidden=!t}
function fail(e){notify(e.message||'Could not complete the request. Check your connection.')}
function action(id,handler,event='click'){
 $(id).addEventListener(event,async e=>{
  e.preventDefault()
  const b=e.submitter||$(id).querySelector('button.primary')||$(id)
  if(b.disabled)return
  b.disabled=true
  try{await handler(e)}catch(e){fail(e)}finally{b.disabled=false}
 })
}
async function checked(req){const {data,error}=await req;if(error)throw error;return data}
const jobs=new Set()
let destination='library',plays=0
const demo=$('demo')
demo.muted=true
demo.onended=()=>{if(++plays<5&&document.body.dataset.page==='home'){demo.currentTime=0;demo.play().catch(()=>{})}}
function page(name){
 if(name==='fetch')name='library'
 if(!uid&&['store','library','item'].includes(name)){destination=name==='store'?name:'library';name='login'}
 document.body.dataset.page=name
 if(name==='home'&&plays<5)demo.play().catch(()=>{})
 else demo.pause()
 if(name==='store')recent()

 revision++
 if(previewURL)URL.revokeObjectURL(previewURL)
 previewURL=null
 $('original').removeAttribute('href')
 $('original').onclick=null
 selected=null
 notify()
 $('preview').replaceChildren()
 for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!==name
 for(const el of document.querySelectorAll('header [data-page]'))el.classList.toggle('on',el.dataset.page===(name==='item'?'library':name))
 history.replaceState({page:name==='item'?'library':name},'')
 window.scrollTo(0,0)
 if(name==='library')load().catch(fail)
}
for(const el of document.querySelectorAll('button[data-page]'))el.onclick=()=>page(el.dataset.page)
window.page=page
document.documentElement.dataset.theme=localStorage.dexinTheme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')
const startPage=history.state?.page
const isReload=performance.getEntriesByType('navigation')[0]?.type==='reload'
function source(link){
 $('link').hidden=!link;$('drop').hidden=link
 $('url').disabled=!link;$('file').disabled=link
 $('fb').classList.toggle('on',!link);$('lb').classList.toggle('on',link)
 if(link)$('url').focus()
}
source(false)
$('fb').onclick=()=>source(false)
$('lb').onclick=()=>source(true)
$('file').onchange=()=>put('filename',$('file').files[0]?.name||'One file up to 45 MiB')
$('drop').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('file').click()}}
$('drop').ondragover=e=>e.preventDefault()
$('drop').ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length!==1)return notify('Choose one file at a time.');$('file').files=e.dataTransfer.files;$('file').onchange()}
document.addEventListener('paste',e=>{
 if(e.target===document.body&&uid&&['home','store'].includes(document.body.dataset.page)){
  const text=e.clipboardData.getData('text').trim()
  if(/^https?:/.test(text)){e.preventDefault();page('store');source(true);$('url').value=text}
 }
})
function resetSave(){
 $('save').reset();$('file').onchange();source(false)
}
async function recent(){
 $('recent').replaceChildren()
 try{
 const latest=await checked(table().select('id,title').order('created_at',{ascending:false}).limit(4))
 if(!latest.length)return
 const h=document.createElement('h2');h.textContent='Your latest saves';$('recent').replaceChildren(h)
 for(const r of latest){
  const b=document.createElement('button')
  b.textContent=r.title+' ↗';b.onclick=()=>show(r.id).catch(fail);$('recent').append(b)
 }
 }catch(e){if(document.body.dataset.page==='store')fail(e)}
}
function filters(){
 $('filters').replaceChildren()
 for(const option of $('kind').options){
  const b=document.createElement('button');b.textContent=option.value
  b.classList.toggle('on',option.selected)
  b.onclick=()=>{$('kind').value=option.value;filters();$('kind').oninput()}
  $('filters').append(b)
 }
}
function progress(){
 const running=jobs.has(selected?.id)
 $('analyze').disabled=running;$('progress').hidden=!running
}
function signed(session,restore=false){
 if(!session)return
 sessionStorage.removeItem('pendingSignup')
 uid=session.user.id
 for(const id of ['q','kind','sort'])$(id).value=sessionStorage[uid+'_'+id]||$(id).value
 $('account').hidden=true;$('logout').hidden=false;filters()
 $('auth').reset()
 page(restore?(isReload&&['store','library'].includes(startPage)?startPage:'home'):destination)
}
async function init(){
 const config=await (await fetch('/api/config')).json()
 if(!config.url)throw Error(config.error||'Setup incomplete')
 db=createClient(config.url,config.key,{auth:{storage:sessionStorage,flowType:'pkce'}})
 bucket=db.storage.from('dexin-private')
 const {session}=await checked(db.auth.getSession())
 db.auth.onAuthStateChange((event,s)=>{
  if(uid&&(!s||s.user.id!==uid))location.replace('/')
 })
 put('config','')
 if(session)signed(session,true)
 else if(sessionStorage.pendingSignup){
  page("login")
  const x=JSON.parse(sessionStorage.pendingSignup)
  $('email').value=x.email
  challenge(x.email,x.wait)
 }else if(document.body.dataset.page==="home")page("home")
}
let mode='signin',pending='',until=0,busy=false
function reveal(show){
 for(const id of ['password','confirm'])$(id).type=show?'text':'password'
 put('reveal',show?'Hide':'Show')
 $('reveal').setAttribute('aria-label',show?'Hide password':'Show password')
 $('reveal').setAttribute('aria-pressed',String(show))
}
function tick(){
 const left=Math.ceil((until-Date.now())/1000)
 $('resend').disabled=busy||left>0
 put('resend',left>0?'Resend in '+left+'s':'Resend code')
}
setInterval(()=>{if(mode==='verify')tick()},1000)
function screen(next){
 mode=next
 const verify=mode==='verify',create=mode==='signup'
 notify();put('config','');reveal(false)
 $('password').value=$('confirm').value=$('code').value=''
 $('credentials').hidden=$('email').disabled=$('password').disabled=verify
 $('repeat').hidden=$('confirm').disabled=!create
 $('password').autocomplete=create?'new-password':'current-password'
 $('password').minLength=create?12:1
 $('codeStep').hidden=$('code').disabled=$('resend').hidden=!verify
 put('stage',verify?'STEP 2 OF 2':create?'STEP 1 OF 2':'YOUR ACCOUNT')
 put('authHeading',verify?'Check your inbox':create?'Create your account':'Welcome back')
 put('hint',verify?'Enter the code sent to '+pending+'. Check spam if it hasn’t arrived.':create?'Choose a password of at least 12 characters. We’ll email you a verification code.':'Sign in to open your library.')
 put('submitAuth',verify?'Verify email':create?'Send verification code':'Sign in')
 put('promptText',verify?'Wrong email?':create?'Already have an account?':'New to DexinAi?')
 put('signup',verify?'Start over':create?'Sign in':'Create account')
 tick()
 if(verify)$('code').focus()
}
$('reveal').onclick=()=>reveal($('password').type==='password')
$('signup').onclick=()=>{sessionStorage.removeItem('pendingSignup');screen(mode==='signin'?'signup':'signin')}
function challenge(email,wait){
 pending=email;until=wait
 sessionStorage.pendingSignup=JSON.stringify({email,wait})
 screen('verify')
}
async function runAuth(fn){
 if(busy||!db)return
 busy=true;notify()
 $('signup').disabled=$('submitAuth').disabled=true;tick()
 try{await fn()}catch(err){
  if(err.status===429||/rate limit/i.test(err.message))notify('Too many requests. Wait before trying again, or use the latest code in your inbox.')
  else if(mode==='verify'&&['otp_expired','otp_disabled','invalid_credentials'].includes(err.code))notify('That code is invalid or expired. Check the latest email or request another code.')
  else if(err.code==='email_not_confirmed'){challenge(val('email'),0);notify('Your email is not verified yet. Enter your code or request a new one.')}
  else fail(err)
 }finally{busy=false;$('signup').disabled=$('submitAuth').disabled=false;tick()}
}
$('resend').onclick=()=>runAuth(async()=>{
 await checked(db.auth.resend({type:'signup',email:pending}))
 challenge(pending,Date.now()+60000)
 put('config','Use the most recent code.')
})
$('auth').onsubmit=e=>{
 e.preventDefault()
 runAuth(async()=>{
  if(mode==='verify'){
   const {session}=await checked(db.auth.verifyOtp({type:'email',email:pending,token:val('code')}))
   if(!session)throw Error('Please sign in to continue.')
   signed(session);notify('Email verified. Welcome to DexinAi Cloud!')
   return
  }
  const credentials={email:val('email'),password:$('password').value}
  if(mode==='signin'){
   const {session}=await checked(db.auth.signInWithPassword(credentials))
   signed(session);return
  }
  if(credentials.password!==$('confirm').value)throw Error('The passwords don’t match. Please check both fields.')
  const {session}=await checked(db.auth.signUp(credentials))
  if(session){signed(session);notify('Your account is active. Email verification is disabled on this project.');return}
  challenge(credentials.email,Date.now()+60000)
 })
}
init().catch(e=>{notify(e.message);put('config',e.message);$('auth').querySelectorAll('button').forEach(b=>b.disabled=true)})
action('logout',async()=>{for(const k of ['q','kind','sort'])sessionStorage.removeItem(uid+'_'+k);await checked(db.auth.signOut({scope:'local'}));location.replace('/')})
async function load(){
 const rev=revision
 const all=[]
 for(let start=0;;start+=100){
  const part=await checked(table().select('id,title,kind,tags,created_at').order('created_at',{ascending:false}).order('id').range(start,start+99))
  if(rev!==revision)return
  all.push(...part)
  if(part.length<100)break
 }
 rows=all
 await render()
}
let searchSeq=0,timer
async function render(){
 const seq=++searchSeq,query=val('q')
 let matches=rows
 if(query){
  const ids=await checked(db.rpc('search_library',{phrase:query}))
  if(seq!==searchSeq)return
  const set=new Set(ids.map(x=>x.id))
  matches=rows.filter(x=>set.has(x.id))
 }
 const list=matches.filter(r=>val('kind')==='All'||val('kind')===r.kind)
 if($('sort').selectedIndex===1)list.reverse()
 if($('sort').selectedIndex===2)list.sort((a,b)=>a.title.localeCompare(b.title))
 put('count',list.length?list.length+' saved':rows.length?'No matches. Try fewer words or choose All.':'Your library is empty. Start with Store it.')
 $('cards').replaceChildren()
 for(const r of list){
  const b=document.createElement('button'),s=document.createElement('small')
  const badge=document.createElement('span'),title=document.createElement('span')
  badge.className='typeBadge';badge.dataset.kind=r.kind;badge.textContent=r.kind
  title.className='cardTitle';title.textContent=r.title
  s.textContent=jobs.has(r.id)?'Analyzing…':new Date(r.created_at).toLocaleDateString()
  b.append(badge,title,s)
  b.onclick=()=>show(r.id).catch(fail)
  $('cards').append(b)
 }
}
for(const id of ['q','kind','sort']){

 $(id).oninput=()=>{sessionStorage[uid+'_'+id]=$(id).value;clearTimeout(timer);timer=setTimeout(()=>render().catch(fail),200)}
}
function duplicate(r){
 notify('Already stored as “'+r.title+'”. ')
 const b=document.createElement('button');b.textContent='Open in Fetch it'
 b.onclick=()=>{resetSave();show(r.id).catch(fail)};$('notice').append(b)
}
function kind(f){
 for(const [k,re] of Object.entries({Video:/\.(mp4|m4v|mov|webm|mkv|avi)$/i,Image:/\.(png|webp|gif|jpe?g|avif)$/i,Audio:/\.(wav|ogg|mp3|aac|m4a|flac)$/i,Document:/\.(pdf|docx?|md|csv|txt|json|pptx|xlsx|rtf)$/i}))if(re.test(f.name))return k
 return 'Other'
}
action('save',async()=>{
 const file=$('file').disabled?null:$('file').files[0],url=$('url').disabled?'':val('url')
 if(Boolean(file)===Boolean(url))throw Error('Choose one file or paste one link.')
 if(file&&(!file.size||file.size>45*1024**2))throw Error('Choose a nonempty file up to 45 MiB.')
 let link=null
 if(url){
  const u=new URL(url)
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Use a public http or https address without credentials.')
  link=u.href
  if(link.length>4096)throw Error('That link is too long.')
 }
 notify('Checking your library…')
 if(file&&(/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/.test(file.name)||file.name.length>500))throw Error('Rename the file using a plain filename.')
 const hash=await crypto.subtle.digest('SHA-256',file?await file.arrayBuffer():new TextEncoder().encode(link))
 const fingerprint=(file?'f':'l')+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
 const existing=()=>checked(table().select('id,title').eq('fingerprint',fingerprint).maybeSingle())
 const match=await existing()
 if(match)return duplicate(match)
 const r={id:crypto.randomUUID(),fingerprint,filename:file?.name||null,link,kind:file?kind(file):'Link',title:(val('title')||file?.name||link).slice(0,300),tags:val('tags'),notes:val('notes'),body:''}
 const generate=!val('title')
 if(file){
  notify('Saving your file…')
  await checked(bucket.upload(path(r),file,{contentType:'application/octet-stream'}))
 }
 const {error}=await table().insert(r)
 if(error){
  const other=await existing()
  if(file&&other?.id!==r.id)await checked(bucket.remove([path(r)]))
  if(other)return duplicate(other)
  throw error
 }
 resetSave()
 const opening=show(r.id).catch(fail)
 await analyze(r,file,generate)
 await opening
},'submit')
async function show(id){
 page('item')
 const rev=revision
 $('item').hidden=true
 notify('Opening item…')
 const r=await checked(table().select('*').eq('id',id).single())
 let url=r.link
 if(r.link){
  const parsed=new URL(r.link)
  if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error('Invalid bookmark.')
 }
 if(rev!==revision)return

 selected=r;progress()
 $('item').hidden=false;notify()
 put('heading',r.title);put('body',r.body||'No extracted text yet. Add notes or try analysis.')
 put('summary',r.summary||'No summary yet. Analysis uses the free AI quota.')
 put('answer','');$('question').value=''
 $('rename').value=r.title;$('retag').value=r.tags;$('renote').value=r.notes
 if(r.link){
  $('original').href=url
  put('original','Open '+new URL(url).hostname+' ↗')
  return
 }
 put('original','Download original')
 $('original').href='#'
 $('original').onclick=async e=>{
  e.preventDefault()
  try{
   if(!confirm('Download “'+r.filename+'”? Only open files you trust.'))return
   const data=await checked(bucket.download(path(r)))
   if(rev!==revision)return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(data.slice(0,data.size,'application/octet-stream'))
   a.download=r.filename.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_')
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){fail(e)}
 }
 const tag={Image:'img',Audio:'audio',Video:'video'}[r.kind]
 if(tag&&kind({name:r.filename})===r.kind){
  const blob=await checked(bucket.download(path(r)))
  if(rev!==revision)return
  const el=document.createElement(tag)
  el.controls=true;el.preload='metadata'
  previewURL=URL.createObjectURL(blob.slice(0,blob.size,'application/octet-stream'))
  el.src=previewURL;$('preview').append(el)
 }
}
action('edit',async()=>{
 if(!val('rename'))throw Error('Enter a title.')
 const r=selected
 await checked(table().update({title:val('rename'),tags:val('retag'),notes:val('renote')}).eq('id',r.id).select('id').single())
 await show(r.id);notify('Changes saved. Analyze again to refresh the summary.')
},'submit')
action('remove',async()=>{
 const r=selected
 if(!confirm('Delete “'+r.title+'” and its analysis permanently from DexinAi Cloud?'))return
 if(r.filename)await checked(bucket.remove([path(r)]))
 await checked(table().delete().eq('id',r.id))
 page('library');notify('Deleted from your cloud library.')
})
async function ai(task,data){
 const {session}=await checked(db.auth.getSession())
 if(!session)throw Error('Sign in again.')
 const res=await fetch('/api/ai',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({task,...data})})
 const payload=await res.json().catch(()=>({error:'Cloud AI returned HTTP '+res.status+'. Try again later.'}))
 if(!res.ok||typeof payload.result!=='string')throw Error(payload.error||'AI unavailable. Try again later.')
 return payload.result.trim()
}
function evidence(r,q=''){
 const blocks=(r.notes+'\n'+r.body).match(/[\s\S]{1,1200}/g)||[]
 if(q){
  const words=q.toLowerCase().split(/\W+/).filter(w=>w.length>3)
  const score=b=>words.reduce((s,w)=>s+Number(b.toLowerCase().includes(w)),0)
  blocks.sort((a,b)=>score(b)-score(a))
 }else if(blocks.length>12)return Array.from({length:12},(_,i)=>blocks[Math.round(i*(blocks.length-1)/11)]).join('\n')
 return blocks.slice(0,12).join('\n').trim()
}
async function analyze(r,file,generate=false){
 if(jobs.has(r.id))return
 jobs.add(r.id);progress()
 try{
  if(['Audio','Image','Video'].includes(r.kind)){
   notify('Saved. Examining media samples… Keep this tab open.')
   let result
   try{result=await media(file||await checked(bucket.download(path(r))),r.kind,ai)}
   catch(e){if(!evidence(r))throw e}
   if(result){
    r.body=result
    await checked(table().update({body:result}).eq('id',r.id))
    if(selected?.id===r.id){selected.body=result;put('body',result)}
   }
  }
  else if(r.filename&&!r.body.trim()){
   let body=''
   try{
    const source=file||await checked(bucket.download(path(r)))
    body=await extract(file||new File([source],r.filename),ai)
   }catch(e){
    if(!r.notes.trim())throw Error('File saved. Analysis failed. '+e.message)
   }
   if(body.trim()){
    await checked(table().update({body}).eq('id',r.id))
    r.body=body
    if(selected?.id===r.id){selected.body=body;put('body',body)}
   }
  }
  if(r.link&&!r.body){
   const u=new URL(r.link)
   const host=u.hostname.replace(/^(www|m)\./,'')
   const videoId=host==='youtu.be'?u.pathname.split('/')[1]:host==='youtube.com'?(u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]):null
   if(/^[A-Za-z0-9_-]{11}$/.test(videoId||'')){
    try{
     r.body=await ai('metadata',{videoId})
     await checked(table().update({body:r.body}).eq('id',r.id))
    }catch(e){if(!r.notes.trim())throw e}
   }
  }
  const text=evidence(r)
  if(!text)throw Error(r.link?'Link saved. DexinAi could not read the linked content. Upload the original file or add notes and retry.':'File saved. No text or usable media was extracted. Try a PDF, DOCX or TXT export, or add notes and retry.')
  notify('Saved. Preparing a summary…')
  const [first,...lines]=(await ai('summary',{text})).split('\n')
  const patch={summary:(r.link&&r.body?'Based on page details and available notes, not video playback.\n\n':'')+(lines.join('\n').trim()||first)}
  if(generate&&first&&lines.length)patch.title=first.replace(/^Title:\s*/i,'').slice(0,250)
  await checked(table().update(patch).eq('id',r.id))
  if(selected?.id===r.id){
   Object.assign(selected,patch);put('summary',patch.summary);put('body',r.body||'No extracted text.')
   if(patch.title){put('heading',patch.title);$('rename').value=patch.title}
  }
  notify('Summary ready.')
 }catch(e){
  if(selected?.id===r.id&&!selected.summary)put('summary',e.message)
  throw e
 }finally{
  jobs.delete(r.id);progress()
  if(document.body.dataset.page==='library')load().catch(fail)
  if(document.body.dataset.page==='store')recent()
 }
}
action('analyze',()=>analyze(selected,null,[selected.filename,selected.link].includes(selected.title)))
for(const [id,q] of [['brief','Summarize this item.'],['points','List the key takeaways.']]){
 $(id).onclick=()=>{$('question').value=q;$('ask').requestSubmit($('ask').querySelector('.primary'))}
}
action('ask',async()=>{
 const r=selected,question=val('question'),text=evidence(r,question)
 if(!text)throw Error('Add notes or analyze the file first.')
 put('answer','Reading…')
 try{const reply=await ai('ask',{text,question});if(selected===r)put('answer',reply)}
 catch(e){put('answer','');throw e}
},'submit')
