# 0089 폐로 10차 UI·콘텐츠 재검토 확인

## 1. 대상 변경 / 기준 커밋

기준 `cf87ef0`. 0080 → 0081 → 0082 → 0083 → 0084 → 0085 → 0086 → 0087 반려 → 0088 조건부 통과에 이은 §4.1 3단계 반영 확인이다.

읽기 전용 대상은 `src/ui/dom.ts`, `src/ui/model.ts`, `src/ui/main.ts`, `src/content/text/ko.ts`, `src/content/enemies/index.ts`, `styles/base.css`, `tests/ui/dom-stub.ts`, `tests/ui/paint.test.ts`, `tests/ui/view.test.ts`, `tests/content/run.test.ts`, `locks/claude.lock.json`이다. 이 리뷰와 `locks/codex.lock.json`만 작성했다.

## 2. 요구사항

0087 §6의 손패 폭과 실제 카드 입력 경로를 검증한다. 줄당 장수, 내부 간격, 긴 손패 대체, 전송 시점과 전체 Move, 모달 복원, DOM 대역의 검증 한계를 확인한다. §5.2~5.5와 §6.3을 적용한다.

## 3. 검증 명령과 환경

Windows PowerShell, D:/game, Node v24.12.0에서 실행했다.

- `npx.cmd tsc --noEmit` 종료 0
- `node --test` 209/209
- `node --test "tests/replay/**/*.test.ts"` 12/12
- `node scripts/check-ownership.mjs --actor codex --files "locks/codex.lock.json,reviews/0089-feedback10-codex.md"` 2경로 통과
- `Get-FileHash -Algorithm MD5` 대상 11개 전후 일치. git과 빌드는 실행하지 않았다. Chrome 실측과 smoke 207967 bytes는 0088의 기록이다. 아래 독립 검증은 엔진 실행, DOM 대역과 CSS 산술이다.

변조마다 별도 Node 프로세스에서 CRLF를 정규화하고 replaceAll 콜백이 정확히 한 번 실행돼야 진행했다. registerHooks와 readFileSync·syncBuiltinESMExports로 모듈과 원문을 메모리에서만 교체했다. 표의 6건은 paint·modal에서 시험명에 카드, ask, inert 또는 MAX_ROW가 들어가는 시험이다. 104건은 paint·view·modal·color-tokens 전체다.

## 4. 판정

반려

한 열 전환 뒤에도 남는 내부 간격의 넘침을 막고, 실제 카드 선택과 main의 확인·전송을 건너뛰는 회귀 시험을 고쳐야 한다.

## 5. 발견사항

### F-11 · 높음 · 한 열 전환 뒤에도 30트랙의 간격이 남는다

**근거와 재현절차** — dom.ts:346~379, base.css:359~419, 543~555, paint.test.ts:728~818. 원본 campaign과 createRun에서 0087 F-11을 다시 실행했다. P는 c10을 self에 사용, R은 손패 교환이다. 시드 11의 N1에서 PRPRPRP로 9장을 얻었다. 시드 1은 stepRun 방식으로 전투하고 보상 첫 항목, N3 휴식에서 c10 강화, N4에서 PRPRRP로 11장(c08 c03 c11 c09 c04 c07 c12 c01 c02 c06 c05)을 얻었다. 추가 장수는 시드 101의 뷰만 늘려 paint 결과를 읽었다.

| 손패 | data-row | 실제 트랙 | 위/아래 span | 루트 32px에서 내부 gap 총합 | 전환 폭 이하 |
|---|---:|---:|---|---:|---:|
| 7 | 4 | 12 | 3/4 | 176px | 523.2px |
| 9 | 5 | 20 | 4/5 | 304px | 658px |
| 11 | 6 | 30 | 5/6 | 464px | 792.8px |
| 13 | 7 | 42 | 6/7 | 656px | 927.6px |
| 14 | 7 | 7 | 없음 | 96px | 927.6px |
| 15 | 8 | 56 | 7/8 | 880px | 1062.4px |
| 16 | 8 | 8 | 없음 | 112px | 1062.4px |
| 17 / 22 | 9 / 11 | 1 | 없음 | 0px | 항상 한 열 |

**기대/실제** — 정상 격자에서 폭 W, 트랙 수 T, 간격 g, 한 줄 k장이라면 한 칸은 (T/k)×(W−(T−1)g)/T + (T/k−1)g = (W−(k−1)g)/k다. 내부 간격이 span에 포함되므로 2~8장 임계값은 테두리까지 맞는다. 9장·650px와 11장·672px는 둘 다 한 열로 들어간다. 11장·850px의 윗칸은 128.33px다. MAX_ROW 초과 대체도 실제로 동작한다.

그러나 컨테이너 질의는 자식의 grid-column만 1 / -1로 바꾼다. 부모의 반복 트랙과 간격은 그대로다. 각 트랙을 0까지 줄여도 전체 폭은 최소 (T−1)g다. 초기 글꼴 16px, CSS 루트 32px, 뷰포트 481px에서 30rem 모바일 규칙은 꺼지고 손패 폭은 481−32 = 449px다. **실제 11장은 29×16 = 464px로 손패보다 15px 넓다.** 480px에서는 모바일 규칙이 부모를 한 트랙으로 바꾼다. 같은 449px에서 7장과 9장은 들어간다. 13장은 207px, 15장은 431px 초과한다. 이는 그리드 영역 기준이며 문서 스크롤을 실측한 수치는 아니다. 0088의 16px·380px는 29×8 = 232px여서 이 문제가 드러나지 않는다.

### F-8 · 높음 · 24건에서 직접 선택과 제품의 확인 콜백이 빠진다

