import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {extname} from 'node:path'

const root = new URL('../',import.meta.url)
const state = new URL('.herenow/state.json',import.meta.url)
const saved = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state,'utf8')) : null
if (!saved && !process.argv.includes('--create')) throw Error('Missing preview state. Restore .herenow/state.json before updating.')
if (saved && !/^[a-z0-9-]+$/.test(saved.slug)) throw Error('Invalid preview state')
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.mp4':'video/mp4','.glb':'model/gltf-binary','.woff2':'font/woff2','.wasm':'application/wasm','.tflite':'application/octet-stream','.txt':'text/plain'}
const data = new Map()
const assets = fs.readdirSync(new URL('assets/portfolio/',root),{recursive:true})
for (const path of ['index.html',...assets.map(name=>'assets/portfolio/'+name.replaceAll('\\','/'))]) {
  if (!types[extname(path)] || !/^(index.html|assets\/portfolio\/(models\/)?[\w-]+\.[a-z0-9]+)$/.test(path)) continue
  let bytes = fs.readFileSync(new URL(path,root))
  if (path==='index.html') bytes = Buffer.from(bytes.toString()
    .replace('<head>','<head><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">')
    .replaceAll(/href="\/(?!assets\/portfolio\/)/g,'href="https://paperworkstud.io/'))
  data.set(path,bytes)
}
const headers = {'X-HereNow-Client':'codex/direct-api','Content-Type':'application/json'}
const key = process.env.HERENOW_API_KEY
if (key) headers.Authorization = 'Bearer '+key
async function api(path,body,method='POST') {
  const response = await fetch('https://here.now/api/v1/publish'+path,{method,headers,body:JSON.stringify(body)})
  if (!response.ok) {
    const error = await response.json().catch(()=>({}))
    throw Error('here.now '+response.status+' '+(error.code||'')+' — check site ownership, expiry and HERENOW_API_KEY.')
  }
  return response.json()
}
const files = [...data].map(([path,b])=>({path,size:b.length,contentType:types[extname(path)],hash:createHash('sha256').update(b).digest('hex')}))
const init = saved
  ? await api('/'+saved.slug,{files,baseVersionId:saved.version,claimToken:key?undefined:saved.claimToken},'PUT')
  : await api('',{files})
const {slug,upload} = init
if (saved && slug!==saved.slug) throw Error('Unexpected preview slug')
const metadata = saved ?? {slug,claimToken:init.claimToken,claimUrl:init.claimUrl}
fs.mkdirSync(new URL('.herenow/',import.meta.url),{recursive:true})
if (!saved) fs.writeFileSync(state,JSON.stringify(metadata),{flag:'wx',mode:0o600})
console.log(slug,upload.uploads.length,'files to upload')
const queue = upload.uploads.slice()
await Promise.all(Array.from({length:6},async()=>{
  while (queue.length) {
    const {path,url} = queue.shift()
    const body = data.get(path)
    if (!body) throw Error('Unexpected path')
    for (let i=0;i<3;i++) {
      const response = await fetch(url,{method:'PUT',headers:{'Content-Type':types[extname(path)]},body})
      if (response.ok) break
      if (i===2) throw Error(path+' '+response.status)
    }
  }
}))
const result = await api('/'+slug+'/finalize',{versionId:upload.versionId})
metadata.version = result.currentVersionId
metadata.url = result.siteUrl
fs.writeFileSync(state,JSON.stringify(metadata),{mode:0o600})
console.log(result.siteUrl,result.publishStatus?.expiresAt,result.currentVersionId)
