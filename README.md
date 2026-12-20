# 🔮 오주 메시지 타로 (OJU MESSAGE TAROT)

5장의 타로 카드로 고민을 읽어 **A4 편지형 PDF 리포트** 또는 **실시간 카톡 상담**으로 전해 드리는 타로 전용 사이트입니다. (운영: 오주소프트)

- 고객 화면: 고민 분류(재회운·연애운·직장·사업운·금전운·인간관계) 선택 → 질문 4개 자동 세팅 → **무료 맛보기**(5장 카드 + 핵심 메시지) → 상품 신청(편지형 PDF 20,000원 / 실시간 카톡 상담 50,000원) → 무통장 입금 안내(국민은행 666202-01-980099, 김상술, 입금자명 뒤 `(타로입금)`)
- 관리자 화면 (`/#admin`):
  1. **메시지 타로 제작기 (PDF 자판기)** — 주문 불러오기/직접 입력 → 5장 카드 뽑기 → Gemini AI 편지형 장문 리포트(오류 시 자체 해석 엔진 폴백) → A4 편지형 PDF 다운로드 → 메일 제목·본문 원클릭 복사 + `mailto:` + 발송 완료 기록
  2. **실시간 카톡 상담 보조기** — 고민 붙여넣기 → 카드 12장 중 5장 선택/자동 펼치기 → 카톡 말풍선 3~5개 + 말풍선별 복사
  3. **스레드(Threads) 홍보 글 생성기** — 주제별 3~4줄 홍보 글 3종 + 사이트 링크 자동 + 복사
  4. **방문자·주문 관리** — `순수 외부 손님` 통계와 `관리자·테스트 방문`(로그인 기기의 IP 해시·쿠키 기준, 로그인 시 이전 방문까지 소급 분리)을 구분해 표시, 주문 목록·상태 관리

## 카드 일러스트

- 앞면 78장: 1909년 라이더-웨이트-스미스(Rider-Waite-Smith) 덱 스캔본(퍼블릭 도메인, Pamela Colman Smith 원작)을 300×527 WebP로 `public/cards/{카드ID}.webp`에 번들. 이미지 파일은 [Taro's Tarot tarot-card-data](https://github.com/TaroSchenker/tarot-card-data)의 퍼블릭 도메인 스캔을 사용.
- 카드 ID 매핑: 메이저 `m00`(바보)~`m21`(세계), 마이너 `wands|cups|swords|pentacles-01`(에이스)~`14`(왕, 11=시종·12=기사·13=여왕).
- 뒷면: `public/cards/back.svg` (해·달·별·기하학 금장 테두리, 자체 제작).
- 역방향은 CSS `rotate(180deg)`로 이미지를 뒤집어 표시하고, 카드 아래 라벨에 카드명과 `▲ 정방향`/`▼ 역방향`을 표시.

## 기술 구성

- Node.js (ESM) + Express 4, 프론트엔드는 바닐라 HTML/CSS/JS (빌드 단계 없음)
- PDF: `pdfkit` + 나눔명조(Regular/Bold, OFL) — `fonts/`
- 카드 UI: `public/app.js`의 `tarotCardHtml()`이 `/cards/{id}.webp`와 `back.svg`를 렌더(고객 맛보기 5장, 관리자 제작기 5장, 카톡 상담 보조기 12장 뒷면+5장)
- 저장: 로컬 JSON(`data/`) + Firebase Firestore REST 미러링(`configs/tarot_v1_meta`, `configs/tarot_v1_report_<주문번호>`)
- AI: Gemini REST API (`lib/gemini.js`) — 모델 폴백 체인 + 하루 200회 상한, 실패 시 `lib/tarot-engine.js` 자체 해석 엔진

## 환경변수

| 이름 | 설명 |
|---|---|
| `ADMIN_PANEL_PASSWORD` | `/#admin` 관리자 비밀번호 (필수) |
| `GEMINI_API_KEY` | Gemini API 키 (없거나 오류면 자체 해석 엔진 사용) |
| `SITE_URL` | 사이트 주소 (예: `https://ojutarot.onrender.com`) |
| `NODE_ENV` | `production` |
| `STATS_SYNC` | `off`면 Firestore 동기화 안 함 |

## 로컬 실행

```bash
npm install
ADMIN_PANEL_PASSWORD=test1234 GEMINI_API_KEY=... npm start
# http://localhost:3000  /  http://localhost:3000/#admin
```

## 주요 API

- `POST /api/preview` 무료 맛보기 카드 5장 뽑기
- `POST /api/orders` 주문 접수 · `POST /api/order-status` 주문 조회 · `POST /api/visit` 방문 집계
- 관리자(`x-admin-token`): `POST /api/admin/login`, `GET /api/admin/overview`, `POST /api/admin/generate-report`, `POST /api/admin/pdf`, `POST /api/admin/save-report`, `POST /api/admin/kakao-reply`, `POST /api/admin/threads`, `POST /api/admin/draw`, `PATCH /api/admin/orders/:id`
