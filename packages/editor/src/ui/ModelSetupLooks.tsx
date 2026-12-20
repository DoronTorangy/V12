import { For, Show } from 'solid-js'
import { fromHex, toHex } from '#editor/editor/lookSettings'
import { type ModelSetupModel, TEAM_GRID } from '#editor/editor/modelSetupModel'
import { button, heading, note } from '#editor/ui/looks'
import { Button, Checkbox, ColorField, Label, Slider } from '@v12-engine/client/kit'

/*
 * The Set up dialog's glow, meshes and owner's colour (design review D18): how what it is made to shine glows, the
 * meshes left out, the cells of its picture that take the owner's colour. What it does is the model's
 */

const control = `${button} px-2 py-1`

/**
 * The Set up dialog's glow
 *
 * @internal
 */
export function ModelSetupGlow(props: { model: ModelSetupModel }) {
	const { glow, setGlow } = props.model
	return (
		<>
			<p class={note}>
				What its maker made to shine (a lamp's glass, eyes, a rune) glows past its edges, as much as this says. Nothing else of it glows
			</p>
			<div class='grid gap-1' data-model-glow>
				<Label class='flex items-center gap-1'>
					<Checkbox checked={glow().on} onValue={(on) => setGlow({ on })}>
						It glows
					</Checkbox>
				</Label>
				<Show when={glow().on}>
					<Label class='grid grid-cols-[72px_1fr] items-center gap-1' data-tip='How much by day: 100% as it was made to shine'>
						<span class='text-muted-foreground'>By day</span>
						<Slider min={0} max={4} step={0.05} value={glow().day} onCommit={(day) => setGlow({ day })} />
					</Label>
					<Label
						class='grid grid-cols-[72px_1fr] items-center gap-1'
						data-tip='How much once the lights are fully on: a lamp’s glass 0 by day, 1 at night'
					>
						<span class='text-muted-foreground'>At night</span>
						<Slider min={0} max={4} step={0.05} value={glow().night} onCommit={(night) => setGlow({ night })} />
					</Label>
					<div class='grid grid-cols-[72px_1fr_auto] items-center gap-1' data-tip='Its glow in a colour of its own, times what it is made to shine'>
						<span class='text-muted-foreground'>Colour</span>
						<ColorField value={toHex(glow().color ?? [1, 1, 1])} typed onCommit={(hex) => setGlow({ color: fromHex(hex) })} />
						<Button variant='bare' class={control} disabled={!glow().color} onClick={() => setGlow({ color: undefined })} tip='As it was made'>
							As made
						</Button>
					</div>
				</Show>
			</div>
		</>
	)
}

/**
 * The Set up dialog's meshes left out
 *
 * @internal
 */
export function ModelSetupMeshes(props: { model: ModelSetupModel }) {
	const { model, meshes, showMesh } = props.model
	return (
		<>
			<p class={note}>A character comes with everything it could hold: what is not ticked is left out</p>
			<div class='grid grid-cols-2 gap-x-2'>
				<For each={meshes()}>
					{(mesh) => (
						<Label class='flex items-center gap-1 truncate' data-tip={mesh}>
							<Checkbox checked={!model().hide?.includes(mesh)} onValue={(checked) => showMesh(mesh, checked)} />
							<span class='truncate'>{mesh}</span>
						</Label>
					)}
				</For>
			</div>
		</>
	)
}

/**
 * The Set up dialog's cells of its picture in the owner's colour
 *
 * @internal
 */
export function ModelSetupTeam(props: { model: ModelSetupModel }) {
	const { model, texture, toggleTeam } = props.model
	return (
		<Show when={texture()}>
			{(picture) => (
				<div class='grid content-start gap-1' data-setup-team>
					<h3 class={heading} data-tip='The cells of its picture that take the colour of whoever owns it'>
						Team colour
					</h3>
					<p class={note}>Click the cells that take the owner’s colour</p>
					<div class='relative w-full max-w-[128px] @lg:max-w-[260px]'>
						<img class='block w-full [image-rendering:pixelated]' src={picture().url} alt='' />
						<div
							class='absolute inset-0 grid'
							style={{ 'grid-template-columns': `repeat(${TEAM_GRID[0]}, 1fr)`, 'grid-template-rows': `repeat(${TEAM_GRID[1]}, 1fr)` }}
						>
							<For
								each={Array.from(
									{ length: TEAM_GRID[0] * TEAM_GRID[1] },
									(_, i) => [i % TEAM_GRID[0], Math.floor(i / TEAM_GRID[0])] as [number, number]
								)}
							>
								{(cell) => (
									<Button
										variant='bare'
										class={`border border-[#fff3] ${model().team?.some(([x, y]) => x === cell[0] && y === cell[1]) ? 'bg-[#2659f299]' : 'hover:bg-[#fff2]'}`}
										onClick={() => toggleTeam(cell)}
									/>
								)}
							</For>
						</div>
					</div>
				</div>
			)}
		</Show>
	)
}
