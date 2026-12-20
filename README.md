# 오주 머니 (oju-money)

김상술님(오주소프트)의 **「오주 머니 & 복지 캘린더」 독립 웹앱(PWA)**.
피클 앱 안 미니앱(`miniapps/oju-money-welfare/index.html`)을 피클 밖 일반 브라우저에서도 혼자 열어 입력·저장할 수 있도록 독립시킨 버전입니다.

- 공개 주소: https://oju-money.onrender.com
- 소스 브랜치: `tolgate3803-cyber/any1-ai` 저장소의 **`oju-money`** 브랜치 (`main`과 무관한 별도 이력, `main`=ojust.kr에는 영향 없음)
- Render: 워크스페이스 `김상술` · Singapore · Free · Web Service `oju-money` · 런타임 Node (`node server.js`)
- 절전 방지 목록에는 넣지 않음 (Render 월 750시간 무료 한도 보호; 방문이 없으면 잠들고 첫 방문에 30~60초 깨어남)

## 구성

| 파일 | 역할 |
|---|---|
| `public/index.html` | 첫 화면 (히어로·3개 탭·장부 폼) — 자체 인라인 SVG 아이콘 |
| `public/styles.css` | 디자인 (다크 모드 자동 대응, 자체 CSS 그라디언트 배경) |
| `public/app.js` | 장부·복지 체크·CSV 백업·앱 설치 버튼·서비스 워커 등록 |
| `public/manifest.webmanifest` | PWA 매니페스트 (앱 이름 `오주 머니`, `display: standalone`, 아이콘 4종) |
| `public/sw.js` | 서비스 워커 (앱 껍데기 캐시 → 오프라인에서도 열림, Android Chrome 설치 조건 충족) |
| `public/icons/*` | 앱 아이콘 (192/512/maskable-512/apple-touch-180 PNG + SVG) |
| `server.js` | 의존성 없는 Node 정적 서버 (gzip, 캐시 헤더, `/health`) |

## 저장되는 것

- 모든 입력값은 **그 기기 브라우저의 `localStorage`** 에만 저장됩니다 (서버로 보내지 않음).
  - 장부: `tx_<타임스탬프>_<난수>` 키 → `{name, amt, type, date, ts}`
  - 복지 완료 표시: `w_<항목id>` = `"1"`
- 브라우저 기록을 지우면 함께 지워지므로, 첫 화면의 **장부 백업 (CSV)** 버튼으로 엑셀 호환 CSV(UTF-8 BOM)를 내려받아 둘 수 있습니다.
- 원 미니앱에서 옮겨 온 값은 저장소가 달라 자동 이전되지 않습니다.

## 로컬 실행

```bash
PORT=3101 node server.js
# http://127.0.0.1:3101/
```
