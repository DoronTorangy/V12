import type { HudClient } from '#client/client/hudClient'
import { MINIMAP_SIZE } from '#client/client/Minimap'
import { onCleanup, onMount, Show } from 'solid-js'
import { Corners, SquareButton } from './pieces/Buttons'
import { frame } from './pieces/looks'
import { useWords } from '#client/ui/words'

/**
 * The minimap, as big as the game says (`MinimapLook.size`, `client.hud.setMinimap`), drawn by the client on its canvas:
 * in a frame of the console's (`--vg-hud-minimap-frame`) with the column of its buttons (`minimapButtons`) at its right
 *
 * @beta
 */
export function Minimap(props: { client: HudClient }) {
	let canvas!: HTMLCanvasElement
	const words = useWords()
	onMount(() => onCleanup(props.client.attachMinimap(canvas)))
	const size = () => `${props.client.hud.minimap().size ?? MINIMAP_SIZE}px`
	return (
		<section
			// in the console's left (`HudConsole`): where it starts, from the HUD's left
			class={frame({ class: 'absolute bottom-3 start-[var(--vg-hud-minimap-start,12px)] p-[10px]' })}
			style={{ width: 'var(--vg-hud-minimap-frame)' }}
			aria-label={words.text('ui.minimap.label')}
			data-minimap
		>
			<Corners />
			<div class='border border-black shadow-[0_0_0_1px_var(--vg-metal),0_0_0_2px_#000]' style={{ width: size(), height: size() }}>
				<canvas class='block size-full touch-none bg-shade cursor-(--vg-cursor-target)' ref={canvas} />
			</div>
		</section>
	)
}

/**
 * The buttons beside the minimap (the part `minimapButtons`): a column at its right, in its frame, from its top to its
 * foot. Down from its top: a ping where the view looks, the
 * ground on the minimap or none, the dots by side (yours, your allies', your enemies') or by player, and the
 * formation the player's orders take, where the game has formations
 *
 * @beta
 */
export function MinimapButtons(props: { client: HudClient }) {
	const { client } = props
	const words = useWords()
	const look = () => client.hud.minimap()
	const formations = client.session.registry.formations.all()
	/** The formations to go through: the rules' own first, then each by name */
	const order = [undefined, ...formations.map((formation) => formation.id)]
	// as the controller has it: the debug panel's list or a game's code that sets it shows too
	const formation = () => client.ui.formation()
	// a formation's name is the game's own words
	const formationName = () => {
		const name = formations.find((each) => each.id === formation())?.name
		return name === undefined ? words.text('ui.minimap.formation.rules') : words.text(name)
	}
	return (
		<div
			class='absolute bottom-[24.5px] flex flex-col justify-between'
			style={{
				'inset-inline-start': 'var(--vg-hud-minimap-buttons-start, calc(var(--vg-hud-minimap-width) + 30px))',
				height: 'calc(var(--vg-hud-minimap-width) - 4px)'
			}}
			aria-label={words.text('ui.minimap.buttons')}
			data-minimap-buttons
		>
			<SquareButton
				size='lg'
				glyph='ping'
				label={words.text('ui.minimap.ping')}
				hotkey={client.keys.key('ping') || undefined}
				onPress={() => client.controller.ping({ x: client.camera.focus.x, z: client.camera.focus.z })}
			/>
			<SquareButton
				size='lg'
				glyph='terrain'
				label={words.text(look().terrain === false ? 'ui.minimap.terrain.show' : 'ui.minimap.terrain.hide')}
				pressed={look().terrain !== false}
				onPress={() => client.hud.setMinimap({ terrain: look().terrain === false })}
			/>
			<SquareButton
				size='lg'
				glyph='allyColors'
				label={words.text(look().allyColors ? 'ui.minimap.dots.players' : 'ui.minimap.dots.sides')}
				pressed={!!look().allyColors}
				onPress={() => client.hud.setMinimap({ allyColors: !look().allyColors })}
			/>
			<Show when={formations.length}>
				<SquareButton
					size='lg'
					glyph='formation'
					label={words.text('ui.minimap.formation', { formation: formationName() })}
					pressed={formation() !== undefined}
					onPress={() => {
						const next = order[(order.indexOf(client.controller.formation) + 1) % order.length]
						client.controller.setFormation(next)
					}}
				/>
			</Show>
		</div>
	)
}
