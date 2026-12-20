import { For, Show } from 'solid-js'
import { type ModelSetupModel, SETUP_ANIMATIONS } from '#editor/editor/modelSetupModel'
import { button, chosen, field, heading, note } from '#editor/ui/looks'
import { ModelSetupClips } from './ModelSetupClips'
import { Button, Checkbox, cn, filterBy, Label, Select, Slider, TextField } from '@v12-engine/client/kit'

/*
 * The Set up dialog's animations and skeleton (design review D18): which clip is each animation, played (the first
 * look, E2E plan AN6); its stride and where the blow lands; its bones shown and one marked (each folded by the dialog).
 * What it does is the model's
 */

const control = `${button} px-2 py-1`
const input = `${field} cursor-text`
const label = 'grid gap-0.5'

/**
 * The attack's timing as bars, under the attack's Hit at (GF6): the clip as it was made with its blow marked, and the
 * type's attack at the speed it starts with: the windup to the blow (`damagePoint`), the recovery after it where it has
 * one, the period to the next swing. On one scale, the longest of them the whole width
 */
function AttackBars(props: { timing: { swing: number; period: number; recovery: number }; length: number; hitAt: number }) {
	const whole = () => Math.max(props.timing.period, props.length, 0.01)
	const part = (seconds: number) => `${(Math.min(seconds, whole()) / whole()) * 100}%`
	const bar = 'relative h-2 rounded-sm bg-[#fff1]'
	return (
		<div class='grid gap-1' data-setup-attack-bars>
			<div class='flex items-center gap-1' data-tip='The attack clip as it was made, its blow (Hit at) marked'>
				<span class='min-w-[78px] text-muted-foreground'>Clip</span>
				<div class={`${bar} flex-1`}>
					<div class='absolute inset-y-0 left-0 rounded-sm bg-[#8ab4f855]' style={{ width: part(props.length) }} data-setup-bar='clip' />
					<div class='absolute inset-y-[-2px] w-0.5 bg-[#f8f8f8]' style={{ left: part(props.length * props.hitAt) }} data-setup-bar='hit' />
				</div>
				<span class='min-w-[44px] text-right'>{props.length.toFixed(2)} s</span>
			</div>
			<div class='flex items-center gap-1' data-tip='The windup: from the start of the swing to the blow (its damage point)'>
				<span class='min-w-[78px] text-muted-foreground'>Windup</span>
				<div class={`${bar} flex-1`}>
					<div class='absolute inset-y-0 left-0 rounded-sm bg-[#f0a04b]' style={{ width: part(props.timing.swing) }} data-setup-bar='windup' />
				</div>
				<span class='min-w-[44px] text-right'>{props.timing.swing.toFixed(2)} s</span>
			</div>
			<Show when={props.timing.recovery > 0}>
				<div class='flex items-center gap-1' data-tip='The recovery: held after the blow, its orders waiting'>
					<span class='min-w-[78px] text-muted-foreground'>Recovery</span>
					<div class={`${bar} flex-1`}>
						<div
							class='absolute inset-y-0 rounded-sm bg-[#e06c75]'
							style={{ left: part(props.timing.swing), width: part(props.timing.recovery) }}
							data-setup-bar='recovery'
						/>
					</div>
					<span class='min-w-[44px] text-right'>{props.timing.recovery.toFixed(2)} s</span>
				</div>
			</Show>
			<div class='flex items-center gap-1' data-tip='The period: from one swing to the next, at the attack speed it starts with'>
				<span class='min-w-[78px] text-muted-foreground'>Period</span>
				<div class={`${bar} flex-1`}>
					<div class='absolute inset-y-0 left-0 rounded-sm bg-[#98c379]' style={{ width: part(props.timing.period) }} data-setup-bar='period' />
				</div>
				<span class='min-w-[44px] text-right'>{props.timing.period.toFixed(2)} s</span>
			</div>
		</div>
	)
}

/**
 * The Set up dialog's clips by what they are played for, and the import of another file's
 *
 * @internal
 */
