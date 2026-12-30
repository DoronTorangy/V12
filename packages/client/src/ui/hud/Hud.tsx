import { createMemo, type JSX, Show } from 'solid-js'
import type { HudPlace } from '#client/client/view'
import type { HudClient } from '#client/client/hudClient'
import { cn } from '#client/ui/kit/cn'
import { WordsContext } from '#client/ui/words'
import { UiSoundContext } from '#client/ui/kit/motion.tsx'
import type { UiSounds } from '#client/client/uiSounds'
import { Key } from '@solid-primitives/keyed'
import { centered, hudVars } from './console'
import { clientWidgets, type DrawnWidget, HudWidgets, WidgetsAt, useHudWidgets } from './widgets'

/*
 * The client's HUD (design review U5): its parts as one list (`parts.tsx`), drawn at the places of its layout by their
 * order. Under it what the screen is blacked out by (`backdrop`); over the map the parts that place themselves, the
 * bars, the side and the game's columns (`over-map` and the rest); over all of it, there while the HUD is hidden for
 * a cinematic too, the dialog, the menu, the score (`overlay`)
 */

/**
 * The client's HUD: its parts (`clientWidgets`) and the game's (`GameView.hud.widgets`, `client.hud.widgets`), each at its
 * place of the layout (`HudPlace`)
 *
 * @beta
 */
export function Hud(props: { client: HudClient }) {
	const ui = () => props.client.ui
	// hidden for a cinematic or by the game (`client.hideHud`): the lines of dialog show all the same
	// its parts say what they say in the player's language (`client.words`)
	// its menus' sounds, as the game names them (`GameView.hud.sounds`), heard on the interface's bus
	const sound = (which: keyof UiSounds) => {
		const name = props.client.view.hud?.sounds?.[which]
		if (name) props.client.sounds?.play(name, undefined, 1, 0, 'interface')
	}
	return (
		<WordsContext.Provider value={props.client.words}>
			<UiSoundContext.Provider value={sound}>
				<HudWidgets client={props.client} parts={clientWidgets()}>
					<WidgetsAt client={props.client} place='backdrop' />
					<Show when={!ui().hudHidden() || ui().hudKept()}>
						<Play client={props.client} />
					</Show>
					<WidgetsAt client={props.client} place='overlay' />
				</HudWidgets>
			</UiSoundContext.Provider>
		</WordsContext.Provider>
	)
}

/**
 * The places that are a row or a column of their own over the map, each drawn among the parts that place themselves
 * (`over-map`) at an order of the same scale: where it stands, and how its parts are laid; where the console is centred
 * (`HudConsole`), where it stands then (`centered`). Put by the console's CSS variables (`console.ts`), so what is
 * beside the console follows it either way
 */
const COLUMNS: { place: HudPlace; order: number; class: string; centered?: string; data?: string }[] = [
	{
		place: 'tray',
		order: 30,
		// under the right plaque of the top bar
		class: 'absolute top-[52px] end-3 flex flex-row-reverse items-center gap-1.5',
		data: 'data-hud-tray'
	},
	{ place: 'side', order: 70, class: 'absolute top-[88px] start-[14px] flex flex-col items-start gap-3', data: 'data-side-bar' },
	// the room between the minimap and the card
	{
		place: 'bottom-bar-center',
		order: 175,
		class: 'absolute bottom-0 start-(--vg-hud-middle-start) end-(--vg-hud-middle-end) flex flex-col items-stretch'
	},
	{ place: 'bottom-bar-right', order: 180, class: 'absolute end-(--vg-hud-console-end) bottom-0' },
	// the game's, clear of the HUD's own: put by the HUD's places, where the bars and the console are
	{ place: 'top', order: 200, class: 'absolute top-[72px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-2' },
	{ place: 'top-left', order: 201, class: 'absolute top-[80px] start-[186px] flex flex-col items-start gap-2' },
	{ place: 'top-right', order: 202, class: 'absolute top-[110px] end-[calc(var(--vg-hud-corner-width)+46px)] flex flex-col items-end gap-2' },
	{ place: 'left', order: 203, class: 'absolute top-1/2 start-2.5 flex -translate-y-1/2 flex-col items-start gap-2' },
	{ place: 'right', order: 204, class: 'absolute top-1/2 end-2.5 flex -translate-y-1/2 flex-col items-end gap-2' },
	{ place: 'center', order: 205, class: 'absolute top-1/2 left-1/2 flex -translate-1/2 flex-col items-center gap-2' },
	{
		place: 'bottom',
		order: 206,
		class: 'absolute bottom-[calc(var(--vg-hud-above-console)+38px)] left-1/2 flex -translate-x-1/2 flex-col items-center gap-2'
	},
	{
		place: 'bottom-left',
		order: 207,
		class: 'absolute bottom-[calc(var(--vg-hud-above-console)+38px)] start-[calc(var(--vg-hud-console-start)+10px)] flex flex-col items-start gap-2'
	},
	{
		place: 'bottom-right',
		order: 208,
		class:
			'absolute end-[calc(var(--vg-hud-console-end)+10px)] bottom-[max(var(--vg-hud-above-card),calc(var(--vg-hud-console-height)+12px))] flex flex-col items-end gap-2'
	}
]

/** A row or a column of the HUD's, with the parts at its place by their order; not there with none */
function Column(props: { client: HudClient; column: (typeof COLUMNS)[number] }): JSX.Element {
	const parts = useHudWidgets(props.client)
	return (
		<Show when={parts.at(props.column.place).length}>
			<div
				class={cn('pointer-events-none', (centered(props.client) && props.column.centered) || props.column.class)}
				data-hud-place={props.column.place}
				{...(props.column.data && { [props.column.data]: '' })}
			>
				<WidgetsAt client={props.client} place={props.column.place} />
			</div>
		</Show>
	)
}

/** The HUD of the game being played: what places itself over the map and the HUD's rows and columns, by their order */
function Play(props: { client: HudClient }) {
	const parts = useHudWidgets(props.client)
	type Layer = { key: string; order: number; part?: DrawnWidget; column?: (typeof COLUMNS)[number] }
	const layers = createMemo((): Layer[] =>
		[
			...parts.at('over-map').map((part) => ({ key: `part:${part.id}`, order: part.order, part })),
			...COLUMNS.map((column) => ({ key: `place:${column.place}`, order: column.order, column }))
		].sort((a, b) => a.order - b.order)
	)
	return (
		// laid out for 1600 by 900 and scaled to the screen (see `client.hud.scale`): percentages are the screen's, pixels the HUD's
		<div
			class='pointer-events-none absolute inset-0 overflow-hidden'
			data-hud
			data-hud-console={props.client.ui.hudConsole()}
			// (for a game's own stylesheet: asked of the page with `:has()`, all of it would be styled again with every line that comes)
			data-hud-selection={['none', 'one'][props.client.ui.selection().length] ?? 'many'}
			style={{ zoom: props.client.hud.scale(), ...hudVars(props.client, parts.shown('minimapButtons')) }}
		>
			<Key each={layers()} by={(layer) => layer.key}>
				{(layer) =>
					layer().part ? (
						<WidgetsAt client={props.client} place='over-map' only={layer().part!.id} />
					) : (
						<Column client={props.client} column={layer().column!} />
					)
				}
			</Key>
		</div>
	)
}
