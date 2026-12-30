// 표시 문구는 효과 선언과 분리해 정의 ID로 연결한다 (docs/contracts.md).
// 여기 있는 값은 어떤 수치도 엔진에 공급하지 않는다. 순수 표시 데이터다.
// 모든 이름과 문구는 독자 창작이다 (CLAUDE.md §8).

export type Entry = { name: string; text: string };

export const cardText: Record<string, Entry> = {
  vent: { name: "배기", text: "뜨거운 기체를 한 줄기 내뿜는다." },
  tap: { name: "미세 조정", text: "밸브를 살짝 돌린다. 비용이 들지 않는다." },
  purge: { name: "방출", text: "압력을 한 번에 털어낸다. 작업자도 뜨거워진다." },
  lance: { name: "관통침", text: "외피를 뚫어 약한 자리를 드러낸다." },
  breach: { name: "균열", text: "이음매를 벌려 새어 나오게 한다." },
  surge: { name: "과부하", text: "때린 뒤 출력을 끌어올린다. 오른 출력은 다음 공격부터 실린다." },
  sweep: { name: "일소", text: "구역 전체를 훑는다." },
  cascade: { name: "연쇄 방출", text: "구역 전체를 털어낸다. 대가는 열이다." },
  shield: { name: "차폐", text: "차폐판을 세운다." },
  brace: { name: "보강", text: "지지대를 덧댄다." },
  absorb: { name: "흡수판", text: "충격을 받아내며 자재를 한 장 집는다." },
  damp: { name: "감쇠", text: "진동을 죽여 구역 전체의 힘을 뺀다." },
  seal: { name: "봉인", text: "틈을 막는 대신 안쪽이 썩는다." },
  spread: { name: "확산", text: "누출을 구역 전체로 퍼뜨린다." },
  expose: { name: "노출", text: "덮개를 걷어낸다." },
  inspect: { name: "점검", text: "도면을 넘겨 본다." },
  calibrate: { name: "교정", text: "계기를 맞춘다. 출력이 오른다." },
  overdrive: { name: "가동 한계", text: "한계까지 밀어붙인다. 한 번 쓰면 사라진다." },
};

export const enemyText: Record<string, Entry> = {
  seeper: { name: "누출 군체", text: "새어 나온 것들이 뭉쳐 자란다. 터질 때 남은 누출을 쏟는다." },
  warden: { name: "격벽 감시기", text: "닫힌 문을 지키던 기계. 아직도 닫으려 한다." },
  arcwisp: { name: "방전체", text: "갈 곳을 잃은 전하. 닿는 것을 덥힌다." },
  coreframe: { name: "노심 골조", text: "꺼진 적 없는 뼈대. 절반이 무너지면 다르게 움직인다." },
};

export const relicText: Record<string, Entry> = {
  circuit: { name: "잔류 회로", text: "무언가 꺼질 때마다 도면 한 장이 딸려 나온다." },
  ballast: { name: "평형추", text: "작업을 마칠 때마다 균형을 잡아 준다." },
  regulator: { name: "조정기", text: "꺼진 것에서 출력을 거둬들인다." },
};

export const intentText: Record<string, Entry> = {
  strike: { name: "후려치기", text: "곧장 친다." },
  seep: { name: "스미기", text: "누출을 밀어 넣는다." },
  lash: { name: "휘감기", text: "치면서 덮개를 벗긴다." },
  plate: { name: "덧대기", text: "자기 몸에 판을 두른다." },
  slam: { name: "내리찍기", text: "무겁게 내리친다." },
  drain: { name: "빼앗기", text: "치면서 힘을 빼놓는다." },
  spark: { name: "불똥", text: "짧게 튄다." },
  overcharge: { name: "과충전", text: "열을 밀어 넣는다." },
  jolt: { name: "경련", text: "치면서 덮개를 벗긴다." },
  press: { name: "압착", text: "무게로 누른다." },
  plating: { name: "장갑 전개", text: "두꺼운 판을 세운다." },
  bleed: { name: "누출 유도", text: "새어 나오게 만든다." },
  scald: { name: "열탕", text: "열을 쏟아붓는다." },
  crush: { name: "분쇄", text: "짓이기며 덮개를 벗긴다." },
  meltdown: { name: "용융", text: "전부 쏟아낸다." },
};

