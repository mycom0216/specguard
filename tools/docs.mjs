import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {Store} from '../src/store.mjs';
const root=new URL('../docs/',import.meta.url);mkdirSync(root,{recursive:true});mkdirSync(new URL('assets/',root),{recursive:true});
const live=JSON.parse(readFileSync(new URL('../evidence/rag-live.json',import.meta.url),'utf8'));
const source=JSON.parse(readFileSync(new URL('../evidence/rag-source-only.json',import.meta.url),'utf8'));
const stamp='2026년 12월 2일';
const documents=[
['01-requirements-analysis','요구사항분석서',`## 개요

SpecGuard는 OpenAPI 3.0.x JSON 두 버전을 비교하여 클라이언트 수정이 필요한 변경 후보를 찾고, 관련 가이드 검색과 선택적 로컬 LLM 생성으로 이전 검토를 돕는 로컬 개발 도구다. 대상 사용자는 API 개발자와 API 소비자 개발자다. 이 문서의 요구는 실제 고객 인터뷰가 아니라 프로젝트 설계자가 설정한 시연 시나리오에서 도출했다.

## 목차

1. 개요
2. 주제 선정 근거
3. 문제와 사용자
4. 업무 범위와 기능
5. 기술 선정
6. RAG 설계
7. 제약과 완료 기준

## 주제 선정 근거

2026년 12월 2일 연결된 mycom0216 저장소 목록 61개를 확인하고 관련 저장소 8개의 README를 읽었다. 기존 프로젝트의 완성도나 개인 기여도를 재검증한 것은 아니다. 아래 차이는 README에 기술된 범위와 이번 구현 범위의 비교다.

| 기존 프로젝트 | README에 적힌 주제 | 이번 프로젝트의 추가 경험 |
| --- | --- | --- |
| WmsCore | 재고와 주문 API | API 명세의 정적 계약 비교 |
| OpsMate | 관제와 장애 대응 | 배포 전 API 소비자 영향 검토 |
| WhyGit | 커밋 이력 근거 검색 | 두 명세의 구조적 차이와 위치 추적 |
| FlakyHunter | 테스트 반복과 통계 | 요청과 응답 방향에 따른 호환성 규칙 |
| Local RAG Assistant | 사내 문서 질의응답 | 변경 규칙별 근거 검색 범위 제한 |

추천 주제를 SpecGuard로 정했다. 별도 RAG 챗봇을 하나 더 추가하는 대신, 구조적 분석 결과에 RAG를 연결하는 개발 도구 경험을 보여줄 수 있기 때문이다. 채용 효과나 실무 도입 성과를 측정한 것은 아니다.

## 문제와 사용자

API 제공자가 선택 parameter를 필수로 바꾸면 기존 클라이언트 요청이 실패할 수 있다. 응답 필드가 삭제되거나 타입이 바뀌면 파서와 화면 수정이 필요할 수 있다. 단순 텍스트 diff는 요청과 응답의 enum 변경 방향을 구별하지 않는다. 사용자는 기준 명세와 변경 명세를 입력하고, 위험 후보와 원문 위치를 확인한 뒤 관련 이전 절차를 검토한다.

## 업무 범위와 기능

| 사용자 요구 | 제공 동작 | 범위 |
| --- | --- | --- |
| 변경을 찾고 싶다 | operation 삭제·추가, parameter 변경, 본문과 응답 비교 | inline 및 평면 스키마 |
| 어떤 곳을 수정할지 알고 싶다 | 규칙 ID, JSON pointer, 변경 전후 값 | 런타임 영향 확정 아님 |
| 수정 근거를 보고 싶다 | 규칙별 BM25 가이드 검색과 출처 표시 | 자체 작성 가이드 8개 |
| AI 상태를 구분하고 싶다 | generated, source-only, abstained 표시 | 모델 실패 시 원문 전환 |
| 결과를 남기고 싶다 | SQLite 저장, 최근 100개 조회, JSON 내보내기 | 로컬 단일 사용자 |

## 기술 선정

| 구분 | 선택 | 이유와 제약 |
| --- | --- | --- |
| 서버 언어 | JavaScript와 Node.js 24 이상 | 내장 HTTP·SQLite·시험 도구 사용, 추가 npm 의존성 없음 |
| 화면 | HTML, CSS, JavaScript | 로컬 브라우저에서 명세 입력과 결과 검토 |
| 데이터 | SQL과 SQLite | 파일 기반 저장 및 트랜잭션과 외래키 |
| 검색 | 한국어 2-gram 및 영문 토큰 BM25 | 작은 한국어 가이드 집합을 설치 없이 검색 |
| 생성 | 선택적 Ollama / kanana2:3b | 설치된 로컬 모델 사용 가능, 가중치 별도 |

RAG는 프로그래밍 언어가 아니라 검색한 근거를 생성에 제공하는 구성이다. 이 구현은 벡터 검색이나 임베딩을 사용하지 않는다.

## RAG 설계

변경 규칙 ID로 관련 문서를 제한하고 질문을 토큰화한다. 전체 가이드 8개에서 IDF와 평균 문서 길이를 계산하고 BM25로 후보를 정렬한다. 점수가 0보다 크고 질문 토큰 일치율이 0.16 이상인 후보를 최대 3개 선택한다. 현재 가이드 구성은 규칙마다 대응 문서가 1개여서 다수 후보 순위의 품질을 평가하지 않는다. 근거가 없으면 생성 호출을 생략한다. 모델 설정이 없거나 연결·응답 검증이 실패하면 검색 원문을 표시한다. 생성 결과에는 유효한 가이드 ID가 필요하지만 인용 검증만으로 답변의 모든 문장이 사실임을 보장하지 않는다.

## 제약과 완료 기준

완료 기준은 지원 규칙의 자동 시험, 로컬 HTTP 흐름, 영속성 및 오류 처리 시험의 통과다. 샘플은 가상 주문 API이며 운영 API의 변경을 수집한 데이터가 아니다. YAML, OpenAPI 3.1 이상, 외부 참조, 중첩 객체, 배열, 조합 스키마, 보안 정책과 실제 서버 실행 검증은 지원 범위 밖이다. 미지원 속성은 경고로 표시하며 BREAKING이 없더라도 미지원 요소가 있으면 REVIEW다. 결과는 전체 호환성 인증이 아니다.

## 참고

- https://github.com/mycom0216
- https://github.com/mycom0216/WmsCore
- https://github.com/mycom0216/OpsMate
- https://github.com/mycom0216/whygit
- https://github.com/mycom0216/flaky-hunter
- https://github.com/mycom0216/local-rag-assistant
`],
['02-requirements-specification','요구사항명세서',`## 개요

SpecGuard 1.0의 입력, 출력과 수용 기준을 정의한다. 구현 위치와 시험 이름은 소스와 대조할 수 있다. 모든 요구는 로컬 단일 사용자 시제품을 기준으로 한다.

## 기능 요구사항

| ID | 요구 | 수용 기준 | 구현 및 시험 |
| --- | --- | --- | --- |
| FR01 | 두 명세 입력 | 3.0.x JSON, info.title/version, paths 검사 | analyzer.mjs validate / 잘못된 입력 거절 |
| FR02 | operation 비교 | 삭제는 breaking, 추가는 info | operation 삭제, 샘플 시험 |
| FR03 | parameter 비교 | 필수 추가·필수화, 타입 변경, 요청 enum 축소 탐지 | 새 필수 parameter, parameter 필수화 |
| FR04 | 요청 본문 비교 | 필수화, 필수 속성 추가, null 금지 탐지 | 본문 필수화, 필수 요청 속성 추가 |
| FR05 | 응답 비교 | 2xx 삭제, JSON 제거, 필드 삭제, 타입 변경 탐지 | 응답 상태 삭제, 응답 JSON 미디어 삭제 |
| FR06 | 방향 구분 | 요청 enum 확대는 breaking 아님, 응답 enum 확대는 breaking | enum 시험 4종 |
| FR07 | 범위 경고 | ref, 중첩, 미지원 제약은 경고 | 미지원 ref와 security, 중첩 및 제약 |
| FR08 | 근거 검색 | 규칙에 대응하는 가이드만 BM25 검색 | RAG 규칙 범위와 근거 검색 |
| FR09 | 생성과 대체 | 유효 인용만 수용, 실패는 source-only | 모의 모델 정상·거짓 인용·장애 시험 |
| FR10 | 답변 보류 | 근거 없는 질문은 abstained, 모델 호출 생략 | 범위 밖 질문 기권 |
| FR11 | 저장과 재조회 | 비교와 발견 항목의 원자적 저장 및 재시작 조회 | DB 영속성 및 분석 실패 원자성 |
| FR12 | 결과 내보내기 | 비교 결과와 질문 이력을 JSON 다운로드 | HTTP 흐름 및 화면 export |
| FR13 | 파일 입력 | 각각 450KB 이하 JSON 파일 읽기 | UI 구현, 서버 요청은 1MiB 제한 |

## 비기능 요구사항

| ID | 요구와 제약 | 검증 방법 |
| --- | --- | --- |
| NF01 | 127.0.0.1에만 바인딩 | server.listen 코드 및 HTTP 시험 |
| NF02 | Host와 Origin 검사, 정적 파일 허용목록 | HTTP 잘못된 Host·Origin·파일 요청 |
| NF03 | 사용자 문자열은 textContent로 표시, CSP 적용 | 소스 검토 및 HTTP 헤더 시험 |
| NF04 | parameter 바인딩 SQL 사용, foreign_keys ON | 저장 코드 및 외래키 시험 |
| NF05 | 분석 이름 1~100자, 질문 2~500자, 최대 200 operation | validate 및 answer 입력 검사 |
| NF06 | 모델 요청 제한 45초, 응답 최대 6000자 | rag.mjs, 오류 시 원문 전환 |
| NF07 | 숫자로 성능 보장하지 않음 | 부하·장시간 운영·다중 사용자 시험 범위 밖 |

## 입력과 출력 계약

POST /api/comparisons는 label, before, after를 받는다. before와 after는 문자열이 아닌 JSON 객체다. 성공은 201이며 id, status, breaking, warnings, findings, beforeHash, afterHash, scope를 반환한다. findings는 id, rule, severity, pointer, before, after, message를 가진다. pointer는 변경 위치이며 삭제는 기준 문서, 추가·변경은 변경 문서에서 읽는다. parameter 배열 재정렬 시 인덱스는 해당 문서 기준이다.

| 경로 | 메서드 | 동작 |
| --- | --- | --- |
| /api/health | GET | 모델 설정과 로컬 범위 |
| /api/examples | GET | 가상 명세 쌍 |
| /api/comparisons | GET, POST | 최근 100개 목록과 새 비교 |
| /api/comparisons/:id | GET | 저장된 명세로 결과 재계산 |
| /api/comparisons/:id/answers | GET, POST | 최근 100개 질문 이력과 RAG 질의 |
| /api/comparisons/:id/export | GET | 비교 JSON, UI는 질문 이력도 합쳐 다운로드 |

POST answers 입력은 findingId 정수와 question 문자열이다. 저장된 findingId만 허용한다. mode는 generated, source-only, abstained 중 하나이며 sources에는 가이드 ID, 제목, 원문, 점수, 토큰 일치율, 참고 URL이 들어간다. BM25 점수나 토큰 일치율은 답변의 사실 정확도 확률이 아니다.

## 판정 규칙

| 규칙 ID | 등급 | 의미 |
| --- | --- | --- |
| OPERATION_REMOVED | breaking | 기존 HTTP 메서드와 경로 삭제 |
| OPERATION_ADDED | info | 새 메서드와 경로 추가 |
| PARAMETER_REQUIRED | breaking | 필수 parameter 추가 또는 선택값 필수화 |
| PARAMETER_REMOVED | review | parameter 지원 제거 |
| TYPE_CHANGED | breaking | 지원 타입 변경을 보수적으로 검토 |
| ENUM_CHANGED | breaking | 요청 허용값 축소 또는 응답 가능값 확대 |
| NULLABILITY_CHANGED | breaking | 요청 null 금지 또는 응답 null 허용 |
| BODY_REQUIRED | breaking | 요청 본문 필수화 |
| REQUEST_REQUIRED | breaking | 요청 필수 속성 추가 |
| REQUEST_PROPERTY_REMOVED | review | 요청 속성 제거 |
| JSON_BODY_REMOVED | review | JSON 요청 본문 제거 |
| RESPONSE_REMOVED | breaking | 기존 2xx 상태 코드 제거 |
| JSON_RESPONSE_REMOVED | breaking | JSON 응답 본문 제거 |
| RESPONSE_PROPERTY_REMOVED | breaking | 응답 필드 제거 |
| RESPONSE_REQUIRED_REMOVED | breaking | 응답 필수 속성 보장 제거 |

breaking이 1개 이상이면 BREAKING이다. 그 외 미지원 경고나 review 항목이 있으면 REVIEW다. 나머지는 NO_BREAKING_IN_SUPPORTED_SCOPE다. 이 상태는 지원 범위에서 위험 후보가 없다는 뜻이다. 요청 속성 제거 등은 실제 런타임의 추가 속성 처리에 따라 달라져 review로 둔다. 타입 변경은 integer와 number 사이도 보수적으로 검토한다.

## 오류 처리

400은 잘못된 JSON·명세·질문, 403은 Host·Origin 불일치, 404는 없는 분석·발견 항목·경로, 413은 1MiB 초과, 415는 JSON 외 요청, 500은 일반화한 내부 오류다. 모델 실패는 API 전체 오류 대신 source-only 결과로 저장한다. 분석 실패 시 비교와 발견 항목의 부분 저장을 남기지 않는다.
`],
['03-development-schedule','개발일정표',`## 개요

실제 작업일은 ${stamp}이다. 아래 완료 기록과 향후 제안 일정을 구분한다. 몇 주 동안 개발했다고 소급하여 기재하지 않는다.

## 실제 수행 기록

| 일자 | 작업 | 산출물 | 상태 |
| --- | --- | --- | --- |
| 2026-12-02 | 저장소 목록 및 관련 README 확인, 주제 선정 | 선정 근거와 기술 구성 | 완료 |
| 2026-12-02 | 비교 규칙, 입력 검사, SQLite 저장 | src/analyzer.mjs, store.mjs, schema.sql | 완료 |
| 2026-12-02 | 가이드 8개와 BM25, 선택적 생성 | knowledge/guides.json, src/rag.mjs | 구현 완료 |
| 2026-12-02 | HTTP API와 입력·결과·질문 화면 | src/server.mjs, public/ | 구현 완료 |
| 2026-12-02 | 규칙·영속성·모의 모델·HTTP 검증 | test/ 및 시험 로그 | 36개 통과 |
| 2026-12-02 | 검색 평가와 실제 모델 호출 시도 | evidence/rag-*.json | 결과는 포트폴리오 참조 |
| 2026-12-02 | 요청 문서 6종, ERD와 순서도 | docs/ | 작성 완료 |

## 향후 확장 제안 일정

아래는 확정 수행 실적이 아닌 2주 계획이다. 시작일은 현재 작업 다음 날로 가정했다. 실제 투입 가능 시간과 요구에 따라 조정한다.

| 기간 | 계획 작업 | 의존성 | 완료 기준 |
| --- | --- | --- | --- |
| 12-03 ~ 12-04 | 독립적인 API 명세 표본 수집과 기대 판정 작성 | 명세 사용 허가와 작성자 검토 | 자체 샘플과 분리된 평가 세트 |
| 12-05 ~ 12-07 | 내부 ref 해석과 배열·중첩 스키마 비교 | 순환 참조·깊이 제한 설계 | 실패·순환·다중 참조 회귀 시험 |
| 12-08 ~ 12-09 | YAML과 OpenAPI 3.1 지원 검토 | 파서 및 버전별 규칙 결정 | 미지원 입력의 명확한 거절 또는 검증 |
| 12-10 ~ 12-11 | CI용 CLI와 종료 코드 | 분석 결과 포맷 안정화 | 지원 규칙 위반 시 재현 가능한 실패 |
| 12-12 ~ 12-14 | 실제 사용자 검토와 생성 답변 문장 평가 | 독립 검토자 확보 | 실패 사례와 검토 기준 공개 |
| 12-15 ~ 12-16 | 배포 준비와 문서 갱신 | 새 기능 시험 통과 | 운영 대상과 지원 범위 명시 |

## 위험과 대응

명세와 실제 서버 구현이 다를 수 있으므로 도구 판정 뒤에 소비자 회귀 시험이 필요하다. 작은 가이드 집합은 일반 질문의 검색 품질을 대표하지 않는다. 생성 모델 설치와 추론 속도는 실행 환경에 따라 달라져 원문 검색 모드를 함께 제공한다. 이 일정에 고객 도입, 매출 또는 생산성 향상 수치를 넣지 않는다.
`],
['04-data-dictionary','데이터정의서',`## 개요

데이터베이스는 data/specguard.sqlite다. 서버 첫 실행 시 CREATE TABLE IF NOT EXISTS로 생성한다. comparisons, findings, answers의 3개 테이블을 사용한다. 원본 명세와 결과는 로컬에 보존되므로 민감한 API 문서는 사용자 환경에서 관리해야 한다. 인증·다중 사용자 격리는 구현하지 않았다.

## ERD 다이어그램

![SpecGuard 물리 ERD](assets/erd.svg)

관계는 comparisons 1 대 findings N, findings 1 대 answers N이다. findings의 comparison_id와 answers의 finding_id에 외래키가 있다. 삭제 API와 연쇄 삭제는 제공하지 않는다.

## 테이블 정의

{{DICTIONARY}}

## 제약과 저장 정책

comparisons.label은 길이 1~100이다. JSON 문자열 열은 json_valid CHECK를 사용한다. findings의 comparison_id와 ordinal 조합은 UNIQUE다. severity는 breaking/review/info, mode는 generated/source-only/abstained로 제한한다. answers.finding_id에는 조회 인덱스가 있다. created_at은 UTC ISO 문자열이며 화면에서 사용자 로컬 시간으로 표시한다.

분석과 발견 항목은 BEGIN IMMEDIATE 트랜잭션에서 함께 저장하며 실패 시 ROLLBACK한다. SHA-256은 키 순서를 정규화한 명세의 식별값이다. 중복 저장을 차단하는 유일키나 서명 기능은 아니다. 최근 분석·질문 조회는 각각 최대 100개이며 DB 전체의 자동 삭제 정책은 없다.

재조회 시 저장된 원본 명세를 현재 분석 엔진으로 다시 계산한다. 따라서 향후 규칙을 변경하면 과거 조회 결과가 달라질 수 있다. 배포 전에는 엔진 버전 고정이나 결과 스냅샷 보존을 추가해야 한다. 현재 시제품의 저장 구조는 src/schema.sql이 기준이다.

## 파일 데이터 정의

| 파일 | 내용 | 변경 주체 |
| --- | --- | --- |
| knowledge/guides.json | id, rules, title, text, source를 가진 가이드 배열 | 개발자가 소스 수정 |
| examples/before.json | 가상 주문 API 기준 명세 | 시연용 자체 작성 |
| examples/after.json | 가상 변경 명세 | 시연용 자체 작성 |
| evidence/demo.json | 실제 실행한 비교 및 원문 검색 결과 | tools/demo.mjs |
| evidence/rag-source-only.json | 검색 전용 10문항 결과 | tools/evaluate.mjs |
| evidence/rag-live.json | 실제 모델 호출 시도와 각 응답 mode | tools/evaluate.mjs --live |

가이드의 source URL은 OpenAPI 구조 개념의 참고 문서다. 마이그레이션 권고 문장은 이 프로젝트에서 작성했으며 표준 원문의 직접 인용이 아니다. 사용자 가이드 업로드나 DB 문서 편집 기능은 없다.

## 백업과 복구

서버를 종료한 후 data 폴더를 통째로 복사한다. 실행 중인 DB 파일만 복사하면 WAL에 남은 내용이 빠질 수 있다. 복구는 서버를 종료하고 기존 data를 별도 보존한 뒤 백업 폴더를 되돌리는 방식이다. 자동 백업과 복구 훈련은 구현 범위 밖이다.
`],
['05-flowchart','순서도',`## 개요

명세 비교와 근거 기반 질의의 정상·오류 경로를 나타낸다. 화면에서 분석한 결과를 저장하고, 선택한 변경 항목의 규칙 ID를 검색 범위로 사용한다.

## 서비스 순서도

![SpecGuard 전체 순서도](assets/flow.svg)

## 비교 처리

1. 사용자가 JSON 두 버전을 입력하거나 가상 샘플을 불러온다.
2. 서버가 Host, Origin, Content-Type, 1MiB 제한과 JSON 형식을 검사한다.
3. OpenAPI 3.0.x와 지원 구조를 검사한다. 잘못된 필수 구조는 400으로 끝낸다.
4. 미지원 요소를 경고로 모으고 지원 규칙으로 변경을 탐지한다.
5. BREAKING, REVIEW 또는 NO_BREAKING_IN_SUPPORTED_SCOPE를 결정한다.
6. 비교와 발견 항목을 한 트랜잭션에 저장한다. 실패하면 전체 롤백한다.
7. 화면이 요약, 경고, 규칙과 JSON pointer를 표시한다.

## RAG 질의 처리

1. 사용자가 변경 항목과 질문을 선택한다.
2. 저장된 발견 항목과 질문 길이를 확인한다.
3. 규칙에 연결된 가이드만 검색 대상으로 제한한다.
4. BM25와 질문 토큰 일치율 조건으로 근거를 선택한다.
5. 근거가 없으면 abstained로 저장하고 모델을 호출하지 않는다.
6. 모델이 미설정이면 source-only로 저장한다.
7. 설정된 모델이 있으면 질문·변경·검색 근거를 Ollama에 전달한다.
8. 생성 완료, 답변 형식과 인용 ID를 검사한다. 실패·시간 초과·잘못된 인용은 source-only로 전환한다.
9. 유효한 생성 결과는 generated 초안으로 표시하고 질문 이력을 저장한다.

## 결과 검토와 내보내기

사용자는 결과와 참고 원문을 읽고 실제 클라이언트 수정 여부를 판단한다. JSON 다운로드는 현재 비교 결과와 최근 100개 질문 이력을 합친다. 결과 파일은 서버 명령 실행이나 자동 API 수정을 포함하지 않는다. 인용 ID 검증은 답변 문장과 근거의 의미 일치까지 증명하지 않는다.
`],
['06-portfolio','포트폴리오',`## 프로젝트 소개

SpecGuard는 OpenAPI 명세 두 버전의 변경 위험 후보를 비교 규칙으로 찾고, 관련 이전 가이드를 BM25로 검색하여 선택적 로컬 LLM에 제공하는 개발 도구다. JavaScript, SQL, HTML/CSS, Node.js와 SQLite를 사용했다. 결과물은 ${stamp}에 이 작업에서 생성했다.

이 구현과 문서는 사용자 요청에 따라 Codex가 작성·수정·시험했다. 사용자의 직접 작성 범위, 사용자가 해결한 문제 또는 소요 기간을 임의로 주장하지 않는다. 이 자료를 개인 포트폴리오에 사용할 때에는 사용자가 직접 검토·설명·수정한 범위를 사실에 맞게 추가해야 한다.

## 주제와 설계 판단

기존 GitHub 저장소에는 WMS, 관제, 문서 RAG, 커밋 분석과 테스트 분석이 있었다. 이번 주제는 API 소비자 계약 검토를 추가한다. 구조적 판정은 규칙 엔진이 수행하고 모델은 이전 검토 설명에 사용한다. 요청 enum 축소와 응답 enum 확대를 서로 다른 방향으로 판정하는 점을 코드와 시험으로 보여준다.

## 구현 구조

| 영역 | 코드 | 구현한 내용 |
| --- | --- | --- |
| 분석 | src/analyzer.mjs | 입력 검사, 15종 규칙, pointer와 전후 값, 미지원 경고 |
| 데이터 | src/schema.sql, src/store.mjs | 3개 테이블, 외래키, 분석 원자성, 조회 |
| RAG | src/rag.mjs, knowledge/guides.json | 한국어 bigram BM25, 규칙 제한, 생성 및 기권 |
| API | src/server.mjs | 로컬 HTTP, 크기 제한, Host·Origin 검사 |
| UI | public/ | 파일·JSON 입력, 결과, 질문, 이력, JSON 다운로드 |
| 시험 | test/ | 규칙, 영속성, 모의 모델, HTTP |

## 재현 가능한 실행 결과

Node.js v26.13.0에서 node --test로 자동 시험 36개가 통과했다. 자체 작성한 가상 주문 API 쌍은 breaking 9건과 info 1건을 출력했다. 이 숫자는 서로 다른 실운영 장애 9건을 발견했다는 의미가 아니다. 하나의 필드 삭제는 필드 제거와 필수 보장 제거로 각각 보고될 수 있다.

검색 전용 평가는 자체 작성한 가이드 8개, 관련 질문 8개와 범위 밖 질문 2개를 사용했다. 근거 검색 및 기권 기대 조건 ${source.summary.retrievalPassed}/${source.summary.cases}, 반환 근거 ID와 원문 일치 조건 ${source.summary.citationPassed}/${source.summary.cases}를 확인했다. 이는 독립 평가나 사실 정확도 측정이 아니다.

실제 Ollama 호출 시험의 현재 저장 결과는 생성 ${live.summary.generated}건, 원문 전환 ${live.summary.sourceOnly}건, 기권 ${live.summary.abstained}건이다. 모델은 ${live.model}로 설정하여 시도했다. 실제 결과는 evidence/rag-live.json의 각 mode와 reason을 기준으로 읽는다. 모의 모델 계약 시험은 실제 모델 추론 성공과 구별한다.

## 시연 절차

1. Node.js 24 이상에서 프로젝트 폴더의 start.cmd 또는 npm start를 실행한다.
2. http://127.0.0.1:3210 에 접속한다.
3. 가상 샘플 불러오기를 누른 후 변경 분석 및 저장을 누른다.
4. breaking 9건과 info 1건을 확인하고 변경 항목을 선택한다.
5. 필수값 추가 항목에 ‘필수 요청값 클라이언트 수정 회귀 테스트’를 질문한다.
6. 원문 검색과 AI 생성 모드 표시, 근거와 질문 이력을 확인한다.
7. JSON 내려받기와 최근 분석 재조회를 확인한다.

## 한계와 다음 개선

YAML, ref 해석, 중첩·배열·조합 스키마와 OpenAPI 3.1 이상은 지원하지 않는다. 요청·응답 본문은 평면 object 중심이다. security, servers와 미지원 제약은 경고 대상이다. 실제 서버 동작과 소비자 코드를 실행하지 않아 운영 호환성을 확정할 수 없다. 질문과 문서 수가 적고 규칙별 후보가 1개여서 검색 평가가 쉽다. 인용 ID 검증은 문장 사실 검증이 아니며 프롬프트 조작과 잘못된 요약의 가능성이 남는다. 임베딩 검색, 사용자 문서 업로드, 인증, 다중 사용자, CI 배포와 부하 시험은 구현하지 않았다.

## 기술 근거

- OpenAPI 3.0.3 구조: https://spec.openapis.org/oas/v3.0.3.html
- Node.js SQLite API: https://nodejs.org/api/sqlite.html
- Ollama 생성 API: https://docs.ollama.com/api/generate

업무 효과, 정확도 100%, 사용자 만족도, 고객사 도입, 매출과 같은 검증하지 않은 성과는 기재하지 않았다.
`]
];
const store=new Store();const dictionary=['comparisons','findings','answers'].map(table=>{
 const cols=store.db.prepare(`PRAGMA table_info(${table})`).all();const fks=store.db.prepare(`PRAGMA foreign_key_list(${table})`).all();
 return `### ${table}\n\n| 열 | SQL 타입 | NOT NULL | PK | 기본값 또는 참조 |\n| --- | --- | --- | --- | --- |\n`+cols.map(c=>`| ${c.name} | ${c.type} | ${c.notnull?'Y':'N'} | ${c.pk?'Y':'N'} | ${fks.find(f=>f.from===c.name)?fks.find(f=>f.from===c.name).table+'.id':c.dflt_value||'없음'} |`).join('\n');
}).join('\n\n');store.close();
function xml(x){return String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');}
function svg(title,width,height,body){return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}"><defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto"><path d="M0 0L9 3L0 6" fill="#3e6f79"/></marker></defs><rect width="100%" height="100%" rx="12" fill="#f4f8fa"/><g font-family="Malgun Gothic,Segoe UI,sans-serif" font-size="14" fill="#183542">${body}</g></svg>`;}
function box(x,y,w,h,title,lines){return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="white" stroke="#c4d5dc"/><rect x="${x}" y="${y}" width="${w}" height="38" rx="9" fill="#153c48"/><text x="${x+16}" y="${y+25}" fill="white" font-weight="700">${xml(title)}</text>`+lines.map((l,i)=>`<text x="${x+16}" y="${y+64+i*25}" font-size="12">${xml(l)}</text>`).join('');}
const erd=svg('SpecGuard ERD',1020,400,
 box(20,40,290,320,'comparisons',['PK id INTEGER','label TEXT','before_json / after_json TEXT','before_hash / after_hash TEXT','status TEXT','created_at TEXT UTC'])+
 box(365,40,290,320,'findings',['PK id INTEGER','FK comparison_id → comparisons.id','ordinal INTEGER','rule / severity / pointer TEXT','before_json / after_json TEXT','message TEXT','UNIQUE comparison_id, ordinal'])+
 box(710,40,290,320,'answers',['PK id INTEGER','FK finding_id → findings.id','question TEXT','mode TEXT','result_json TEXT','created_at TEXT UTC'])+
 '<path d="M310 205H365M655 205H710" stroke="#3e6f79" stroke-width="2" marker-end="url(#arrow)"/><text x="319" y="189">1:N</text><text x="664" y="189">1:N</text>');
