import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const sources = {
  seed: 'scripts/seed/seed.ndjson',
  context: 'scripts/context/vertex-search.ndjson',
  ingest: 'scripts/ingest/videos.ndjson',
}

const [task, mode] = process.argv.slice(2)
const dataset = process.env.SANITY_STUDIO_DATASET?.trim()
const projectId = process.env.SANITY_STUDIO_PROJECT_ID?.trim()

if (!dataset || !projectId || !Object.hasOwn(sources, task)) {
  console.error('Select a supported import and set SANITY_STUDIO_PROJECT_ID and SANITY_STUDIO_DATASET in studio/.env.')
  process.exit(1)
}

const cli = fileURLToPath(new URL('../node_modules/.bin/sanity', import.meta.url))
const args = [
  'dataset', 'import', sources[task], '--project-id', projectId, '--dataset', dataset,
  mode === '--replace' && task !== 'seed' ? '--replace' : '--missing',
]
const result = spawnSync(cli, args, {stdio: 'inherit', shell: process.platform === 'win32'})
if (result.error) console.error(result.error.message)
process.exitCode = result.status ?? 1
