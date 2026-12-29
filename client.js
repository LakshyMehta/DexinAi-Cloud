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
  const b=e.submitter||$(id)
  if(b.disabled)return
  b.disabled=true
  try{await handler(e)}catch(e){fail(e)}finally{b.disabled=false}
 })
}
async function checked(req){const {data,error}=await req;if(error)throw error;return data}
function page(name){
 revision++
 if(previewURL)URL.revokeObjectURL(previewURL)
 previewURL=null
 $('original').removeAttribute('href')
 $('original').onclick=null
 selected=null
 notify()
 $('preview').replaceChildren()
 for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!==name
 for(const el of document.querySelectorAll('[data-page]'))el.classList.toggle('active',el.dataset.page===name)
 history.replaceState({page:name==='item'?'library':name},'')
 window.scrollTo(0,0)
 if(name==='library')load().catch(fail)
}
for(const el of document.querySelectorAll('[data-page]'))el.onclick=()=>page(el.dataset.page)
const dark=on=>document.body.classList.toggle('dark',on)
dark(localStorage.cloudTheme?localStorage.cloudTheme==='dark':matchMedia('(prefers-color-scheme:dark)').matches)
$('theme').onclick=()=>{localStorage.cloudTheme=document.body.classList.toggle('dark')?'dark':'light'}
function signed(session){
 if(!session)return
 uid=session.user.id
 for(const id of ['q','kind','sort'])$(id).value=sessionStorage[uid+'_'+id]||$(id).value
 document.querySelector('nav').hidden=false
 $('auth').reset()
 page(history.state?.page==='store'?'store':'library')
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
 put('config','Use at least 12 characters for new accounts. Confirm your email before signing in.')
 signed(session)
}
init().catch(e=>{put('config',e.message);$('auth').querySelectorAll('button').forEach(b=>b.disabled=true)})
action('auth',async e=>{
 if(!db)return
 const create=e.submitter.id==='signup'
 const credentials={email:val('email'),password:$('password').value}
 if(create&&credentials.password.length<12)throw Error('Use at least 12 characters for your new password.')
 const {session}=await checked(create?db.auth.signUp(credentials):db.auth.signInWithPassword(credentials))
 if(session)signed(session)
 else notify('Check your email for a confirmation link, then sign in.')
},'submit')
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
  s.textContent=r.kind+' · '+new Date(r.created_at).toLocaleDateString()
  b.append(s,r.title)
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
 b.onclick=()=>{$('save').reset();show(r.id).catch(fail)};$('notice').append(b)
}
function kind(f){
 for(const [k,re] of Object.entries({Video:/\.(mp4|m4v|mov|webm|mkv|avi)$/i,Image:/\.(png|webp|gif|jpe?g|avif)$/i,Audio:/\.(wav|ogg|mp3|aac|m4a|flac)$/i,Document:/\.(pdf|docx?|md|csv|txt|json|pptx|xlsx|rtf)$/i}))if(re.test(f.name))return k
 return 'Other'
}
action('save',async()=>{
 const file=$('file').files[0],url=val('url'),auto=$('opt').checked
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
 let warning=''
 if(file){
  notify('Saving your file…')
  try{r.body=await extract(file)}catch{warning='Text extraction failed. Try adding notes.'}
  await checked(bucket.upload(path(r),file,{contentType:'application/octet-stream'}))
 }
 const {error}=await table().insert(r)
 if(error){
  const other=await existing()
  if(file&&other?.id!==r.id)await checked(bucket.remove([path(r)]))
  if(other)return duplicate(other)
  throw error
 }
 $('save').reset()
 await show(r.id)
 if(auto)await analyze(r,file,generate)
 else notify('Saved to your library. '+warning)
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

 selected=r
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
 const payload=await res.json()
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
 $('analyze').disabled=true
 try{
  if(['Audio','Image','Video'].includes(r.kind)){
   notify('Saved. Examining media samples… Keep this tab open.')
   const result=await media(file||await checked(bucket.download(path(r))),r.kind,ai)
   if(result){
    r.body=result
    await checked(table().update({body:result}).eq('id',r.id))
    if(selected?.id===r.id){selected.body=result;put('body',result)}
   }
  }
  const text=evidence(r)
  if(!text)throw Error('Saved without a summary. Add notes or a transcript, then try again.')
  notify('Saved. Preparing a summary…')
  const [first,...lines]=(await ai('summary',{text})).split('\n')
  const patch={summary:lines.join('\n').trim()||first}
  if(generate&&first&&lines.length)patch.title=first.replace(/^Title:\s*/i,'').slice(0,250)
  await checked(table().update(patch).eq('id',r.id))
  if(selected?.id===r.id)await show(r.id)
  notify('Summary ready.')
 }finally{$('analyze').disabled=false}
}
action('analyze',()=>analyze(selected))
action('ask',async()=>{
 const r=selected,question=val('question'),text=evidence(r,question)
 if(!text)throw Error('Add notes or analyze the file first.')
 put('answer','Reading…')
 try{const reply=await ai('ask',{text,question});if(selected===r)put('answer',reply)}
 catch(e){put('answer','');throw e}
},'submit')
