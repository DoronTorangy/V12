/** What a film draws of a fight that the game draws in code: the streak behind a swing, and what flies from one to another as a model */
import type { GameView, UnitLook } from '@v12-engine/client'
import { looks } from 'folk/view'
import { setEffects } from './set'

type Effects = NonNullable<NonNullable<GameView['fx']>['defs']>

/** The models that are shot, by their files, each with how it turns over on its way and how long it is */
const shots = new Map<string, { size: number; tumble?: number; whirl?: number }>()
for (const look of Object.values(looks) as UnitLook[])
	for (const { shot } of look.attacks ?? [])
		if (shot?.model) shots.set(shot.model, { size: shot.size ?? 1, tumble: shot.spin?.tumble, whirl: shot.spin?.whirl })

/** The effect that carries a shot's model */
export const shotFx = (model: string) => `film-shot-${/([^/.]+)\.glb$/.exec(model)?.[1] ?? model}`

const whole = 2 * Math.PI
export const filmEffects: Effects = {
	...setEffects,
	'film-swing': {
		about: 'The streak behind a swing in a film: on the weapon, for as long as it is swung',
		tags: ['film'],
		loop: true,
		params: { color: '#ffffff', width: 0.24 },
		knobs: { color: { label: 'Colour' }, width: { label: 'Width', min: 0.05, max: 1, step: 0.05 } },
		parts: [{ trail: { color: (p) => p.color, width: (p) => p.width, time: 0.16, soft: true, blend: 'add' } }]
	},
	...Object.fromEntries(
		[...shots].map(([model, { size, tumble, whirl }]) => [
			shotFx(model),
			{
				about: 'What is shot, on its way, in a film',
				tags: ['film'],
				loop: true,
				parts: [{ model: { src: model, turn: 0, scale: size, ...(tumble && { tumble: tumble * whole }), ...(whirl && { spin: whirl * whole }) } }]
			}
		])
	)
}
