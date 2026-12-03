import { copyFile } from 'node:fs/promises'

// Render serves 404.html for direct requests to client-side React Router paths.
// Reuse Vite's built index so the app can boot on refresh/deep links.
await copyFile(new URL('../dist/index.html', import.meta.url), new URL('../dist/404.html', import.meta.url))
