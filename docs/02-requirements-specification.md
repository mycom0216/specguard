# SpecGuard 요구사항명세서

작성일: 2026년 12월 2일 · 버전 1.0

## 개요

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
