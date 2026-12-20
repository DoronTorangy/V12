/**
 * The stylesheet as it is written, next to the one that is built: for a project that has Tailwind of its own, and
 * writes its panels with the theme's classes (`bg-panel`, `text-accent`). It imports this in the place of
 * `styles.css` (`@import '@v12-engine/client/tailwind.css'`), and its own Tailwind builds the two as one. The classes the
 * interface itself uses are looked for in the built code, which is what an installed package has.
 *
 * And the theme's typefaces (`fonts.css`), which are files and nothing to build
 */
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'

const from = new URL('../src/ui/', import.meta.url)
const to = new URL('../dist/tailwind/', import.meta.url)
await mkdir(to, { recursive: true })
const sheet = await readFile(new URL('tailwind.css', from), 'utf8')
if (!sheet.includes('@source "..";')) throw new Error('styles: tailwind.css no longer says where the interface\'s classes are (@source "..")')
// `..` from dist/tailwind is dist: the built code, with every class the interface uses in it
await writeFile(new URL('tailwind.css', to), sheet)
await cp(new URL('preflight.css', from), new URL('preflight.css', to))
await cp(new URL('cursors', from), new URL('cursors', to), { recursive: true })
// the theme's typefaces, as they are: a stylesheet, the files it names, and their licence (`@v12-engine/client/fonts.css`)
await cp(new URL('fonts', from), new URL('../dist/fonts/', import.meta.url), { recursive: true })
