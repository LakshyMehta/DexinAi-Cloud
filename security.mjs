import assert from 'node:assert/strict'
import worker from './worker.js'
let user={id:'one',email_confirmed_at:'today'},calls=0
const accept={limit:async()=>({success:true})}
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',IP_LIMIT:accept,USER_LIMIT:accept,AI:{run:async()=>{calls++;return {response:'Text'}}}}
globalThis.fetch=async()=>Response.json(user)
async function send(payload,headers={}){
 const body=JSON.stringify(payload)
 const req=new Request('https://app.example/api/ai',{method:'POST',headers:{authorization:'Bearer example',origin:'https://app.example','content-type':'application/json','content-length':String(Buffer.byteLength(body)),...headers},body})
 return (await worker.fetch(req,env)).status
}
const normal={task:'summary',text:'Sample note'}
assert.equal(await send(normal,{origin:'https://other.example'}),403)
assert.equal(await send(normal,{'content-type':'text/plain'}),415)
assert.equal(await send({...normal,other:true}),400)
assert.equal(await send({...normal,text:'a'.repeat(16001)}),400)
assert.equal(await send({task:'frame',image:'https://example.org/photo.jpg'}),400)
assert.equal(await send({task:'speech',audio:'unrecognized'}),400)
user.is_anonymous=true
assert.equal(await send(normal),403)
user.is_anonymous=false
env.USER_LIMIT={limit:async()=>({success:false})}
assert.equal(await send(normal),429)
env.USER_LIMIT=accept
assert.equal(calls,0)
assert.equal(await send(normal),200)
assert.equal(calls,1)
console.log('Worker policy checks passed')
env.AI.run=async(id)=>id.includes('llama')?{}:{choices:[{message:{content:'Fallback summary'}}]}
assert.equal(await send(normal),200)
assert.equal(await send({task:'metadata',videoId:'bad'}),400)
