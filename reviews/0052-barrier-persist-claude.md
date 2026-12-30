# 0052 — 방벽 유지 엔진 변경 교차검토 (Claude)

## 1. 대상 변경 / 기준 커밋

기준 커밋: `2c21ebc` (`git log -1` 확인)

Codex 소유 엔진 변경에 대한 **교차검토**(R-4의 2단계). 자기검토는 `reviews/0051-barrier-persist-codex.md`.

오너 결정: "나의 턴이 끝나도 방벽은 남아 있어야 합니다."

Codex 변경 파일: `src/core/combat.ts` · `src/core/engine.ts` · `docs/contracts.md` ·
`tests/core/contracts.test.ts` · `tests/core/campaign.test.ts` · `tests/_fixtures/*.golden.json` ×3

## 2. 요구사항

1. 규칙이 오너 결정대로 바뀌었는가.
2. **golden 갱신에 사유가 있는가**(`docs/contracts.md` 의 golden 절차). 사유 없는 갱신은 반려 대상이다.
3. **배포했을 때 실제로 무슨 일이 일어나는가.** 특히 플레이 중인 세이브.
4. R-1 — Claude 소유 파일을 건드리지 않았는가.

## 3. 검증 명령과 환경

Node v24.12.0 / Windows 11. **Codex 가 적은 수치를 믿지 않고 전부 직접 실행했다.**

```
npx tsc --noEmit        → 0
npm test                → tests 133, pass 133, fail 0
npm run replay:golden   → tests 12, pass 12, fail 0
```

### 3.1 엔진 변경 — 최소하고 정확하다

```
combat.ts:  clearBarrier() 함수 제거
            startTurn() 의 clearBarrier(s) 제거
            적 턴 시작의 for(...) clearBarrier(enemy) 제거
engine.ts:  engineVersion "m0-2b-v1" → "m0-2b-v2"
```

군더더기가 없다. 방벽을 줄이는 경로는 이제 피해 흡수 하나뿐이다.

### 3.2 golden 갱신 — **버전 필드만** 바뀌었다 (직접 확인)

세 파일의 diff 를 전부 읽었다. 바뀐 줄은 `engineVersion` 뿐이고
`finalHash` · `turns[].hash` · `streams` · `trace` 는 **한 글자도 다르지 않다.**

`reviews/0049` F-6 에서 Codex가 예고한 대로다 — `barrier:clear` 가 세 파일 모두 0회라
제거를 없애도 기존 기록은 달라지지 않는다. **사유 있는 갱신이다.**

### 3.3 신규 회귀 시험 — 변조로 확인했다

`tests/core/contracts.test.ts` 에 4건이 추가됐다. `startTurn()` 에 `s.barrier = 0;` 을 다시 넣어 변조했다.

```
✖ tick both sides only once, owner decay, barriers and fixed boss transition
✖ player barrier survives the next player turn start
✖ attack consumes only absorbed barrier and excess reaches HP
✖ player barrier accumulates across three turns
```

원복 후 133/133 통과. **시험이 실제로 규칙을 쥐고 있다.**

### 3.4 밸런스 — 승률이 3배가 됐다 (독립 재현)

Codex 보고를 믿지 않고 `tests/content/run.test.ts` 의 고정 정책(reward/heal, 16시드)에서
승리 수를 직접 뽑았다.

```
변경 전  4승 12패   (run.test.ts:93 에 기록된 실측)
변경 후  13승 3패   (내가 측정)
```

**25% → 81.25%.** Codex 수치와 일치한다.

## 4. 판정

**반려.** 규칙 변경 자체는 정확하지만 **이대로 배포하면 저장이 완전히 멈춘다.** §5 F-1 참조.

## 5. 발견사항

### F-1 · 차단 · engineVersion 을 올리면 **기존 플레이어가 영영 저장하지 못한다**

`save.ts:19` 는 `data.engineVersion !== engineVersion` 이면 거부한다. §5.5 대로 지우지도 않는다.
그 결과가 거부 하나로 끝나지 않는다 — **`save()` 가 백업을 만들려고 기존 봉투를 `restore()` 하는데
그것이 실패해 전체가 예외가 된다.**

직접 재현했다 (구버전 세이브를 심고 새 런을 저장):

