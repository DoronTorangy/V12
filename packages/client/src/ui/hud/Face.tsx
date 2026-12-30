import { type JSX, lazy, onCleanup, Show, Suspense } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { speakerInHud } from '#client/client/dialog'
import type { LineInfo } from '#client/client/ui'

/** The live face, fetched the first time a box is up (`GameView.hud.portraits: 'live'`, the default, or a speaker's face): a game of pictures carries none of it */
const LiveFace = lazy(() => import('./LiveFace'))

/**
 * The HUD's portrait box: the face of the selection's sheet, the group's panel or the hero's panel. The unit itself,
 * live (the default), or its type's picture where the game says and there is one (`pictured`: a type without is shown live) (`HudPortraits`, `client.hud.portraits()`): its model on
 * a canvas of `size` CSS pixels, playing its idle. While a line is said whose speaker shows here (`DialogLook.portraitIn`,
 * `speakerInHud`), the speaker in its place, talking, their name over them; the unit again when the line is over. Its
 * picture until the live one is drawn, and where it cannot be (no model nor parts, a model that did not load)
 */
export function Face(props: {
	client: HudClient
	unit: number
	type: string
	size: number
	picture: () => JSX.Element
	pictured?: boolean
}): JSX.Element {
	const { ui } = props.client
	// a box of the HUD's is up: a speaker's face comes here, not to the dialog box
	ui.setPortraitBoxes((n) => n + 1)
	onCleanup(() => ui.setPortraitBoxes((n) => n - 1))
	const speaker = (): LineInfo | undefined => {
		const line = ui.line() ?? undefined
		return speakerInHud(line, ui.dialogLook(), { portraits: ui.portraits(), boxes: ui.portraitBoxes() }) ? line : undefined
	}
	// a speaker's picture where they have no face; their face live, as the unit's where the game's faces are live
	const picture = () => {
		const line = speaker()
		return line?.portrait && !line.face ? <img class='size-full object-cover' src={line.portrait} alt='' data-speaker-picture /> : props.picture()
	}
	const live = () => ui.portraits() === 'live' || props.pictured === false || !!speaker()?.face
	return (
		<span class='relative grid size-full place-content-center' data-portrait-box data-speaking={speaker()?.speakerId ?? (speaker() ? '' : undefined)}>
			<Show when={live() && !(speaker()?.portrait && !speaker()?.face)} fallback={picture()}>
				<Suspense fallback={picture()}>
					<LiveFace client={props.client} unit={props.unit} type={props.type} size={props.size} picture={picture} speaker={speaker()} />
				</Suspense>
			</Show>
			<Show when={speaker()}>
				{(line) => (
					<span
						class='pointer-events-none absolute inset-x-0 bottom-[12%] truncate bg-[color-mix(in_srgb,var(--vg-panel-deep)_78%,transparent)] px-1 text-center font-display text-[11px] leading-[16px] font-bold'
						style={{ color: line().color ?? 'var(--vg-accent)' }}
						data-speaker-name
					>
						{line().speaker}
					</span>
				)}
			</Show>
		</span>
	)
}