writeFileSync(new URL('assets/erd.svg',root),erd);
const flow=svg('SpecGuard 처리 순서도',1000,920,
 box(290,20,420,90,'명세 입력',['기준 / 변경 OpenAPI JSON'])+box(290,145,420,90,'검증과 비교',['잘못된 입력 → 400 / 미지원 요소 → 경고'])+box(290,270,420,90,'트랜잭션 저장과 결과',['실패 → ROLLBACK / 성공 → 변경 항목 선택'])+box(290,395,420,90,'질문과 BM25 검색',['규칙 ID로 가이드 제한 / 점수와 일치율'])+box(20,540,270,100,'근거 없음',['abstained / 모델 호출 생략'])+box(365,540,270,100,'모델 미설정',['source-only / 검색 원문'])+box(710,540,270,100,'모델 설정됨',['Ollama 호출 / 최대 45초'])+box(710,680,270,100,'응답과 인용 검사',['성공 → generated 초안','실패·시간 초과 → source-only'])+box(290,815,420,85,'답변 저장과 내보내기',['이력 확인 / JSON 다운로드'])+
 '<g fill="none" stroke="#3e6f79" stroke-width="2" marker-end="url(#arrow)"><path d="M500 110V145"/><path d="M500 235V270"/><path d="M500 360V395"/><path d="M500 485V510H155V540"/><path d="M500 485V540"/><path d="M500 510H845V540"/><path d="M845 640V680"/><path d="M155 640V850H290"/><path d="M500 640V815"/><path d="M845 780V850H710"/></g>');
