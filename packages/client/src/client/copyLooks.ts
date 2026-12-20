import { type DataKind, definitionIn, type Registry } from '@v12-engine/engine'
import type { GameView } from './view'

/*
 * Definitions made as copies of others (`copyOf` in a game's `data.json`, the editor's Copy as new) have no look of
 * their own in the game's view, which only knows the ids its code gave: each is drawn, heard and pictured as what it is
 * a copy of (`basedOn`), and that one as its own, until the game gives it a look by its id.
 */

/** The maps of a view a kind of definition has its looks in, by id */
const mapsOf = (view: GameView, kind: DataKind): Record<string, unknown>[] => {
	const { sounds } = view
	const icons = view.hud?.icons
	switch (kind) {
		case 'units':
			return [view.units.looks, sounds?.types, icons?.units, icons?.portraits].filter(Boolean) as Record<string, unknown>[]
		case 'abilities':
			return [sounds?.abilities, sounds?.charged, icons?.abilities, icons?.charged].filter(Boolean) as Record<string, unknown>[]
		case 'items':
			return [view.units.items?.looks, icons?.items].filter(Boolean) as Record<string, unknown>[]
		default:
			return []
	}
}

/**
 * A copy of a view whose maps of looks by id are its own, to fill in for copies: the view given is the game's, shared
 * by every game it plays
 *
 * @beta
 */
export function ownLooks(view: GameView): GameView {
	// (what its files were laid over is in the view, `files.laid`: the copy has it too)
	const looks = { ...view.units.looks }
	return {
		...view,
		units: {
			...view.units,
			looks,
			...(view.units.items && { items: { ...view.units.items, ...(view.units.items.looks && { looks: { ...view.units.items.looks } }) } })
		},
		...(view.sounds && {
			sounds: {
				...view.sounds,
				types: { ...view.sounds.types },
				abilities: { ...view.sounds.abilities },
				...(view.sounds.charged && { charged: { ...view.sounds.charged } })
			}
		}),
		...(view.hud?.icons && {
			hud: {
				...view.hud,
				icons: {
					...view.hud.icons,
					...(view.hud.icons.units && { units: { ...view.hud.icons.units } }),
					...(view.hud.icons.portraits && { portraits: { ...view.hud.icons.portraits } }),
					...(view.hud.icons.abilities && { abilities: { ...view.hud.icons.abilities } }),
					...(view.hud.icons.charged && { charged: { ...view.hud.icons.charged } }),
					...(view.hud.icons.items && { items: { ...view.hud.icons.items } })
				}
			}
		})
	}
}

/**
 * Gives a copy the looks of what it is a copy of, where it has none of its own, in a view whose maps are its own
 * (`ownLooks`): up the line of copies to the first with a look. Nothing for a definition that is no copy
 *
 * @beta
 */
export function lookOfCopy(view: GameView, registry: Registry, kind: DataKind, id: string): void {
	for (const map of mapsOf(view, kind)) {
		if (map[id] !== undefined) continue
		let from = (definitionIn(registry, kind, id) as { basedOn?: string } | undefined)?.basedOn
		// a copy of a copy: the first one up the line that has a look
		for (let steps = 0; from && map[from] === undefined && steps < 16; steps++)
			from = (definitionIn(registry, kind, from) as { basedOn?: string } | undefined)?.basedOn
		if (from && map[from] !== undefined) map[id] = map[from]
	}
}

/**
 * Every copy of the registry given the looks of what it is a copy of, in a view whose maps are its own (`ownLooks`)
 *
 * @beta
 */
export function looksOfCopies(view: GameView, registry: Registry): void {
	const kinds: [DataKind, { id: string; basedOn?: string }[]][] = [
		['units', registry.units.all()],
		['abilities', registry.abilities.all()],
		['items', registry.items.all()]
	]
	for (const [kind, defs] of kinds) for (const def of defs) if (def.basedOn) lookOfCopy(view, registry, kind, def.id)
}
