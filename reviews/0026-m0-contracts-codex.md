# 0026 M0 2-B 계약 확정 — Codex 재검토

## 1. 대상 변경 / 기준 커밋

`git log -1 --format=%H` 결과는 `82f44e0a99b54035636794f879fe70bc8212064e`다. Codex 작업 `m0-contracts-rereview`로 0024 자기검토와 0025 Claude 교차검토에 이어 R-4 3단계를 수행했다. 변경 경로 8개는 §3의 --files 인자와 같다.

## 2. 요구사항

0025 F-1을 수용한다. REQ-2 ②에서 감소한 취약과 REQ-42e에 따라 즉시 부여된 취약을 모두 ③ 해결 시 반영한다(REQ-53). §13.5는 방벽과 상태 피해를, §13.6은 공격 보정과 REQ-13a의 단일 내림을 검사한다. REQ-52에 따라 각각 독립 초기 상태에서 end_turn 한 건을 실행한다.

## 3. 검증 명령과 환경

Windows PowerShell, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. PowerShell이 npm.ps1과 npx.ps1 실행을 차단해 npm과 npx는 cmd /c로 실행했다. --files에 처음 공백으로 경로를 나열해 종료 1(`사용법 오류: 알 수 없는 인자: docs/contracts.md`)을 받았다. 아래는 쉼표로 구분해 다시 검사한 결과와 원복 후 실행한 명령의 핵심 출력이다.

```text
$ npx tsc --noEmit
종료 0

$ node --test "tests/**/*.test.ts"
✔ burst ignores vulnerable expired after enqueue (0.8392ms)
✔ second queued burst sees vulnerable applied by the first death relic (0.9145ms)
✔ burst reads dead source power and weak, heat bypasses still active vulnerable (0.7923ms)
ℹ tests 63
ℹ suites 0
ℹ pass 63
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 937.1986
종료 0

$ npm run replay:golden

> pyero@0.0.0 replay:golden
> node --test "tests/replay/**/*.test.ts"

✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (6.0554ms)
✔ replay golden campaign N1-N6 (6.1513ms)
✔ replay golden §13 base (4.5848ms)
✔ replay golden §13 V1 (1.1614ms)
✔ replay golden §13 V2 (0.963ms)
✔ replay golden §13 V3 (1.1582ms)
✔ replay golden §13 V4 (0.6862ms)
✔ replay golden §13 V5 (0.7576ms)
✔ replay golden §13 V6 (1.3755ms)
✔ replay golden §13 V7 (0.8218ms)
✔ replay golden §13 barrier (0.7529ms)
✔ replay golden §13 modifiers (0.6796ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 169.3502
종료 0

$ node scripts/build.mjs
빌드 완료: dist/index.html, JS 10개, CSS 1개
종료 0

$ node scripts/smoke.mjs
smoke 통과: 12개 파일, 초기 전송량(음원 제외) 13505 bytes, dist 총량 49048 bytes
종료 0

$ node scripts/check-ownership.mjs --actor codex --all
통과: 82개 경로 검사, 0개 ignored 제외 (전체 정책 감사).
종료 0

$ node scripts/check-ownership.mjs --actor codex --files locks/codex.lock.json,docs/contracts.md,src/core/combat.ts,tests/core/contracts.test.ts,tests/_fixtures/interactions.ts,tests/_fixtures/interactions.golden.json,tests/replay/interactions.test.ts,reviews/0026-m0-contracts-codex.md
통과: 8개 경로 검사, 0개 ignored 제외 (actor codex).
종료 0
```

## 4. 판정

**통과**. 0025의 조건인 F-1 다섯 항목을 모두 반영했다.

## 5. 발견사항

### F-1 · 높음 · 해결

**근거** — 기존 hit의 취약 인자를 폭발만 등록 시 값으로 덮어썼다. §13.5와 §13.6은 등록과 해결 때 취약 유무가 각각 계속 거짓과 계속 참이라 그 두 사례만으로는 스냅샷 회귀를 검출할 수 없다.

**재현절차** — 기존 combat.ts에서 새 테스트를 먼저 실행했다.

```text
node --test --test-name-pattern="expired after enqueue|second queued burst" tests/core/contracts.test.ts
ℹ tests 2
ℹ pass 0
ℹ fail 2
종료 1
```

**기대/실제** — 취약 1이 ②에서 만료되면 HP는 30−3−6=21이어야 하나 기존 결과는 20이었다. V6에서 A 사망 유물이 B 폭발 등록 후 해결 전에 취약을 부여하면 플레이어 피해는 [3,4,6]이어야 하나 [3,3,6]이었다. 수정 후 둘 다 기대와 일치한다(§3).

### §13.6 단계별 내림 반례

combat.ts에서 약화 적용 뒤 먼저 내리고 취약 적용 뒤 다시 내리도록 일시 변경했다. 단일 내림은 floor((3+2)×9/8)=5, 단계별은 floor(floor(5×3/4)×3/2)=4다. 출력 3이면 두 방식 모두 6이므로 이 검사는 출력 2를 쓴다.

```text
node --test --test-name-pattern=modifiers tests/replay/interactions.test.ts
  Error: turn=1 trace[11] 기대={"absorbed":0,"after":25,"before":30,"damage":5,"event":"damage:dealt","source":"enemyA:leak_burst","target":"player","turn":1} 실제={"absorbed":0,"after":26,"before":30,"damage":4,"event":"damage:dealt","source":"enemyA:leak_burst","target":"player","turn":1}
종료 1
```

