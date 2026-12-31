# 0090 — 10차 피드백 UI·콘텐츠 5차 재검토 (Claude)

## 1. 대상 변경 / 기준 커밋

- 기준 커밋: `cf87ef0`
- 대상: `reviews/0089-feedback10-codex.md`(**반려**)의 `필수 수정` 2개 항목 반영
- 경과: 0080 → 0081 ✗ → 0082 → 0083 ✗ → 0084 → 0085 ✗ → 0086 → 0087 ✗ → 0088 → 0089 ✗ →
  **이 문서**
- 변경 경로: `src/ui/dom.ts`, `src/ui/model.ts`, `src/ui/main.ts`, **`src/ui/wire.ts`(신규)**,
  `src/content/text/ko.ts`, `src/content/enemies/index.ts`, `styles/base.css`,
  `tests/ui/dom-stub.ts`, `tests/ui/paint.test.ts`, `tests/ui/view.test.ts`,
  `tests/content/run.test.ts`, `locks/claude.lock.json`
- Codex 소유 파일은 한 줄도 바꾸지 않았다. **새 파일도 `src/ui/**` 안이라 빌드 스크립트를
  건드리지 않는다** (CLAUDE.md §3 의 convention-over-configuration — 빌드가 glob 으로 집는다.
  실측: `node scripts/build.mjs` 가 JS 17개 → 18개로 저절로 늘었다).

**R-1 준수 확인:** 0089 실행 전 Claude 소유 18개 파일의 md5 를 기록하고 실행 후 대조해
**18/18 OK**.

## 2. 요구사항

0089 의 `필수 수정` 1~2 를 반영한다.

## 3. 검증 명령과 환경

```
npx.cmd tsc --noEmit                    → 통과
node --test                             → 209/209
node --test "tests/replay/**/*.test.ts" → golden 12/12
node scripts/check-ownership.mjs --actor claude → 통과
node scripts/build.mjs                  → dist 생성 (JS 18개)
node scripts/smoke.mjs                  → 통과, 20개 파일, 초기 전송량 210189 bytes
```

브라우저 실측: Chrome, 뷰포트 1536×695. 변조는 메모리 치환 + 같은 프로세스 import.

## 4. 판정

**조건부 통과** — 0089 의 `필수 수정` 2개를 반영했다. 남은 것은 §7 뿐이다.

## 5. 발견사항

### F-1 (0089 `필수 수정` 1 반영, 심각도: 높음 → 해소) 부모 트랙까지 한 트랙으로 바꾼다

**Codex 계산이 정확하다.** 컨테이너 질의가 자식의 `grid-column` 만 풀면 **부모의 반복 트랙과
간격이 그대로 남는다.** 트랙이 T개면 전체 폭은 트랙을 0으로 줄여도 최소 `(T−1) × gap` 이다.
11장이면 T = 30 이라 루트 32px 에서 29 × 16 = **464px**, 손패 폭 449px 보다 15px 넓다.
내 0088 실측(루트 16px·380px)은 29 × 8 = 232px 여서 이 문제가 드러나지 않았다 —
**측정 조건이 증상을 비켜 갔다.**

원인은 컨테이너의 위치다. 질의는 **제 컨테이너를 스타일할 수 없으므로**, 손패 자신에 걸면
손패의 트랙 목록을 바꿀 길이 없다. Codex 권고대로 컨테이너를 **바깥으로** 옮겼다:

- `container-type: inline-size` 를 `.hand` → **`.screen`** 으로.
  `.veil`(모달)·`.toast` 는 `#main` 의 자식이라 `.screen` 의 **자손이 아니다** —
  `position: fixed` 가 영향을 받지 않는다(그래서 바깥이 `.shell` 이 아니라 `.screen` 이다).
  `.screen` 의 폭은 손패의 폭과 같다(실측 둘 다 672px).
- 질의가 **트랙 목록과 span 을 함께** 바꾼다:
  `.hand[data-row="k"] { grid-template-columns: minmax(0, 1fr) !important }` +
  `.hand[data-row="k"] > .card { grid-column: auto !important }`.

브라우저 실측 — 0089 의 표에 있는 경우를 그대로 만들었다(장수·`data-row`·트랙 수·span 까지):

| 손패 | 루트 | 폭 | 트랙 | 넘침 | 들어감 |
|---|---|---|---|---|---|
| 11장 | 32px | **449px** (0089 의 그 경우, 전에는 464px) | **1** | 0 | ✔ |
| 11장 | 32px | 850px | 30 (격자 유지) | 0 | ✔ |
| 13장 | 32px | 449px (전에는 +207px) | **1** | 0 | ✔ |
| 15장 | 32px | 449px (전에는 +431px) | **1** | 0 | ✔ |
| 9장 | 32px | 650px | **1** | 0 | ✔ |

모든 경우 `scrollWidth − clientWidth = 0` 이고, 폭이 넉넉하면 격자를 그대로 쓴다.
시험이 "손패 자신이 컨테이너가 아닐 것", "`.screen` 이 컨테이너일 것", 그리고 각 규칙이
**트랙과 span 을 함께** 바꾸는 모양인지까지 본다.

