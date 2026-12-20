import type { Languages, MessagesFile } from '@v12-engine/client'

/**
 * The languages melee is played in (`GameView.languages`, `docs/languages.md`): English, which the game is written in,
 * and Hebrew, written right to left, a table fetched as it is chosen. What Hebrew has no words for is said in English
 */
export const meleeLanguages: Languages = {
	en: {},
	he: () => import('../languages/he.json').then((file) => file.default as MessagesFile)
}