finally에서 원본 바이트 복원 후 변경 전과 SHA-256 일치(`c52538b5182db02b7d89ecd1dafc4c8618f5e73e5280995ffb4ac85e9689bfa5`).

### Golden 갱신 전 대조

interactions.golden.json의 기존 SHA-256은 `63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557`이다. 메모리에서 cases별 interaction(key).record를 생성했다. 기존 barrier와의 첫 trace 차이는 다음과 같다.

```text
turn=1 trace[9] 기대={"actor":"player","after":0,"before":1,"event":"status:decay","status":"vulnerable","turn":1} 실제={"base":3,"effect":"leak_burst","event":"effect:resolve","source":"enemyA","target":"player","turn":1}
```

base·V1~V7은 레코드 전체가 동일했다. barrier는 기존 barrier와, 신설 modifiers는 base와 명령·네 stream·세 버전이 일치했다. 미커밋 2-B의 요구 모순을 같은 게이트에서 정정했고 RNG와 콘텐츠 정의는 그대로여서 m0-2b-v1 / mulberry32-fnv32-v2 / interaction-v1을 유지했다. 합성 초기 상태만 다르다. 기존 base trace에 아래 손계산을 적용해 후보 전체와 대조하고, 1턴 해시와 finalHash 일치를 확인한 뒤 기록했다.

| 파일 행(1부터) | 변경 근거 |
|---|---|
| 구·신 205 | barrier 잔량 1→2로 턴·최종 해시 551059802bcff10f → cfa9cfd71f6065b4 |
| 구 215 삭제 | 취약을 주지 않아 1→0 감소 없음. 구 216의 폭발 해결이 신 215로 이동 |
| 구 217 → 신 216 | 기본 3, 피해·흡수 4→3, 방벽 5−3=2, HP 30 유지 |
| 구 218~231 → 신 217~230 | 한 행씩 이동만 했다. 과열 6은 방벽을 무시해 HP 30→24 |
| 신 231~232 | 구 232 닫기에 쉼표 추가, modifiers 헤더 신설. 잔존 취약 1, 적 출력 2·약화 1과 최종 HP 19를 반영한 턴·최종 해시 d9ae9118cb2223df |
| 신 233~241 | base와 같은 명령·단계 진입·버림·누출 3·A 사망·감소 생략·폭발과 드로우 등록 |
| 신 242~244 | ② 취약 2→1, ③ 남은 누출 3으로 폭발 해결, 보정 후 5, 흡수 0, HP 30→25 |
| 신 245~252 | 드로우·셔플 2회 소비·c11 이동·③ 비움·코어 등록 및 해결·과열 5→6·④ 비움은 base와 동일 |
| 신 253~255 | ⑤ 임계 도달, 취약 무시로 6 피해, HP 25→19, 과열 초기화 |
| 신 256~259 | 생존 적 1로 계속, 종료 단계 퇴장·적 시작 진입 후 레코드 닫기. 기존 파일 닫기는 260으로 이동 |

### 변조와 원복

각 기대 trace에서 한 행씩 바꿔 해당 replay 테스트를 별도 실행했다. 전부 종료 1이며 아래는 실제 최초 차이(0 기반)다. 매번 finally에서 원래 바이트를 쓰고 SHA-256이 변조 직전과 같은지 검사했다.

| 대상 | 변조 | 최초 차이 |
|---|---|---|
| battle / campaign | command:accepted 뒤 X 추가 | turn=1 trace[0] / turn=0 trace[0] |
| base, V1, V2, V3, barrier | 첫 플레이어 피해 3→4 | turn=1 trace[10] |
| V4 / V5 | 과열 6→7 / 폭발 3→4 | turn=1 trace[12] / turn=1 trace[9] |
| V6, V7 | A 폭발 3→4 | turn=1 trace[16] |
| modifiers | 폭발 5→6 | turn=1 trace[11] |

복원 SHA-256은 다음과 같다. battle과 campaign은 갱신 전과도 같다.

```text
battle       8e7480e76c3a0c34f512ced62b8412671456ff501f285b95610381e5ae3f4243
campaign     a66395c38abde837e398cd619bba7b4c7dfccbfc647fcb21e5057a4a14e9fd29
interactions 154dcecd0ce249d705aa0c990f8e2d26aeb4a3efe081be3e2784f8249196a219
```

## 6. 필수 수정

F-1 완료. combat.ts에서 exposed와 hit의 취약 인자를 제거했다. 폭발 해결 시 남은 누출을 읽고 공통 hit에서 출력·약화·취약·방벽을 읽는다. 계약 문단을 REQ-53에 맞췄고 §13.5 교체, §13.6 신설, 타이밍 회귀 검사 두 건과 golden 갱신을 마쳤다. FIFO 순서 변경은 없다.

## 7. 미해결 결정

없음.

## 8. 후속 재검토 결과

**최종 판정 — 통과**. 0025의 유일한 필수 수정 F-1을 닫는다. 원복 후 전체 63/63, replay 12/12, 타입·빌드·smoke·소유권 검사 모두 통과했다.
