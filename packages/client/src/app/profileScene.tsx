import { createComponent, For, type JSX, Show } from 'solid-js'
import { type AchievementDef, browserProfile, type PlayerProfile, type ProfileStore } from '#client/client/achievements'
import type { LoadedGame } from '#client/client/game'
import { Button, ScrollArea } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { menuTitle } from '#client/ui/kit/classes'
import { type Scene, type SceneRef } from './types'
import type { Words } from '#client/client/language'
import { useWords } from '#client/ui/words'

/**
 * What a scene of a player's profile is made with (`profileScene`)
 *
 * @beta
 */
export interface ProfileSceneOptions {
	/** The scene's id: `profile` when left out */
	id?: string
	/** What the scene is called in the list of scenes */
	name?: string
	/** The game whose profile it is: its id, and what can be earned in it (`GameView.achievements`) */
	game: Pick<LoadedGame, 'id'> & { view: { achievements?: readonly AchievementDef[] }; rules?: { name?: string } }
	/** Where the profile is kept: this browser's when left out (`browserProfile`) */
	store?: ProfileStore
	/** The way back out: what it says (`Back`), and the scene it goes to (the list of scenes when left out) */
	back?: { label?: string; scene?: SceneRef }
}

/**
 * A scene of a player's profile of a game (campaign plan SH3): what they played (games, wins, time) and its
 * achievements, those earned with when, the rest still to earn
 *
 *     profileScene({ game, back: { scene: home } })
 *
 * @beta
 */
export function profileScene(options: ProfileSceneOptions): Scene {
	return {
		id: options.id ?? 'profile',
		name: options.name ?? 'Profile',
		names: options.back?.scene ? [options.back.scene] : [],
		open(element, { goTo, runtime, render }) {
			// drawn under the app's own, with its words
			return render(element, () =>
				createComponent(ProfileScreen, {
					title: options.game.rules?.name ?? 'ui.profile.title',
					profile: (options.store ?? browserProfile(runtime.storage)).load(options.game.id),
					achievements: options.game.view.achievements ?? [],
					back: { label: options.back?.label ?? 'ui.back', run: () => goTo(options.back?.scene) }
				})
			)
		}
	}
}

/** Minutes, or hours and minutes, of what was played */
const playedFor = (words: Words, seconds: number) => {
	const minutes = Math.round(seconds / 60)
	return minutes < 60
		? words.text('ui.profile.minutes', { minutes })
		: words.text('ui.profile.hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
}

/**
 * The client's screen of a player's profile: what they played, and the achievements
 *
 * @beta
 */
export function ProfileScreen(props: {
	title: string
	profile: PlayerProfile
	achievements: readonly AchievementDef[]
	back: { label: string; run: () => void }
}): JSX.Element {
	const words = useWords()
	const earned = () => props.achievements.filter((def) => props.profile.earned[def.id]).length
	return (
		<ScrollArea class='h-full bg-panel-deep font-text text-foreground'>
			<main class='grid min-h-full place-content-center justify-items-center gap-6 px-6 py-8' data-profile>
				<h1 class={menuTitle}>{words.text(props.title)}</h1>
				<div class='panel grid w-[min(560px,calc(100vw-48px))] grid-cols-3 gap-2 p-4 text-center' data-profile-played>
					<p>
						<span class='block font-display text-[24px] text-accent'>{props.profile.played}</span>
						<span class='text-muted-foreground'>{words.text('ui.profile.games')}</span>
					</p>
					<p>
						<span class='block font-display text-[24px] text-accent'>{props.profile.won}</span>
						<span class='text-muted-foreground'>{words.text('ui.profile.won')}</span>
					</p>
					<p>
						<span class='block font-display text-[24px] text-accent'>{playedFor(words, props.profile.seconds)}</span>
						<span class='text-muted-foreground'>{words.text('ui.profile.played')}</span>
					</p>
				</div>
				<Show when={props.achievements.length}>
					<section class='panel grid w-[min(560px,calc(100vw-48px))] gap-2 p-4' aria-label={words.text('ui.profile.achievements')}>
						<h2 class='font-display text-[15px] tracking-[0.12em] text-accent uppercase'>
							{words.text('ui.profile.achievements.count', { earned: earned(), all: props.achievements.length })}
						</h2>
						<For each={props.achievements}>
							{(def) => {
								const when = props.profile.earned[def.id]
								return (
									<div class={cn('flex items-center gap-3', !when && 'opacity-50')} data-achievement={def.id} data-earned={when ? '' : undefined}>
										<span class='grid size-9 flex-none place-items-center rounded-panel border border-border text-[18px]'>{when ? '★' : '☆'}</span>
										<div class='min-w-0 flex-1'>
											<p class='font-semibold'>{words.text(def.name)}</p>
											<Show when={def.description}>
												<p class='text-[13px] text-muted-foreground'>{words.text(def.description!)}</p>
											</Show>
										</div>
										<Show when={when}>{(at) => <span class='text-[12px] text-muted-foreground'>{new Date(at().at).toLocaleDateString()}</span>}</Show>
									</div>
								)
							}}
						</For>
					</section>
				</Show>
				<Button size='lg' onClick={() => props.back.run()}>
					{words.text(props.back.label)}
				</Button>
			</main>
		</ScrollArea>
	)
}
