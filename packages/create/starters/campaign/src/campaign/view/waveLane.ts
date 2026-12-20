import type { Clip, LaneDef, LaneDrawContext } from '@v12-engine/client'
import { createEffect, createRoot } from 'solid-js'
import { builtWaves, nextWave, WAR_CAMP } from '../waves'

/*
 * A lane of the campaign's own in its cinematics: a wave called in at a moment of a cinematic, as the player's
 * Next wave button does (the `nextWave` command, so the rules decide, and every screen and the replay agree). Made only
 * of what `@v12-engine/client` gives a game (`defineLane`), the way the client's own lanes are made, it is a lane like
 * theirs: the game plays it from a cinematic's file (`GameView.cinematics.lanes`), and the editor's Cinematic panel draws it on
 * the timeline in its colour, puts its fields in the Inspector with what the wave brings under them, draws where the
 * waves come out on the map while it is looked at, and says in the Problems panel a wave the game has not
 * (`campaignEditor`'s `lanes`).
 */

/** An item of the lane: the wave it calls in, by its number (1 the first), for the check and the label; the next one when left out */
export interface WaveClip extends Clip {
	wave?: number
}

/** The lane's colour on the timeline, and of the ring where the waves come in */
export const WAVE_COLOR = '#d9a441'

/**
 * What draws the ring where the waves come out, on the editor's map: said by what draws it (`waveRing.ts`), so that the
 * lane, which a server's game reads too, draws nothing by itself (none said: no ring)
 */
let drawRing: ((item: WaveClip, at: LaneDrawContext, entry: { x: number; z: number }) => void) | undefined

/** Says what draws the ring (`waveRing.ts`) */
export function drawWaveRingWith(draw: typeof drawRing): void {
	drawRing = draw
}

// (`defineLane` gives its def back as it is: written as one, the file names nothing of the client's code)
export const waveLane: LaneDef<WaveClip> = {
	kind: 'campaign.wave',
	name: 'Waves',
	read(item, what) {
		if (item.wave !== undefined && (typeof item.wave !== 'number' || item.wave < 1)) throw new Error(`${what}.wave is a wave's number, from 1`)
		return item as WaveClip
	},
	// a moment, not a stretch: a wave called in is not called again by a seek into it
	length: () => 0,
	run(cut, _item, from) {
		if (from > 0) return
		cut.stage.send?.(nextWave.make({}))
	},
	editor: {
		color: WAVE_COLOR,
		// a moment on the timeline, as a diamond's place: a new one lasts nothing
		moment: true,
		icon: 'campaign.wave',
		hint: 'Calls the next wave in at a moment of the cinematic, as the Next wave button does: the game decides, on every screen',
		fields: [
			{ key: 'wave', kind: 'number', label: 'Wave', optional: true, step: 1, min: 1, hint: 'The wave it calls in, for the label and the check' }
		],
		label: (item) => (item.wave ? `wave ${item.wave}` : 'next wave'),
		check: (item) => (item.wave && item.wave > builtWaves().length ? `the siege has ${builtWaves().length} waves, not ${item.wave}` : undefined),
		// where the waves come out: a ring at the war camp, a point of the fort's map, bright for one selected
		draw(item, at) {
			const entry = at.point(WAR_CAMP)
			if (entry) drawRing?.(item, at, entry)
		},
		// under its fields: what the wave brings, as the waves panel says it
		inspector: {
			mount(element, props) {
				return createRoot((dispose) => {
					const text = document.createElement('p')
					text.className = 'text-[12px] text-muted-foreground'
					element.append(text)
					createEffect(() => {
						const waves = props.items.map((item) => item.wave)
						const wave = waves.length === 1 && waves[0] ? builtWaves()[waves[0] - 1] : undefined
						text.textContent = wave
							? `Brings ${wave.units.map((unit) => `${unit.count} ${unit.type}`).join(', ')}, one every ${wave.interval} s`
							: 'Brings whichever wave is next'
					})
					return () => {
						text.remove()
						dispose()
					}
				})
			}
		}
	}
}
