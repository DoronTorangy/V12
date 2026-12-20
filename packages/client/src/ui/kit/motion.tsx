import { Presence as Ark, type PresenceProps as ArkPresenceProps } from '@ark-ui/solid/presence'
import { createContext, createEffect, createSignal, For, type JSX, on, splitProps, untrack, useContext } from 'solid-js'
import { cn } from './cn'
import { motion } from './classes'
import type { UiSounds } from '#client/client/uiSounds'

/*
 * Menus that move (UX1): what comes in and goes, what comes in one after another, and one screen going over to the
 * next. Each moves as long as the theme's `--vg-motion` says (the stylesheet's classes, `classes.motion`), so not at all
 * at 0: what goes is then gone at once, and nothing waits on an animation that never runs. A game's own screens, any
 * HTML, take the same classes
 */

/**
 * What a `Presence` is given: whether it is there, how it moves, and what to do when it has gone
 *
 * @beta
 */
export interface PresenceProps extends Omit<ArkPresenceProps, 'present' | 'onExitComplete'> {
	/** Whether it is there: going, it stays until its going is over */
	present: boolean
	/** Its going is over, and it is gone */
	onExitComplete?: () => void
	/** How it comes and goes: faded from a little below (`fade`, when left out), or sliding (`slide`) */
	motion?: 'fade' | 'slide'
}

/**
 * What comes in and goes, Ark's `Presence` with the kit's motion: there while `present`, and kept as it goes until its
 * animation is over (`onExitComplete`), as long as the theme's `--vg-motion` says. Its `data-state` is `open` or `closed`,
 * for a look of its own. Made as it is first there, and taken out once gone
 *
 * @beta
 */
export function Presence(props: PresenceProps) {
	const [own, rest] = splitProps(props, ['motion', 'class'])
	return <Ark lazyMount unmountOnExit {...rest} class={cn(own.motion === 'slide' ? motion.slide : motion.presence, own.class)} />
}

/**
 * What a `Stagger` is given: the attributes of its box, and the delay between its children
 *
 * @beta
 */
export interface StaggerProps extends JSX.HTMLAttributes<HTMLDivElement> {
	/** Milliseconds between one and the next, before `--vg-motion`: 45 when left out */
	step?: number
}

/**
 * What is in it comes in one after another, each a step after the one before (the eighth on all at once): a menu's
 * buttons. A box of its own (`classes.motion.stagger`), laid out as its `class` says
 *
 * @beta
 */
export function Stagger(props: StaggerProps) {
	const [own, rest] = splitProps(props, ['step', 'class', 'style'])
	return (
		<div
			{...rest}
			class={cn(motion.stagger, own.class)}
			style={{ ...(own.step !== undefined && { '--vg-stagger': `${own.step}ms` }), ...(own.style as JSX.CSSProperties | undefined) }}
		/>
	)
}

/**
 * What a `ScreenTransition` is given: the screen shown, how it moves, and how to draw a screen of a key
 *
 * @beta
 */
export interface ScreenTransitionProps<K> {
	/** The screen shown, by a key of the caller's: another key, and the one before goes as this one comes */
	screen: K
	/** How: sliding over (`slide`, when left out), faded (`fade`), or at once (`cut`) */
	motion?: 'slide' | 'fade' | 'cut'
	/** For the box both are in, one over the other while one goes */
	class?: string
	/** The screen of a key */
	children: (screen: K) => JSX.Element
}

/**
 * One screen going over to the next within a scene (a menu's pages, a campaign's chapters): the one before kept as it
 * goes, out of reach (`inert`), the next coming in over it in the same place. A scene coming in over the one before is
 * the app's (`SceneTransition`)
 *
 * @beta
 */
export function ScreenTransition<K>(props: ScreenTransitionProps<K>) {
	const [shown, setShown] = createSignal<K[]>([untrack(() => props.screen)])
	let box!: HTMLDivElement
	createEffect(
		on(
			() => props.screen,
			(screen) => {
				// at once where nothing moves: no frame of the one before left (a page without the client's stylesheet has no motion said)
				if (props.motion === 'cut' || !(movement(box) > 0)) return setShown([screen])
				if (!shown().includes(screen)) setShown([...shown(), screen])
			},
			{ defer: true }
		)
	)
	const gone = (screen: K) => setShown(shown().filter((each) => each === props.screen || each !== screen))
	return (
		<div ref={box} class={cn('grid', props.class)} data-screen-transition>
			<For each={shown()}>
				{(screen) => (
					<Presence
						present={props.screen === screen}
						lazyMount={false}
						motion={props.motion === 'fade' ? 'fade' : 'slide'}
						class='min-w-0 [grid-area:1/1]'
						inert={props.screen !== screen}
						data-screen-going={props.screen === screen ? undefined : ''}
						onExitComplete={() => gone(screen)}
					>
						{props.children(screen)}
					</Presence>
				)}
			</For>
		</div>
	)
}

/**
 * How much the interface moves where an element is (the theme's `--vg-motion`, the player's setting and the system's
 * over it): `NaN` where the client's stylesheet is not on the page
 *
 * @beta
 */
export function movement(element: Element): number {
	return parseFloat(getComputedStyle(element).getPropertyValue('--vg-motion'))
}

/**
 * What plays a sound of the interface where it is (`useUiSound`): the app's screens and a game's HUD each give one
 *
 * @beta
 */
export const UiSoundContext = createContext<(sound: keyof UiSounds) => void>()

/**
 * Plays a sound of the interface, as the screen it is on has them (`UiSounds`): nothing where none is given
 *
 * @beta
 */
export function useUiSound(): (sound: keyof UiSounds) => void {
	const play = useContext(UiSoundContext)
	return (sound) => play?.(sound)
}

/**
 * The sounds of the buttons in a box, as its handlers: `hover` as the pointer comes onto one, `press` as one is pressed
 * (by the pointer or the keyboard). The page's own events, not Solid's: a press that takes the box away is still heard
 *
 * @internal
 */
export function buttonSounds(play: (sound: keyof UiSounds) => void): {
	'on:pointerover': (event: PointerEvent) => void
	'on:click': (event: MouseEvent) => void
} {
	const button = (target: EventTarget | null) => (target instanceof Element ? target.closest('button:not(:disabled)') : null)
	return {
		'on:pointerover': (event) => {
			const over = button(event.target)
			if (over && !(event.relatedTarget instanceof Node && over.contains(event.relatedTarget))) play('hover')
		},
		'on:click': (event) => void (button(event.target) && play('press'))
	}
}
