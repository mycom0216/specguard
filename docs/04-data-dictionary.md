# SpecGuard 데이터정의서

작성일: 2026년 12월 2일 · 버전 1.0

## 개요

데이터베이스는 data/specguard.sqlite다. 서버 첫 실행 시 CREATE TABLE IF NOT EXISTS로 생성한다. comparisons, findings, answers의 3개 테이블을 사용한다. 원본 명세와 결과는 로컬에 보존되므로 민감한 API 문서는 사용자 환경에서 관리해야 한다. 인증·다중 사용자 격리는 구현하지 않았다.

## ERD 다이어그램

![SpecGuard 물리 ERD](assets/erd.svg)

관계는 comparisons 1 대 findings N, findings 1 대 answers N이다. findings의 comparison_id와 answers의 finding_id에 외래키가 있다. 삭제 API와 연쇄 삭제는 제공하지 않는다.

## 테이블 정의

### comparisons

| 열 | SQL 타입 | NOT NULL | PK | 기본값 또는 참조 |
| --- | --- | --- | --- | --- |
| id | INTEGER | N | Y | 없음 |
| label | TEXT | Y | N | 없음 |
| before_json | TEXT | Y | N | 없음 |
| after_json | TEXT | Y | N | 없음 |
| before_hash | TEXT | Y | N | 없음 |
| after_hash | TEXT | Y | N | 없음 |
| status | TEXT | Y | N | 없음 |
| created_at | TEXT | Y | N | strftime('%Y-%m-%dT%H:%M:%fZ','now') |

### findings

| 열 | SQL 타입 | NOT NULL | PK | 기본값 또는 참조 |
| --- | --- | --- | --- | --- |
| id | INTEGER | N | Y | 없음 |
| comparison_id | INTEGER | Y | N | comparisons.id |
| ordinal | INTEGER | Y | N | 없음 |
| rule | TEXT | Y | N | 없음 |
| severity | TEXT | Y | N | 없음 |
| pointer | TEXT | Y | N | 없음 |
| before_json | TEXT | Y | N | 없음 |
| after_json | TEXT | Y | N | 없음 |
| message | TEXT | Y | N | 없음 |

### answers

| 열 | SQL 타입 | NOT NULL | PK | 기본값 또는 참조 |
| --- | --- | --- | --- | --- |
| id | INTEGER | N | Y | 없음 |
| finding_id | INTEGER | Y | N | findings.id |
| question | TEXT | Y | N | 없음 |
| mode | TEXT | Y | N | 없음 |
| result_json | TEXT | Y | N | 없음 |
| created_at | TEXT | Y | N | strftime('%Y-%m-%dT%H:%M:%fZ','now') |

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
