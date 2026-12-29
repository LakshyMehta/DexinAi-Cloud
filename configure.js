import {createInterface} from 'node:readline/promises'
import {readFileSync,writeFileSync} from 'node:fs'
const rl=createInterface({input:process.stdin,output:process.stdout})
try{
 const url=(await rl.question('Supabase Project URL (https://...supabase.co): ')).trim().replace(/\/$/,'')
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))throw Error('Use the project URL, without paths or query parameters.')
 const key=(await rl.question('Supabase publishable key (sb_publishable_...): ')).trim()
 if(!/^sb_publishable_[a-zA-Z0-9_-]{10,}$/.test(key))throw Error('Only an sb_publishable_ key can be used. Never enter a secret key.')
 const r=await fetch(url+'/auth/v1/settings',{headers:{apikey:key}})
 if(!r.ok)throw Error('Supabase did not accept these settings. Check the URL and key.')
 const file=readFileSync('wrangler.toml','utf8')
 writeFileSync('wrangler.toml',file.replace(/^SUPABASE_URL = .*$/m,'SUPABASE_URL = "'+url+'"').replace(/^SUPABASE_PUBLISHABLE_KEY = .*$/m,'SUPABASE_PUBLISHABLE_KEY = "'+key+'"'))
 console.log('Project verified. Confirm that schema.sql ran successfully before deployment.')
}finally{rl.close()}
