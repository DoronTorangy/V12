/**
 * The page of The Red Centuries. `/centuries.html` opens on the first screen; an address that says what to play goes straight into it:
 *
 * - `?hero=skyquiver&vow=rc.mend`: the whole map with nine computers, as whom
 * - `?map=lane`: the one lane, one against one; `&against=` says against whom
 * - `?alone`: with nobody else
 * - `?delay=80`: through a connection that takes so many milliseconds there and back, to feel what online is like
 * - `?server=ws://localhost:8787`: online (`npm run centuries`)
 *
 * `/centuries.html?heroes` and `?vigil` open those screens. `window.game` is the match once it is on
 */
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { start } from './client/app'

Object.assign(window, { app: start('#game') })
