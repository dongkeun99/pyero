# 기계적 계약

이 문서는 콘텐츠와 UI가 Codex 소유 엔진·빌드에 연결될 때 지켜야 할 M0 계약의 초판이다. 사용자 문구나 시각 디자인이 아니라 기계적으로 검증 가능한 경계를 정의한다.

## HTML 템플릿

Claude 소유 `index.html`은 다음 세 토큰을 각각 한 번 이상 포함해야 한다.

- `{{PYERO_SCRIPT}}`: 고정 엔트리에서 생성된 해시 JavaScript의 상대 URL로 치환된다. `<script type="module" src="{{PYERO_SCRIPT}}"></script>`처럼 사용한다.
- `{{PYERO_STYLES}}`: `styles/**/*.css`를 경로순으로 결합한 해시 CSS의 상대 URL로 치환된다. `<link rel="stylesheet" href="{{PYERO_STYLES}}">`처럼 사용한다.
- `{{PYERO_BUILD_ID}}`: 화면과 오류 로그에 표시할 빌드 식별자로 치환된다. `<meta name="pyero-build" content="{{PYERO_BUILD_ID}}">`처럼 사용한다. 빌드는 `PYERO_BUILD_ID` 환경변수를 사용하며, 로컬에서 변수가 없을 때만 `dev`를 주입한다. 값은 HTML 속성에 안전한 1~128자의 영문자·숫자·`. _ : + -`로 제한한다. CI는 git을 다시 조회하지 않고 워크플로가 알고 있는 전체 커밋 SHA와 콘텐츠 버전을 `<sha>+content-<version>` 형식으로 넘긴다. 현재 초기 콘텐츠 버전은 `m0-bootstrap`이다. Artifact 빌드도 동일 커밋·동일 콘텐츠라면 같은 값을 넘겨야 한다.

빌드는 템플릿 원본을 수정하지 않고 `dist/index.html`만 생성한다. 필수 토큰이 없거나 고정 엔트리가 없으면 안내와 함께 실패하며, `{{PYERO_*}}` 형태의 미치환 토큰이 남아도 산출물을 쓰기 전에 실패한다. 생성되는 모든 내부 URL은 `./` 또는 파일 기준 상대경로이며 저장소 서브경로 `/pyero/`에서도 동작해야 한다.

## 파일 수집과 복사

- `public/**`는 디렉터리 구조와 바이트를 그대로 `dist/` 루트에 복사한다. `public/index.html`과 `public/assets/**`는 빌드 예약 경로이므로 존재하면 복사 전에 명확히 실패한다. 이 두 경로는 템플릿 산출물과 해시 JS/CSS 전용이다.
- `src/**/*.ts`는 경로를 열거하지 않고 glob 범위 전체를 ESM으로 컴파일한다.
- 브라우저 고정 엔트리는 오직 `src/ui/main.ts`다. 엔트리를 늘리려면 먼저 이 계약을 교차검토로 변경한다.
- `styles/**/*.css`는 사전 처리 없이 경로의 대소문자를 보존해 결합한다. CSS 안의 `url(...)`은 원본 CSS 파일별 기준이 아니라 최종 `dist/assets/` CSS 기준 상대경로여야 한다.
- JavaScript와 CSS 파일명에는 결정론적 SHA-256 축약 해시가 포함된다. `index.html`은 이 불변 파일명을 참조한다.

## 콘텐츠 선언형 제약

- `src/content/**`는 데이터 선언만 내보낸다. 임의 콜백, 시간·난수 접근, DOM 접근, 상태 직접 변경 코드를 넣지 않는다.
- 콘텐츠는 core가 공개한 타입과 effect primitive만 조합한다. 새 primitive가 필요하면 core 계약과 결정론 테스트가 먼저 추가되어야 한다.
- 사용자 표시 문자열은 데이터로 취급하며 `innerHTML`로 삽입하지 않는다.
- 식별자는 표시 문구와 분리된 안정적인 영문 ID를 사용한다. 파일명과 import 경로는 대소문자를 정확히 일치시킨다.

## 엔진 계약 자리표시자

- 상태이상 적용·중첩·상한·감소 시점 표: **TBD (M0에서 확정)**
- effect primitive 스키마: **TBD (M0에서 확정)**
- 카드·적·유물 선언 스키마: **TBD (M0에서 확정)**
- UI snapshot 및 command 스키마: **TBD (M0에서 확정)**
