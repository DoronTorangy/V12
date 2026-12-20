/**
 * What the abilities examples share on the client's side (the MOBA ones too): a look laid into the game's (units and
 * abilities by id), a button that casts an ability, and the camera and selection an example starts with
 */
import type { AbilityDef } from '@v12-engine/engine'
import type { AbilityLook, GameClientApi, GameView, UnitLook } from '@v12-engine/client'
import { button, type ExampleControl } from '../../shell/look'
import { cast, release, reset } from './kit'

type Color = [number, number, number]

/** An ability's or a buff's look: a colour, a style of the client's (`ring` when not said) and anything else */
export const look = (color: Color, style?: string, more: Partial<AbilityLook> = {}): AbilityLook => ({ color, ...(style && { style }), ...more })

/** The game's look with these units' and abilities' (and buffs') looks laid over its own */
export function withLooks(view: GameView<any>, units: Record<string, UnitLook>, abilities: Record<string, AbilityLook>): GameView<any> {
	const fx = view.fx ?? {}
	return {
		...view,
		units: { ...view.units, looks: { ...view.units?.looks, ...units } },
		fx: { ...fx, abilities: { ...fx.abilities, looks: { ...fx.abilities?.looks, ...abilities } } }
	}
}

/**
 * A button casting an ability, named as it is, its description the hint (or what it is, where it has none): aimed for
 * the player (`castFor`)
 */
export const castButton = (
	ability: AbilityDef,
	options: { by?: string; at?: string; point?: { x: number; z: number }; label?: string } = {}
): ExampleControl =>
	button(
		options.label ?? ability.name,
		(client) =>
			client.session.send(
				cast.make({
					ability: ability.id,
					...(options.by && { by: options.by }),
					...(options.at && { at: options.at }),
					...(options.point && { point: options.point })
				})
			),
		ability.description ?? `Casts ${ability.name}`
	)

/** A button letting go of what the caster holds (hold to charge, release to fire) */
export const releaseButton = (label = 'Release', by?: string): ExampleControl =>
	button(
		label,
		(client) => client.session.send(release.make({ ...(by && { by }) })),
		'Lets go of what is held: it fires as far and as hard as it charged'
	)

/** A button laying the example out again as it started */
export const resetButton = (example: string): ExampleControl =>
	button('Start again', (client) => client.session.send(reset.make({ example })), 'Takes everything away and lays the example out again')

/** A box of the ground, in cells */
export type Box = { minX: number; minZ: number; maxX: number; maxZ: number }

/**
 * Makes the example ready: the camera framing `box` (the caster and its targets as `lineUp` lays them, when not said),
 * and the player's unit of `type` selected, so its card shows its abilities
 */
export function readyOn(client: GameClientApi, type: string | undefined, box: Box = { minX: 18, minZ: 15, maxX: 30, maxZ: 29 }): void {
	client.camera.frame(box)
	if (!type) return
	const unit = client.session.snapshot().entities.find((each) => each.type === type && each.owner === client.session.playerId)
	if (unit) client.controller.select([unit.id])
}
