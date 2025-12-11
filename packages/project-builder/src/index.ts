import os from 'node:os'
import assert from 'node:assert/strict'
import path from 'node:path'
import express from 'express'
import fs from 'node:fs/promises'
import process from 'node:process'
import stream from 'node:stream'
import child_process from 'node:child_process'
import * as tar from 'tar'

const app = express()

const { AUTH_TOKEN, PROJECT_REGISTRY, REGISTRY_USERNAME, REGISTRY_PASSWORD } =
	process.env
assert.ok(AUTH_TOKEN, 'Expected AUTH_TOKEN env variable to be provided')
assert.ok(
	PROJECT_REGISTRY,
	'Expected PROJECT_REGISTRY env variable to be provided',
)
assert.ok(
	REGISTRY_USERNAME,
	'Expected REGISTRY_USERNAME env variable to be provided',
)
assert.ok(
	REGISTRY_PASSWORD,
	'Expected REGISTRY_PASSWORD env variable to be provided',
)

app.use((req, res, next) => {
	const token = req.headers['authorization']?.split(' ')[1]

	if (token !== AUTH_TOKEN) {
		return res.status(403).json({ message: 'Forbidden' })
	}

	return next()
})

app.post('/upload', async (req, res) => {
	const projectName = req.headers['project-name']
	if (projectName == null || Array.isArray(projectName)) {
		return res.status(400).json({ message: 'Missing project-name' })
	}
	await using dir = await fs.mkdtempDisposable(
		path.join(os.tmpdir(), 'builder-'),
	)

	const abortController = new AbortController()
	res.on('close', () => {
		console.log('Aborting...')
		abortController.abort()
	})

	console.log(`Got request, unpacking archive to ${dir.path}`)

	await stream.promises.pipeline(
		req,
		tar.x({
			C: dir.path,
		}),
	)

	const image = `${PROJECT_REGISTRY}/${projectName}:latest`
	console.log(`Starting building ${image}`)

	{
		const buildah = child_process.spawn(
			'buildah',
			['--storage-driver', 'vfs', 'build', '--tag', image],
			{
				cwd: dir.path,
				signal: abortController.signal,
			},
		)

		buildah.stdout.pipe(res, { end: false })
		buildah.stderr.pipe(res, { end: false })
		buildah.stdout.pipe(process.stdout, { end: false })
		buildah.stderr.pipe(process.stderr, { end: false })

		const exitCode = await new Promise<number>((resolve) =>
			buildah.on('close', (c) => resolve(c ?? -100)),
		)
		console.log('Building finished', exitCode, abortController.signal.aborted)
		if (abortController.signal.aborted) {
			return res.end()
		}

		if (exitCode !== 0) {
			return res.end(
				`Exit code: ${exitCode}. Fix the error and try to build the project one more time.\n`,
			)
		}
		res.write('Exit code: 0\n')
	}

	console.log('Pushing image')

	{
		const buildah = child_process.spawn(
			'buildah',
			[
				'--storage-driver',
				'vfs',
				'push',
				'--creds',
				`${REGISTRY_USERNAME}:${REGISTRY_PASSWORD}`,
				image,
			],
			{
				signal: abortController.signal,
			},
		)

		buildah.stdout.pipe(process.stdout, { end: false })
		buildah.stderr.pipe(process.stderr, { end: false })

		const exitCode = await new Promise<number>((resolve) =>
			buildah.on('close', (c) => resolve(c ?? -100)),
		)
		console.log('Pushing finished', exitCode, abortController.signal.aborted)
		if (abortController.signal.aborted) {
			return res.end()
		}

		if (exitCode !== 0) {
			return res.end(
				`'docker push' exit code: ${exitCode}. Failed to push the image to the registry. There's nothing you can do about it. Inform the user about it.\n`,
			)
		}
	}

	return res.end()
})

{
	const port = parseInt(process.env.PORT ?? '0') || 4001
	const host = '0.0.0.0'
	app.listen(port, host, () => {
		console.log(`Project builder server is running on http://${host}:${port}`)
	})
}
