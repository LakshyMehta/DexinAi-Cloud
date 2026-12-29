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
  if(path.endsWith('/signup'))return reply({id:'abc',email:'sample@example.org'})
  if(path.endsWith('/verify')&&req.postDataJSON().token!=='123456')return r.fulfill({status:403,json:{error_code:'otp_expired',msg:'bad'},headers:{'access-control-allow-origin':'*'}})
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
 await p.waitForSelector('#hero')
 await p.click('#account')
 await p.click('#signup')
 await p.fill('#email','sample@example.org')
 await p.fill('#password','examplePass123');await p.click('#reveal');assert.equal(await p.getAttribute('#password','type'),'text')
 await p.fill('#confirm','wrong');await p.click('#submitAuth');await p.waitForSelector('text=The passwords')
 await p.fill('#confirm','examplePass123');await p.click('#submitAuth')
 await p.waitForSelector('#code');await p.reload()
 await p.fill('#code','111111');await p.click('#submitAuth');await p.waitForSelector('text=That code')
 await p.fill('#code','123456');await p.click('#submitAuth');await p.waitForSelector('#library')
 console.log('signup flow passed')
}finally{await b.close()}
