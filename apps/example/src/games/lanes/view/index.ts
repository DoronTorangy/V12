import type { GameView } from '@v12-engine/client'

/** The lanes game looks as the game it is on (melee's look): its core is a castle */
export const lanesLook = (view: GameView): GameView => ({
	...view,
	units: {
		...view.units,
		looks: { ...view.units.looks, core: view.units.looks.castle }
	},
	hud: {
		...view?.hud,
		// the player's last hits and denies, under what the game it is on says
		status: (report) => [
			...(view.hud?.status?.(report) ?? []),
			{
				text: `Last hits ${Number(report.lastHits ?? 0)} · Denies ${Number(report.denies ?? 0)}`,
				title: 'Minions you gave the killing blow to, of theirs and of yours'
			}
		]
	}
})
