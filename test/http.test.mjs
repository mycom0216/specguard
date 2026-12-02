import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../src/store.mjs';
import {createServer} from '../src/server.mjs';
import {pair} from '../tools/fixtures.mjs';
import {request} from 'node:http';
test('HTTP 비교 → 질문 → 내보내기 및 잘못된 요청',async()=>{
 const store=new Store(),server=createServer(store,{model:''});
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
 const base='http://127.0.0.1:'+server.address().port;
 const post=(path,data,extra={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify(data)});
 try{
  assert.equal((await fetch(base+'/api/health')).status,200);
  const page=await fetch(base+'/');assert.match(await page.text(),/SpecGuard/);assert.match(page.headers.get('content-security-policy'),/default-src/);
  const p=pair(),created=await post('/api/comparisons',{label:'HTTP',...p});assert.equal(created.status,201);const r=await created.json();assert.equal(r.breaking,9);
  const ans=await post(`/api/comparisons/${r.id}/answers`,{findingId:1,question:'필수 요청값 수정 테스트'});assert.equal(ans.status,201);assert.equal((await ans.json()).mode,'source-only');
  assert.equal((await (await fetch(base+`/api/comparisons/${r.id}/answers`)).json()).length,1);
  assert.equal((await (await fetch(base+`/api/comparisons/${r.id}/export`)).json()).beforeHash,r.beforeHash);
  assert.equal((await post('/api/comparisons',{label:'x',before:{},after:{}})).status,400);
  assert.equal((await post('/api/comparisons',{label:'x',...p},{Origin:'https://example.com'})).status,403);
  const badHost=await new Promise((ok,no)=>{const r=request(base+'/api/health',{headers:{Host:'evil.example'}},response=>{response.resume();ok(response.statusCode);});r.on('error',no);r.end();});assert.equal(badHost,403);
  assert.equal((await fetch(base+'/api/comparisons/999')).status,404);
  assert.equal((await fetch(base+'/api/comparisons',{method:'POST',headers:{'Content-Type':'text/plain'},body:'{}'})).status,415);
  assert.equal((await fetch(base+'/api/comparisons',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})).status,400);
  assert.equal((await post(`/api/comparisons/${r.id}/answers`,{findingId:999,question:'타입 변경'})).status,404);
  assert.equal((await post(`/api/comparisons/${r.id}/answers`,{findingId:1,question:''})).status,400);
  assert.equal((await fetch(base+'/src/schema.sql')).status,404);
 }finally{await new Promise(ok=>server.close(ok));store.close();}
});
