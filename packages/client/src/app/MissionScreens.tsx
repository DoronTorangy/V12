import { For, onCleanup, onMount, Show, useContext } from 'solid-js'
import type { MixerFile } from '#client/client/AppMixer'
import { AppContext } from './appContext'
import { missionTime } from '#client/ui/hud/format'
import { Button, Panel, Text } from '#client/ui/kit/index'
import { menuEntry } from '#client/ui/kit/classes'
import { useWords } from '#client/ui/words'

/*
 * The screens between a campaign's missions (campaign plan CP4): the briefing before one (its words, a picture, a
 * voice read out, what it asks), and the debrief after one won (its words, how it went, a rating). Each goes on with
 * a button, Enter, or back to the campaign with Escape
 */

/**
 * What a mission's briefing screen is given (`MissionDef.briefing`): the mission, its words, what it asks, and its
 * picture and voice as files
 *
 * @beta
 */
export interface BriefingProps {
	/** The id of the campaign the mission is in */
	campaign: string
	/** The id of the mission being briefed */
	mission: string
	/** The briefing's words, shown on the screen */
	text: string
	/** The file of its picture */
	picture?: string
	/** The file of its voice, read out as it opens */
	voice?: string
	/** What the mission asks, one line each; none shown when left out */
	objectives?: readonly string[]
	/** Starts the mission; run by the begin button and the Enter key */
	begin: () => void
	/** Goes back to the campaign's menu; run by the back button and the Escape key */
	back: () => void
}

/**
 * What a mission's debrief screen is given (`MissionDef.debrief`): the mission, its words, how long it took, the
 * player's stats, a rating of one to three, and where it goes on to
 *
 * @beta
 */
export interface DebriefProps {
	/** The id of the campaign the mission is in */
	campaign: string
	/** The id of the mission that was won */
	mission: string
	/** The debrief's words; none shown when left out */
	text?: string
	/** How long the mission took, in seconds of game time */
	seconds: number
	/** The player's stats, each with its id, shown name and value */
	stats: readonly { id: string; name: string; value: number }[]
	/** The mission's rating of one to three; none shown when left out */
	rating?: 1 | 2 | 3
	/** The words of the way on: the next mission's name, or the campaign won */
	next: string
	/** Goes on to the next mission or ends the campaign; run by the button and the Enter key */
	goOn: () => void
	/** Goes back to the campaign's menu; run by the button and the Escape key */
	back: () => void
}

/** Enter goes on, Escape goes back, while the screen is shown */
function useKeys(goOn: () => void, back: () => void): void {
	const keys = (event: KeyboardEvent) => {
		if (event.key === 'Enter') goOn()
		else if (event.key === 'Escape') back()
		else return
		event.preventDefault()
	}
	onMount(() => window.addEventListener('keydown', keys))
	onCleanup(() => window.removeEventListener('keydown', keys))
}

/**
 * A mission's briefing: its name, its picture, its words and what it asks, its voice read out; Begin, or back to the
 * campaign
 *
 * @beta
 */
export function BriefingScreen(props: BriefingProps) {
	useKeys(props.begin, props.back)
	const words = useWords()
	// through the app's mixer: on the voice bus, the music going down under it
	const { runtime } = useContext(AppContext)
	let left = false
	let voice: MixerFile | undefined
	onMount(() => {
		if (!props.voice) return
		void runtime.mixer().then((mixer) => {
			if (!left) voice = mixer.playFile(props.voice!)
		})
	})
	onCleanup(() => {
		left = true
		voice?.stop()
	})
	return (
		<main class='grid h-full place-content-center justify-items-center gap-5 bg-panel-deep px-6' data-scene='briefing' data-vg>
			<Text kind='note'>{words.text(props.campaign)}</Text>
			<h1 class='font-display text-[40px] leading-none font-bold text-accent'>{words.text(props.mission)}</h1>
			<Show when={props.picture}>
				<img class='max-h-[34vh] w-[560px] max-w-full rounded-panel object-cover' src={props.picture} alt='' data-briefing-picture />
			</Show>
			<Panel class='grid w-[560px] max-w-full gap-3 px-5 py-4'>
				<p class='text-[16px] leading-relaxed whitespace-pre-line' data-briefing-text>
					{words.text(props.text)}
				</p>
				<Show when={props.objectives?.length}>
					<div class='grid gap-1' data-briefing-objectives>
						<Text kind='heading'>{words.text('ui.briefing.objectives')}</Text>
						<For each={props.objectives}>{(objective) => <p class='text-[15px]'>· {words.text(objective)}</p>}</For>
					</div>
				</Show>
			</Panel>
			<div class='flex items-center gap-2'>
				<Button variant='bare' class={`${menuEntry} px-8 py-2.5`} onClick={props.begin} data-briefing-begin>
					{words.text('ui.briefing.begin')}
				</Button>
				<Button onClick={props.back}>{words.text('ui.campaign.menu')}</Button>
			</div>
		</main>
	)
}

/**
 * A mission won: its name, how long it took, its words, a rating in stars, the player's stats; on to the next, or back
 * to the campaign
 *
 * @beta
 */
export function DebriefScreen(props: DebriefProps) {
	useKeys(props.goOn, props.back)
	const words = useWords()
	return (
		<main class='grid h-full place-content-center justify-items-center gap-5 bg-panel-deep px-6' data-scene='debrief' data-vg>
			<Text kind='note'>{words.text('ui.debrief.won', { campaign: words.text(props.campaign) })}</Text>
			<h1 class='font-display text-[40px] leading-none font-bold text-accent'>{words.text(props.mission)}</h1>
			<Show when={props.rating}>
				{(rating) => (
					<p
						class='text-[30px] tracking-[0.3em] text-accent'
						data-debrief-rating={rating()}
						aria-label={words.text('ui.debrief.rating', { rating: rating() })}
					>
						{'★'.repeat(rating())}
						<span class='text-muted-foreground'>{'☆'.repeat(3 - rating())}</span>
					</p>
				)}
			</Show>
			<Panel class='grid w-[520px] max-w-full gap-3 px-5 py-4'>
				<Show when={props.text}>
					<p class='text-[16px] leading-relaxed whitespace-pre-line' data-debrief-text>
						{words.text(props.text!)}
					</p>
				</Show>
				<div class='grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[15px]' data-debrief-stats>
					<span class='text-muted-foreground'>{words.text('ui.debrief.time')}</span>
					<span class='text-end tabular-nums'>{missionTime(props.seconds)}</span>
					<For each={props.stats}>
						{(stat) => (
							<>
								<span class='text-muted-foreground'>{words.text(stat.name)}</span>
								<span class='text-end tabular-nums' data-debrief-stat={stat.id}>
									{stat.value}
								</span>
							</>
						)}
					</For>
				</div>
			</Panel>
			<div class='flex items-center gap-2'>
				<Button variant='bare' class={`${menuEntry} px-8 py-2.5`} onClick={props.goOn} data-debrief-next>
					{props.next}
				</Button>
				<Button onClick={props.back}>{words.text('ui.campaign.menu')}</Button>
			</div>
		</main>
	)
}
