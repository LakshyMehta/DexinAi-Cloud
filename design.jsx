import React from 'react'
import {createRoot} from 'react-dom/client'
import BlurText from './BlurText'
import {Layers,UploadCloud,Link2,FolderOpen,Plus,ArrowDown,FileUp} from 'lucide-react'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-600.css'
import './base.css'
import './design.css'
import './cloud.css'
const render=(id,node)=>createRoot(document.getElementById(id)).render(node)
render('brand',<><Layers size={32} strokeWidth={2.5}/>DexinAi</>)
render('hero',<BlurText text="A place for things worth keeping" delay={70} distance={10}/>)
for(const [id,C,label] of [['s',Plus,'Store it'],['f',FolderOpen,'Fetch it'],['fb',FileUp,'Upload file'],['lb',Link2,'Save link'],['icon',UploadCloud,'']])render(id,<><C size={label?17:35} strokeWidth={1.7}/>{label}</>)
render('wall',Array.from({length:80},(_,i)=><div key={i} style={{'--h':(i*137)%360,'--a':(i*71)%180+'deg'}}/>))
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
 const move=()=>document.querySelector('#wall').style.transform='translateY(-'+(scrollY*.48%1170)+'px)'
 addEventListener('scroll',move);move()
}
import {ArrowRight,ArrowUpRight,Sun,Moon,ScanSearch,NotebookTabs,Sparkles} from 'lucide-react'
// Vengeance UI InteractiveHoverButton, adapted from public/r/interactive-hover-button.json
function InteractiveHoverButton({children,...props}){
 return <button className="hoverAction" {...props}><span><em/>{children}</span><span aria-hidden="true">{children}<ArrowRight size={18}/></span></button>
}
// ForgeUI hero-01 badge, headings and paired actions adapted to the split hero.
render('introBadge',<a href="#guide">Explore DexinAi <ArrowUpRight size={15}/></a>)
render('actions',<><InteractiveHoverButton onClick={()=>window.page('store')}>Store it</InteractiveHoverButton><InteractiveHoverButton onClick={()=>window.page('library')}>Fetch it</InteractiveHoverButton></>)
function Theme(){
 const [dark,set]=React.useState(document.documentElement.dataset.theme==='dark')
 React.useEffect(()=>{const el=document.querySelector('#theme')
 el.title=el.ariaLabel=dark?'Switch to light mode':'Switch to dark mode'
 el.onclick=()=>{localStorage.dexinTheme=document.documentElement.dataset.theme=dark?'light':'dark';set(!dark)}
 },[dark])
 return dark?<Sun size={19}/>:<Moon size={19}/>
}
render('theme',<Theme/>)
function Guide(){
 const items=[[NotebookTabs,'Save what matters','Drop in a PDF, a voice memo or a video. Paste a link to bookmark a page. Leave the title blank for DexinAi to suggest one from readable content.'],[ScanSearch,'Find it by a phrase','Search titles, notes, tags, document text and transcripts. Filter by format or sort by title when you can’t remember the filename.'],[Sparkles,'Ask a question','Open an item and ask DexinAi to explain a passage or pull out action items. Check the source label to see what it could read.']]
 return <><h2>How DexinAi works</h2><div className="steps">{items.map(([Icon,title,text])=><section key={title}><Icon size={29}/><h3>{title}</h3><p>{text}</p></section>)}</div>
 <h2>What you can search</h2>
<div className="formats">{[
['Documents','Search extracted text in PDFs, Word files and plain text. Scanned pages may need notes to make their contents searchable.'],
['Video and audio','DexinAi samples video frames and combines what it sees with up to three minutes of supported audio. Silent clips use visual descriptions alone. Short events between samples can be missed. Search the transcript for a phrase, then use the timestamps to locate it in the recording.'],
['Links and bookmarks','Search saved URLs, titles and notes. Add a description or paste captions for analysis.'],
['Images and other files','Find files by name, title, tags or notes. Add a description to make an image easier to find later.']
].map(([name,desc])=><div key={name}><strong>{name}</strong><p>{desc}</p></div>)}</div>
<h2>Frequently asked questions</h2><details><summary>Do I need to wait for a summary?</summary><p>Once DexinAi confirms your item is saved, you can continue working. Keep this browser tab open and check Fetch it later. Open the item to review the summary and its source.</p></details>{[['Can I save a Reel or a Short?','Yes. Paste its link into Store it. Links are saved as bookmarks. Add a transcript in Notes to summarize it. Upload the video to transcribe its audio.'],['Where do my files go?','Your files and index are in private Supabase storage and database tables. Keep your own backup of important files.'],['Does DexinAi work offline?','The cloud library requires an internet connection. AI features send the selected content to Cloudflare. Long items may be summarized from selected excerpts.']].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</>
}
render('guide',<Guide/>)
