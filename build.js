import {build} from 'esbuild'
import {copyFileSync} from 'node:fs'
await build({entryPoints:['client.js'],bundle:true,jsx:"automatic",loader:{".woff2":"dataurl",".woff":"dataurl"},minify:true,format:'esm',outfile:'public/client.js'})
copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs','public/pdf.worker.min.mjs')
import {readFileSync,writeFileSync} from 'node:fs'
const config=readFileSync('wrangler.toml','utf8')
const origin=config.match(/^SUPABASE_URL = "(https:\/\/[a-z0-9-]+\.supabase\.co)"$/m)?.[1]||''
writeFileSync('public/_headers',readFileSync('headers.template','utf8').replaceAll('PROJECT_ORIGIN',origin))
