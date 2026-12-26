import http from 'node:http'
import fs from 'node:fs'
import {pipeline} from 'node:stream/promises'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
fs.mkdirSync('clips',{recursive:true})
const port=Number(process.env.PORT||4173)
http.createServer(async(req,res)=>{
 const end=(status,data='')=>{res.writeHead(status);res.end(data)}
 try{
 const url=new URL(req.url,'http://localhost'),p=url.pathname
 if(req.method==='POST'&&p==='/upload'){
 if(req.headers.origin!=='http://localhost:'+port||req.headers['x-loop']!=='1')return end(403)
 const ext={'video/mp4':'mp4','video/webm':'webm'}[req.headers['content-type']]
 if(!ext||!(+req.headers['content-length']>0&&+req.headers['content-length']<=250*1024**2)||req.headers['transfer-encoding'])return end(400)
 const id=Date.now()+'-'+randomUUID()+'.'+ext,path='clips/'+id
 try{await pipeline(req,fs.createWriteStream(path+'.tmp'))
 fs.renameSync(path+'.tmp',path)
 fs.writeFileSync(path+'.json',JSON.stringify({id,title:(url.searchParams.get('title')||'Untitled').slice(0,100),topic:'Uploads',src:'/'+path}))
 return end(201,id)}finally{fs.rmSync(path+'.tmp',{force:true})}
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return end(405)
 if(p==='/feed'){res.setHeader('Cache-Control','no-store');return end(200,JSON.stringify(fs.readdirSync('clips').filter(x=>x.endsWith('.json')).sort().reverse().map(x=>JSON.parse(fs.readFileSync('clips/'+x)))))}
 const file=p==='/'?'index.html':/^\/clips\/[0-9a-f-]+\.(mp4|webm)$/.test(p)?p.slice(1):''
 if(!file||!fs.existsSync(file))return end(404)
 const size=fs.statSync(file).size
 res.setHeader('Content-Type',file.endsWith('html')?'text/html; charset=utf-8':'video/'+file.split('.').pop())
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Accept-Ranges','bytes')
 let start=0,last=size-1,r=req.headers.range
 if(r){
 const m=/^bytes=(\d*)-(\d*)$/.exec(r)
 if(!m||(!m[1]&&!m[2]))return end(416)
 start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]))
 if(m[1]&&m[2])last=Math.min(last,Number(m[2]))
 if(start>last){res.setHeader('Content-Range','bytes */'+size);return end(416)}
 res.setHeader('Content-Range','bytes '+start+'-'+last+'/'+size)
 }
 res.writeHead(r?206:200,{'Content-Length':last-start+1})
 if(req.method==='HEAD')return res.end()
 await pipeline(fs.createReadStream(file,{start,end:last}),res)
 }catch{if(!res.headersSent)end(500);else res.destroy()}
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port))

