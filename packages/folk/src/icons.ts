/**
 * A painted picture for everything of theirs that the player presses, carries or suffers (`art/icons`, which paints `public/images`), by its id: a game lays
 * them into its view (`hud.icons`). `tests/icons.test.ts` says which are missing
 */
import type { IconSet } from '@v12-engine/client'
import art from './folk.json'
import { folkRules } from './index'

type Kind = 'abilities' | 'buffs' | 'upgrades' | 'commands' | 'buildings'

/** Where a picture lies */
export const iconOf = (kind: Kind, id: string): string => `images/icons/${kind}/${id}.webp`

const of = (kind: Kind, ids: string[]) => Object.fromEntries(ids.map((id) => [id, iconOf(kind, id)]))
const idsOf = (all: { id: string }[]) => all.map(({ id }) => id)

/** What anybody is told to do, and the menus of the card */
export const COMMANDS = [
	...['move', 'stop', 'hold', 'attack', 'attackGround', 'patrol', 'follow', 'repair', 'harvest', 'return', 'rally', 'unload', 'cancel', 'revive'],
	...['build-menu', 'build-more', 'build-back', 'skills-menu', 'cancel-construction', 'upgrade-building']
]

const faces = new Set(Object.keys({ ...art.folk, ...art.town }))

/** Who lives has a face (`images/folk`), what is made or grows has its picture */
const units = Object.fromEntries(
	folkRules.units.map((unit) => [unit.id, faces.has(unit.id) ? `images/folk/${unit.id}.webp` : iconOf('buildings', unit.id)])
)

export const icons = {
	abilities: of('abilities', idsOf(folkRules.abilities)),
	buffs: of('buffs', idsOf(folkRules.buffs)),
	units,
	commands: { ...of('commands', COMMANDS), ...of('upgrades', idsOf(folkRules.upgrades)) }
} satisfies IconSet
