import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {analyze,InputError} from './analyzer.mjs';
export class Store {
  constructor(file=':memory:'){
    if(file!==':memory:') mkdirSync(dirname(file),{recursive:true});
    this.db=new DatabaseSync(file);this.db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  }
  compare(label,before,after){
    if(typeof label!=='string'||!label.trim()||label.length>100) throw new InputError('분석 이름은 1~100자입니다.');
    const result=analyze(before,after);let id;
    // 분석 헤더와 발견 항목을 단일 트랜잭션으로 저장한다. 중간 삽입에 실패하면 화면에서 항목 없는 분석 행만 조회되지 않도록 전체를 되돌린다.
    this.db.exec('BEGIN IMMEDIATE');
    try{
      id=Number(this.db.prepare('INSERT INTO comparisons(label,before_json,after_json,before_hash,after_hash,status) VALUES(?,?,?,?,?,?)').run(label.trim(),JSON.stringify(before),JSON.stringify(after),result.beforeHash,result.afterHash,result.status).lastInsertRowid);
      const insert=this.db.prepare('INSERT INTO findings(comparison_id,ordinal,rule,severity,pointer,before_json,after_json,message) VALUES(?,?,?,?,?,?,?,?)');
      for(const f of result.findings) insert.run(id,f.id,f.rule,f.severity,f.pointer,JSON.stringify(f.before),JSON.stringify(f.after),f.message);
      this.db.exec('COMMIT');
    }catch(e){this.db.exec('ROLLBACK');throw e;}
    return {id,label:label.trim(),...result};
  }
  list(){return this.db.prepare('SELECT id,label,status,created_at FROM comparisons ORDER BY id DESC LIMIT 100').all();}
  get(id){
    const r=this.db.prepare('SELECT * FROM comparisons WHERE id=?').get(id);if(!r) throw new InputError('분석을 찾을 수 없습니다.',404);
    const result=analyze(JSON.parse(r.before_json),JSON.parse(r.after_json));
    return {id:r.id,label:r.label,created_at:r.created_at,...result};
  }
  saveAnswer(id,findingId,q,result){
    // 화면에 표시한 항목 번호 ordinal은 분석별 번호다. 답변 외래키에 쓸 내부 행 ID는 분석 ID와 ordinal을 함께 조회해야 얻을 수 있다.
    this.get(id); const f=this.db.prepare('SELECT id FROM findings WHERE comparison_id=? AND ordinal=?').get(id,findingId);
    if(!f) throw new InputError('변경 항목을 찾을 수 없습니다.',404);
    return Number(this.db.prepare('INSERT INTO answers(finding_id,question,mode,result_json) VALUES(?,?,?,?)').run(f.id,q,result.mode,JSON.stringify(result)).lastInsertRowid);
  }
  answers(id){this.get(id);return this.db.prepare('SELECT a.id,f.ordinal findingId,a.question,a.mode,a.result_json,a.created_at FROM answers a JOIN findings f ON a.finding_id=f.id WHERE f.comparison_id=? ORDER BY a.id DESC LIMIT 100').all(id).map(x=>({...x,result:JSON.parse(x.result_json),result_json:undefined}));}
  close(){this.db.close();}
}
