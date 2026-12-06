import {createHash} from 'node:crypto';
export class InputError extends Error { constructor(message, status=400) { super(message); this.status=status; } }
const methods=['get','put','post','delete','patch','head','options','trace'];
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
// 객체 키만 정렬해 입력 키 순서와 무관한 해시를 만든다. 배열 순서는 그대로 보존하므로 순서가 있는 값까지 동일하다고 보지 않는다.
function canonical(x){return Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;}
export const digest=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
export const ptr=s=>String(s).replaceAll('~','~0').replaceAll('/','~1');
function schema(s, at, warnings){
  if(!obj(s)) throw new InputError(`${at}: schema 객체가 필요합니다.`);
  const allowed=['type','properties','required','enum','nullable','description','title','example','deprecated'];
  for(const k of Object.keys(s)) if(!allowed.includes(k)) warnings.add(`${at}/${k}: 미지원 스키마 속성`);
  if(s.type==='object'){
    if(s.properties!==undefined&&!obj(s.properties)) throw new InputError(`${at}: properties 형식 오류`);
    if(s.required!==undefined&&(!Array.isArray(s.required)||s.required.some(x=>typeof x!=='string'))) throw new InputError(`${at}: required 형식 오류`);
    for(const [k,v] of Object.entries(s.properties||{})){
      if(!obj(v)) throw new InputError(`${at}/${k}: 속성 형식 오류`);
      schema(v,`${at}/properties/${ptr(k)}`,warnings);
      if(v.type==='object') warnings.add(`${at}/properties/${ptr(k)}: 중첩 객체 비교 미지원`);
    }
    for(const r of s.required||[]) if(!Object.hasOwn(s.properties||{},r)) throw new InputError(`${at}: required에 정의되지 않은 속성 ${r}`);
  }else if(!['string','integer','number','boolean'].includes(s.type)) warnings.add(`${at}: 원시 타입과 평면 object 외 비교 미지원`);
  if(s.enum!==undefined&&(!Array.isArray(s.enum)||s.enum.some(x=>x!==null&&!['string','number','boolean'].includes(typeof x)))) throw new InputError(`${at}: enum 형식 오류`);
  if(s.nullable!==undefined&&typeof s.nullable!=='boolean') throw new InputError(`${at}: nullable 형식 오류`);
}
// 형식 오류는 분석을 중단하지만 미지원 속성은 경고로 남긴다. 분석 결과는 OpenAPI 전체나 실제 서버 동작의 호환성 인증이 아니다.
export function validate(spec){
  if(!obj(spec)||!/^3\.0\.\d+$/.test(spec.openapi||'')||!obj(spec.info)||typeof spec.info.title!=='string'||typeof spec.info.version!=='string'||!obj(spec.paths)) throw new InputError('OpenAPI 3.0.x JSON의 info.title, info.version, paths가 필요합니다.');
  const warnings=new Set(); let count=0;
  const unknown=(node,allowed,at)=>{for(const k of Object.keys(node)) if(!allowed.includes(k)) warnings.add(`${at}/${ptr(k)}: 비교 미지원`);};
  unknown(spec,['openapi','info','paths','tags','externalDocs'],'');
  for(const [path,item] of Object.entries(spec.paths)){
    if(!path.startsWith('/')||!obj(item)) throw new InputError('paths는 /로 시작하는 경로와 객체여야 합니다.');
    unknown(item,[...methods,'summary','description'],`/paths/${ptr(path)}`);
    for(const method of methods){
      if(item[method]===undefined) continue;
      count++; if(count>200) throw new InputError('최대 200개 operation을 지원합니다.');
      const op=item[method], at=`/paths/${ptr(path)}/${method}`;
      if(!obj(op)||!obj(op.responses)||!Object.keys(op.responses).length) throw new InputError(`${at}: responses가 필요합니다.`);
      unknown(op,['summary','description','operationId','tags','deprecated','parameters','requestBody','responses'],at);
      if(op.parameters!==undefined&&!Array.isArray(op.parameters)) throw new InputError(`${at}: parameters 형식 오류`);
      const keys=new Set();
      for(const p of op.parameters||[]){
        if(!obj(p)||typeof p.name!=='string'||!['query','path','header','cookie'].includes(p.in)||!obj(p.schema)) throw new InputError(`${at}: inline parameter만 지원합니다.`);
        if(p.required!==undefined&&typeof p.required!=='boolean') throw new InputError(`${at}: required는 boolean이어야 합니다.`);
        if(p.in==='path'&&p.required!==true) throw new InputError(`${at}: path parameter는 required:true여야 합니다.`);
        const key=p.in+':'+p.name;if(keys.has(key)) throw new InputError(`${at}: 중복 parameter ${key}`);keys.add(key);
        unknown(p,['name','in','required','schema','description','deprecated'],`${at}/parameters/${ptr(key)}`);
        schema(p.schema,`${at}/parameters/${ptr(key)}/schema`,warnings);
        if(p.schema.type==='object') warnings.add(`${at}/parameters/${ptr(key)}: object parameter 비교 미지원`);
      }
      if(op.requestBody!==undefined){
        const b=op.requestBody;if(!obj(b)||!obj(b.content)) throw new InputError(`${at}: inline requestBody content 필요`);
        unknown(b,['required','description','content'],`${at}/requestBody`);
        if(b.required!==undefined&&typeof b.required!=='boolean') throw new InputError(`${at}: body required 형식 오류`);
        content(b.content,`${at}/requestBody/content`,warnings);
      }
      for(const [code,r] of Object.entries(op.responses)){
        if(!obj(r)||typeof r.description!=='string') throw new InputError(`${at}: inline response description 필요`);
        unknown(r,['description','content'],`${at}/responses/${ptr(code)}`);
        if(r.content!==undefined){if(!obj(r.content)) throw new InputError(`${at}: content 형식 오류`);content(r.content,`${at}/responses/${ptr(code)}/content`,warnings);}
        if(!/^2\d\d$/.test(code)) warnings.add(`${at}/responses/${code}: 2xx 외 응답 비교 미지원`);
      }
    }
  }
  return [...warnings];
}
function content(c,at,w){
  for(const [media,value] of Object.entries(c)){
    if(media!=='application/json'){w.add(`${at}/${ptr(media)}: JSON 외 미디어 비교 미지원`);continue;}
    if(!obj(value)||!obj(value.schema)) throw new InputError(`${at}: inline schema 필요`);
    for(const k of Object.keys(value)) if(k!=='schema') w.add(`${at}/${ptr(media)}/${ptr(k)}: 비교 미지원`);
    schema(value.schema,`${at}/${ptr(media)}/schema`,w);
    if(value.schema.type!=='object') w.add(`${at}: 본문 루트는 평면 object만 비교`);
  }
}
const jsonSchema=x=>x?.content?.['application/json']?.schema;
const params=op=>new Map((op.parameters||[]).map(p=>[p.in+':'+p.name,p]));
// API 변경은 요청과 응답에서 영향 방향이 다릅니다. 예를 들어 요청 제약이 좁아지면 예전 요청이 거절될 수 있습니다.
// 규칙을 확인할 때는 변경 전후 명세와 변경된 필드가 요청인지 응답인지를 함께 보세요.
export function analyze(before,after){
  const warnings=[...new Set([...validate(before).map(x=>'기준 '+x),...validate(after).map(x=>'변경 '+x)])];
  const findings=[];
  const add=(rule,severity,at,oldValue,newValue,message)=>findings.push({id:findings.length+1,rule,severity,pointer:at,before:oldValue??null,after:newValue??null,message});
  // 요청에선 기존 클라이언트가 보냈던 값이 계속 허용되는지 본다. 응답에선 기존 클라이언트가 처리하지 못할 값이 새로 나오는지 보므로 enum/null 비교 방향이 반대다.
  function primitive(a,b,at,direction){
    if(!a||!b) return;
    if(a.type!==b.type) add('TYPE_CHANGED','breaking',at+'/type',a.type,b.type,'타입이 변경되어 소비자 코드 검토가 필요합니다.');
    if(direction==='request'&&a.nullable===true&&b.nullable!==true||direction==='response'&&a.nullable!==true&&b.nullable===true) add('NULLABILITY_CHANGED','breaking',at+'/nullable',!!a.nullable,!!b.nullable,'허용되는 null 범위가 소비자 계약과 달라졌습니다.');
    const changed=direction==='request' ? (b.enum&&( !a.enum||a.enum.some(v=>!b.enum.includes(v)))) : (a.enum&&(!b.enum||b.enum.some(v=>!a.enum.includes(v))));
    if(changed) add('ENUM_CHANGED','breaking',at+'/enum',a.enum,b.enum,'요청 허용값 축소 또는 응답 가능값 확대입니다.');
  }
  function properties(a,b,at,direction){
    if(a?.type!=='object'||b?.type!=='object') return;
    if(direction==='request') for(const p of b.required||[]) if(!(a.required||[]).includes(p)) add('REQUEST_REQUIRED','breaking',at+'/required',a.required||[],b.required||[],`요청 필수 속성 ${p}가 추가되었습니다.`);
    if(direction==='response') for(const p of a.required||[]) if(!(b.required||[]).includes(p)) add('RESPONSE_REQUIRED_REMOVED','breaking',at+'/required',a.required||[],b.required||[],`응답 필수 보장 ${p}가 제거되었습니다.`);
    for(const [p,av] of Object.entries(a.properties||{})){
      const bv=b.properties?.[p], loc=at+'/properties/'+ptr(p);
      if(!bv) add(direction==='response'?'RESPONSE_PROPERTY_REMOVED':'REQUEST_PROPERTY_REMOVED',direction==='response'?'breaking':'review',loc,av,null,`${direction==='response'?'응답':'요청'} 속성 ${p}가 삭제되었습니다.`);
      else primitive(av,bv,loc,direction);
    }
  }
  // 기존 작업을 먼저 순회하며 삭제·계약 축소를 찾는다. 신규 작업은 뒤에서 별도로 세므로 기존 API의 실패와 섞이지 않는다.
  for(const path of Object.keys(before.paths).sort()) for(const method of methods){
    const a=before.paths[path][method];if(!a) continue;
    const at=`/paths/${ptr(path)}/${method}`, b=after.paths[path]?.[method];
    if(!b){add('OPERATION_REMOVED','breaking',at,a,null,`${method.toUpperCase()} ${path}가 삭제되었습니다.`);continue;}
    const ap=params(a),bp=params(b);
    for(const [key,p] of bp){const old=ap.get(key),loc=at+'/parameters/'+b.parameters.indexOf(p);
      if(p.required&&!old?.required) add('PARAMETER_REQUIRED','breaking',loc,old,p,`필수 parameter ${key}가 추가되거나 필수화되었습니다.`);
      if(old) primitive(old.schema,p.schema,loc+'/schema','request');
    }
    for(const [key,p] of ap) if(!bp.has(key)) add('PARAMETER_REMOVED','review',at+'/parameters/'+a.parameters.indexOf(p),p,null,`parameter ${key} 지원이 제거되었습니다.`);
    if(b.requestBody?.required&&!a.requestBody?.required) add('BODY_REQUIRED','breaking',at+'/requestBody/required',!!a.requestBody?.required,true,'요청 본문이 필수화되었습니다.');
    const aq=jsonSchema(a.requestBody),bq=jsonSchema(b.requestBody);
    if(aq&&!bq) add('JSON_BODY_REMOVED','review',at+'/requestBody',aq,null,'기존 JSON 요청 본문 지원을 확인하십시오.');
    if(aq&&bq){primitive(aq,bq,at+'/requestBody/content/application~1json/schema','request');properties(aq,bq,at+'/requestBody/content/application~1json/schema','request');}
    for(const [code,res] of Object.entries(a.responses)){
      if(!/^2\d\d$/.test(code)) continue;
      const next=b.responses[code],loc=at+'/responses/'+code;
      if(!next){add('RESPONSE_REMOVED','breaking',loc,res,null,`성공 응답 ${code}가 삭제되었습니다.`);continue;}
      const ar=jsonSchema(res),br=jsonSchema(next);
      if(ar&&!br) add('JSON_RESPONSE_REMOVED','breaking',loc,ar,null,'JSON 응답 본문 정의가 제거되었습니다.');
      if(ar&&br){primitive(ar,br,loc+'/content/application~1json/schema','response');properties(ar,br,loc+'/content/application~1json/schema','response');}
    }
  }
  for(const path of Object.keys(after.paths).sort()) for(const method of methods) if(after.paths[path][method]&&!before.paths[path]?.[method]) add('OPERATION_ADDED','info',`/paths/${ptr(path)}/${method}`,null,after.paths[path][method],`${method.toUpperCase()} ${path}가 추가되었습니다.`);
  const breaking=findings.filter(x=>x.severity==='breaking').length;
  return {status:breaking?'BREAKING':warnings.length||findings.some(x=>x.severity==='review')?'REVIEW':'NO_BREAKING_IN_SUPPORTED_SCOPE',breaking,warnings,findings,beforeHash:digest(before),afterHash:digest(after),identical:same(before,after),scope:'OpenAPI 3.0 inline parameter 및 평면 JSON body/2xx response. 전체 호환성 인증이 아닙니다.'};
}
