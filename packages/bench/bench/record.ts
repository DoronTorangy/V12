/**
 * A bench's number kept for the baseline check (`npm run baseline`, `scripts/baseline.mjs`): where `BENCH_RECORD`
 * names a file, each number recorded is a line of JSON added to it (`{ name, value, unit }`); else nothing happens and
 * the bench only prints, as it always did
 */
import { appendFileSync } from 'node:fs'

/** Adds `name`'s `value` to the file `BENCH_RECORD` names, where it names one */
export function record(name: string, value: number, unit: 'ms' | 'KB'): void {
	const file = process.env.BENCH_RECORD
	if (file) appendFileSync(file, `${JSON.stringify({ name, value, unit })}\n`)
}
