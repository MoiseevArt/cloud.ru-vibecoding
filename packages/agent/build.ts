import { build } from 'esbuild'

await build({
	bundle: true,
	entryPoints: ['./src/index.ts', './src/build-project.ts'],
	outdir: './dist',
	platform: 'node',
	format: 'esm',
	outExtension: {
		'.js': '.mjs',
	},
	banner: {
		// https://github.com/evanw/esbuild/issues/1921
		js: `import { createRequire } from 'module';const require = createRequire(import.meta.url);`,
	},
})