```
현재 엔진: m0-2b-v2 | 저장본 엔진: m0-2b-v1
load 예외:    Unsupported or damaged save
새 런 저장:   실패 — Unsupported or damaged save
저장소에 남은 엔진: m0-2b-v1
```

**즉 지금 플레이 중인 오너는 배포 직후:**

1. "이어서 작업" 이 실패한다 (여기까지는 §5.5 대로 올바르다)
2. 새로 시작해도 **단 한 번도 저장되지 않는다** — 읽을 수 없는 파일이 자리를 막고 있기 때문이다
3. 스스로 복구할 방법이 UI 에 없다

`reviews/0034` F-3 에서 내가 보고했고 Codex가 "별도 게이트"로 미룬 결함이다.
**그때는 잠재 결함이었지만 이 변경이 그것을 모든 기존 플레이어에게 확정 발생시킨다.**

**필수 수정:** `save()` 의 백업은 **기존 값을 해석하지 말고 원문 그대로** `:backup` 에 옮긴 뒤
새 값을 써야 한다. 백업의 목적은 보존이지 검증이 아니다.

### F-2 · 중간 · 버전 불일치와 손상을 같은 말로 알린다

`restore()` 는 스키마 손상과 **엔진 버전 불일치**에 똑같이 `Unsupported or damaged save` 를 던진다.
둘은 다른 상황이다. 전자는 복구 불가, 후자는 "다음 버전에서 마이그레이션 가능"일 수 있다.
UI 가 플레이어에게 다르게 말할 수 있도록 **구분 가능한 신호**가 필요하다.

§5.5 는 마이그레이션 체인을 "첫 실제 스키마 변경 때" 도입한다고 했다. `schemaVersion` 은 그대로이고
`engineVersion` 만 올랐으므로 지금이 그 시점인지는 결정 사항이다 — §7.

### F-3 · 중간 · 밸런스 트립와이어가 3배 변화를 통과시켰다

`tests/content/run.test.ts` 의 단언은 `0 < 승리 < 16` 뿐이다. 4승이 13승이 되어도 통과한다.
"너무 쉽다"를 잡겠다는 시험인데 **실제로 쉬워졌을 때 울리지 않았다.**

이것은 **내 소유 시험의 결함**이다. 이 교차검토에서 Codex 에게 요구하지 않고 내가 고친다.
다만 콘텐츠 수치 조정은 오너 결정이다 — §7.

### F-4 · 없음 · R-1 준수

Codex 락은 자기 경로 10개만 선언했다. `git diff` 로 Claude 소유 파일의 변경을 전부 읽었고
**방벽 관련 수정은 한 줄도 없다** — 그 파일들의 변경은 이 라운드에서 내가 한 것이다.
`src/content/text/ko.ts` 의 방벽 문구도 손대지 않았다. 요청대로다.

### F-5 · 정보 · Codex 가 넘긴 후속 목록은 타당하다

`ko.ts` 방벽 문구 · `relics/index.ts` 주석 · `docs/design/m0-engine-requirements.md` · `run.test.ts` 주석.
전부 내 소유이고 `0054` 라운드에서 고친다.

## 6. 필수 수정

1. **`save()` 가 읽을 수 없는 기존 세이브 때문에 실패하지 않게 한다.** 백업은 원문 복사로 바꾼다.
   이것 없이는 배포할 수 없다 (F-1).
2. 버전 불일치와 손상을 **구분 가능하게** 한다 (F-2). 최소한 호출자가 둘을 가릴 수 있어야 한다.
3. 두 수정에 회귀 시험을 붙이고 **변조로 실패를 확인**해 `0053` 에 출력을 붙인다.
   특히 "구버전 세이브가 있는 상태에서 새 런이 저장된다"를 고정한다.

## 7. 미해결 결정

| # | 항목 | 성격 |
|---|---|---|
| U-1 | **승률 25% → 81%. 콘텐츠 수치를 조일지, 이대로 둘지** | **오너 결정** |
| U-2 | `engineVersion` 상승 시 구버전 세이브를 마이그레이션할지, 거부만 할지 | **오너 결정** |

## 8. 후속 재검토 결과

(Codex 가 `reviews/0053-barrier-persist-codex.md` 에 적는다.)
