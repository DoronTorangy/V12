import { createSignal } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { GeneratorForm, type GeneratorFormState } from '@v12-engine/client/hud'
import { Button, Dialog } from '@v12-engine/client/kit'
import { overLeaving } from './Lingering'

/**
 * New map from a generator (world plan G2): the game's generator (`Rules.generator`) in its form
 * (`GeneratorForm`: the size, players, symmetry, seed and its parameters, with a preview of the map it makes); Make
 * opens it as a new map, which keeps how it was made (Map › Regenerate). In code: `editor.generate(options)`,
 * `editor.openGenerated(options)`, `editor.regenerate(seed)`
 */
export function GenerateMap(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const generator = props.client.generator
	/** What the dialog was set to last, for the next time it opens in this editor: the size, players, symmetry and parameters */
	const last = props.client.shared('generate.last', undefined)
	const [state, setState] = createSignal<GeneratorFormState>()
	const make = () => {
		const now = state()
		if (!now) return
		const { options } = now
		last.set({ width: options.width, depth: options.depth, players: options.players, symmetry: options.symmetry, params: { ...options.params } })
		// the map shown is the one made: of these options exactly, unless they changed since
		const shown = now.made && !now.making ? now.made.map : undefined
		void props.client.openGenerated(options, shown).then((opened) => opened && props.close())
	}
	// made once: the dialog reads what is in it more than once
	const form = generator && (
		<GeneratorForm
			rules={props.client.options.rules}
			generator={generator}
			generate={(options) => props.client.generate(options)}
			picture={(map) => props.client.pictureOf(map, 256, { doodads: true })}
			modelTriangles={(model) => props.client.doodads.modelTriangles(model)}
			initial={last.get()}
			onState={setState}
		/>
	)
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='New map from a generator'
			size='lg'
			onClose={props.close}
			footer={
				<>
					<Button onClick={props.close}>Cancel</Button>
					<Button variant='primary' disabled={!state()?.made} onClick={make} data-generate-make data-autofocus>
						Make
					</Button>
				</>
			}
		>
			{form}
		</Dialog>
	)
}