// 상태 키의 한국어 표기와 **규칙 설명**. 키 자체는 2-B 계약이 확정한 기계 키다.
// text 는 `docs/contracts.md` "상태와 방벽" 표를 사람 말로 옮긴 것이다. 수치를 새로 만들지 않는다.
// 오너 플레이 판정에서 "누출·과열이 뭔지 모르겠다"가 나왔다 — 이름만으로는 규칙을 알 수 없다.
export const statusText: Record<string, Entry> = {
  leak: { name: "누출", text: "플레이어 턴이 끝날 때, 누출을 가진 쪽이 나부터 차례로 현재 수치만큼 피해를 입는다. 방벽은 막지 못한다. 피해 뒤 살아남은 쪽만 1 줄고, 죽은 쪽은 수치가 그대로 남는다." },
  overheat: { name: "과열", text: "저절로 줄지 않고 쌓이기만 한다. 플레이어 턴이 끝날 때 6 이상이면 쌓인 만큼 한 번에 피해를 입는다. 방벽은 막지 못한다. 그 피해에서 살아남으면 전부 사라진다." },
  power: { name: "출력", text: "공격 피해가 중첩당 1 늘어난다. 전투가 끝날 때까지 줄지 않는다." },
  weak: { name: "약화", text: "주는 공격 피해가 3/4로 준다. 가진 쪽의 턴이 끝날 때 1 줄어든다. 누출과 과열 피해에는 적용되지 않는다." },
  vulnerable: { name: "취약", text: "받는 공격 피해가 3/2로 는다. 가진 쪽의 턴이 끝날 때 1 줄어든다. 누출과 과열 피해에는 적용되지 않는다." },
};

// 전투 용어 중 상태가 아닌 것. 오너가 카드 이름(과부하)과 상태를 같은 것으로 읽었다.
export const termText: Record<string, Entry> = {
  barrier: { name: "방벽", text: "공격 피해를 먼저 막아낸다. 가진 쪽의 턴이 시작될 때 남은 양이 사라진다. 누출과 과열은 막지 못한다." },
  energy: { name: "전력", text: "카드를 내는 데 쓴다. 내 턴이 시작될 때 3으로 돌아온다." },
  intent: { name: "예고", text: "적이 다음 턴에 할 행동이다. 한 번 정해지면 바뀌지 않는다." },
  // 이름에 공백이 있으면 용어 두 개로 읽힌다 — 다른 항목이 전부 한 단어라서 더 그렇다
  // (오너 2차 판정: "사망과 폭발이 하나의 용어인가요?"). 한 단어로 바꾸고 시점은 본문에 적는다.
  // "누출을 가진 적이 죽을 때"는 **과일반화였다** — death 속성을 가진 적만 터진다
  // (지금은 누출 군체뿐). 방전체에 누출을 쌓아 죽여도 터지지 않는다 (reviews/0043 F-3).
  burst: { name: "폭발", text: "터질 때 누출을 쏟는 적만 해당한다. 그 적이 죽으면 그때 남아 있던 누출을 기본 피해로 삼아 나를 공격한다. 피해를 줄 때마다 그 적의 출력·약화와 내 취약을 다시 읽고, 내 방벽이 막는다." },
};

export const screenText = {
  title: { name: "폐로", text: "닫힌 길로 들어간다." },
  victory: { name: "정지 완료", text: "노심이 식었다." },
  defeat: { name: "작업 중단", text: "여기서 멈춘다." },
  rest: { name: "휴식", text: "회복하거나 도면 한 장을 고친다." },
  reward: { name: "보상", text: "도면 한 장을 고른다." },
  relic: { name: "회수", text: "쓸 만한 것을 하나 챙긴다." },
  map: { name: "경로", text: "다음으로 갈 곳을 고른다." },
};
