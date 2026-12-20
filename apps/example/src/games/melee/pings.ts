import { defineGameFile, type Registry } from '@v12-engine/engine'
import pingsData from './pings.json'

/**
 * The pings on melee's wheel (Ctrl and the left button), as a hero arena game has them: look, danger, need help, on
 * my way, enemy missing, fall back. A ring of six, in this order round from the top (`pings.json` says six slots)
 */
export const WHEEL_PINGS = ['look', 'danger', 'assist', 'onMyWay', 'missing', 'retreat'] as const

/**
 * The pings melee has besides the wheel's: sent from code and heard by a computer ally (push attacks, hold defends:
 * `RuleSettings.talk.pings.meanings`), off the wheel (`wheel: { hidden: true }` in the view)
 */
export const OFF_WHEEL_PINGS = ['hold', 'push', 'question'] as const

/**
 * The kinds of ping melee has, kept in one place: what the view draws and puts on the wheel (`playerPings:
 * layPings(presetPings(PINGS), pings.json)`)
 */
export const PINGS = [...WHEEL_PINGS, ...OFF_WHEEL_PINGS] as const

/**
 * The kinds the editor's Pings fold added in `pings.json`, its keys: a file of the game's own (`Rules.files`), read
 * without the client (the module runs where the simulation runs), and read again as the fold writes it
 */
export const pingsFile = defineGameFile({ id: 'pings.json', data: pingsData, read: (data) =>
	Object.keys((data as { kinds?: Record<string, unknown> } | null)?.kinds ?? {}) })

/**
 * What the rules let go (`rules.talk.pings.kinds`): the kinds above and those of `pings.json` as the game plays it, so a
 * kind added in the editor's Pings fold is let go at once
 */
export const PING_KINDS = (registry: Registry): string[] => [...new Set([...PINGS, ...registry.file(pingsFile)])]