writeFileSync(new URL('assets/flow.svg',root),flow);
writeFileSync(new URL('assets/erd.mmd',root),'erDiagram\n comparisons ||--o{ findings : contains\n findings ||--o{ answers : has\n comparisons {\n INTEGER id PK\n TEXT label\n TEXT before_json\n TEXT after_json\n TEXT before_hash\n TEXT after_hash\n TEXT status\n TEXT created_at\n }\n findings {\n INTEGER id PK\n INTEGER comparison_id FK\n INTEGER ordinal\n TEXT rule\n TEXT severity\n TEXT pointer\n TEXT before_json\n TEXT after_json\n TEXT message\n }\n answers {\n INTEGER id PK\n INTEGER finding_id FK\n TEXT question\n TEXT mode\n TEXT result_json\n TEXT created_at\n }\n');
writeFileSync(new URL('assets/flow.mmd',root),'flowchart TD\n A[명세 두 버전 입력] --> B{입력 유효?}\n B -->|아니오| E[400 오류]\n B -->|예| C[규칙 비교와 미지원 경고]\n C --> D[트랜잭션 저장]\n D --> F[변경 항목 선택과 질문]\n F --> G[규칙 범위 BM25 검색]\n G --> H{근거 있음?}\n H -->|아니오| I[abstained]\n H -->|예| J{모델 설정?}\n J -->|아니오| K[source-only]\n J -->|예| L[Ollama 생성]\n L --> M{응답과 인용 유효?}\n M -->|예| N[generated 초안]\n M -->|아니오| K\n I --> O[답변 저장과 JSON 내보내기]\n K --> O\n N --> O\n');
function inline(s){return xml(s).replace(/!\[([^\]]*)\]\(([^)]+)\)/g,'<img alt="$1" src="$2">').replace(/\[([^\]]*)\]\(([^)]+)\)/g,'<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/(https?:\/\/[^ <]+)/g,'<a href="$1">$1</a>');}
function render(md){let output='',intable=false,inlist=false;const close=()=>{if(intable){output+='</tbody></table></div>';intable=false;}if(inlist){output+='</ul>';inlist=false;}};for(const line of md.split('\n')){
 if(line.startsWith('|')){if(!intable){close();output+='<div class="table"><table><tbody>';intable=true;}if(/^\|[\s:|-]+$/.test(line))continue;output+='<tr>'+line.split('|').slice(1,-1).map(c=>'<td>'+inline(c.trim())+'</td>').join('')+'</tr>';continue;}
 if(/^[-] /.test(line)){if(intable)close();if(!inlist){output+='<ul>';inlist=true;}output+='<li>'+inline(line.slice(2))+'</li>';continue;}
 close();const m=line.match(/^(#{1,4}) (.*)/);if(m){const level=m[1].length;output+=`<h${level}>${inline(m[2])}</h${level}>`;}else if(line.trim())output+='<p>'+inline(line)+'</p>';
 }close();return output;}
const css='body{font-family:Segoe UI,Malgun Gothic,sans-serif;line-height:1.85;color:#203747;background:#f3f6f8;margin:0}main{max-width:1040px;margin:28px auto;background:white;padding:48px;border-top:7px solid #087b68}h1{font-size:32px;line-height:1.4}h2{font-size:22px;color:#087b68;margin-top:36px}h3{font-size:18px}p,li{font-size:14px;overflow-wrap:anywhere}a{color:#087b68}nav{font-size:13px;display:flex;gap:16px;flex-wrap:wrap}table{border-collapse:collapse;width:100%;font-size:12px;line-height:1.65}td{border:1px solid #cbd9e0;padding:9px;vertical-align:top}tr:first-child{background:#edf5f3;font-weight:700}.table{overflow-x:auto}img{width:100%;height:auto}small{color:#6c7f8b}.toolbar{border-bottom:1px solid #dce5e9;padding-bottom:16px}code{background:#f0f4f6;padding:2px 5px}@media print{body{background:white}main{margin:0;padding:12mm;max-width:none;border-top:0}nav{display:none}h2,h3{break-after:avoid}tr,img{break-inside:avoid}a{color:inherit;text-decoration:none}@page{size:A4;margin:12mm}}@media(max-width:700px){main{padding:22px;margin:0}h1{font-size:26px}}';
for(const [file,title,raw] of documents){const content=raw.replace('{{DICTIONARY}}',dictionary);const full=`# SpecGuard ${title}\n\n작성일: ${stamp} · 버전 1.0\n\n${content}`;writeFileSync(new URL(file+'.md',root),full);writeFileSync(new URL(file+'.html',root),`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SpecGuard ${title}</title><style>${css}</style><main><nav class="toolbar"><a href="index.html">문서 목록</a>${documents.map(([f,t])=>`<a href="${f}.html">${t}</a>`).join('')}</nav>${render(full)}</main></html>`);}
const list=documents.map(([f,t])=>`<li><a href="${f}.html">${t}</a> · <a href="${f}.md">Markdown 원본</a></li>`).join('');
writeFileSync(new URL('index.html',root),`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SpecGuard 프로젝트 문서</title><style>${css}</style><main><small>PROJECT DOCUMENTS · ${stamp}</small><h1>SpecGuard 프로젝트 문서</h1><p>OpenAPI 변경 영향 분석과 RAG 이전 안내. 요청 문서 6종과 ERD·순서도입니다. HTML은 브라우저에서 읽거나 인쇄하고 Markdown은 직접 편집할 수 있습니다.</p><ol>${list}</ol><h2>실행</h2><p>프로젝트 폴더에서 start.cmd 또는 npm start를 실행하고 http://127.0.0.1:3210 에 접속합니다. Node.js 24 이상이 필요합니다.</p><h2>검증 요약</h2><p>자동 시험 36개 통과. 자체 가상 샘플 breaking 9건, info 1건. 검색 평가 10문항. 실제 모델 생성 ${live.summary.generated}건, 원문 전환 ${live.summary.sourceOnly}건, 기권 ${live.summary.abstained}건. 상세 조건과 한계는 포트폴리오 및 evidence를 확인하세요.</p><p>AI 도움으로 생성된 결과물이며 사용자의 직접 기여나 운영 성과를 임의로 주장하지 않습니다.</p></main></html>`);
console.log('6 documents, HTML/Markdown, ERD SVG/Mermaid and flow SVG/Mermaid written.');
