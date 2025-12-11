import { setTimeout as sleep } from 'node:timers/promises'
import path from 'node:path'
import stream from 'node:stream'
import stream_consumers from 'node:stream/consumers'
import * as tar from 'tar'
import { PROJECT_BUILDER_AUTH_TOKEN, PROJECT_BUILDER_URL } from './variables'
import { tool } from '@opencode-ai/plugin'
import { z } from 'zod'

async function withRetry<T>(
	fn: () => Promise<T>,
	retries = 3,
	delay = 3_000,
): Promise<T> {
	let attempt = 0

	while (true) {
		if (++attempt > retries) {
			return await fn()
		}
		try {
			return await fn()
		} catch (e) {
			if (e instanceof DOMException && e.name === 'AbortError') {
				throw e
			}
			await sleep(delay)
		}
	}
}

async function buildProject(projectPath: string, signal: AbortSignal) {
	return await withRetry(async () => {
		console.log('building project', projectPath)
		const tarStream = stream.Readable.from(
			tar.c({ gzip: true, cwd: projectPath }, ['.']),
		)

		// https://github.com/DefinitelyTyped/DefinitelyTyped/discussions/65542
		const tarStreamWeb = stream.Readable.toWeb(
			tarStream,
		) as ReadableStream<Uint8Array>

		const response = await fetch(
			new Request(new URL('/upload', PROJECT_BUILDER_URL), {
				method: 'POST',
				body: tarStreamWeb,
				headers: {
					Authorization: `Bearer ${PROJECT_BUILDER_AUTH_TOKEN}`,
					'project-name': path.basename(projectPath),
				},
				signal,
				// https://github.com/nodejs/node/issues/46221
				// @ts-expect-error https://github.com/microsoft/TypeScript-DOM-lib-generator/issues/1483
				duplex: 'half',
			}),
		)

		if (!response.ok) {
			throw new Error(`Response is not ok (status code: ${response.status})`)
		}
		if (response.body == null) {
			throw new Error(`Response body is null (status code: ${response.status})`)
		}
		const [a, b] = response.body.tee()
		stream.Readable.fromWeb(a as any).pipe(process.stdout, { end: false })
		// https://github.com/DefinitelyTyped/DefinitelyTyped/discussions/65542
		const log = await stream_consumers.text(stream.Readable.fromWeb(b as any))

		if (log.endsWith('Exit code: 0\n')) {
			return 'Success'
		}
		return log
	})
}

export default tool({
	description: 'Builds the project using Dockerfile',
	args: {
		projectPath: z
			.string()
			.describe('Absolute path to the project root directory.'),
	},
	async execute({ projectPath }, context) {
		return await buildProject(projectPath, context.abort)
	},
})