**근거와 재현절차** — paint.test.ts:1438~1590, model.ts:600~655, main.ts:228~259. 시드 101의 N1에서 c03·c07·c05·c08·c09 모두 play 액션이 있다. 따라서 needsTarget은 undefined이고 조건문 안의 선택과 재선택은 **0회**다. probe는 덱에만 추가된다. 직접 경로는 planPlay로 시작하고 대상 경로는 이미 probe를 골랐다고 가정해 planPickTarget에 넘긴다. makeIo가 host 부재와 두 콜백을 직접 구현한다. main 검사에서 두 번째 정리문보다 뒤인 run()은 콜백 밖이어도 통과하고 dispatch 인자는 비교하지 않는다.

**기대/실제** — 아래 잘못된 동작을 검출해야 한다. 실패 0은 변조가 살아남았다는 뜻이다.

| 독립 변조 | 실패/실행 |
|---|---:|
| planPickCard의 direct에서 planPlay 대신 즉시 send | 0/6 |
| 같은 카드 재선택 해제 삭제 | 0/6 |
| planPickTarget의 target을 picked로 교체 | 1/6 |
| main의 run()을 확정 콜백에서 askModal 직후로 이동 | 0/104 |
| io.ask에서 confirm을 빈 함수로 교체 | 0/104 |
| io.send에서 end_turn으로 교체 | 0/104 |
| Escape로 확정 | 3/104 |
| node.inert = false 삭제 | 1/104 |
| caller.focus() 생략 | 0/104 |
| MAX_ROW 초과 대체 제거 | 1/104 |

**원본 동작은 24/24 정상**이다. stripTypeScriptTypes로 main의 ask·io·카드와 대상 핸들러를 추출하고 실제 stage와 askModal을 연결했다. 렌더·알림·dispatch는 기록했다. 시드 101의 N1을 N2 배치로 바꾼 사본에서 직접은 손패 c03을 patch로, 대상은 vent에 self 회복 3을 더했다. HP 37/38/40 × 직접/대상 × host 없음/취소/Escape/확정을 실행했다. 초과 0이면 즉시 1회, 초과 시 확정 전 0회, 확정 버튼을 두 번 호출해도 1회였다. 전체 Move는 play_card, c03, self 또는 a1과 일치했다. 대상 선택 전 무동작, 선택 시 갱신 후 render와 host가 있으면 toast, 해제 시 render만 확인했다. 회귀 시험의 누락이 반려 근거다.

### F-8 보충 · 낮음 · DOM 대역의 관찰 범위

**근거와 재현절차** — dom-stub.ts:116~173, dom.ts:86~135, modal.test.ts:125~151. activeElement가 undefined이고 focus가 빈 함수여서 연결된 호출자로 돌아가는 분기와 Tab 순환을 검증하지 못한다. getElementById는 항상 null이다. makeIo는 host를 직접 만들므로 askModal에 대한 취소·확정 관찰은 유효하지만 실제 stage 조회와 live 알림은 검증하지 않는다.

**기대/실제** — 원본 독립 실행에서는 main 조회에만 host를 반환하고 연결된 호출자의 focus를 세어 닫을 때 1회 복귀, veil 제거, inert와 aria-hidden 복원을 확인했다. 새 24건은 aria-hidden만 검사한다. 별도 modal 시험이 취소·Escape·배경의 inert를 직접 본다. 확정에서도 두 속성을 각각 확인하면 좋다. confirmed의 findIndex가 −1이어도 전송 위치보다 작으므로 순서는 0 ≤ 확정 위치 < 전송 위치로 비교해야 한다. 브라우저 초점 이동, 캡처와 전파까지 대역으로 보증할 수 없다.

## 6. 필수 수정

1. F-11에서 한 열일 때 내부 간격 합이 손패 폭을 넘지 않게 한다. 예를 들어 바깥 요소를 컨테이너로 두고 질의에서 손패 자체를 한 트랙으로 바꾼다. 11장·루트 32px·449px와 13/15장에서도 전체 그리드 폭을 검증한다. 기존 9장·650px와 11장·672px를 유지한다.
2. F-8에서 실제 손패와 적 둘을 준비해 직접·대상 모두 카드 선택에서 시작한다. 선택·해제 단언을 무조건 실행하고 제품의 ask·io를 거쳐 확정 기록의 존재와 순서, 전송 횟수와 전체 Move를 비교한다. 위 직접 우회·해제 삭제·콜백 밖 실행·빈 확정·명령 교체를 검출해야 한다. 부팅이나 추가 조합 확대는 필요 없다.

## 7. 미해결 결정

기술 수정에 오너 결정은 없다. 0088 §7의 설명 패널 높이 배분, 글꼴 단위 통일, 좁은 화면 전체 실측, 방벽 한 줄 예약, 비활성 카드 가독성, 주 버튼 수치 강조는 후속으로 둔다. 이번 고정 간격 초과와 별개로 글자까지 포함한 가독 경계는 후속 실측 대상이다. 실제 초점·Tab·낭독과 터치·스크롤도 §6.3 공개 전에 확인한다. 배경 취소와 강제 닫기는 별도 modal 시험이 있고 중복 확정은 독립 실행에서 확인했다. 21개 문장·확인 6종·교환 3회 체감은 오너가 3판 이상 직접 판단한다.

## 8. 후속 재검토 결과

0087 F-11의 장수별 공식과 8장 초과 대체, F-8의 실제 모달 응답과 대상 Move 비교는 해소됐다. §5.2~5.5의 결정론·불변식·입력·저장 경계에서 추가 위반은 발견하지 못했다. 0088의 필수 수정 없음에는 동의하지 않는다. §6 두 항목을 반영한 결과만 다시 확인한다.
