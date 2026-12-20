import { createComponent, createSignal, For, type JSX, onCleanup, onMount, useContext } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { menuTitle } from '#client/ui/kit/classes'
import { type Scene, type SceneRef } from './types'
import { AppContext } from './appContext'
import { useWords } from '#client/ui/words'

/**
 * A part of the credits: what they did, and who
 *
 * @beta
 */
export interface CreditsSection {
	/** The heading of the part, such as the role or team */
	title: string
	/** The names of the people credited in that part, in scroll order */
	names: string[]
}

/**
 * What a scene of the credits is made with (`creditsScene`)
 *
 * @beta
 */
export interface CreditsSceneOptions {
	/** The scene's id: `credits` when left out */
	id?: string
	/** What the scene is called in the list of scenes */
	name?: string
	/** Over the credits, first in the scroll: `Credits` when left out */
	title?: string
	/** Who made the game, in parts, in the order they scroll */
	sections: CreditsSection[]
	/** A track played while they scroll, again and again (a URL) */
	music?: string
	/** How fast they scroll, in pixels a second: 40 when left out */
	speed?: number
	/** The way back out (Esc too): what it says (`Back`), and the scene it goes to (the list of scenes when left out) */
	back?: { label?: string; scene?: SceneRef }
}

/**
 * A scene of the credits (campaign plan SH1): the game's title and who made it, by parts, scrolling up on the
 * scene's own clock, a track under them; Esc or Back leaves. What a start menu's Credits goes to
 *
 *     creditsScene({ sections: [{ title: 'Design', names: ['Ada'] }], back: { scene: home } })
 *
 * @beta
 */
export function creditsScene(options: CreditsSceneOptions): Scene {
	const id = options.id ?? 'credits'
	return {
		id,
		name: options.name ?? 'Credits',
		names: options.back?.scene ? [options.back.scene] : [],
		open(element, { goTo, render }) {
			// drawn under the app's own, with its words
			return render(element, () =>
				createComponent(CreditsScreen, {
					title: options.title ?? 'ui.credits.title',
					sections: options.sections,
					music: options.music,
					speed: options.speed,
					back: { label: options.back?.label ?? 'ui.back', run: () => goTo(options.back?.scene) }
				})
			)
		}
	}
}

/** The longest step the scroll takes at once, in seconds: a tab out of sight does not jump to the end as it comes back */
const LONGEST_STEP = 0.1

/**
 * The client's screen of the credits: the sections scrolling up from under the screen, on a clock of its own that a
 * frame moves on (`data-credits-at`, seconds), until the last has gone over the top; the way back always there
 *
 * @beta
 */
export function CreditsScreen(props: {
	title: string
	sections: readonly CreditsSection[]
	music?: string
	speed?: number
	back: { label: string; run: () => void }
}): JSX.Element {
	const words = useWords()
	const { runtime } = useContext(AppContext)
	const [at, setAt] = createSignal(0)
	const speed = () => props.speed ?? 40
	let box!: HTMLDivElement
	let roll!: HTMLDivElement
	/** How far it has scrolled: from under the screen until the roll's end has gone over its top */
	const offset = () => Math.min(at() * speed(), (box?.clientHeight ?? 0) + (roll?.scrollHeight ?? 0))
	onMount(() => {
		let last: number | undefined
		let frame = 0
		const step = (now: number) => {
			if (last !== undefined) setAt((seconds) => seconds + Math.min((now - last!) / 1000, LONGEST_STEP))
			last = now
			frame = requestAnimationFrame(step)
		}
		frame = requestAnimationFrame(step)
		const keys = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.preventDefault()
			props.back.run()
		}
		window.addEventListener('keydown', keys)
		// through the app's mixer: crossfaded from what plays and back, on the music bus
		const owner = {}
		const mixer = props.music ? runtime.mixer() : undefined
		void mixer?.then((sound) => sound.setMusic([props.music!], { crossfade: sound.crossfade, owner }))
		onCleanup(() => {
			cancelAnimationFrame(frame)
			window.removeEventListener('keydown', keys)
			void mixer?.then((sound) => sound.letGoMusic(owner))
		})
	})
	return (
		<main class='relative h-full overflow-hidden bg-panel-deep font-text text-foreground' data-credits data-credits-at={at().toFixed(2)}>
			<div class='absolute inset-0 overflow-hidden' ref={box}>
				<div
					class='absolute inset-x-0 top-full grid justify-items-center gap-10 px-6 pb-16 text-center'
					style={{ transform: `translateY(${-offset()}px)` }}
					ref={roll}
					data-credits-roll
				>
					<h1 class={menuTitle}>{words.text(props.title)}</h1>
					<For each={props.sections}>
						{(section) => (
							<section class='grid gap-1.5' data-credits-section={section.title}>
								<h2 class='font-display text-[15px] tracking-[0.12em] text-accent uppercase'>{words.text(section.title)}</h2>
								<For each={section.names}>{(name) => <p class='text-[19px]'>{name}</p>}</For>
							</section>
						)}
					</For>
				</div>
			</div>
			<div class='absolute end-6 bottom-6'>
				<Button onClick={() => props.back.run()} tip={words.text('ui.credits.back')} data-credits-back>
					{words.text(props.back.label)}
				</Button>
			</div>
		</main>
	)
}