export function ModelSetupMotion(props: {
	model: ModelSetupModel
	/** Opens the Animation panel at this model and a clip: its keys, marks, loops and blends are edited there */
	openAnimation: (clip: string | undefined) => void
}) {
	const { clips, clip, playing, play, setClip, staged } = props.model
	return (
		<>
			<div class='flex items-center gap-1'>
				<h3 class={`${heading} flex-1`}>Clips</h3>
				<Button
					variant='bare'
					class='text-[12px] text-accent hover:underline'
					onClick={() => props.openAnimation(clip('attack') ?? clip('idle') ?? clips()[0])}
					tip='The Animation panel, at this model and its attack clip: the clips’ keys on a timeline, bones posed with the gizmo, marks, loops, blends. This dialog closes'
					data-setup-animation-link
				>
					Edit in the Animation panel ›
				</Button>
			</div>
			<Show
				when={!staged() || clips().length || SETUP_ANIMATIONS.some(({ kind }) => clip(kind))}
				fallback={<p class={note}>This file has no clips of its own. It can stand as a building or scenery, or take another file’s below</p>}
			>
				<div class='grid gap-x-3 gap-y-1 @sm:grid-cols-2' data-setup-roles>
					<For each={SETUP_ANIMATIONS}>
						{({ kind, label: name, hint }) => (
							<div class='flex min-w-0 items-center gap-1' data-tip={hint}>
								<span class='w-[66px] shrink-0 truncate text-muted-foreground'>{name}</span>
								<Select
									searchable
									size='sm'
									class='min-w-0 flex-1'
									value={clip(kind) ?? ''}
									none='None'
									options={[...clips().map((name) => ({ value: name, label: name }))]}
									onValue={(value) => setClip(kind, value)}
								/>
								<Button variant='bare' class={cn(control, { [chosen]: playing() === kind })} onClick={() => play(kind)} tip='Play it'>
									▶
								</Button>
							</div>
						)}
					</For>
				</div>
			</Show>

			<ModelSetupClips imports={props.model.imports} />
		</>
	)
}

/**
 * The Set up dialog's stride and where the blow lands, against the attack's timing
 *
 * @internal
 */
export function ModelSetupTiming(props: { model: ModelSetupModel }) {
	const { model, speed, setStride, setHitAt, hitAt, attackLength, attackTiming, damagePointFromClip, fitClipToAttack } = props.model
	return (
		<>
			<Label class={label} data-tip='How far it gets in a second with the walk played as it was made. Right when the feet keep to the ground'>
				<span>
					Stride {model().stride?.toFixed(2) ?? 'not set'} · it moves {speed()} a second
				</span>
				<Slider show={false} min={0.2} max={12} step={0.05} value={model().stride ?? speed()} onValue={setStride} />
			</Label>
			<Label
				class={label}
				data-tip='How far into the attack the blow lands, the attack clip’s hit mark (on the Animation panel’s ruler too): the picture holds there'
			>
				<span>Hit at {Math.round(hitAt() * 100)}%</span>
				<Slider show={false} min={0} max={1} step={0.01} value={hitAt()} onValue={setHitAt} />
			</Label>
			<Show when={attackTiming()}>{(timing) => <AttackBars timing={timing()} length={attackLength()} hitAt={hitAt()} />}</Show>
			<Show when={attackTiming()}>
				<div class='flex flex-wrap gap-1'>
					<Button
						variant='bare'
						class={control}
						disabled={!attackLength()}
						data-setup-damage-point
						tip="The attack's damage point where the clip, played as it was made, lands its blow. Written into the game's data.json, as the Data panel keeps it"
						onClick={() => void damagePointFromClip()}
					>
						Set damage point from the clip
					</Button>
					<Button
						variant='bare'
						class={control}
						disabled={!attackLength()}
						data-setup-fit-clip
						tip="The clip's blow (Hit at) where the attack's windup ends, the clip played as it was made. Save writes it into looks.json"
						onClick={fitClipToAttack}
					>
						Fit the clip to the attack
					</Button>
				</div>
			</Show>
		</>
	)
}

/**
 * The Set up dialog's skeleton: its bones shown, one marked
 *
 * @internal
 */
export function ModelSetupBones(props: { model: ModelSetupModel }) {
	const { bones, showBones, bonesShown, bone, pickBone, boneSearch, setBoneSearch } = props.model
	return (
		<>
			<Show
				when={bones().length}
				fallback={
					<p class={note}>
						No skeleton: the file has no bones, so it plays no walk or attack. It can still stand as a building or scenery. To give a character one,
						rig it in Blender or Mixamo and export it to GLB again
					</p>
				}
			>
				<Label class='flex items-center gap-1'>
					<Checkbox checked={showBones()} onValue={bonesShown} />
					<span>Show its {bones().length} bones, over the model</span>
				</Label>
				<TextField
					variant='bare'
					class={input}
					placeholder='Find a bone'
					value={boneSearch()}
					onInput={(e) => setBoneSearch(e.currentTarget.value)}
				/>
				<div class='max-h-48 overflow-y-auto bg-[#0004] py-0.5'>
					<For each={filterBy(bones(), boneSearch(), (b) => b.name)}>
						{(b) => (
							<Button
								variant='bare'
								class={cn('block w-full truncate px-1 text-left hover:bg-[#fff1]', { [chosen]: bone() === b.name })}
								style={{ 'padding-left': `${4 + (boneSearch() ? 0 : b.depth * 10)}px` }}
								tip={`${b.name}: click to mark it on the model`}
								onClick={() => pickBone(b.name)}
							>
								{b.name}
							</Button>
						)}
					</For>
				</div>
			</Show>
		</>
	)
}
