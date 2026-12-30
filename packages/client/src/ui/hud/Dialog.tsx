import { createSignal, type JSX, onCleanup, onMount, Show } from 'solid-js'
import type { PortraitSpec } from '#client/client/cinematics/portrait'
import { type DialogLook, type DialogProps, speakerInHud } from '#client/client/dialog'
import type { HudClient } from '#client/client/hudClient'
import type { LineInfo } from '#client/client/ui'
import { hasOwn, OwnPiece } from '#client/ui/kit/Own.tsx'
import { panelButton } from './format'
import { Button } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'
import { cn } from '#client/ui/kit/cn'
import { centered, hudVars } from './console'

/**
 * The dialog box: the line said to the player now (the head of `client.dialog`), drawn as the dialog's look says
 * (`GameView.cinematics.dialog`: where, a compact transmission beside the console when left out; how wide, scaled as
 * the HUD is; the portrait and the name, subtitles), its words revealed by a typewriter as
 * the line's pace says. Four ways: the look declared, changed in code (`client.setDialogLook`), a box of the game's
 * own as a component or an element (`DialogLook.component`, `mount`; one line's own: `DialogLine.ui`), or the whole
 * part drawn by the game (`hud.widgets: [{ id: 'dialog', component }]`). A click, or Enter, shows the rest of the words, then moves on
 *
 * @beta
 */
export function DialogWidget(props: { client: HudClient }) {
	const line = () => props.client.ui.line()
	return (
		<Show when={line()} keyed>
			{(shown) => <DialogLine client={props.client} line={shown} />}
		</Show>
	)
}

/** One line shown: its box, the game's or the client's, with how much of its words show */
function DialogLine(props: { client: HudClient; line: LineInfo }) {
	const { client, line } = props
	const shown = typed(client, line)
	const look = () => client.ui.dialogLook()
	const next = () => client.skipLine()
	const hudShows = () => !client.ui.hudHidden() || !!client.ui.hudKept()
	const subtitled = () => {
		const { subtitles } = look()
		return client.ui.dialogPrefs().subtitles ?? (subtitles === 'films' ? !hudShows() : subtitles)
	}
	const own = () => line.ui ?? (hasOwn(look()) ? look() : undefined)
	return (
		<Show
			when={own()}
			fallback={
				<Show when={subtitled()} fallback={<Box client={client} line={line} shown={shown} look={look()} />}>
					<Subtitle client={client} line={line} shown={shown} />
				</Show>
			}
		>
			{(piece) => (
				<OwnPiece
					class='pointer-events-none absolute inset-0 [&>*]:pointer-events-auto'
					data-hud-part='dialog'
					own={piece()}
					given={{ client: client, line, shown, next, look: look() } satisfies DialogProps}
				/>
			)}
		</Show>
	)
}

/**
 * How many characters of the line's words show, frame by frame while a typewriter types them, and at once when Enter
 * shows the rest: asked of the queue, which counts on the clock of whoever said the line (a paused cinematic, paused words)
 */
function typed(client: HudClient, line: LineInfo): () => number {
	const { dialog } = client
	const [shown, setShown] = createSignal(dialog.typed())
	let frame = 0
	const tick = () => {
		const n = dialog.typed()
		setShown(n)
		if (n < line.text.length) frame = requestAnimationFrame(tick)
	}
	tick()
	const unhear = dialog.onChange(() => {
		cancelAnimationFrame(frame)
		tick()
	})
	onCleanup(() => {
		cancelAnimationFrame(frame)
		unhear()
	})
	return shown
}

/** How tall the transmission up now is, in the HUD's pixels, by client: 0 for none (`transmissionClear`) */
const transmissions = new WeakMap<HudClient, ReturnType<typeof createSignal<number>>>()
const transmissionOf = (client: HudClient) => {
	let signal = transmissions.get(client)
	if (!signal) transmissions.set(client, (signal = createSignal(0)))
	return signal
}

/** Where the transmission's foot is, over the console: put by the console's places (`console.ts`) */
const aboveConsoleOf = (client: HudClient): string =>
	centered(client) ? 'calc(var(--vg-hud-console-height) + 56px)' : 'calc(var(--vg-hud-above-console) + 44px)'

/**
 * Where what floats over the console (the messages) goes clear of a transmission up now: just over its top, in the
 * HUD's pixels. Nothing while there is none, for the messages' own place
 *
 * @internal
 */
export function transmissionClear(client: HudClient): string | undefined {
	const tall = transmissionOf(client)[0]()
	return tall > 0 ? `calc(${aboveConsoleOf(client)} + ${Math.ceil(tall) + 8}px)` : undefined
}

