import type { Vec2 } from '@v12-engine/engine'
import { type FoliageBrushAct, foliageCommand, windCommand } from '@v12-engine/engine/debug'
import type { GameClient } from '@v12-engine/client'
import { cheatsOf } from './cheats'
import { foliagePackLayers } from './foliageOverlays'

/*
 * The grass brushes of Play here (the Cheats panel's Grass): the game's grass set alight, put out, cut or grown back
 * where its map is clicked and dragged over, and its wind turned, each a debug command through the simulation
 * (`debug.foliage`, `debug.wind`), as the other cheats are
 */

/**
 * The grass brushes of Play here, as the Cheats panel offers them: what each does
 *
 * @beta
 */
export interface GrassBrushOption {
	/** What it does to the grass */
	act: FoliageBrushAct
	/** Its button's word */
	label: string
	/** What its button's tooltip says it does */
	hint: string
}

const BRUSHES: readonly GrassBrushOption[] = [
	{ act: 'ignite', label: 'Ignite', hint: 'Sets the grass alight where the game’s map is clicked or dragged over: it burns and spreads as its rules say' },
	{ act: 'extinguish', label: 'Extinguish', hint: 'Puts out what burns where the game’s map is clicked or dragged over: it is burnt as far as it came' },
	{ act: 'cut', label: 'Cut', hint: 'Cuts the grass down to stubble where the game’s map is clicked or dragged over: fire does not cross it, it hides nobody' },
	{ act: 'regrow', label: 'Regrow', hint: 'Has burnt, cut or crushed grass grow back where the game’s map is clicked or dragged over' }
]

/**
 * The layers of grass and bushes of the game played here that its rules burn and grow (the foliage pack's): none
 * without the pack
 *
 * @beta
 */
export function grassLayersOf(game: GameClient): string[] {
	return foliagePackLayers(game.session.registry.assembly?.rules.packs)
}

/**
 * The grass brushes for the game played here: every one of them, each a call of the engine's (`debug.foliage`). A game
 * without the foliage pack, or without the layer, says so as the brush is used
 *
 * @beta
 */
export function grassBrushOptions(_game: GameClient, _layer: string): GrassBrushOption[] {
	return BRUSHES.map((brush) => ({ ...brush }))
}

/**
 * A grass brush armed on the game played here (`GrassBrush.arm`): what it does, to which layer, how far round
 *
 * @beta
 */
export interface GrassBrushPicked {
	/** What it does to the grass */
	act: FoliageBrushAct
	/** The layer of grass it does it to (the foliage pack's) */
	layer: string
	/** How far round the point it reaches, in cells */
	radius: number
}

/**
 * What the editor reaches for the grass brushes: the game played here, whether the map is shown in its place, the
 * editor's view (the game is drawn over it, to the same size), and how it says things
 *
 * @beta
 */
export interface GrassBrushHost {
	/** The game played here: none while the map is edited */
	readonly played: GameClient | undefined
	/** Whether the map is shown in the game's place (`EditorPlaying.mapShown`): the brush is the game's alone */
	readonly plays: { readonly mapShown: boolean }
	/** The editor's view: the game is drawn over it, to its size, so a point of the page is found on the game's ground by it */
	readonly canvas: HTMLCanvasElement
	/** Says something in the status line */
	say(message: string): void
	/** Where the brush armed or let go is told (`play`) */
	changes: { mark(...parts: string[]): void }
}

/**
 * The grass brush of Play here: armed, a click on the game's map (and each step of a drag over it, every half a radius)
 * sends the brush's act there (`debug.foliage`); Escape, a right click or another pick lets it go. What the game would
 * do with the click (select, order) is not done while it is armed
 *
 * @beta
 */
export class GrassBrush {
	/** What is armed: none while nothing is */
	picked: GrassBrushPicked | undefined
	private down = false
	private last: Vec2 | undefined
	private stop: (() => void) | undefined

	constructor(private readonly host: GrassBrushHost) {}

