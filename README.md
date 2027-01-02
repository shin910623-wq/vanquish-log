# Vanquish Log — 개인 투자 · 프로젝트 아카이브

`icenovel.com` 구조를 참고한 개인 웹사이트입니다.
- **공개 화면**: `data/portfolio.json`만 사용 (원본 금액·수량·평단 완전 제외, 비중 `%` · 수익률 `%`만 표시)
- **관리자 화면 (`/admin.html`)**: Cloudflare Pages Functions 서버 인증을 통과한 뒤에만 전체 금액·수량·평단·손익을 반환

## 파일 구성

- `index.html`, `invest.html`, `projects.html`, `journal.html`, `admin.html`
- `styles.css`, `app.js`, `admin.js`
- `data/portfolio.json` (공개용 — 금액 없음)
- `data/projects.json`, `data/journal.json`
- `functions/api/login.js`, `functions/api/logout.js`, `functions/api/admin/portfolio.js`

## Cloudflare Pages 무료 배포 (월 0원)

1. GitHub 저장소(비공개 권장)에 이 폴더의 내용을 올립니다.
2. Cloudflare 대시보드 → **Workers & Pages** → **Create** → **Pages** → 해당 저장소 연결 (프레임워크 없음, 출력 디렉토리 `/`).
   - 참고: `functions/` 서버 인증을 쓰려면 직접 ZIP 업로드보다 **GitHub 연결 배포**가 가장 깔끔합니다.
3. Pages 프로젝트 **Settings → Environment variables (Production)** 에 **Secret(암호화)** 로 아래 4개를 등록합니다:
   - `ADMIN_ID`: 관리자 로그인 아이디
   - `ADMIN_PASSWORD`: 관리자 비밀번호
   - `SESSION_SECRET`: 임의의 긴 문자열 (32자 이상)
   - `PRIVATE_PORTFOLIO_JSON`: 별도 보관한 `portfolio-private.json` 전체 JSON 문자열
4. 저장 후 재배포하면 `https://<프로젝트명>.pages.dev` 와 `/admin.html` 이 바로 동작합니다.
5. 나중에 `vanquishlog.com`을 구매하면 **Custom domains** 에서 도메인만 연결하면 됩니다.

## 방문자 참여 기능 (투표 · 댓글 · AI 대결 · 새 글 알림)

- **데이터베이스**: Cloudflare D1 데이터베이스를 만들고 Pages 프로젝트 **Settings → Bindings** 에 변수 이름 `DB` 로 연결한 뒤 다시 배포합니다. 표는 첫 접속 때 자동으로 만들어집니다. 연결 전에는 참여 화면에 준비 중으로 표시됩니다.
- **댓글 승인**: `/admin-comments.html` 에서 공개를 누른 댓글만 보입니다.
- **RSS**: `/feed.xml`
- **텔레그램 알림**: GitHub 저장소 Actions secrets 에 `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`(예: `@채널이름`)를 넣고, `data/community.json` 의 `telegramChannel` 에 `@` 없는 채널 이름을 적습니다.
