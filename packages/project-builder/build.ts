import { build } from 'esbuild'

await build({
	bundle: true,
	entryPoints: ['./src/index.ts'],
	outfile: './dist/index.mjs',
	platform: 'node',
	format: 'esm',
	banner: {
		// https://github.com/evanw/esbuild/issues/1921
		js: `import { createRequire } from 'module';const require = createRequire(import.meta.url);`,
	},
})
