import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const checks=[];
for(const file of readdirSync('docs').filter(x=>x.endsWith('.html'))){
 const content=readFileSync(join('docs',file),'utf8');
 for(const match of content.matchAll(/(?:href|src)="([^"]+)"/g)) if(!/^https?:/.test(match[1])&&!existsSync(join('docs',match[1]))) throw Error(file+': missing '+match[1]);
 if(!content.includes('lang="ko"')) throw Error('missing language');
 checks.push({file,links:'passed',korean:true});
}
const analysis=readFileSync('docs/01-requirements-analysis.md','utf8');
if(!analysis.includes('## 개요')||!analysis.includes('## 목차'))throw Error('요구사항분석서 개요·목차 누락');
writeFileSync('evidence/document-checks.json',JSON.stringify({checkedAt:new Date().toISOString(),description:'문서 파일·링크·SVG 경로·언어·필수 개요와 목차 검사. 인쇄 페이지별 시각 검수는 수행하지 않음.',checks},null,2));
console.log(`Checked ${checks.length} HTML files, diagram links, overview and contents.`);
