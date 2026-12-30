# 0057 anytime-save — Codex 자기검토 (R-4 1단계)

## 1. 대상 변경 / 기준 커밋

기준 main `b2600e5aecb465660fdfc6b243dd88f05e9fdb32` (.git/HEAD와 refs/heads/main 확인).

- src/core/save.ts의 저장·복원 공통 허용 조건과 docs/contracts.md의 런 저장 계약
- tests/core/campaign.test.ts 및 변경 전 생성한 tests/_fixtures/save-map-pre-anytime.json
- locks/codex.lock.json (anytime-save) 및 본 리뷰

## 2. 요구사항

오너 결정에 따라 REQ-50의 맵 제한을 해제한다. 카드 선택·턴 종료 직후 및 선택이나 턴이 길어질 때 10초마다 UI가 호출할 수 있도록 엔진에서 진행 중인 런을 저장·복원한다. 호출 일정, 화면 문구, undo 정책 및 설계 문서는 Claude 범위다.

## 3. 검증 명령과 환경

Windows x64 PowerShell, Node v24.12.0. 각 명령의 종료코드를 파이프라인 없이 확인했다.

| 명령 | 종료코드 | 결과 |
|---|---:|---|
| `npx tsc --noEmit` / `npm run replay:golden` | 각각 1 | PowerShell이 .ps1 실행 차단, 아래 .cmd로 재실행 |
| `npx.cmd tsc --noEmit` | 0 | 오류 없음 |
| `node --test "tests/**/*.test.ts"` | 0 | 143/143, Claude 소유 시험 실패 없음 |
| `npm.cmd run replay:golden` | 0 | 12/12 |
| `node scripts/build.mjs` | 0 | dist/index.html, JS 17개, CSS 1개 |
| `node scripts/check-ownership.mjs --actor codex --all` | 0 | 전체 정책 감사 |
| `git status --short` | 0 | 요청된 조회만 수행, GIT_OPTIONAL_LOCKS=0 |

status에서 전역 ignore 접근 경고가 있었다. 선언한 6개 경로 외에 Claude 작업 중인 docs/design/m0-engine-requirements.md, locks/claude.lock.json, src/ui/{dom,main,model}.ts, styles/base.css가 표시됐다. 이들 파일은 수정하지 않았다. 동시 변경 확인 후 타입 검사, 전체 시험, 빌드도 재통과했다.

**의도적 실패와 복구** — tests/core/campaign.test.ts를 두 차례 일시 변경했다. 각각 finally에서 원본 바이트를 복구했다. 아래는 색상 코드를 제거한 출력 발췌다.

1. 맵 해시 기대값을 0으로 바꾸고 복원본만 한 턴 진행했다. busy 저장본은 진행 후 상태와 비교했다.
2. 저장 후 백업을 changed로 덮고 이어 두는 첫 명령의 복원본 ID만 wrong으로 바꿨다. 두 번째 시험은 동일 게임 상태에서도 명령·trace 차이를 잡았다.

```text
node --test --test-name-pattern="pre-change|mid-battle|reentrant" tests/core/campaign.test.ts
✖ pre-change map save loads and survives the next battle save verbatim (18.0342ms)
✖ mid-battle reload preserves intent, streams and subsequent effects (19.3884ms)
✖ reentrant save sees only the last committed command (26.9101ms)
ℹ pass 0
ℹ fail 3
exit 1

node --test --test-name-pattern="pre-change|mid-battle" tests/core/campaign.test.ts
✖ pre-change map save loads and survives the next battle save verbatim (54.3536ms)
✖ mid-battle reload preserves intent, streams and subsequent effects (20.3247ms)
ℹ pass 0
ℹ fail 2
exit 1
```

두 회 모두 Get-FileHash로 확인한 시험 파일의 변조 전·복구 후 SHA-256은 `55E3408F5371F68DEF63128D3B1076C505761DC8D22EA90227859EB2F6E6E666`으로 일치했다. 전체 시험은 복구 후 실행했다.

## 4. 판정

통과

## 5. 발견사항

### F-1 허용 지점과 호환성 · 정보

근거 및 재현 — save.ts의 두 경로가 같은 resumable 조건을 쓴다. 네 분기 조합에서 전투 진입, 카드 보상, 유물, 휴식, 맵을 복원해 계속 진행했다. 변경 전 엔진으로 campaign fixture에서 seed 11, N1, c06 사용, two 선택 후 저장한 원문을 새 load에 직접 넣었다. 원문 SHA-256은 `0A2BF1178DCF49E5BDB180C3369B08D1B1A1FF6F87ABB97EE27280BE732EA289`이다.

