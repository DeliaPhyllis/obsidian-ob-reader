import tseslint from 'typescript-eslint';
import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";
import { globalIgnores } from "eslint/config";

export default tseslint.config(
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: [
						'eslint.config.js',
						'manifest.json'
					]
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json']
			},
		},
	},
	...obsidianmd.configs.recommended,
	// The test files (tests/): Node's test() starts each check by itself and waits for it,
	// so "await" in front of test() isn't needed there.
	{
		files: ["tests/**/*.ts"],
		rules: {
			"@typescript-eslint/no-floating-promises": "off",
		},
	},
	// The scripts (scripts/) run by hand in a terminal, with Node, not in Obsidian.
	// So Node's own names (process, Buffer) are there, and the console is how they talk.
	{
		files: ["scripts/**/*.ts"],
		languageOptions: {
			globals: {
				...globals.node,
			},
		},
		rules: {
			"no-console": "off",
		},
	},
	globalIgnores([
		"node_modules",
		"dist",
		"esbuild.config.mjs",
		"eslint.config.js",
		"version-bump.mjs",
		"versions.json",
		"main.js",
		// Stage 2a: foliate-js, someone else's code, copied in (src/vendor/foliate-js/FOLIATE-CHANGES.md).
		// We don't check or change its style; src/books/foliate.ts is the only file that talks to it.
		"src/vendor",
	]),
);
