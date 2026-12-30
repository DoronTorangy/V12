/**
 * Units told from the land they stand on (`GameView.units.standOut`): as much light on them on every map, and an edge of
 * light round them. A land lit so that its ground can be seen bleaches who stands on it, and one in the dark hides them:
 * on the first they get less of its light, on the second more. On what moves (a model with clips), not on buildings and
 * trees. A film shows its people in the light of its own scene: it is off while one plays.
 *
 * It lives in the block of numbers each material of a model has on the card (`shaders.ts`), written as the model is read,
 * as the land's light changes and as a film begins and ends: nothing a frame.
 */
import { MODEL_RIM_AT } from './shaders'

/** A material's block of numbers, and what sends it to the card (`Uniforms`) */
interface Block {
	readonly data: Float32Array
	write(): void
}
/** What is written of a block: its colour (red, green, blue) as it was made, and its edge of light (`rimOf`) in play and in a film */
interface Kept {
	colour: Float32Array
	play: ArrayLike<number>
	film: ArrayLike<number>
}

/** No edge of light: black, and any power above 0 */
const NO_RIM = [0, 0, 0, 1]
/** How far the land's light is turned down or up at most, and by what steps: a day that goes by writes the blocks now and then, not every frame */
const LEAST = 0.4
const MOST = 2
const STEP = 0.02

export class StandOut {
	private readonly blocks = new Map<Block, Kept>()
	private filming = false
	private share = 1

	/** `light`: how much falls on them in the sun, the land's own where left out; `rim`: the edge of light as a block has it (`rimOf`) */
	constructor(
		private readonly light?: number,
		private readonly rim?: readonly number[]
	) {}

	/** A material of what moves, `rimmed` where its own look gives it an edge of light, which it keeps. Until it is disposed of */
	add(block: Block, rimmed: boolean): { dispose(): void } {
		const own = rimmed ? block.data.slice(MODEL_RIM_AT, MODEL_RIM_AT + 4) : NO_RIM
		this.blocks.set(block, { colour: block.data.slice(0, 3), play: rimmed ? own : (this.rim ?? NO_RIM), film: own })
		this.lay(block)
		return { dispose: () => void this.blocks.delete(block) }
	}

	/** A film has the camera, or gives it back */
	set film(on: boolean) {
		if (on === this.filming) return
		this.filming = on
		this.layAll()
	}

	/** How much light the land gives what faces its sun, 1 a colour as it is painted */
	set land(given: number) {
		if (this.light === undefined || given <= 0) return
		const share = Math.round(Math.min(Math.max(this.light / given, LEAST), MOST) / STEP) * STEP
		if (share === this.share) return
		this.share = share
		if (!this.filming) this.layAll()
	}

	private layAll(): void {
		for (const block of this.blocks.keys()) this.lay(block)
	}

	private lay(block: Block): void {
		const { colour, play, film } = this.blocks.get(block)!
		for (let i = 0; i < 3; i++) block.data[i] = colour[i] * (this.filming ? 1 : this.share)
		block.data.set(this.filming ? film : play, MODEL_RIM_AT)
		block.write()
	}
}
