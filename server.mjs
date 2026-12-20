import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { judge } from './judge.mjs'

const base = fileURLToPath(new URL('./public/',import.meta.url))
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.woff2':'font/woff2','.wasm':'application/wasm','.txt':'text/plain'}
let busy = false, lastCall = 0
const server = http.createServer(async (req,res) => {
  const send = (status,data) => { res.writeHead(status); res.end(data) }
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Permissions-Policy','camera=(self), microphone=()')
  const host = req.headers.host
  if (!['127.0.0.1','localhost'].some(h=>host===h+':'+server.address().port)) return send(403)
  if (req.method === 'POST' && req.url === '/judge') {
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    if (req.headers.origin !== 'http://'+host || req.headers['content-type'] !== 'application/json' ||
      req.headers['x-waddle'] !== 'pose-off') return send(403)
    if (busy || Date.now()-lastCall<4500) return send(429)
    let poses
    try {
      let body=''
      for await (const chunk of req) { body+=chunk; if(body.length>12000) return send(413) }
      poses=JSON.parse(body)
      const list=(x,n,fn)=>Array.isArray(x)&&x.length===n&&x.every(fn)
      if (!list(poses,3,row=>list(row,3,pose=>list(pose,13,p=>p===null||list(p,2,v=>Number.isFinite(v)&&v>=0&&v<=1))))) return send(400)
    } catch { return send(400) }
    if (busy || Date.now()-lastCall<4500) return send(429)
    busy=true
    lastCall=Date.now()
    const controller=new AbortController()
    res.once('close',()=>{ if(!res.writableEnded) controller.abort() })
    try { send(200,JSON.stringify(await judge(poses, controller.signal))) }
    catch { if(!res.destroyed) send(503,'{}') }
    finally { busy=false }
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405)
  if (req.url==='/game-status') return send(200,'WaddleRush-1')
  try {
    const path=decodeURIComponent(req.url.split('?')[0])
    const file=resolve(base,'.'+(path==='/'?'/index.html':path))
    if(!file.startsWith(base) || path.includes('..') || !path.startsWith(sep)) return send(404)
    const info=await stat(file)
    if(!info.isFile()) return send(404)
    res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream')
    res.setHeader('Cache-Control',path.startsWith('/vendor/')?'public, max-age=86400':'no-cache')
    send(200,req.method==='HEAD'?null:await readFile(file))
  } catch {send(404)}
})
const port=Number(process.env.PORT||4387)
const openGame=url=>{ if(process.argv.includes('--open') && process.platform==='darwin') spawn('/usr/bin/open',[url],{stdio:'ignore',detached:true}).unref() }
server.once('error',async error=>{
  if(error.code!=='EADDRINUSE') throw error
  const url='http://127.0.0.1:'+port+'/'
  try {
    if(await (await fetch(url+'game-status',{signal:AbortSignal.timeout(900)})).text()==='WaddleRush-1'){
      console.log('이미 실행 중이에요  '+url); openGame(url); return
    }
  } catch {}
  server.listen(0,'127.0.0.1')
})
server.on('listening',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/'
  console.log('뒤뚱뒤뚱 러시!   '+url+'\n서버를 종료하려면 이 창에서 Control-C를 누르세요.')
  openGame(url)
})
server.listen(port,'127.0.0.1')
