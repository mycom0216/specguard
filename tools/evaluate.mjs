import {mkdirSync,writeFileSync} from 'node:fs';
import {answer,guides} from '../src/rag.mjs';
const cases=[
 {rule:'OPERATION_REMOVED',q:'삭제된 경로 클라이언트 API 이전 테스트',expected:'G01'},
 {rule:'PARAMETER_REQUIRED',q:'필수 요청값 클라이언트 수정 회귀 테스트',expected:'G02'},
 {rule:'TYPE_CHANGED',q:'타입 변경 직렬화 코드 경계값 테스트',expected:'G03'},
 {rule:'ENUM_CHANGED',q:'응답 enum 값 확대 기본 처리 테스트',expected:'G04'},
 {rule:'RESPONSE_PROPERTY_REMOVED',q:'응답 속성 삭제 파서 회귀 테스트',expected:'G05'},
 {rule:'PARAMETER_REMOVED',q:'삭제된 요청 parameter 전송 서버 오류',expected:'G06'},
 {rule:'NULLABILITY_CHANGED',q:'응답 null 분기 필드 누락 테스트',expected:'G07'},
 {rule:'OPERATION_ADDED',q:'추가된 API 신규 endpoint 통합 테스트',expected:'G08'},
 {rule:'PARAMETER_REQUIRED',q:'목성 위성 공전주기',expected:null},
 {rule:'TYPE_CHANGED',q:'바나나 요리법 열대기후',expected:null}
];
const mode=process.argv.includes('--live')?'live':'source-only';const results=[];
for(const c of cases){
 const start=performance.now(),model=mode==='live'?(process.env.OLLAMA_MODEL||'kanana2:3b'):'';
 const result=await answer({rule:c.rule,message:'평가용 가상 변경',pointer:'/paths/~1demo/get'},c.q,{model});
 const retrievalPass=c.expected?result.sources.some(g=>g.id===c.expected):result.mode==='abstained';
 const citationValid=result.sources.every(g=>guides.some(s=>s.id===g.id&&s.text===g.text));
 results.push({...c,ms:Math.round(performance.now()-start),retrievalPass,citationValid,result});
 console.log(`${c.rule}: ${result.mode}, retrieval=${retrievalPass}`);
}
const evidence={measuredAt:new Date().toISOString(),node:process.version,mode,model:mode==='live'?(process.env.OLLAMA_MODEL||'kanana2:3b'):null,description:'자체 작성 가이드 8개와 질문 10개. 검색·인용 ID 및 원문 일치 검사. 답변 사실 정확도나 일반화 성능의 측정이 아님.',summary:{cases:results.length,retrievalPassed:results.filter(x=>x.retrievalPass).length,citationPassed:results.filter(x=>x.citationValid).length,generated:results.filter(x=>x.result.mode==='generated').length,sourceOnly:results.filter(x=>x.result.mode==='source-only').length,abstained:results.filter(x=>x.result.mode==='abstained').length},results};
mkdirSync(new URL('../evidence',import.meta.url),{recursive:true});writeFileSync(new URL(`../evidence/rag-${mode}.json`,import.meta.url),JSON.stringify(evidence,null,2));
console.log(JSON.stringify(evidence.summary));if(results.some(x=>!x.retrievalPass||!x.citationValid)||mode==='live'&&results.some(x=>x.expected&&x.result.mode!=='generated'))process.exitCode=1;