기대와 실제 — map, battle(player_action), reward, relic, rest에서 복원됐다. 다음 입력이 없는 victory·defeat와 시작 전은 제외했다. save는 저장소 접근 전에 Error("Run is not resumable")를 던지고 load의 체크포인트 오류는 SaveError("damaged")다. 기존 맵 해시 1cfd7ed33de73c1f가 일치했고 N2 전투 저장 후 백업은 이전 원문과 같았다. 스키마 1, payload, 전이 규칙이 같아 engineVersion=m0-2b-v2 유지. 동결 save-v1.json의 m0-2b-v1은 종전대로 version_mismatch다. 구 클라이언트는 새 중간 저장본을 맵 제한 때문에 damaged로 볼 수 있다.

### F-2 전투 결정론과 처리 중 저장 · 정보

근거 및 재현 — campaign fixture에서 적 HP만 50으로 설정하고 seed 11, N1, 첫 카드 c06 사용 직후 저장했다. 복원 전후와 end_turn → 두 번째 카드 → end_turn → 세 번째 카드 후 매번 snapshot과 record 전체를 비교했다.

기대와 실제 — 적 intent light, 각 stream의 state/draws(map 844172983/0, combat 356678996/1, reward 3483710768/0, shuffle 3393700533/9), 존, 턴 해시, 명령, 효과 trace가 복원됐고 후속 네 수 모두 일치해 reward에 도달했다.

map.ts의 dispatch는 복제본에서 동기 해결한다. id getter로 busy에 재진입하면 중첩 dispatch는 false, 저장은 직전 확정 로그와 일치했다. 별도 Node 프로세스에서 Array.prototype.push를 첫 damage:dealt 행에서 즉시 원복하고 그 자리에서 save를 호출했다. 적 HP 50→30 처리 중 복원 해시가 직전 844935937fff290f였고 완료 후 61759f7f5d9f3552였다. 부분 해결 상태는 노출되지 않는다. UI는 dispatch 성공 반환 후 저장해야 하며 대상 지정 전 picked는 로그에 없다.

### F-3 undo 직후 불일치 · 중간 (UI 연동)

근거 및 재현 — F-2의 첫 카드 저장본을 load하고 src/ui/model.ts의 undo를 한 번 호출했다. main.ts의 undoOnce는 런 교체 후 표시만 갱신한다.

기대와 실제 — 엔진은 유효한 짧은 로그도 허용한다. 메모리는 844935937fff290f로 돌아가도 기본 키는 61759f7f5d9f3552다. 이때 다시 열면 무른 수가 살아난다. undo 결과를 명시적으로 저장하자 기본 키가 메모리와 일치했고 백업에는 더 긴 로그 원문이 남았다. 저장 시점 및 실패 안내는 Claude가 결정한다.

### F-4 전체 재생 비용 · 중간 (입력 지연 가능)

근거 및 재현 — campaign fixture의 maxHp=1000, 첫 적 hp=2000, 첫 카드 exhaust=false로 길이를 확보했다. seed 11, N1, 손 첫 장을 unitA에 사용하고 턴 종료를 79쌍 반복했다. 총 160명령, trace 2978행, 저장 문자열 8583자다. Map 기반 저장소에서 performance.now()로 save 전체를 10회 예열 후 50회 측정했다.

기대와 실제 — 60Hz 한 프레임 16.67ms를 넘었다. 첫 측정 중앙값 24.89ms, p95 31.86ms, 최종 코드 재측정 중앙값 35.62ms, p95 42.03ms(최소 33.75, 최대 46.50ms)였다. 동기 재생이 입력 지연으로 느껴질 수 있다. 브라우저 localStorage와 모바일 비용은 미측정이다. 최적화는 적용하지 않았다. 실제 기기에서 입력부터 다음 화면 표시까지 측정을 권한다.

### F-5 UI 중복 저장 · 중간 (Claude 작업 중 관찰)

근거 및 재현 — 확인 시점 src/ui/main.ts:150–152에서 dispatch 성공 후 persist(), restartIdleSave(), persist() 순서였다. 전투가 계속되는 카드 한 장을 사용하면 이 경로를 지난다.

기대와 실제 — 한 수에 한 번 저장하면 직전 원문을 백업한다. 두 번 성공하면 전체 재생 비용을 두 번 지불하고 두 번째 백업이 방금 쓴 저장본으로 교체된다. Claude 측에서 중복 호출 여부를 최종 확인할 것.

## 6. 필수 수정

엔진 범위 없음. Claude 연동 시 F-5 중복 호출 제거와 F-3 저장 시점에 맞는 나가기 안내가 필요하다. 승패에서는 저장 호출을 건너뛰며 직전 저장본은 자동 삭제되지 않는다. 저장소 예외는 그대로 전달된다.

## 7. 미해결 결정

오너에게 올릴 항목 없음.

## 8. 후속 재검토 결과

Claude 교차검토(0058) 뒤 Codex가 0059에 작성한다.