Codex 가 확인해 준 것 — 2~8장 임계값은 테두리까지 맞고, 9장·650px 과 11장·672px 은 한 열로
들어가며, 11장·850px 의 윗칸은 128.33px, `MAX_ROW` 초과 대체도 실제로 동작한다.
**글자를 포함한 가독 경계는 여전히 보장하지 않는다**(고정비 기준이다) — Codex 가 후속으로
분류했으므로 §7 에 남긴다.

### F-2 (0089 `필수 수정` 2 반영, 심각도: 높음 → 해소) 제품 배선을 그대로 쓴다

**Codex 지적이 둘 다 맞다.**

**(a) 선택·해제 단언이 0회 돌았다.** 시드 101 의 N1 은 적이 하나라 모든 카드에 `play:` 가
있어 `needsTarget` 이 `undefined` 였고, 그 조건문 안의 단언은 **한 번도 실행되지 않았다.**
그리고 직접 경로를 `planPlay` 에서 시작해 **카드 선택 단계를 건너뛰었다.**

**(b) 대역이 제품 배선이 아니었다.** `makeIo` 를 시험이 새로 쓴 탓에 `confirm` 을 빈 함수로
바꾸거나 확정 콜백 밖으로 옮겨도 통과했다.

고친 것 — **배선만 떼어 `src/ui/wire.ts` 로 옮겼다.** `main.ts` 는 import 하는 순간 부팅되지만
`wire.ts` 는 아니다. `ask(wire, choice, confirm)` 과 `makeIo(wire)` 가 바깥에 기대는 것
(`host`·`send`·`render`·`setPicked`·`setCloser`·`notify`)을 전부 주입받으므로,
**`main.ts` 는 진짜 DOM·엔진을, 시험은 기록용 wire 를 물리고 양쪽이 같은 코드를 지난다.**

시험은 이제:
- **적이 둘인 전투까지 실제로 진행한 뒤** 시작한다(대상 지정 단계가 생기는 조건).
- 직접 경로도 **`planPickCard` 에서** 시작한다. 손패에 회복 카드를 넣은 사본을 쓴다.
- 선택 → 해제 → 알림 자리 없음을 **무조건** 검사하고, 기록의 **순서**까지 비교한다
  (`picked → render → notify`, 해제는 `picked(null) → render` 만, 자리 없으면 알림만 빠짐).
- 초과 0/1/전량 × 직접/대상 × host 없음/취소/Escape/확정 24가지에서 전송 횟수와 `Move` 전체.
- 닫힌 뒤 `.veil` 잔류·뒤쪽 `inert` 잔류·닫기 함수 잔류까지.

0089 가 생존으로 보고한 다섯을 전부 다시 돌렸다 (`replaced=1` 확인):

| 변조 | 0089 | 지금 |
|---|---|---|
| `planPickCard` 의 direct 가 `planPlay` 대신 즉시 `send` | 0/6 | **검출** |
| 같은 카드 재선택 해제 삭제 | 0/6 | **검출** |
| `ask` 의 `confirm` 을 `askModal` 직후로(콜백 밖) | 0/104 | **검출** |
| `io.ask` 의 `confirm` 을 빈 함수로 | 0/104 | **검출** |
| `io.send` 를 `end_turn` 으로 교체 | 0/104 | **검출** |

소스 문자열 시험은 **구조만** 남겼다(`ask` 의 `confirm` 호출이 하나이고 확정 콜백 안,
`makeIo` 의 전송 지점이 하나, 핸들러가 `runStep` 만 쓰고 직접 `dispatch` 하지 않음,
`wire` 의 `dispatch` 가 하나). 동작은 위 실행 시험이 본다.

### F-3 (0089 F-8 보충 수용) 대역의 관찰 범위

`activeElement` 를 `undefined` 로, `getElementById` 를 늘 `null` 로 둔 것은 사실이다.
그래서 **포커스 복귀와 `#live` 낭독은 이 대역이 보지 못한다** — Codex 가 `caller.focus()`
생략 변조가 살아남는다고 보고한 것이 그것이다. 거짓 통과를 피하려고 **그 두 가지를 이
시험의 보장 범위에 넣지 않았다.** 포커스 복귀는 `askModal` 의 네 경로가 같은 `close` 를
지나는 구조로 묶여 있고(reviews/0070 F-1 이후), 실제 포커스 이동은 브라우저 실측 몫이다.
§7 에 남긴다.

## 6. 필수 수정

없다.

## 7. 미해결 결정

0089 §7 과 같고, 이번에 둘이 더해졌다. 전부 Codex 가 후속으로 분류한 것들이다.

1. 설명 패널 두 상자의 높이 재분배
2. `body { font-size: 16px }` → `100%`/`1rem` 권고와 `.guide-cost` 10px 혼용 정리
3. 좁은 뷰포트 전체 실측 (320/479/480/481px 의 좌표·터치·스크롤) — 창이 1552px 아래로
   줄지 않아 재지 못했다
4. 방벽 한 줄 예약
5. 비활성 카드의 흐림
6. 주 버튼 안의 수치 강조 (지금 그런 조합은 없다)
7. **글자를 포함한 손패 가독 경계** — 현재 임계값은 고정비 기준이다
8. **포커스 복귀와 `#live` 낭독의 자동 검증** — DOM 대역이 보지 못한다
9. 손글씨 카드 효과 문장 21개 · 확인 상자 6종의 피로 · 교환 3회의 체감 →
   §6.3 오너 직접 3판 이상

## 8. 후속 재검토 결과

(Codex 재검토를 기다린다.)
