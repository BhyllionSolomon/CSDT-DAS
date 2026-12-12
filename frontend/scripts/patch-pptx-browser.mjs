import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const rendererPath = resolve('node_modules/pptx-browser/src/render.js')
let source
try {
  source = await readFile(rendererPath, 'utf8')
} catch (error) {
  if (error.code === 'ENOENT') {
    console.log('pptx-browser source not present; skipping compatibility patch.')
    process.exit(0)
  }
  throw error
}

// Fix the paragraph default declaration order without depending on surrounding
// comments or formatting, which can differ between package patch releases.
const bulletLine = "    const bullet = pPr ? parseBullet(pPr, defRPr, themeColors, themeData) : null;"
const defaultLine = "    const defRPr = g1(pPr, 'defRPr');"
const bulletAt = source.indexOf(bulletLine)
const defaultAt = source.indexOf(defaultLine)
if (bulletAt < 0) {
  throw new Error('Could not safely locate pptx-browser paragraph bullet parsing.')
}
if (defaultAt > bulletAt) {
  source = source.replace(defaultLine, '')
  const newBulletLine = defaultLine + '\n\n' + bulletLine
  source = source.replace(bulletLine, newBulletLine)
  console.log('Fixed pptx-browser paragraph default declaration order.')
} else if (defaultAt < 0) {
  throw new Error('Could not safely locate pptx-browser paragraph default properties.')
}

// getRunColorInherited() returns a CSS string, not an RGB object. Passing the
// string to colorToCss() produces invalid CSS and leaves Canvas using its prior
// fillStyle, which can make slide text invisible against dark backgrounds.
const brokenColor = "        ctx.fillStyle = c ? colorToCss(c) : '#000000';"
const fixedColor = "        ctx.fillStyle = c || '#000000';"
if (source.includes(brokenColor)) {
  source = source.replace(brokenColor, fixedColor)
  console.log('Fixed PowerPoint text run CSS colour assignment.')
} else if (!source.includes(fixedColor)) {
  throw new Error('Could not safely locate pptx-browser text colour assignment.')
}

await writeFile(rendererPath, source, 'utf8')
console.log('pptx-browser compatibility patches are applied.')
