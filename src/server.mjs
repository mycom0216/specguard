import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {Store} from './store.mjs';
import {InputError} from './analyzer.mjs';
import {answer} from './rag.mjs';
export function createServer(store,{model=process.env.OLLAMA_MODEL||''}={}){
  // 정적 파일은 URL을 실제 경로에 그대로 더하지 않고 이름 목록에서 골라 응답한다. API 요청은 아래 분기에서 별도로 일치시킨다.
  const files={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
  return http.createServer(async(req,res)=>{
    const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
    try{
      const host=req.headers.host||'';if(!/^127\.0\.0\.1:\d+$/.test(host)) throw new InputError('로컬 주소로 접속하십시오.',403);
      if(req.headers.origin&&req.headers.origin!==`http://${host}`) throw new InputError('다른 출처의 요청은 허용하지 않습니다.',403);
      const url=new URL(req.url,'http://'+host),path=url.pathname;
      if(req.method==='GET'&&files[path]){const [name,type]=files[path];res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"});res.end(readFileSync(new URL('../public/'+name,import.meta.url)));return;}
      if(req.method==='GET'&&path==='/api/health') return send(200,{ok:true,model:model||null,scope:'로컬 단일 사용자 시제품'});
      if(req.method==='GET'&&path==='/api/examples') return send(200,JSON.parse(readFileSync(new URL('../examples/pair.json',import.meta.url),'utf8')));
      if(req.method==='GET'&&path==='/api/comparisons') return send(200,store.list());
      const match=path.match(/^\/api\/comparisons\/([1-9]\d*)(\/answers|\/export)?$/);
      if(req.method==='GET'&&match){const id=Number(match[1]);return send(200,match[2]==='/answers'?store.answers(id):store.get(id));}
      if(req.method!=='POST') throw new InputError('경로를 찾을 수 없습니다.',404);
      if(!(req.headers['content-type']||'').startsWith('application/json')) throw new InputError('application/json을 사용하십시오.',415);
      // 전체 요청을 모아 JSON을 해석하기 전에 누적 바이트를 제한한다. 문자 수가 아니라 수신한 바이트 수이므로 한글처럼 여러 바이트인 문자도 크기에 반영된다.
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1024*1024) throw new InputError('요청 크기는 1MiB 이하입니다.',413);chunks.push(chunk);}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new InputError('JSON 문법 오류입니다.');}
      if(!body||typeof body!=='object'||Array.isArray(body)) throw new InputError('JSON 객체가 필요합니다.');
      if(path==='/api/comparisons') return send(201,store.compare(body.label,body.before,body.after));
      if(match?.[2]==='/answers'){
        const id=Number(match[1]),comparison=store.get(id),f=comparison.findings.find(x=>x.id===body.findingId);
        if(!f) throw new InputError('변경 항목을 찾을 수 없습니다.',404);
        const result=await answer(f,body.question,{model});const answerId=store.saveAnswer(id,f.id,body.question,result);return send(201,{id:answerId,...result});
      }
      throw new InputError('경로를 찾을 수 없습니다.',404);
    }catch(e){if(!e.status) console.error(e);send(e.status||500,{error:e.status?e.message:'서버 오류가 발생했습니다.'});}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const store=new Store(process.env.SPECGUARD_DB||fileURLToPath(new URL('../data/specguard.sqlite',import.meta.url)));
  const server=createServer(store),port=Number(process.env.PORT||3210);
  server.listen(port,'127.0.0.1',()=>console.log(`SpecGuard http://127.0.0.1:${port}`));
  server.on('error',e=>{console.error(e.message);store.close();process.exitCode=1;});
  for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
}
