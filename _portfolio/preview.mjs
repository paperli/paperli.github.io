import {createServer} from 'node:http'
import {createReadStream,readFileSync,statSync} from 'node:fs'
import {extname} from 'node:path'
const types = {'.wasm':'application/wasm','.tflite':'application/octet-stream','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.mp4':'video/mp4','.glb':'model/gltf-binary','.woff2':'font/woff2','.pdf':'application/pdf'}
const port = Number(process.env.PORT||4173)
// The standalone preview has no Jekyll output. Only these known links
// need to fall back to the public case studies.
const {xr,mobile} = JSON.parse(readFileSync(new URL('content.json',import.meta.url),'utf8'))
const projects = new Set([...xr.experiences,...mobile.projects].map(project=>project.href))
const server = createServer((request,response)=>{
  let path = new URL(request.url,'http://localhost').pathname
  if (projects.has(path)) return response.writeHead(302,{Location:'https://paperworkstud.io'+path}).end()
  if (path === '/') path = '/index.html'
  if (!/^\/(?:index\.html|assets\/(?:portfolio\/(?:models\/[\w-]+\.glb|[\w.-]+)|raw\/cv\.pdf))$/.test(path)) return response.writeHead(404).end()
  const file = new URL('..'+path,import.meta.url)
  const info = statSync(file,{throwIfNoEntry:false})
  if (!info?.isFile()) return response.writeHead(404).end()
  const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start = range ? +range[1] : 0
  const end = Math.min(info.size - 1, range?.[2] ? +range[2] : info.size-1)
  if (start>end) return response.writeHead(416).end()
  if (range) response.setHeader('Content-Range',`bytes ${start}-${end}/${info.size}`)
  response.writeHead(range?206:200,{
    'Content-Type':types[extname(path)] || 'application/octet-stream',
    'Content-Length':end-start+1,'Cache-Control':'no-store','Accept-Ranges':'bytes'
  })
  if (request.method === 'HEAD') return response.end()
  createReadStream(file,{start,end}).pipe(response)
})
server.listen(port,'127.0.0.1',()=>console.log('Preview on http://127.0.0.1:'+port))
