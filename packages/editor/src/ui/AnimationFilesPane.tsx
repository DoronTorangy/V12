import { For, Show } from 'solid-js'
import type { AnimationKind } from '@v12-engine/client'
import { Button, Select, TextField } from '@v12-engine/client/kit'
import type { AnimationFilesModel } from '#editor/editor/animationFiles'
import { button, field, heading, note } from '#editor/ui/looks'

/*
 * The Animation panel's animation files (E2E plan AN5), in the timeline's place beside the stage, so what is applied is
 * seen as it plays: the clip picked saved as a file of its own; such a file's bones against the model's in a table,
 * previewed, written to the look or baked. What it does is its model (`createAnimationFiles`)
 */

const control = `${button} px-2 py-1`

const KINDS: { value: AnimationKind; label: string }[] = [
	{ value: 'idle', label: 'Its idle' },
	{ value: 'walk', label: 'Its walk' },
	{ value: 'attack', label: 'Its attack' },
	{ value: 'cast', label: 'Its cast' },
	{ value: 'channel', label: 'Its channel' },
	{ value: 'work', label: 'Its work' },
	{ value: 'death', label: 'Its death' },
	{ value: 'sleep', label: 'Its sleep' }
]

/**
 * Saving a clip as an animation file, and applying one to the model shown
 *
 * @internal
 */
export function AnimationFilesPane(props: { files: AnimationFilesModel; clip: () => string | undefined; type: () => string | undefined }) {
	const f = props.files
	const targets = () => f.targetBones().map((bone) => ({ value: bone.name, label: bone.name }))
	return (
		<div class='h-full min-h-0 space-y-1 overflow-y-auto pr-1 text-[12px]' data-animation-files>
			<div class='flex items-center gap-1'>
				<h3 class={`${heading} flex-1`}>Animation files</h3>
				<Button variant='bare' class={control} onClick={() => void f.toggle(false)} data-animation-files-close>
					Back to the keys
				</Button>
			</div>
			<Show when={f.problem()}>
				<p class='text-[#e9a35b]' data-animation-files-problem>
					{f.problem()}
				</p>
			</Show>
			<div class='flex flex-wrap items-center gap-1'>
				<span class={note}>Save {props.clip() ?? 'a clip'} as</span>
				<TextField
					variant='bare'
					class={`${field} w-[140px] flex-none cursor-text`}
					value={f.name()}
					aria-label='The name of the animation file'
					onInput={(event) => f.setName(event.currentTarget.value)}
					data-animation-files-name
				/>
				<Button
					variant='bare'
					class={`${control} border-accent-line!`}
					disabled={f.working() || !props.clip()}
					tip='The clip as it is, with what was edited, its marks and its loop, with the bones and rest of this model, to animations/<name>.anim.glb. No model owns it'
					onClick={() => void f.save()}
					data-animation-files-save
				>
					Save
				</Button>
				<Button
					variant='bare'
					class={control}
					disabled={f.working()}
					tip='Every clip of the model, each a file under its own name'
					onClick={() => void f.save(true)}
					data-animation-files-save-all
				>
					Save every clip
				</Button>
			</div>
			<div class='flex flex-wrap items-center gap-1'>
				<span class={note}>Apply to this model</span>
				<Select
					searchable
					size='sm'
					wide={false}
					class='w-[220px] flex-none'
					value={f.file() ?? ''}
					none='An animation file'
					options={f.files().map((file) => ({ value: file, label: file }))}
					onValue={(file) => void f.pick(file || undefined)}
					aria-label='The animation file to apply'
					data-animation-files-file
				/>
				<Show when={props.type()}>
					<Select
						size='sm'
						wide={false}
						class='w-[120px] flex-none'
						value={f.as()}
						none='Just a clip'
						options={KINDS}
						onValue={(kind) => f.setAs(kind as AnimationKind | '')}
						aria-label='What the type plays it for'
						data-animation-files-as
					/>
				</Show>
			</div>
			<Show when={f.file() && f.sourceBones().length}>
				<p class={note}>
					{Object.keys(f.bones()).length} of its {f.sourceBones().length} bones on bones of the model. What has none does not move it; a bone of the
					model no bone of the file is stays at its rest. Both are to face the same way as they were made
				</p>
				<div class='flex flex-wrap items-center gap-1'>
					<span class={note}>Names by</span>
					<Select
						size='sm'
						wide={false}
						class='w-[160px] flex-none'
						value={f.preset()}
						none='Their names alone'
						options={f.presets.map((each) => ({ value: each.id, label: each.name }))}
						onValue={f.pickPreset}
					/>
					<Button
						variant='bare'
						class={control}
						disabled={f.working()}
						tip='On the model, as the table says, written nowhere'
						onClick={() => void f.preview()}
						data-animation-files-preview
					>
						Preview
					</Button>
					<Button
						variant='bare'
						class={`${control} border-accent-line!`}
						disabled={f.working() || !props.type()}
						tip={
							props.type()
								? 'Into looks.json for this type: the file, the table and what it plays it for (ModelDef.animationFiles, animations)'
								: 'A look is a unit type’s: pick a unit type under Model, or bake it into the model’s file of clips'
						}
						onClick={() => void f.writeLook()}
						data-animation-files-write
					>
						Write to the look
					</Button>
					<Button
						variant='bare'
						class={control}
						disabled={f.working()}
						tip='A copy on this model’s bones, in its file of clips beside it (<model>.clips.glb): for any model, a type’s or not'
						onClick={() => void f.bake()}
						data-animation-files-bake
					>
						Bake into its clips
					</Button>
				</div>
				<div class='grid gap-0.5 bg-[#0004] p-1' data-animation-files-bones>
					<For each={f.sourceBones()}>
						{(bone) => (
							<div class='flex items-center gap-1' data-animation-files-bone={bone.name}>
								<span class='w-[48%] shrink-0 truncate' style={{ 'padding-left': `${Math.min(bone.depth, 8) * 6}px` }} data-tip={bone.name}>
									{bone.name}
								</span>
								<Select
									searchable
									size='sm'
									class='min-w-0 flex-1'
									value={f.bones()[bone.name] ?? ''}
									none='Not used'
									options={targets()}
									onValue={(value) => f.setBone(bone.name, value)}
								/>
							</div>
						)}
					</For>
				</div>
			</Show>
		</div>
	)
}
