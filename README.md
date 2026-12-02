# SpecGuard

OpenAPI 변경 영향 분석과 RAG 마이그레이션 안내를 제공하는 로컬 개발 도구입니다.

## 실행

Node.js 24 이상이 필요합니다. 이 환경에서는 v26.13.0으로 시험했습니다. 추가 npm 패키지는 없습니다.

```powershell
npm start
```

Windows에서는 `start.cmd`를 실행해도 됩니다. 브라우저에서 http://127.0.0.1:3210 에 접속한 뒤 **가상 샘플 불러오기 → 변경 분석 및 저장 → 변경 항목 선택 → 가이드 검색 및 답변**을 누릅니다. 샘플은 자체 작성한 가상 API이며 breaking 9건과 info 1건을 출력합니다.

## 문서 6종

[문서 목록](docs/index.html)에서 브라우저용 HTML과 편집용 Markdown을 열 수 있습니다.

- [요구사항분석서](docs/01-requirements-analysis.html) — 개요·목차 포함
- [요구사항명세서](docs/02-requirements-specification.html)
- [개발일정표](docs/03-development-schedule.html) — 당일 실제 작업과 향후 제안 일정 구분
- [데이터정의서](docs/04-data-dictionary.html) — 실제 SQLite 스키마와 ERD
- [순서도](docs/05-flowchart.html)
- [포트폴리오](docs/06-portfolio.html) — 구현·시험·한계·AI 기여 명시

## 기술과 RAG

JavaScript(Node.js), SQL(SQLite), HTML/CSS를 사용합니다. RAG는 언어가 아니라 검색한 근거를 모델에 전달하는 구성입니다. 한국어 bigram과 영문 토큰 BM25로 규칙에 대응하는 자체 작성 가이드 8개를 검색합니다. 벡터 검색이나 임베딩은 사용하지 않습니다.

기본은 **원문 검색 모드**입니다. Ollama가 실행 중이고 모델이 설치되어 있다면 다음과 같이 생성 모드를 켭니다. 모델 가중치는 포함하지 않습니다.

```powershell
$env:OLLAMA_MODEL='kanana2:3b'
npm start
```

Ollama 설치 및 모델 준비는 별도입니다. 설치된 모델이 없다면 원하는 모델을 별도로 준비해야 합니다. 연결 실패·시간 초과·잘못된 인용은 source-only로 표시합니다. 근거 없는 질문은 abstained입니다. generated는 인용 ID를 검사한 AI 생성 초안이며 문장 사실 일치까지 보장하지 않습니다.

## 검증 재현

```powershell
npm test
npm run demo
node tools/evaluate.mjs
node tools/evaluate.mjs --live
npm run docs
```

자동 시험은 실제 모델 호출 없이 규칙·저장·모의 응답·HTTP를 검사합니다. --live는 실제 Ollama를 호출하며 생성 성공이 아닌 원문 전환이 발생하면 종료 코드 1입니다. 검색·인용 검사를 사실 정확도나 일반화 성능으로 해석하지 않습니다. `evidence/rag-live.json`에 실제 호출 결과가 있습니다.

## 저장과 범위

`data/specguard.sqlite`는 첫 서버 실행 시 생성합니다. 기존 DB를 초기화하지 않습니다. 백업은 서버를 종료한 뒤 data 폴더 전체를 복사합니다. 최근 분석과 질문 조회는 각각 100개이며 자동 삭제 기능은 없습니다.

OpenAPI **3.0.x JSON**, inline parameter와 평면 JSON request/2xx response 중심의 15종 규칙을 구현했습니다. YAML, ref 해석, 3.1 이상, 배열·중첩·조합 스키마, security·servers 비교, 런타임 서버 실행 검증은 지원하지 않습니다. 미지원 요소는 경고하며 전체 호환성 인증이 아닙니다. 규칙 상세는 요구사항명세서를 확인하세요.

로컬 단일 사용자 시제품입니다. 인증·다중 사용자·공개 배포·부하 시험은 구현하지 않았습니다. 저장된 명세로 재조회 결과를 재계산하므로 향후 엔진 규칙이 바뀌면 과거 결과가 달라질 수 있습니다.

코드·문서는 사용자 요청에 따라 Codex가 생성·시험했습니다. 사용자 개인의 직접 구현 경험이나 운영 성과를 임의로 기재하지 않았습니다. GitHub 업로드 여부와 커밋 상태는 원격 저장소 기록을 기준으로 확인합니다.

## 근거

- https://spec.openapis.org/oas/v3.0.3.html
- https://nodejs.org/api/sqlite.html
- https://docs.ollama.com/api/generate

가이드의 이전 권고는 자체 작성 내용이며 참고 링크의 표준 원문 인용이 아닙니다.
