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

const broken = `    // ── Bullet / list marker ─────────────────────────────────────────────────
    const bullet = pPr ? parseBullet(pPr, defRPr, themeColors, themeData) : null;

    // Spacing
    const spcBef = g1(pPr, 'spcBef');
    const spcAft = g1(pPr, 'spcAft');
    const lnSpc = g1(pPr, 'lnSpc');
    const defRPr = g1(pPr, 'defRPr');`

const fixed = `    // Paragraph default run properties must be read before bullet parsing.
    // The renderer uses these properties while resolving bullet formatting.
    const defRPr = g1(pPr, 'defRPr');

    // ── Bullet / list marker ─────────────────────────────────────────────────
    const bullet = pPr ? parseBullet(pPr, defRPr, themeColors, themeData) : null;

    // Spacing
    const spcBef = g1(pPr, 'spcBef');
    const spcAft = g1(pPr, 'spcAft');
    const lnSpc = g1(pPr, 'lnSpc');`

if (source.includes(fixed)) {
  console.log('pptx-browser compatibility patch already applied.')
} else if (source.includes(broken)) {
  await writeFile(rendererPath, source.replace(broken, fixed), 'utf8')
  console.log('Applied pptx-browser paragraph-rendering compatibility patch.')
} else {
  throw new Error('Could not safely apply pptx-browser patch: expected source pattern not found.')
}
