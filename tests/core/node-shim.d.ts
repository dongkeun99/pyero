declare const process: {
  readonly execPath: string;
};

declare module "node:assert" {
  interface StrictAssert {
    equal(actual: unknown, expected: unknown, message?: string): void;
    match(actual: string, expected: RegExp, message?: string): void;
  }
  export const strict: StrictAssert;
}

declare module "node:child_process" {
  interface SpawnResult {
    readonly status: number | null;
    readonly stdout: string;
    readonly stderr: string;
  }
  export function spawnSync(
    command: string,
    arguments_: readonly string[],
    options: { readonly cwd: URL; readonly encoding: "utf8" },
  ): SpawnResult;
}

declare module "node:test" {
  export function test(name: string, body: () => void): void;
}
