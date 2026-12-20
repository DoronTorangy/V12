import { createContext, useContext } from 'solid-js'
import { Words } from '#client/client/language'

/**
 * What the interface says things in (campaign plan LO1): the client's words of the game shown (`client.words`, the HUD
 * gives it to its parts), or the app's on its menus (`startApp({ languages })`). The client's English, in no language
 * of a game's, where neither gives one
 */
export const WordsContext = createContext<Words>(new Words())

/** The words the interface says things in, where it is drawn (`WordsContext`): `useWords().text('ui.menu.resume')` */
export const useWords = (): Words => useContext(WordsContext)
