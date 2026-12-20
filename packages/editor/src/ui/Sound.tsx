import { createRoot, createSelector, createSignal } from 'solid-js'
import { Button, cn } from '@v12-engine/client/kit'
import { Slider } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton } from './shared'

/*
 * The sound heard in the editor: one at a time, from Content or the Assets panel, by its address. Played, paused,
 * stopped and moved through from its controls, which follow where it is as it plays
 */

const [current, setCurrent] = createSignal<string>()
const [paused, setPaused] = createSignal(false)
const [time, setTime] = createSignal(0)
const [length, setLength] = createSignal(0)
/**
 * Only the controls of the sound playing hear of where it is: not every one of a list, at every frame. The page's for
 * as long as it is open, as the one sound playing is: under a root of its own, not made outside of any
 */
const isCurrent = createRoot(() => createSelector(current))
let audio: HTMLAudioElement | undefined
let frame = 0

/** Where it is, at every frame while it plays: for the thumb of its slider to move smoothly */
function follow(): void {
	cancelAnimationFrame(frame)
	const step = () => {
		if (!audio) return
		setTime(audio.currentTime)
		if (!audio.paused) frame = requestAnimationFrame(step)
	}
	frame = requestAnimationFrame(step)
}

/** The sound heard: played, paused, stopped and moved through, by its address */
export const sound = {
	/** Whether a sound is the one heard now, playing or paused */
	is: (url: string): boolean => isCurrent(url),
	playing: (url: string): boolean => isCurrent(url) && !paused(),
	/** Plays a sound from where it is (the start, for another one than the one heard), at `at` seconds when said */
	play(url: string, at?: number): void {
		if (current() !== url || !audio) {
			sound.stop()
			const playing = new Audio(url)
			audio = playing
			setCurrent(url)
			playing.onloadedmetadata = () => {
				if (audio !== playing) return
				setLength(playing.duration)
				if (at !== undefined) playing.currentTime = at
			}
			playing.onended = () => audio === playing && sound.stop()
		} else if (at !== undefined) audio.currentTime = at
		setPaused(false)
		audio.play().then(follow, () => sound.stop())
	},
	pause(): void {
		audio?.pause()
		setPaused(true)
	},
	stop(): void {
		cancelAnimationFrame(frame)
		audio?.pause()
		audio = undefined
		setCurrent(undefined)
		setPaused(false)
		setTime(0)
		setLength(0)
	},
	/** Goes to a point of the sound heard, or starts a sound there */
	seek(url: string, at: number): void {
		if (current() !== url || !audio) return sound.play(url, at)
		audio.currentTime = at
		setTime(at)
	}
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/**
 * A sound's controls: play and pause, stop, and a slider to move through it, with where it is and how long it is
 * unless `compact`. A press on them goes no further (the tile they are on is not picked)
 */
export function SoundControls(props: { url: string; compact?: boolean; class?: string }) {
	const mine = () => sound.is(props.url)
	return (
		<div
			class={cn('flex min-w-0 items-center gap-0.5', { 'flex-wrap justify-center': props.compact }, props.class)}
			data-sound-controls
			onClick={(event) => event.stopPropagation()}
			onPointerDown={(event) => event.stopPropagation()}
			onDblClick={(event) => event.stopPropagation()}
		>
			<Button
				variant='bare'
				class={cn(iconButton, 'size-6', { 'text-accent': sound.playing(props.url) })}
				aria-label={sound.playing(props.url) ? 'Pause' : 'Play'}
				tip={sound.playing(props.url) ? 'Pause' : 'Play'}
				data-sound-play
				onClick={() => (sound.playing(props.url) ? sound.pause() : sound.play(props.url))}
			>
				<Icon name={sound.playing(props.url) ? 'pause' : 'play'} size={13} />
			</Button>
			<Button variant='bare' class={cn(iconButton, 'size-6')} aria-label='Stop' tip='Stop' disabled={!mine()} onClick={() => sound.stop()}>
				<Icon name='stop' size={12} />
			</Button>
			<Slider
				class={cn(
					'min-w-0 flex-1 px-1 [&>span]:w-auto! [&>span]:font-mono [&>span]:text-[11px] [&>span]:whitespace-nowrap',
					// on a tile: the whole width, over its buttons
					props.compact ? 'order-first basis-full' : '[&>span]:min-w-[84px] [&>span]:text-right'
				)}
				aria-label='Where in the sound'
				min={0}
				max={mine() && length() > 0 ? length() : 1}
				step={0.01}
				value={mine() ? time() : 0}
				show={props.compact ? false : (at) => (mine() && length() > 0 ? `${clock(at)} / ${clock(length())}` : '0:00')}
				onValue={(at) => (mine() ? sound.seek(props.url, at) : undefined)}
				onCommit={(at) => sound.seek(props.url, at)}
			/>
		</div>
	)
}
