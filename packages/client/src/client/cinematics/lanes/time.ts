import { type Clip, defineLane } from '#client/client/cinematics/api'
import { bool, number } from '@v12-engine/engine'

/**
 * The time lane (cinematic plan B6): slow motion of the game over a stretch: its speed at `rate` (0.25 a quarter, 0 a
 * freeze) where it runs in this page, and its animations' everywhere, put back at the clip's end, a seek past it, or
 * when the cinematic is over. The cinematic's own clock goes on as it is (its rate is the transport's, `PlayOptions.rate`).
 * With `run`, the world goes on at `rate` over the stretch though the cinematic holds it: units it ordered march, a fight
 * plays out; it stands still again after
 */

/**
 * A clip of the time lane: slow motion of the game over its stretch
 *
 * @beta
 */
export interface TimeClip extends Clip {
	/** The game's speed over the stretch: 1 normal, 0.25 a quarter, 0 a freeze */
	rate: number
	/** Whether the world goes on over the stretch though the cinematic holds it (`PlayOptions.hold`) */
	run?: boolean
}

export const timeLane = defineLane<TimeClip>({
	kind: 'time',
	name: 'Time',
	length: (clip) => clip.for,
	read(item, what) {
		const rate = number(item.rate, `${what}.rate`)
		if (rate < 0) throw new Error(`${what}.rate is 0 or more: 1 the game's speed, 0.25 a quarter of it, 0 a freeze`)
		return { ...item, rate, ...(item.run !== undefined && { run: bool(item.run, `${what}.run`) }) }
	},
	run(cut, clip) {
		void (clip.run ? cut.speed.run(clip.rate) : cut.speed.rate(clip.rate)).catch(() => {})
		return () => cut.speed.reset()
	},
	editor: {
		hint: 'Slow motion of the game over a stretch: its speed where it runs in this page, its animations everywhere; put back after',
		color: '#d66c6c',
		icon: 'clock',
		fields: [
			{ key: 'rate', kind: 'number', label: 'Rate', hint: '1 the game’s speed, 0.25 a quarter, 0 a freeze' },
			{ key: 'for', kind: 'seconds', label: 'For' },
			{
				key: 'run',
				kind: 'toggle',
				label: 'World runs',
				hint: 'The world goes on though the cinematic holds it: units march, a fight plays out',
				optional: true
			}
		],
		label: (clip) => (clip.run ? `runs × ${clip.rate}` : clip.rate === 0 ? 'freeze' : `× ${clip.rate}`)
	}
})
