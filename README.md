# herdiction 카드뉴스 자동화

@herdiction.eng 인스타그램 카드뉴스를 자동으로 만들고, 검토 후 올려요.

| 업로드 (KST) | 내용 | 생성·검토 이슈 |
|---|---|---|
| 월 08:00 | 이번 주 핫한 뉴스 + 트렌드 단어 (웹 검색) | 일 09:00 |
| 수 08:00 | 데일리 표현 4개 | 화 09:00 |
| 금 08:00 | 비즈니스 표현 4개 | 목 09:00 |

## 흐름
1. `generate` 워크플로가 Claude로 내용을 만들고(`src/generate.py`), 카드 이미지를 그려요(`src/render.mjs`).
2. 카드와 캡션이 담긴 검토 이슈가 열려요. GitHub 앱/메일로 알림이 와요.
3. 아무것도 안 하면 다음 날 아침 8시에 `publish` 워크플로가 올려요.
4. 막으려면 이슈에 `hold` 라벨을 달거나 이슈를 닫아요. 이슈가 없으면 올리지 않아요.
5. 글자를 고치려면 `posts/<날짜>/content.json`을 GitHub에서 고치면 카드가 다시 그려져요. 캡션은 `caption.txt`.

## 디자인
기존 두 게시물(gatekeep, heat forecast)의 스타일을 따라요: 오프화이트 배경, 핑크 포인트(#D9628A),
Anton 대형 단어, DM Serif 헤드라인, Archivo Narrow 말풍선, Noto Sans KR 한글. 폰트는 `fonts/`(OFL).
사진은 자동으로 넣지 않아요. 넣고 싶으면 `content.json`의 슬라이드에 `"photo": "https://..."`를 추가하면 배경으로 들어가요
(cover, trend, expression 슬라이드).

## 처음 설정
1. 이 저장소는 **Public**이어야 해요(인스타가 이미지를 공개 URL로 가져가요).
2. Settings → Secrets and variables → Actions 에 등록:
   - `ANTHROPIC_API_KEY`: console.anthropic.com 에서 발급
   - `IG_ACCESS_TOKEN`: Meta 개발자 앱(Instagram API with Instagram Login)에서 발급한 장기 토큰
   - `IG_USER_ID`: 같은 화면의 Instagram 계정 ID
3. Actions 탭에서 `generate` → Run workflow 로 한 번 테스트해요.

## 토큰 갱신
인스타 장기 토큰은 60일마다 만료돼요. 만료 전에 아래 주소를 브라우저에서 열면 새 토큰이 나와요. 그걸 `IG_ACCESS_TOKEN`에 다시 넣으세요.
`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=<지금 토큰>`

## 로컬 미리보기
```
npm install && npx playwright install chromium
node src/render.mjs samples/monday/content.json
```
