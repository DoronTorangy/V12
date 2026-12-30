/**
 * Whether a film of the page is being made, for the few parts of the client that go by a clock no page holds (a `<video>`
 * plays on the browser's own), and what they have the next frame wait for. Null while the game is only played
 */
export const filming: { now: { wait(promise: PromiseLike<unknown>): void } | null } = { now: null }
