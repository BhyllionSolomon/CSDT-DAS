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

// Fix a temporal-dead-zone error: paragraph defaults must exist before
// parseBullet() receives them.
const brokenDeclaration = `    // ── Bullet / list marker ─────────────────────────────────────────────────
    const bullet = pPr ? parseBullet(pPr, defRPr, themeColors, themeData) : null;

    // Spacing
    const spcBef = g1(pPr, 'spcBef');
    const spcAft = g1(pPr, 'spcAft');
    const lnSpc = g1(pPr, 'lnSpc');
    const defRPr = g1(pPr, 'defRPr');`

const fixedDeclaration = `    // Paragraph default run properties must be read before bullet parsing.
    const defRPr = g1(pPr, 'defRPr');

    // ── Bullet / list marker ─────────────────────────────────────────────────
    const bullet = pPr ? parseBullet(pPr, defRPr, themeColors, themeData) : null;

    // Spacing
    const spcBef = g1(pPr, 'spcBef');
    const spcAft = g1(pPr, 'spcAft');
    const lnSpc = g1(pPr, 'lnSpc');`

if (source.includes(brokenDeclaration)) {
  source = source.replace(brokenDeclaration, fixedDeclaration)
  console.log('Fixed pptx-browser paragraph default declaration order.')
} else if (!source.includes(fixedDeclaration)) {
  throw new Error('Could not safely apply paragraph declaration fix: expected source pattern not found.')
}

// getRunColorInherited() already returns a CSS colour string. Passing that
// string to colorToCss(), which expects an {r,g,b,a} object, creates an invalid
// CSS value. Canvas then keeps its previous fillStyle, making text disappear
// or inherit an unrelated dark shape colour.
const brokenColor = "        ctx.fillStyle = c ? colorToCss(c) : '#000000';"
const fixedColor = "        ctx.fillStyle = c || '#000000';"

if (source.includes(brokenColor)) {
  source = source.replace(brokenColor, fixedColor)
  console.log('Fixed PowerPoint text run CSS colour assignment.')
} else if (!source.includes(fixedColor)) {
  throw new Error('Could not safely apply text colour fix: expected source pattern not found.')
}

await writeFile(rendererPath, source, 'utf8')
console.log('pptx-browser compatibility patches are applied.')
