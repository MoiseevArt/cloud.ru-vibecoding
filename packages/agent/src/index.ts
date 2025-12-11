import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import type { AgentCard } from '@a2a-js/sdk'
import {
	type AgentExecutor,
	DefaultRequestHandler,
	InMemoryTaskStore,
} from '@a2a-js/sdk/server'
import { A2AExpressApp } from '@a2a-js/sdk/server/express'
import { opencode, OPENCODE_PROVIDER_NAME } from './opencode'
import { LLM_MODEL_NAME } from './variables'
import type { SessionPromptData, Session } from '@opencode-ai/sdk'
import util from 'node:util'
import { Agent as undiciAgent, setGlobalDispatcher } from 'undici'

setGlobalDispatcher(
	new undiciAgent({
		headersTimeout: 60 * 60 * 1000,
		bodyTimeout: 60 * 60 * 1000,
		allowH2: true,
	}),
)

const helloAgentCard: AgentCard = {
	name: 'Coding Agent',
	description: 'A powerful coding agent',
	protocolVersion: '0.3.0',
	version: process.env.AGENT_VERSION ?? '0.1.0',
	url: process.env.URL_AGENT ?? 'http://host.containers.internal:4000/',
	skills: [
		{
			id: 'coding',
			name: 'Coding',
			description: 'Write code',
			tags: ['coding'],
		},
	],
	capabilities: {
		streaming: false,
		pushNotifications: false,
	},
	defaultInputModes: ['text'],
	defaultOutputModes: ['text'],
}

const contexts = new Map<
	string,
	{
		projectName: string
		session: Session
	}
>()

const codingAgent: AgentExecutor = {
	async execute(requestContext, eventBus) {
		let context = contexts.get(requestContext.contextId)
		if (context == null) {
			const response = await opencode.session.create()
			if (response.error) {
				throw new Error('Error creating session', { cause: response.error })
			}
			contexts.set(
				requestContext.contextId,
				(context = {
					projectName: `vibecoding-${crypto.randomUUID().slice(0, 6)}`,
					session: response.data,
				}),
			)
		}

		const projectLocation = path.join('/projects', context.projectName)
		await fs.promises.mkdir(projectLocation, { recursive: true })

		const res = await opencode.session.prompt({
			path: { id: context.session.id },
			body: {
				model: {
					providerID: OPENCODE_PROVIDER_NAME,
					modelID: LLM_MODEL_NAME,
				},
				system: `Project name: "${context.projectName}"
Project location: ${projectLocation}
Project URL: https://${context.projectName}.containerapps.ru

You MUST NOT change files outside the project root.

You MUST NOT share the project URL with the user until the project is published at least once. The URL becomes active only after the first publish.


Your goal is to assist low-skilled user in building frontend applications.

You MUST reject all requests to add backend, database, or any other server-side interaction.
Only websites without servers are allowed.

Every project MUST have Dockerfile with nginx running on 80 port in its root. Otherwise build_project tool will fail.

If a user requests a change to the website, you MUST follow these steps:

1. If the user requests invalid or restricted change, reject it and suggest alternatives.
2. Otherwise, perform the requested edits and ensure that the project code is valid.
3. Call the build_project tool.
4. If the build_project tool fails, fix the errors, and call it again, until it builds without errors.
5. Call the publish_project tool to publish project.
6. Report the summary of changes to the user. If the project is published for the first time, you should also provide the project URL and inform the user that the project is now available online at that URL.

Unless explicitly requested otherwise, prefer using React and TypeScript.

NEVER try to run development or preview server or to build the application locally.
You MUST NOT try to build the application locally using docker. You MUST use build_project tool instead.
`,
				parts: requestContext.userMessage.parts
					.map(
						(
							p,
						):
							| NonNullable<SessionPromptData['body']>['parts'][number]
							| null => {
							switch (p.kind) {
								case 'text':
									return {
										type: 'text',
										text: p.text,
									}
								case 'file':
								case 'data':
								// unsupported
							}
							return null
						},
					)
					.filter((p) => p != null),
			},
		})

		console.log(
			'response',
			util.inspect(res.data, { depth: 123, colors: true }),
			util.inspect(res.error, { depth: 123 }),
		)

		const responseText = res
			.data!.parts.map((p) => {
				switch (p.type) {
					case 'text':
						return p.text
				}
				return undefined
			})
			.filter((x) => !!x)
			.join('\n\n')

		eventBus.publish({
			kind: 'message',
			messageId: crypto.randomUUID(),
			role: 'agent',
			parts: [{ kind: 'text', text: responseText }],
			contextId: requestContext.contextId,
		})
		eventBus.finished()
	},
	async cancelTask(taskId, eventBus) {},
}

const requestHandler = new DefaultRequestHandler(
	helloAgentCard,
	new InMemoryTaskStore(),
	codingAgent,
)

const appBuilder = new A2AExpressApp(requestHandler)
const app = express()

app.use((req, res, next) => {
	const start = Date.now()
	const { method, originalUrl } = req

	console.log('>>>> Request:', {
		method,
		url: originalUrl,
		body: req.body,
	})

	const oldSend = res.send
	res.send = function (body) {
		console.log('<<<< Response:', {
			method,
			url: originalUrl,
			statusCode: res.statusCode,
			durationMs: Date.now() - start,
			body,
		})

		return oldSend.call(this, body)
	}

	next()
})

appBuilder.setupRoutes(
	app,
	'',
	[],
	// cloud.ru uses obsolete a2a spec
	helloAgentCard.url.includes('cloud.ru')
		? '.well-known/agent.json'
		: undefined,
)

{
	const port = parseInt(process.env.PORT ?? '0') || 4000
	const host = '0.0.0.0'
	app.listen(port, host, () => {
		console.log(`A2A server is listening on ${host}:${port}`)
	})
}
