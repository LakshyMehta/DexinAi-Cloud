import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker.js'
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'}
assert.equal((await worker.fetch(new Request('https://example.org/api/ai',{method:'POST'}),env)).status,401)
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage()
 const csp=readFileSync('headers.template','utf8').split('Content-Security-Policy: ')[1].split('\n')[0].replaceAll('PROJECT_ORIGIN',env.SUPABASE_URL)
 p.setDefaultTimeout(3000)
 p.on('pageerror',console.error)
 let rows=[]
 await p.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url()),path=u.pathname
  const reply=(json)=>r.fulfill({json,headers:{'access-control-allow-origin':'*'}})
  if(req.method()==='OPTIONS')return r.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-methods':'*','access-control-allow-headers':req.headers()['access-control-request-headers']}})
  if(path==='/api/config')return reply({url:env.SUPABASE_URL,key:env.SUPABASE_PUBLISHABLE_KEY})
  if(path==='/api/ai')return reply({result:'Test title\nTest summary'})
  if(path.startsWith('/auth/'))return reply({access_token:'example',refresh_token:'refresh',expires_in:3600,token_type:'bearer',user:{id:'abc',email:'sample@example.org'}})
  if(path.startsWith('/storage/'))return reply({Key:'x',signedURL:'/object/sign/test'})
  if(path.includes('/rpc/'))return reply(rows.map(x=>({id:x.id})))
  if(path==='/rest/v1/library'){
   const find=k=>rows.find(row=>'eq.'+row[k]===u.searchParams.get(k))
   if(req.method()==='POST'){rows.push({...req.postDataJSON(),created_at:new Date().toISOString()});return reply([])}
   if(req.method()==='DELETE'){rows=rows.filter(x=>x!==find('id'));return reply([])}
   if(req.method()==='PATCH'){Object.assign(find('id'),req.postDataJSON());return reply(find('id'))}
   if(u.searchParams.has('fingerprint'))return reply(rows.filter(x=>x===find('fingerprint')))
   return reply(u.searchParams.has('id')?find('id'):rows)
  }
  if(path==='/')return r.fulfill({path:'public/index.html',headers:{'content-security-policy':csp}})
  if(['/', '/client.js','/client.css','/demo.mp4','/frame0.jpg'].includes(path))return r.fulfill({path:'public'+(path==='/'?'/index.html':path)})
  return r.abort()
 })
 await p.goto('https://test.example/')
 await p.waitForSelector('#hero');await p.waitForSelector('#demo');await p.click('#s');await p.waitForSelector('#auth');await p.click('#homeBtn')
 await p.click('#account')
 await p.fill('#email','sample@example.org');await p.fill('#password','sampletest')
 await p.click('#auth .primary')
 await p.click('#s')
 await p.fill('#title','<em>Example</em>')
 await p.click('#lb');await p.fill('#url','https://example.com');await p.click('#submitBtn')
 await p.waitForSelector('#heading')
 assert.equal(await p.textContent('#heading'),'<em>Example</em>')
 assert.equal(await p.locator('#heading em').count(),0)
 await p.click('#s');await p.click('#lb');await p.fill('#url','https://example.com');await p.click('#submitBtn')
 await p.click('#notice button')
 await p.click('#item details summary')
 await p.fill('#rename','Renamed');await p.click('#edit button')
 await p.waitForSelector('text=Changes saved',{timeout:2500})
 await p.click('#s')
 await p.setInputFiles('#file',{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('meeting notes')})
 assert.equal(await p.locator('#opt').count(),0);await p.click('#submitBtn')
 await p.waitForSelector('text=Summary ready.')
 assert.equal(rows.length,2);assert.equal(rows[1].body,'meeting notes')
 await p.fill('#question','when?');await p.click('#ask .primary');await p.waitForSelector('#answer:has-text("Test summary")')
 p.on('dialog',d=>d.accept())
 await p.click('#remove');await p.waitForSelector('#cards button')
 await p.fill('#q','Renamed');await p.waitForTimeout(350)
 assert.equal(rows.length,1)
 await p.reload();await p.waitForSelector('#cards button')
 assert.equal(await p.inputValue('#q'),'Renamed')
 await p.setViewportSize({width:375,height:800})
 assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true)
 console.log('Browser checks passed')
}finally{await b.close()}
