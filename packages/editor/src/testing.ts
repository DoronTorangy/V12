/*
 * `@v12-engine/editor/testing`: what a browser test reaches of the editor on its page (X9), `window.__v12` when the
 * page is opened with `?test` in its address. The handle names what the specs ask the editor for, so that a member
 * renamed or made private in `EditorClient` fails the build here, where it is seen, not a spec at runtime.
 *
 * ```ts
 * // a spec of a project's: the callback is type-checked against the editor
 * await page.goto('/?test')
 * const things = await page.evaluate(() => window.__v12.editor.map.objects.length)
 * ```
 */

export type { EditorTestHandle, EditorTestHandles } from './editor/testHandles'
