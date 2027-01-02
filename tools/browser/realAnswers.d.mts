// Copyright (c) 2026 Julian Cassius Subban
// SPDX-License-Identifier: MIT
// Auxiliary tooling of Crimson Noir OS / Agent City, open source under the MIT License (LICENSES/MIT.txt).
// The types of realAnswers.mjs for the TypeScript test that reads it (09_Cognition/realAnswers.test.ts).
export type Flag = 'no words' | 'unasked line' | 'catalogue' | 'prompt' | 'question' | 'label' | 'repeat'
export declare const FLAGS: readonly Flag[]
export declare function norm(s: unknown): string
export declare function answerFlags(
  text: string | undefined | null,
  question: string,
  earlier?: readonly string[],
  changeAsked?: boolean,
  r?: { readonly act?: unknown; readonly unread?: unknown } | null,
): Flag[]
export declare function wilson(k: number, n: number, z?: number): { lo: number; hi: number }
export declare function share(k: number, n: number): string
export declare function samplingKeys(lines: readonly string[]): { key: string; value: string }[] | null
export declare function roundsSummary(rows: readonly {
  readonly ask: string
  readonly answered: boolean
  readonly words: boolean
  readonly flags: readonly string[]
  readonly act?: 'proposed' | 'refused'
  readonly line?: string
}[]): { ask: string; line: string }[]
