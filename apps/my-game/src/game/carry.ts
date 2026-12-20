import type { World } from '@v12-engine/engine'
import { ledger, openLedger } from './systems/ledger'

/**
 * What the campaign carries from one mission to the next besides the heroes (the engine carries those as they are):
 * its own data, `WardenData` (`campaign.md` 3.4), each mission won giving its part (`MissionDef.carry`) and the next
 * reading it as it starts (`context.progress.data`)
 */

/** The campaign's data of Book I: the Ledger's two numbers and what each mission decided */
export interface WardenData {
	/** Aldaren dead, written in the Ledger: every Aldaren mission adds to it */
	named: number
	/** Lives on the other side the player let live when the mission let them not */
	spared: number
	/** I.1: the people brought to the flats, and those the sea took */
	landed: number
	drowned: number
	/** I.2: whether Corvane's clerk was paid, and the fields made */
	taxPaid: boolean
	fields: number
	/** I.3: what was decided of the fields; whether Pell's bird was mended */
	herds: 'fenced' | 'shared' | 'traded' | 'driven'
	pell: boolean
	/** I.4: whether the book of the library was carried out */
	library: boolean
	/** I.5: whether Tomas's men chased the raiders, and whether Cade was taken */
	pursued: boolean
	cade: boolean
	/** I.6: the Queen's gold found on an agent; an agent taken alive */
	proof: boolean
	agentAlive: boolean
	/** I.7: those of either people the flood took; whether Tomas shoved the clerk off the bridge */
	flood: { drowned: number }
	clerkShoved: boolean
	/** I.8: Kesh's witness-fee paid or refused; Garrick dead by Tarin's hand */
	compactFee: 'paid' | 'refused'
	garrick: boolean
	// ---- Book II (`campaign.md` 3.4 and each mission's _Carry_; `book-two.md` §6 "Carry")
	/** II.1: a building of the Reach's past the Compact's line; the new land dyked with Harrow; the boy at the fence; carts paid */
	lineCrossed: boolean
	jointLand: boolean
	fenn: boolean
	tithePaid: number
	/** II.2: what Tarin was told; the rider accused wrongly; the trader seen off */
	wellTruth: boolean
	wrongAccused: boolean
	quill: boolean
	/** II.3: the people the Resolve landed; Vey met; the Ivory's crew taken off and spared */
	resolve: number
	veyMet: boolean
	ivoryCrew: boolean
	/** II.4: the fields the salt took */
	fieldsLost: number
	/** II.5: the agents' map taken; Ysolt brought to the iron */
	agentsMap: boolean
	ysoltIron: boolean
	/** II.6: the clans who swore, a bit each (Harrow 1, Moss 2, Tallow 4, Vesk 8, Redhand 16); Edrin's words; the duel; Vesk's promise */
	moot: number
	mootWords: 'law' | 'dead' | 'future'
	duel: 'won' | 'lost' | 'refused'
	veskPromise: boolean
	/** II.7: the Grain saved; the people taken; those in the light; Tomas */
	harvest: number
	taken: number
	inLight: number
	tomas: 'dead'
	/** II.8: the triage; the names written on the walk; what Edrin said to Caddoc */
	triage: { saved: number; lost: number }
	namesWalk: number
	watchWords: 'yes' | 'notYet'
	/** II.9: the kraals burned and the drops ridden past; the taken recovered; the cattle; the kraals burned */
	watchStain: number
	recovered: number
	cattle: number
	kraalsBurned: number
}

/** The campaign's data as a mission starts with none carried: a first game of it, or free play */
export const NOTHING_CARRIED: Pick<WardenData, 'named' | 'spared'> = { named: 0, spared: 0 }

/** What every mission carries on: the Ledger's two numbers as the mission left them */
export function carryLedger(world: World): Pick<WardenData, 'named' | 'spared'> {
	const { named, spared } = world.state(ledger)
	return { named, spared }
}

/**
 * What every mission starts with of what came before: the Ledger as the last mission left it. For a fresh game of it:
 * a game loaded from a save has it already
 */
export function carriedIn(world: World, data: Partial<WardenData>): void {
	openLedger(world, { named: data.named ?? 0, spared: data.spared ?? 0 })
}

/** What a mission of Book I carries on: the Ledger, and what the mission decided (each mission's own `carry`) */
export type MissionCarry = (world: World) => Partial<WardenData>
