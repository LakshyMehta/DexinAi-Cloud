import {unzipSync,strFromU8} from 'fflate'
export async function extract(f,ai){
 if(/\.(txt|csv|json|md|log|vtt|srt|tsv|markdown|xml|yaml|yml)$/i.test(f.name))return f.slice(0,200000).text()
 if(/\.docx$/i.test(f.name)){
  if(f.size>16*1024**2)throw Error('Document too large for extraction.')
  let seen=false
  const entries=unzipSync(new Uint8Array(await f.arrayBuffer()),{filter:e=>{
   if(e.name!=='word/document.xml')return false
   if(seen||e.originalSize>8000000||e.originalSize>200*e.size)throw Error('Unsupported document.')
   seen=true
   return true
  }})
  const raw=strFromU8(entries['word/document.xml'])
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Unsupported document.')
  const xml=new DOMParser().parseFromString(raw,'application/xml')
  return Array.from(xml.getElementsByTagName('w:p'),p=>p.textContent).join('\n').slice(0,200000)
 }
 if(/\.pdf$/i.test(f.name)){
  const pdf=await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs'
  const doc=await pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false,enableXfa:false,maxImageSize:16000000}).promise
  let out=''
  try{for(let i=1;i<=Math.min(100,doc.numPages)&&out.length<200000;i++){
   const page=await doc.getPage(i)
   out+=(await page.getTextContent()).items.map(x=>x.str).join(' ')+'\n'
  }
  if(!out.trim()&&ai){
   out='Scanned PDF. Sampled pages from '+doc.numPages+' total.\n'
   for(let i=1;i<=Math.min(3,doc.numPages);i++){
    const page=await doc.getPage(i),size=page.getViewport({scale:1})
    const viewport=page.getViewport({scale:960/Math.max(size.width,size.height)})
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
    await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
    out+='Page '+i+': '+await ai('frame',{image:canvas.toDataURL('image/jpeg',.72)})+'\n'
   }
  }
  }finally{await doc.destroy()}
  return out.slice(0,200000)
 }
 return ''
}
function wait(el,event,run){
 return new Promise((resolve,reject)=>{
  const t=setTimeout(()=>reject(Error('Media timeout')),10000)
  el['on'+event]=()=>{clearTimeout(t);resolve()}
  el.onerror=()=>{clearTimeout(t);reject(Error('Unsupported playback format'))}
  run()
 })
}
async function speech(file,ai){
 const ctx=new OfflineAudioContext(1,16000,16000)
 const decoded=await ctx.decodeAudioData(await file.arrayBuffer())
 const parts=[]
 for(let offset=0;offset<Math.min(decoded.duration,180);offset+=60){
  const size=Math.ceil(Math.min(60,decoded.duration-offset)*16000)
  const mono=new OfflineAudioContext(1,size,16000),src=mono.createBufferSource()
  src.buffer=decoded;src.connect(mono.destination);src.start(0,offset)
  const samples=(await mono.startRendering()).getChannelData(0)
  if(!samples.some(x=>Math.abs(x)>.01))continue
  const bytes=new Uint8Array(44+size*2),d=new DataView(bytes.buffer)
  for(const [pos,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])bytes.set(new TextEncoder().encode(s),pos)
  for(const [p,v] of [[4,36+size*2],[16,16],[24,16000],[28,32000],[40,size*2]])d.setUint32(p,v,true)
  for(const [p,v] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(p,v,true)
  samples.forEach((x,i)=>d.setInt16(44+i*2,Math.max(-1,Math.min(x,1))*32767,true))
  let s=''
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
  const text=await ai('speech',{audio:btoa(s)})
  if(text)parts.push('Speech ['+offset+'s] '+text)
 }
 return parts.join('\n')
}
export async function media(file,kind,ai){
 const lines=[],url=URL.createObjectURL(file)
 let failure
 try{
  if(kind!=='Audio'){
   const video=kind==='Video',el=document.createElement(video?'video':'img')
   el.muted=true
   await wait(el,video?'loadeddata':'load',()=>el.src=url)
   const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight
   const c=document.createElement('canvas'),scale=Math.min(1,640/Math.max(w,h))
   c.width=w*scale;c.height=h*scale
   for(const f of video?[.1,.5,.9]:[0]){
    if(video)await wait(el,'seeked',()=>el.currentTime=el.duration*f)
    c.getContext('2d').drawImage(el,0,0,c.width,c.height)
    lines.push('Visual ['+Math.round(el.currentTime||0)+'s] '+await ai('frame',{image:c.toDataURL('image/jpeg',.75)}))
   }
  }
 }catch(e){failure=e}finally{URL.revokeObjectURL(url)}
 if(kind!=='Image')try{const t=await speech(file,ai);if(t)lines.push(t)}catch(e){failure=e}
 if(!lines.length&&failure)throw failure
 return lines.join('\n')
}
