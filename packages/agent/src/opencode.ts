import { createOpencode, type McpRemoteConfig } from '@opencode-ai/sdk'
import {
	LLM_API_BASE_URL,
	LLM_API_KEY,
	LLM_MODEL_NAME,
	MCP_URLS,
} from './variables'
import util from 'node:util'

export const OPENCODE_PROVIDER_NAME = 'cloud.ru'

const { client: opencode } = await createOpencode({
	config: {
		mcp: Object.fromEntries(
			MCP_URLS.map((url, i): [string, McpRemoteConfig] => [
				`mcp-${i}`,
				{
					type: 'remote',
					url,
					enabled: true,
				},
			]),
		),
		provider: {
			[OPENCODE_PROVIDER_NAME]: {
				npm: '@ai-sdk/openai-compatible',
				options: {
					baseURL: LLM_API_BASE_URL,
					apiKey: LLM_API_KEY,
				},
				models: {
					[LLM_MODEL_NAME]: {},
				},
			},
		},
	},
})

export { opencode }
;(async () => {
	const events = await opencode.event.subscribe()
	for await (const event of events.stream) {
		console.log(
			'---------- Event:',
			event.type,
			util.inspect(event.properties, { depth: 123 }),
		)
	}
})()