	/** Arms a brush on the game played here, in the place of the one armed; or (none) lets go */
	arm(picked: GrassBrushPicked | undefined): void {
		this.picked = picked
		this.down = false
		if (picked && !this.stop && typeof window !== 'undefined') {
			const options = { capture: true }
			const press = (event: PointerEvent) => this.press(event)
			const move = (event: PointerEvent) => this.move(event)
			const release = () => (this.down = false)
			const key = (event: KeyboardEvent) => event.key === 'Escape' && this.picked && (event.stopPropagation(), this.arm(undefined))
			window.addEventListener('pointerdown', press, options)
			window.addEventListener('pointermove', move, options)
			window.addEventListener('pointerup', release, options)
			window.addEventListener('keydown', key, options)
			this.stop = () => {
				window.removeEventListener('pointerdown', press, options)
				window.removeEventListener('pointermove', move, options)
				window.removeEventListener('pointerup', release, options)
				window.removeEventListener('keydown', key, options)
			}
		}
		if (!picked) {
			this.stop?.()
			this.stop = undefined
		}
		this.host.changes.mark('play')
	}

	/** The game played here that a brush acts on: one shown, that may use the debug tools */
	private get game(): GameClient | undefined {
		const game = cheatsOf(this.host)
		return game && !this.host.plays.mapShown ? game : undefined
	}

	/** Where a pointer is on the game's ground: none off its view, or off the ground */
	private groundOf(event: PointerEvent): Vec2 | undefined {
		const game = this.game
		if (!game || !(event.target instanceof HTMLCanvasElement)) return undefined
		const bounds = this.host.canvas.getBoundingClientRect()
		const x = event.clientX - bounds.left
		const y = event.clientY - bounds.top
		if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) return undefined
		return game.groundAt(x, y) ?? undefined
	}

	private press(event: PointerEvent): void {
		if (!this.picked) return
		const at = this.groundOf(event)
		if (!at) return
		event.stopPropagation()
		event.preventDefault()
		// another button lets it go
		if (event.button !== 0) return this.arm(undefined)
		this.down = true
		this.at(at)
	}

	private move(event: PointerEvent): void {
		if (!this.down || !this.picked) return
		const at = this.groundOf(event)
		if (!at) return
		event.stopPropagation()
		const last = this.last
		if (last && Math.hypot(at.x - last.x, at.z - last.z) < Math.max(this.picked.radius / 2, 0.5)) return
		this.at(at)
	}

	/**
	 * Does the armed brush at a point of the game's ground: a debug command, through the simulation. Whether it was sent
	 * (a brush armed, a game played here that may use the debug tools)
	 */
	at(point: Vec2): boolean {
		const game = this.game
		const picked = this.picked
		if (!game || !picked) return false
		this.last = point
		game.session.send(foliageCommand.make({ act: picked.act, layer: picked.layer, point: { x: point.x, z: point.z }, radius: picked.radius }))
		return true
	}
}

/**
 * Turns the wind of the game played here (`debug.wind`): its strength, 0 to 1, and where it blows towards (degrees
 * round from north, as `MapWind.around`); what is not given stays. Whether it was sent
 *
 * @beta
 */
export function setPlayedWind(host: Pick<GrassBrushHost, 'played'>, wind: { strength?: number; around?: number }): boolean {
	const game = cheatsOf(host)
	if (!game) return false
	game.session.send(windCommand.make(wind))
	return true
}

/**
 * The wind of the game played here as its screen has it now: how strong, and where it blows towards (degrees round
 * from north, clockwise)
 *
 * @beta
 */
export function playedWind(game: GameClient): { strength: number; around: number } {
	const { x, z, strength, blowing } = game.wind
	if (!blowing) return { strength: 0, around: 0 }
	const around = (Math.atan2(x, -z) * 180) / Math.PI
	return { strength: Math.round(strength * 100) / 100, around: Math.round((around + 360) % 360) }
}
