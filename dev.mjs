import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import tracker from './api/tracker.js'
const mime={svg:'image/svg+xml',js:'text/javascript',css:'text/css',html:'text/html'}
createServer(async(req,res)=>{
  try {
    if(req.url==='/api/tracker'){
      let raw=''
      for await (const chunk of req) raw+=chunk
      req.body=JSON.parse(raw||'{}')
      res.status=n=>{res.statusCode=n;return res}
      res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
      return await tracker(req,res)
    }
    const file=req.url==='/'?'index.html':req.url.slice(1)
    if(!/^[\w-]+\.(svg|js|css|html)$/.test(file))throw Error()
    const body=await readFile('./public/'+file)
    res.setHeader('Content-Type',mime[file.split('.')[1]])
    res.end(body)
  }catch{res.writeHead(404);res.end()}
}).listen(3000,'127.0.0.1',()=>console.log('http://localhost:3000'))
