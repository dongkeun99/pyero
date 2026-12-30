# 0053 — 방벽 유지와 저장 호환성 재검토 (Codex)

## 1. 대상 변경 / 기준 커밋

기준 `2c21ebc4fc9bdb014b58dee7ddb4c41013934345`. R-4 3단계로 0051 자기검토와 0052 반려를 재검토했다.
이번 수정은 `src/core/save.ts`, `tests/core/campaign.test.ts`, `docs/contracts.md`, `locks/codex.lock.json`(barrier-persist-fix), 이 리뷰에 한정했다. 0051의 방벽 규칙·엔진 버전·golden과 동결된 save-v1.json은 그대로다.

## 2. 요구사항

읽을 수 없는 저장본을 로드할 때는 쓰지 않는다. 새 런 저장 시 기존 원문을 백업한 다음 새 값을 기록한다. 버전 불일치와 손상을 UI가 구분할 수 있어야 한다. 회귀 시험을 변조로 검증하고 원복을 SHA-256으로 확인한다.

## 3. 검증 명령과 환경

Windows PowerShell, D:\game, Node v24.12.0. 각 프로세스 종료코드를 파이프라인 없이 확인했다. npm·npx는 .cmd 실행 파일을 사용했다.

| 명령 | 종료 | 결과 |
|---|---:|---|
| `npx tsc --noEmit` | 0 | 타입 검사 통과 |
| `node --test "tests/**/*.test.ts"` | 0 | 136 통과, 0 실패 |
| `npm run replay:golden` | 0 | 12 통과, 0 실패 |
| `node scripts/build.mjs` | 0 | dist/index.html, JS 17개, CSS 1개 |
| `node scripts/check-ownership.mjs --actor codex --all` | 0 | 전체 정책 감사 통과 |
| `git status --short` | 0 | 요청한 읽기 전용 조회, GIT_OPTIONAL_LOCKS=0. 전역 ignore 접근 경고 2회 |

상태 목록에는 0051 작업과 Claude의 락·콘텐츠·UI·스타일·시험·0052 리뷰도 포함된다. 이번 작업 경로 5개는 별도로 --files 검사도 통과했다.

### 변조 시험 출력

`node --test tests/core/campaign.test.ts` 정상 9/9. save.ts만 한 번에 하나씩 변조했다. A는 백업 직전 old가 null이 아니면 restore(config, old)를 다시 호출했다. B는 백업 문자열에 trim()을 적용했다. C는 모든 version_mismatch를 damaged로 바꿨다. 각 실행의 spawnSync.status와 출력 발췌다. 매번 finally에서 원래 바이트를 복원하고 디스크에서 다시 읽어 SHA-256을 비교했다.

```text
before 91ae3c73547a6e4b544c058b4ed096b831084457d904f8293b297d8594dc5118
A exit 1
✖ new run replaces old engine, future schema and damaged saves with verbatim backup (1.2448ms)
✖ failed backup leaves the old primary intact (1.3055ms)
ℹ tests 9
ℹ pass 7
ℹ fail 2
✖ failing tests:
✖ new run replaces old engine, future schema and damaged saves with verbatim backup (1.2448ms)
restored 91ae3c73547a6e4b544c058b4ed096b831084457d904f8293b297d8594dc5118
B exit 1
✖ new run replaces old engine, future schema and damaged saves with verbatim backup (2.0494ms)
ℹ tests 9
ℹ pass 8
ℹ fail 1
✖ failing tests:
✖ new run replaces old engine, future schema and damaged saves with verbatim backup (2.0494ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
restored 91ae3c73547a6e4b544c058b4ed096b831084457d904f8293b297d8594dc5118
C exit 1
✖ load distinguishes version mismatch from damage without writing (1.4037ms)
ℹ tests 9
ℹ pass 8
ℹ fail 1
✖ failing tests:
✖ load distinguishes version mismatch from damage without writing (1.4037ms)
  AssertionError [ERR_ASSERTION]: The validation function is expected to return "true". Received false
restored 91ae3c73547a6e4b544c058b4ed096b831084457d904f8293b297d8594dc5118
```

## 4. 판정

**통과**

0052 §6의 세 항목을 충족했다. 판정 범위는 Codex 소유 변경이다.

## 5. 발견사항

### F-1 · 차단 · 해결

기존 save는 백업 전에 구버전까지 복원했다. 동결된 m0-2b-v1 원문을 기본 키에 두고 시드 12의 새 런을 저장하면 기존에는 예외가 발생했다. 기대대로 이제 새 런의 전체 record가 재로드 후 일치하고 :backup은 원문과 같다. 미래 스키마·깨진 JSON·빈 문자열도 같은 결과다. 백업 쓰기에 quota 예외를 주면 기본 키가 유지된다.

### F-2 · 중간 · 해결

기존에는 구버전과 checksum 오류가 같은 예외였다. 동결본·미래 스키마와 현행 저장본의 c01을 c99로 바꾼 값·잘린 JSON·null을 각각 load했다. 기대대로 앞 두 경우는 version_mismatch, 뒤 세 경우는 damaged다. 기본 키와 백업은 바뀌지 않았다.

### F-3 · 중간 · Claude 후속

0052의 고정 정책 16시드 결과는 4승에서 13승으로 변했지만 두 수 모두 0 < 승수 < 16을 만족한다. 승인한 기준 승수와 허용 폭을 함께 기록하고 범위를 벗어나면 검토하도록 권한다. 콘텐츠와 해당 시험은 수정하지 않았다.

## 6. 필수 수정

1. 새 봉투의 복원 검증은 유지했다. 기존 값은 해석 없이 :backup에 먼저 쓴다. 백업은 한 세대이므로 다음 저장 때 직전 기본 키로 교체된다.
2. 공개 API에 `src/core/save.ts`의 `SaveError extends Error`를 추가했다. load/save 인자와 반환형은 그대로다. load에서 `error instanceof SaveError`를 확인하고 `error.code`로 분기한다. 미지원 스키마 또는 무결성이 확인된 v1의 엔진·콘텐츠·RNG 버전 불일치는 `"version_mismatch"`, 파싱·형식·checksum·재실행 검증 오류는 `"damaged"`다. 저장소 접근 예외는 그대로 전달한다.
3. 회귀 시험과 변조 결과는 §3에 기록했다. Claude는 src/ui/main.ts의 로드 상태 확인·이어하기 안내를 두 코드에 맞추고 persist에서 저장 실패를 기존 파일 탓으로 단정하는 문구를 수정해야 한다.

## 7. 미해결 결정

0052 U-1의 승률 25% → 81.25%에 따른 수치 조정과 U-2의 구버전 마이그레이션 여부는 오너 결정으로 남긴다. 현재는 스키마 1을 유지하며 이전 엔진의 진행을 새 규칙으로 재생하지 않는다.

## 8. 후속 재검토 결과

0052 F-1·F-2를 반영했다. 세 변조가 모두 예상한 시험에서 실패했고 원복 후 SHA-256 세 번 일치, 전체 시험과 golden 통과를 확인했다. Codex 측 필수 수정은 남지 않았다. Claude의 UI 안내·밸런스 시험과 0052 F-5의 기존 네 건은 별도 라운드에 남긴다.
