import util from 'node:util'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import express from 'express'
import { z } from 'zod'
import { publishContainer } from './api'
import { PROJECT_REGISTRY } from './variables'

const server = new McpServer({
	name: 'project-publisher',
	version: '1.0.0',
})

function imageFromProjectName(projectName: string) {
	return `${PROJECT_REGISTRY}/${projectName}:latest`
}

server.registerTool(
	'publish_project',
	{
		inputSchema: z.object({
			project_name: z.string(),
		}),
	},
	async ({ project_name }) => {
		try {
			await publishContainer(project_name, imageFromProjectName(project_name))
		} catch (e) {
			console.error(util.inspect(e, { depth: 10 }))
			throw e
		}

		return {
			content: [
				{
					type: 'text',
					text: 'Ok',
				},
			],
		}
	},
)

const app = express()

app.post('/mcp', async (req, res) => {
	console.error('Received MCP POST request', req.headers)

	// @ts-expect-error sessionIdGenerator is marked as required, but it actually isn't
	const transport = new StreamableHTTPServerTransport({})
	await server.connect(transport)
	await transport.handleRequest(req, res)
})

{
	const port = parseInt(process.env.PORT ?? '0') || 4002
	const host = '0.0.0.0'
	app.listen(port, host, () => {
		console.log(`MCP server is listening on ${host}:${port}`)
	})
}
