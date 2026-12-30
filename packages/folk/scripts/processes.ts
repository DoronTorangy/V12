/**
 * Work shared out among processes: a script that weighs the races is started again as so many children, each told one job at a time until
 * there are none, or its `seconds` are over. The script calls this once, with what one job is; in a child it only waits for jobs, and never goes on after it
 */
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export async function shareOut<Job, Result>(
	script: string,
	{
		jobs,
		work,
		processes,
		seconds = Infinity,
		told
	}: { jobs: () => Job[]; work: (job: Job) => Promise<Result>; processes: number; seconds?: number; told?: (result: Result) => void }
): Promise<Result[]> {
	if (process.send) {
		process.on('message', (job: Job) => void work(job).then((result) => process.send!(result)))
		return new Promise(() => {})
	}
	const queue = jobs()
	const since = performance.now()
	const results: Result[] = []
	await Promise.all(
		Array.from({ length: Math.min(processes, queue.length) }, () => {
			const child = fork(fileURLToPath(script), process.argv.slice(2), { execArgv: process.execArgv })
			return new Promise<void>((resolve, reject) => {
				const next = () => {
					const job = performance.now() - since < seconds * 1000 ? queue.shift() : undefined
					if (job !== undefined) return void child.send(job as never)
					child.kill()
					resolve()
				}
				child.on('message', (result: Result) => {
					results.push(result)
					told?.(result)
					next()
				})
				child.on('error', reject)
				child.on('exit', (code) => code && reject(new Error(`a process of ${script} ended with ${code}`)))
				next()
			})
		})
	)
	return results
}
