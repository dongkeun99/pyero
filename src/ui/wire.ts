/**
 * 계획을 수행하는 배선 — **`main.ts` 가 쓰는 바로 그 구현**이다.
 *
 * `main.ts` 에 두면 시험이 이것을 쓸 수 없다. 그 파일은 import 하는 순간 부팅 부작용이
 * 일어나므로, 전송 시점·횟수를 보려면 소스 문자열을 읽거나 같은 모양의 대역을 새로 쓰는
 * 수밖에 없었다. 둘 다 **제품의 연결을 검사하지 않는다** — 실제로 "확정 콜백 밖에서 보낸다",
 * "취소인데 보낸다", "confirm 을 빈 함수로 바꾼다" 가 전부 살아남았다
 * (reviews/0085 F-8, 0087 F-8, 0089 F-8).
 *
 * 그래서 배선만 떼어 **주입 가능한 함수**로 둔다. `main.ts` 는 진짜 DOM·엔진을 물리고,
 * 시험은 기록용 대역을 물린다. 양쪽이 **같은 코드**를 지난다.
 */

import { askModal } from "./dom.ts";
import type { Choice, Move, StepIo } from "./model.ts";

/** 배선이 바깥에 기대는 것들. 전부 주입받는다. */
export type Wire = {
  /** 확인 상자를 띄울 자리. 화면이 사라졌으면 `null`. */
  host(): HTMLElement | null;
  /** 검증을 통과한 명령을 엔진으로 보낸다. **전송은 여기 하나뿐이다.** */
  send(move: Move): void;
  render(): void;
  /** 고른 카드를 기억한다. `undefined` 면 해제다. */
  setPicked(card: string | undefined): void;
  /** 열린 상자를 강제로 닫는 함수를 기억한다(화면을 떠날 때 쓴다). */
  setCloser(close: (() => void) | undefined): void;
  /** 잠깐 뜨는 알림. 자리가 없으면 호출자가 건너뛴다. */
  notify(host: HTMLElement, message: string): void;
};

/**
 * 확인 상자를 띄우고, **확정됐을 때만** `confirm` 을 부른다.
 *
 * 띄울 자리가 없으면 아무것도 하지 않는다 — 확인이 필요하다고 판단한 수를 확인 없이
 * 내보내면 그 판단이 무효가 된다 (reviews/0081 F-4).
 */
export function ask(wire: Wire, choice: Choice, confirm: () => void): void {
  const host = wire.host();
  if (host === null) return;
  wire.setCloser(askModal(host, choice,
    () => { wire.setCloser(undefined); },
    () => { wire.setCloser(undefined); confirm(); }));
}

/**
 * `runStep` 이 쓰는 IO. **전송 지점은 `send` 하나**이고, 확인이 필요한 경로는
 * `ask` 의 확정 콜백을 거쳐서만 거기에 닿는다.
 */
export function makeIo(wire: Wire): StepIo {
  return {
    send: move => { wire.send(move); },
    ask: (choice, confirm) => { ask(wire, choice, confirm); },
    pick: (card, notice) => {
      wire.setPicked(card);
      wire.render();
      if (notice === undefined) return;
      const host = wire.host();
      if (host !== null) wire.notify(host, notice);
    },
  };
}
