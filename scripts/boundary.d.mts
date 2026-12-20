/** The types of `boundary.mjs`, for the test of it (`packages/client/tests/boundary.test.ts`) */
export const ROOT: string
export const EDITOR_PACKAGES: readonly string[]
export function shippedFiles(pkg: 'client' | 'editor'): string[]
export function importsOf(text: string): string[]
export function clientCrosses(file: string, name: string): boolean
export function clientEntries(): string[]
export function editorCrosses(file: string, name: string, entries?: string[]): boolean
export function checkBoundary(): string[]
