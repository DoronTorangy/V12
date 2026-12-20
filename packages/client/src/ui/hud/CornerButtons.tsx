import { createSignal, For, onCleanup, Show, untrack } from 'solid-js'
import { fullscreenHostOf } from '#client/client/fullscreenHost'
import { type Bus, BUSES } from '#client/client/mix'
import type { HudClient } from '#client/client/hudClient'
import { Button, Label, Popover, Slider, Toggle } from '#client/ui/kit/index'
import { placed } from './format'
import { Glyph } from './pieces/glyphs'
import { cn } from '#client/ui/kit/cn'
import { useWords } from '#client/ui/words'

/*
 * The square buttons of the top right corner. Each is told where it is (`right`) by the HUD, which puts those shown
 * next to each other, so that one hidden leaves no gap; given alone (`@v12-engine/client/hud`), each is where the
 * client's HUD has it with every button shown
 */

/** Full screen for the game's element (`client.root`), or the app's that holds it: the page around it stays as it is */
export function Fullscreen(props: { root: HTMLElement; right?: string }) {
	const [on, setOn] = createSignal(!!document.fullscreenElement)
	const words = useWords()
	// a shell's own, where the app has one (`StartAppOptions.fullscreenHost`)
	const host = () => fullscreenHostOf(props.root)
	const update = () => {
		const shell = host()
		if (shell) void shell().then(setOn)
		else setOn(!!document.fullscreenElement)
	}
	update()
	document.addEventListener('fullscreenchange', update)
	window.addEventListener('resize', update)
	onCleanup(() => {
		document.removeEventListener('fullscreenchange', update)
		window.removeEventListener('resize', update)
	})
	const toggle = () => {
		const shell = host()
		if (shell) void shell(!on())
		else if (document.fullscreenElement) void document.exitFullscreen()
		// the app's element where the game is played in an app, so that full screen stays through its scenes (`startApp`)
		else void (props.root.closest<HTMLElement>('[data-vg-app]') ?? props.root).requestFullscreen().catch(() => undefined)
	}
	return (
		<Show when={host() || document.fullscreenEnabled}>
			<Button
				variant='face'
				size='square-sm'
				class='leading-none'
				style={placed(props.right)}
				tip={words.text(on() ? 'ui.cornerButtons.leaveFullScreen' : 'ui.cornerButtons.fullScreen')}
				aria-label={words.text(on() ? 'ui.cornerButtons.leaveFullScreen' : 'ui.cornerButtons.fullScreen')}
				aria-pressed={on() ? 'true' : 'false'}
				onClick={toggle}
			>
				<Glyph name={on() ? 'fullscreenOff' : 'fullscreen'} size={16} />
			</Button>
		</Show>
	)
}

/** The key of what each slider of the mixer is called */
const busName = (bus: Bus | 'master') => `ui.mixer.${bus}`
/** The buses over the client's five: a game's own */
const ownBuses = (levels: Readonly<Record<string, number>>) => Object.keys(levels).filter((bus) => bus !== 'master' && !BUSES.includes(bus))

/**
 * The sound: all of it on or off, and a mixer with a volume for each kind of sound
 *
 * @beta
 */
export function Mute(props: { client: HudClient; right?: string }) {
	const sounds = untrack(() => props.client.sounds)
	const ui = untrack(() => props.client.ui)
	// as the sounds have it: a key, a cinematic or a game's code that changes it shows too
	const muted = () => ui.muted()
	const [open, setOpen] = createSignal(false)
	const words = useWords()
	const toggleMute = () => sounds.setMuted(!muted())
	return (
		<div class='relative' style={placed(props.right)}>
			{/* the kit's popover (RV65): Escape and a press outside close it */}
			<Popover
				open={open()}
				onOpen={setOpen}
				placement='bottom-end'
				class='w-[240px] px-3 py-2.5 text-[13px]'
				trigger={
					<Button
						variant='face'
						size='square'
						pressed={open()}
						tip={words.text(open() ? 'ui.mixer.close' : 'ui.mixer.open')}
						aria-label={words.text('ui.mixer.sound')}
						aria-pressed={open() ? 'true' : 'false'}
					>
						<Glyph name={muted() ? 'muted' : 'sound'} size={20} />
					</Button>
				}
			>
				<section aria-label={words.text('ui.mixer.label')}>
					<Label class='mb-2 flex items-center gap-2'>
						<Toggle on={muted()} onValue={toggleMute} />
						{words.text('ui.mixer.allOff')}
					</Label>
					<For each={['master', ...BUSES] as const}>
						{(bus) => (
							<Volume label={words.text(busName(bus))} value={ui.levels()[bus]} onInput={(value) => sounds.setLevel(bus, value)} disabled={muted()} />
						)}
					</For>
					<For each={ownBuses(ui.levels())}>
						{(bus) => (
							<Volume
								label={words.text(sounds.mixer?.label(bus) ?? bus)}
								value={ui.levels()[bus]!}
								onInput={(value) => sounds.setLevel(bus, value)}
								disabled={muted()}
							/>
						)}
					</For>
				</section>
			</Popover>
		</div>
	)
}

function Volume(props: { label: string; value: number; onInput: (value: number) => void; disabled: boolean }) {
	return (
		<Label class={cn('mb-1 grid grid-cols-[72px_1fr] items-center gap-2', { 'opacity-50': props.disabled })}>
			<span>{props.label}</span>
			<Slider min={0} max={100} value={Math.round(props.value * 100)} disabled={props.disabled} onValue={(percent) => props.onInput(percent / 100)} />
		</Label>
	)
}

/**
 * Whether a key casts at the pointer at once, or waits for a click to say where: for a game with abilities to cast
 *
 * @beta
 */
export function QuickCast(props: { client: HudClient; right?: string }) {
	// as the controller has it: the key that switches it, or a game's code, shows too
	const on = () => props.client.ui.quickCast()
	const toggle = () => props.client.controller.setQuickCast(!on())
	const words = useWords()
	return (
		<Button
			variant='face'
			size='square-sm'
			pressed={on()}
			class={cn({ 'opacity-60': !on() })}
			style={placed(props.right)}
			aria-label={words.text('ui.quickCast')}
			tip={words.text(on() ? 'ui.quickCast.on' : 'ui.quickCast.off')}
			aria-pressed={on() ? 'true' : 'false'}
			onClick={toggle}
		>
			<Glyph name='quickCast' size={16} />
		</Button>
	)
}
