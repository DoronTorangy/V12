/**
 * Lights that move, on the client's side: lights of the world added in code (`lightsOf(client).add(LightDef)`), on
 * always (`when: 'always'`; a lamp's are at night alone), each with a handle to move it and change it
 * (`handle.set({ x, y, z, color })`) and take it away. A `halo` draws the light itself as a glowing ball; a `spot`
 * shines one way. The quality's `lights` says how many are drawn at once
 */
import type { GameClientApi, LightHandle, Rgb } from '@v12-engine/client'
import { type ExampleLook, select, slider, toggle } from '../../shell/look'
import { UNIT } from '../common/units'
import { aim, everyFrame, idsOf, where } from '../fx/stage'
import { LIGHTS_AT } from './lights'
import { ownPart } from '../common/drawn'

/** The lights of the world: the renderer's lamps (`../common/drawnLite.ts`), the client's (`client.lights`) where none is said */
const lightsOf = (client: GameClientApi): Pick<GameClientApi['lights'], 'add'> =>
	ownPart<(client: GameClientApi) => Pick<GameClientApi['lights'], 'add'>>('client.lights')?.(client) ?? client.lights
/** A place on a unit's model by its name (`kit.point`), whichever renderer draws it */
const pointOf = (client: GameClientApi, id: number, name: string): { x: number; y: number; z: number } | undefined =>
	ownPart<(client: GameClientApi, id: number, name: string) => { x: number; y: number; z: number } | undefined>('client.point')?.(client, id, name) ??
	client.renderer.kit.point(id, name)

const PALETTES: Record<string, Rgb[]> = {
	Spirits: [
		[0.4, 0.8, 1],
		[0.7, 0.5, 1],
		[0.4, 1, 0.75]
	],
	Embers: [
		[1, 0.55, 0.15],
		[1, 0.8, 0.3],
		[1, 0.3, 0.1]
	],
	Rainbow: [
		[1, 0.25, 0.25],
		[1, 0.8, 0.2],
		[0.3, 1, 0.4],
		[0.3, 0.6, 1],
		[0.8, 0.3, 1]
	]
}

const chosen = { count: 6, palette: 'Spirits', flicker: false }
let wisps: LightHandle[] = []
let lantern: LightHandle | undefined
let beam: LightHandle | undefined

/** The wisps made again, as many as the card says, in its colours */
function makeWisps(client: GameClientApi): void {
	for (const wisp of wisps) wisp.dispose()
	const colors = PALETTES[chosen.palette]!
	wisps = Array.from({ length: chosen.count }, (_, i) =>
		lightsOf(client).add({
			name: `wisp ${i + 1}`,
			...LIGHTS_AT,
			y: 1.5,
			color: colors[i % colors.length],
			intensity: 1.6,
			range: 5,
			halo: 0.35,
			when: 'always',
			...(chosen.flicker && { flicker: { amount: 0.4, speed: 2 } })
		})
	)
}

export const lightsLook: ExampleLook = {
	controls: [
		slider(
			'Wisps',
			{ min: 0, max: 16, step: 1, value: chosen.count },
			(client, count) => {
				chosen.count = count
				makeWisps(client)
			},
			'How many wisps circle the mage, each a light of its own on the ground under it'
		),
		select(
			'Colours',
			Object.keys(PALETTES),
			chosen.palette,
			(client, name) => {
				chosen.palette = name
				makeWisps(client)
			},
			'The colours the wisps take, in turn'
		),
		toggle(
			'Flicker',
			false,
			(client, on) => {
				chosen.flicker = on
				makeWisps(client)
			},
			'The wisps waver in brightness, as a flame does'
		),
		toggle('Lighthouse beam', true, (_client, on) => beam?.set({ on }), 'The spot light sweeping round the field, on or off')
	],
	ready: (client) => {
		Object.assign(chosen, { count: 6, palette: 'Spirits', flicker: false })
		aim(client, LIGHTS_AT, 22, 0.75)
		makeWisps(client)
		lantern = lightsOf(client).add({
			name: 'lantern',
			...LIGHTS_AT,
			y: 1.6,
			color: [1, 0.75, 0.4],
			intensity: 1.8,
			range: 7,
			halo: 0.18,
			when: 'always',
			flicker: 0.15
		})
		beam = lightsOf(client).add({
			name: 'beam',
			x: LIGHTS_AT.x - 9,
			y: 6,
			z: LIGHTS_AT.z - 7,
			kind: 'spot',
			angle: 0.35,
			focus: 4,
			color: [1, 0.95, 0.8],
			intensity: 3,
			range: 30,
			when: 'always'
		})
		let time = 0
		const stop = everyFrame(client, (dt) => {
			time += dt
			// the wisps on circles of their own about the mage, rising and falling
			const center = where(client, idsOf(client, UNIT.mage)[0] ?? -1) ?? LIGHTS_AT
			wisps.forEach((wisp, i) => {
				const turn = time * (0.5 + (i % 3) * 0.15) + (i / wisps.length) * Math.PI * 2
				const radius = 2.2 + (i % 2) * 1.4
				wisp.set({ x: center.x + Math.cos(turn) * radius, z: center.z + Math.sin(turn) * radius, y: 1.3 + Math.sin(time * 2 + i) * 0.5 })
			})
			// the lantern in the footman's hand, wherever he walks
			const [footman] = idsOf(client, UNIT.footman)
			const hand = footman !== undefined ? pointOf(client, footman, 'handslot.l') : undefined
			const feet = footman !== undefined ? where(client, footman) : undefined
			if (hand) lantern?.set({ x: hand.x, y: hand.y, z: hand.z })
			else if (feet) lantern?.set({ x: feet.x, y: 1.4, z: feet.z })
			// the beam sweeping round over the field
			const sweep = time * 0.6
			beam?.set({ direction: [Math.cos(sweep), -0.45, Math.sin(sweep)] })
		})
		return () => {
			stop()
			for (const light of [...wisps, lantern, beam]) light?.dispose()
			wisps = []
			lantern = beam = undefined
		}
	}
}
