/** Package the Vite production build as both a site and one downloadable file. */
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const text = file => readFile(file, 'utf8')
const data = async (file, mime) => `data:${mime};base64,${(await readFile(file)).toString('base64')}`
const packages = [
  'react', 'react-dom', 'scheduler', 'motion-dom', 'motion-utils', 'framer-motion',
  'lucide-react', 'tailwindcss', '@fontsource-variable/space-grotesk', 'vite',
]
const notices = [await text('LICENSE')]
for (const name of packages) {
  const directory = join('node_modules', name)
  const file = (await readdir(directory)).find(f => /^LICENSE(?:\.md|\.txt)?$/i.test(f))
  if (!file) throw new Error('Missing license for ' + name)
  const { version } = JSON.parse(await text(join(directory, 'package.json')))
  const license = (await text(join(directory, file))).split('# Licenses of bundled dependencies')[0]
  notices.push(`${name} ${version}\n\n${license.trim()}`)
}
const licenses = notices.join('\n\n----------------------------------------\n\n')
await writeFile('dist/licenses.txt', licenses + '\n')

const html = await text('dist/index.html')
const script = html.match(/<script[^>]+src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/)
const sheet = html.match(/<link[^>]+href="\.\/(assets\/[^"]+\.css)"[^>]*>/)
if (!script || !sheet) throw new Error('Unexpected entry file. Check the Vite build output.')
const ghost = await data('dist/ghost.svg', 'image/svg+xml')
const js = (await text(join('dist', script[1]))).replaceAll('./ghost.svg', ghost)
let css = await text(join('dist', sheet[1]))
for (const filename of await readdir('dist/assets')) {
  if (filename.endsWith('.woff2')) {
    css = css.replaceAll('./' + filename, await data(join('dist/assets', filename), 'font/woff2'))
  }
}
// Callback replacements keep dollar-sign sequences in the compiled bundle literal.
const page = html
  .replace(script[0], () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>')
  .replace(sheet[0], () => '<style>' + css + '</style>')
  .replace('./ghost.svg', ghost)
  .replace('</head>', () => '<script type="text/plain" id="licenses">' + licenses + '</script>\n  </head>')
if (page.includes('./ghost.svg') || css.includes('url(./') || /<script [^>]*src=/i.test(page)) {
  throw new Error('Standalone build still references external files')
}
await writeFile('dist/GhostBeat.html', page)
console.log(`Standalone build: dist/GhostBeat.html (${Math.ceil(Buffer.byteLength(page) / 1024)} KiB)`)
