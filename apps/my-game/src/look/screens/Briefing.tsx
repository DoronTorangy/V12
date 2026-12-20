import type { BriefingProps, DebriefProps } from '@v12-engine/client/app'
import { applyTokens, themeNamed } from '@v12-engine/client/kit'
import { For, onCleanup, onMount, Show } from 'solid-js'
import { Button, THEME } from '../ui'

/*
 * The screens between the missions (`book-two.md` §7b, T53), the game's in the client's place (`CampaignDef.screens`):
 * the briefing as a page of parchment with the mission's picture framed at its top, the words, the objectives each with
 * a brass seal (an open one for what is optional), and Begin; the debrief with three seals pressed for the stars, the
 * mission's line, the Ledger's two numbers and the time, and the way on. Enter goes on, Escape goes back, as the
 * client's do
 */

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

/** A file of the game's under `public/` */
const fileOf = (path: string) => `${import.meta.env?.BASE_URL ?? '/'}${path}`

/** Whether an objective is optional: the design's words say so */
const optional = (objective: string) => /\boptional\b/i.test(objective)

/** The room behind a screen: dark, warm, the picture faint in it; in the look's theme, the menus' being the page's */
export function Room(props: { picture?: string; children: unknown; transparent?: boolean }) {
	return (
		<div
			class={`wd absolute inset-0 grid place-items-center overflow-hidden ${props.transparent ? 'pointer-events-none' : 'bg-[#050506]'}`}
			data-look='warden'
			ref={(element) => applyTokens(element, themeNamed(THEME))}
		>
			<Show when={props.picture}>
				<img class='absolute inset-0 size-full scale-110 object-cover opacity-25 blur-[6px]' src={props.picture} alt='' />
			</Show>
			<div
				class={`absolute inset-0 ${props.transparent ? 'bg-[radial-gradient(ellipse_at_50%_45%,transparent_40%,rgba(5,5,6,.7)_100%)]' : 'bg-[radial-gradient(ellipse_at_50%_45%,transparent_0%,#050506_80%)]'}`}
			/>
			<Show when={props.transparent} fallback={<div class='relative max-h-[94vh] overflow-y-auto'>{props.children as never}</div>}>
				{props.children as never}
			</Show>
		</div>
	)
}

/** The mission's scene for its briefing (`public/images/loading/`), where its picture is the menu's card */
const sceneOf = (picture: string | undefined) => picture?.replace('/missions/', '/loading/')

/** The briefing: the page, the picture, the words, the objectives, Begin */
export function Briefing(props: BriefingProps) {
	useKeys(props.begin, props.back)
	return (
		<Room picture={sceneOf(props.picture)}>
			<div class='wd-frame-parchment grid w-[min(860px,92vw)] gap-3 px-4 py-2 text-[#2e2213]' data-briefing>
				<Show when={sceneOf(props.picture)}>
					<div class='wd-frame-button-framed aspect-[24/7] overflow-hidden'>
						<img class='size-full object-cover' src={sceneOf(props.picture)} alt='' />
					</div>
				</Show>
				<div class='grid gap-0.5'>
					<div class='wd-display text-[12px] tracking-[0.28em] text-[#6a4618] uppercase'>{props.campaign}</div>
					<h1 class='wd-display m-0 text-[34px] leading-tight font-bold'>{props.mission}</h1>
				</div>
				<p class='m-0 text-[16px] leading-snug italic'>{props.text}</p>
				<Show when={props.objectives?.length}>
					<ul class='m-0 grid list-none gap-2 p-0' data-objectives>
						<For each={props.objectives}>
							{(objective) => (
								<li class='flex items-start gap-3 text-[15px] leading-snug'>
									<img class='mt-[-3px] size-6 shrink-0' src={fileOf(`images/ui/${optional(objective) ? 'sealOpen' : 'seal'}.svg`)} alt='' />
									<span class={optional(objective) ? 'text-[#5a4630]' : ''}>{objective}</span>
								</li>
							)}
						</For>
					</ul>
				</Show>
				<div class='mt-1 flex items-center justify-between'>
					<Button onClick={props.back}>Back</Button>
					<Button framed size='lg' onClick={props.begin}>
						Begin
					</Button>
				</div>
			</div>
		</Room>
	)
}

/** Seconds as the debrief says them: 12:05 */
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** The debrief: the seals of the stars, the line, the Ledger, the way on */
export function Debrief(props: DebriefProps) {
	useKeys(props.goOn, props.back)
	const stat = (id: string) => props.stats.find((each) => each.id === id)?.value
	const stars = () => props.rating ?? 1
	return (
		<Room>
			<div class='wd-frame-parchment grid w-[min(720px,92vw)] justify-items-center gap-4 px-4 py-4 text-center text-[#2e2213]' data-debrief>
				<div class='wd-display text-[13px] tracking-[0.28em] text-[#6a4618] uppercase'>{props.campaign}</div>
				<h1 class='wd-display m-0 text-[38px] leading-tight font-bold'>{props.mission}</h1>
				<div class='flex gap-4' data-stars={stars()}>
					<For each={[1, 2, 3]}>
						{(at) => (
							<img
								class='wd-seal size-14'
								style={{ 'animation-delay': `${at * 0.35}s` }}
								src={fileOf(`images/ui/${at <= stars() ? 'seal' : 'sealOpen'}.svg`)}
								alt=''
								data-star={at <= stars() ? 'won' : 'not'}
							/>
						)}
					</For>
				</div>
				<Show when={props.text}>
					<p class='m-0 max-w-[56ch] text-[19px] leading-relaxed italic'>{props.text}</p>
				</Show>
				<div class='wd-display flex gap-8 text-[15px] text-[#5a4630]' data-ledger>
					<span>Named · {stat('warden.named') ?? 0}</span>
					<span>Spared · {stat('warden.spared') ?? 0}</span>
					<span>{time(props.seconds)}</span>
				</div>
				<div class='mt-1 flex w-full items-center justify-between'>
					<Button onClick={props.back}>Menu</Button>
					<Button framed size='lg' onClick={props.goOn}>
						{props.next}
					</Button>
				</div>
			</div>
		</Room>
	)
}