/** Whether a look puts the box beside the console as a transmission (`DialogLook.position` `left`, `right`), while the HUD shows */
const transmission = (client: HudClient, look: DialogLook): 'left' | 'right' | undefined => {
	const position = look.position ?? 'left'
	const hudShows = !client.ui.hudHidden() || !!client.ui.hudKept()
	return (position === 'left' || position === 'right') && hudShows ? position : undefined
}

/**
 * Where the box is, in the HUD's pixels (it is drawn in a layer scaled as the HUD is): a transmission above the
 * console at its left or right edge (`left`, `right`); else up and down as the look says, inside the picture's box
 * (`ui.screenBox`, between a cinematic's bars) and above the HUD's console while it shows, and across as the line's
 * side says. A transmission while a cinematic hides the HUD is at the foot of the picture, in its middle
 */
function place(client: HudClient, look: DialogLook, side: LineInfo['side']): JSX.CSSProperties {
	const box = client.ui.screenBox()
	const hudShows = !client.ui.hudHidden() || !!client.ui.hudKept()
	const style: JSX.CSSProperties = {}
	// over the console and the control groups on its edge: put by the console's places (`console.ts`)
	const aboveConsole = aboveConsoleOf(client)
	const beside = transmission(client, look)
	if (beside) {
		// the console's own edge where it is centred; beside the minimap and the card where they are in the corners
		if (beside === 'left') style.left = centered(client) ? 'var(--vg-hud-console-start)' : 'calc(var(--vg-hud-middle-start) + 16px)'
		else style.right = centered(client) ? 'var(--vg-hud-console-end)' : 'calc(var(--vg-hud-middle-end) + 16px)'
		style.bottom = aboveConsole
		return style
	}
	const shift: string[] = []
	const position = look.position ?? 'left'
	const across = position === 'left' || position === 'right' ? 'center' : side
	if (across === 'left') style.left = `calc(${box.x * 100}% + 4%)`
	else if (across === 'right') style.right = `calc(${(1 - box.x - box.w) * 100}% + 4%)`
	else {
		style.left = `${(box.x + box.w / 2) * 100}%`
		shift.push('translateX(-50%)')
	}
	if (position === 'top') style.top = `calc(${box.y * 100}% + 6%)`
	else if (position === 'center') {
		style.top = `${(box.y + box.h / 2) * 100}%`
		shift.push('translateY(-50%)')
	} else style.bottom = hudShows ? aboveConsole : `calc(${(1 - box.y - box.h) * 100}% + 6%)`
	if (shift.length) style.transform = shift.join(' ')
	return style
}

/** The words of a line, the part not typed yet kept in its place (unseen), so the box does not grow as they come */
function Words(props: { text: string; shown: () => number }) {
	return (
		<>
			<span>{props.text.slice(0, props.shown())}</span>
			<span class='invisible' aria-hidden='true'>
				{props.text.slice(props.shown())}
			</span>
		</>
	)
}

/** What a game's styles may pick a line by: its side, how it is said, who said it */
const dataOf = (line: LineInfo) => ({
	'data-dialog': '',
	'data-side': line.side ?? 'center',
	'data-from': line.from,
	'data-speaker': line.speakerId,
	'data-emotion': line.emotion,
	'data-waits': line.waits ? '' : undefined
})

/**
 * The client's own box: the portrait or the speaker's initial, the name, the words, and what moves it on. In a layer
 * scaled as the HUD is, so its width and where it is are the HUD's pixels; a transmission (`left`, `right`) smaller
 */
function Box(props: { client: HudClient; line: LineInfo; shown: () => number; look: DialogLook }) {
	const { client, line } = props
	const key = () => client.keys.key('dialog.next') || 'Enter'
	const words = useWords()
	const beside = () => transmission(client, props.look)
	// the portrait on the right for a line said from the right, or a transmission at the right
	const mirrored = () => (beside() ? beside() === 'right' : line.side === 'right')
	// how tall it is as a transmission, for the messages to keep clear of it (`transmissionClear`)
	const [, setTall] = transmissionOf(client)
	let measured: ResizeObserver | undefined
	const measure = (element: HTMLElement) => {
		const tell = () => setTall(beside() ? element.getBoundingClientRect().height / (client.hud.scale() || 1) : 0)
		measured = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(tell)
		measured?.observe(element)
		queueMicrotask(tell)
	}
	onCleanup(() => {
		measured?.disconnect()
		setTall(0)
	})
	return (
		<div class='pointer-events-none absolute inset-0' style={{ zoom: client.hud.scale(), ...hudVars(client) }} data-dialog-layer>
			<Button
				variant='bare'
				class={panelButton(
					cn(
						'absolute flex items-start text-start',
						beside() ? 'gap-2.5 px-3 py-2.5' : 'gap-3 px-3.5 py-3',
						mirrored() && 'flex-row-reverse text-end'
					)
				)}
				style={{
					...place(client, props.look, line.side),
					width: `${props.look.width ?? (beside() ? 420 : 520)}px`,
					'max-width': 'calc(100% - 32px)'
				}}
				{...dataOf(line)}
				data-position={beside() ?? props.look.position ?? 'bottom'}
				ref={measure}
				tip={line.skippable === false ? undefined : words.text('ui.dialog.next')}
				aria-label={words.text('ui.dialog.label')}
				onClick={() => client.skipLine()}
			>
				{/* the speaker's face, where it is not in the HUD's portrait box (`DialogLook.portraitIn`) */}
				<Show
					when={
						props.look.portrait !== false && !speakerInHud(line, props.look, { portraits: client.ui.portraits(), boxes: client.ui.portraitBoxes() })
					}
				>
					<Show when={!line.face} fallback={<Face client={client} face={line.face!} color={line.color} emotion={line.emotion} small={!!beside()} />}>
						<Show
							when={line.portrait}
							fallback={
								<span
									class={cn(
										'grid shrink-0 place-content-center font-display font-bold text-panel-deep',
										beside() ? 'size-12 text-[24px]' : 'size-14 text-[28px]'
									)}
									style={{ background: line.color ?? 'var(--vg-accent-dim)' }}
								>
									{line.speaker[0]}
								</span>
							}
						>
							{(portrait) => <img class={cn('shrink-0 object-cover', beside() ? 'size-12' : 'size-14')} src={portrait()} alt='' />}
						</Show>
					</Show>
				</Show>
				<span class='grid flex-1 gap-1'>
					<Show when={props.look.name !== false}>
						<strong
							class={cn('font-display leading-[normal]', beside() ? 'text-[15px]' : 'text-[17px]')}
							style={{ color: line.color ?? 'var(--vg-accent)' }}
						>
							{line.speaker}
						</strong>
					</Show>
					<span class={cn('whitespace-pre-wrap text-foreground', beside() ? 'text-[14px] leading-snug' : 'text-[15px]')} data-dialog-words>
						<Words text={line.text} shown={props.shown} />
					</span>
					<Show when={line.waits}>
						<span class='justify-self-end text-[12px] text-muted-foreground'>{key()} ▸</span>
					</Show>
				</span>
			</Button>
		</div>
	)
}

/**
 * A speaker's face as the line's portrait (C2): a canvas the client's portraits draw on, live (their model, talking in
 * the line's mood) or a still of its type, on the speaker's colour
 */
function Face(props: { client: HudClient; face: PortraitSpec; color?: string; emotion?: string; small?: boolean }) {
	let canvas!: HTMLCanvasElement
	const [live, setLive] = createSignal<boolean>()
	onMount(() => {
		const ratio = Math.min(window.devicePixelRatio || 1, 2)
		const size = Math.round(canvas.clientWidth * ratio) || 112
		canvas.width = size
		canvas.height = size
		const shown = props.client.portraits?.show(canvas, props.face, { emotion: props.emotion })
		setLive(!!shown?.live)
		onCleanup(() => shown?.stop())
	})
	return (
		<canvas
			ref={canvas}
			class={cn('shrink-0', props.small ? 'size-12' : 'size-14')}
			style={{ background: props.color ?? 'var(--vg-accent-dim)' }}
			data-portrait={live() === undefined ? undefined : live() ? 'live' : 'still'}
			aria-hidden='true'
		/>
	)
}

/** A line as a film's subtitle: the name and the words at the foot of the picture, as large as the window asks, no box */
function Subtitle(props: { client: HudClient; line: LineInfo; shown: () => number }) {
	const { client, line } = props
	const box = () => client.ui.screenBox()
	const words = useWords()
	return (
		<Button
			variant='bare'
			class='pointer-events-auto absolute -translate-x-1/2 text-center font-text text-[clamp(19px,2.5vh,46px)] leading-snug text-white [text-shadow:0_1px_3px_#000,0_0_8px_#000]'
			style={{ left: `${(box().x + box().w / 2) * 100}%`, bottom: `calc(${(1 - box().y - box().h) * 100}% + 5%)`, width: `${box().w * 70}%` }}
			{...dataOf(line)}
			data-subtitle
			aria-label={words.text('ui.dialog.label')}
			onClick={() => client.skipLine()}
		>
			<strong style={{ color: line.color ?? 'var(--vg-accent)' }}>{words.text('ui.dialog.speaker', { speaker: line.speaker })} </strong>
			<span class='whitespace-pre-wrap' data-dialog-words>
				<Words text={line.text} shown={props.shown} />
			</span>
		</Button>
	)
}
