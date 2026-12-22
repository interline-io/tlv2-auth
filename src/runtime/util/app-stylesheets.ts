// The app's own stylesheets, for a page tlv2-auth serves outside the app (the
// sign-in error page), so the page looks like the app without loading it. They
// come from the client build manifest that Nuxt hands modules in its
// `build:manifest` hook: the CSS of the entry chunk, which the app's HTML shell
// links. A dev server has none, since Vite injects CSS from JavaScript there.

interface ManifestChunk {
  isEntry?: boolean
  css?: string[]
}

/** The CSS files of the client build's entry chunks, relative to `app.buildAssetsDir`. */
export function entryStylesheets (manifest: Record<string, ManifestChunk>): string[] {
  const files = new Set<string>()
  for (const chunk of Object.values(manifest)) {
    if (chunk.isEntry) {
      for (const file of chunk.css ?? []) {
        files.add(file)
      }
    }
  }
  return [...files]
}

export interface AppAssetPaths {
  baseURL?: string
  buildAssetsDir?: string
  cdnURL?: string
}

/**
 * A build asset's URL, as Nuxt's buildAssetsURL makes it: the CDN URL, else the
 * base URL, then `buildAssetsDir`, then the file.
 */
export function buildAssetUrl (file: string, app: AppAssetPaths): string {
  const base = (app.cdnURL || app.baseURL || '/').replace(/\/+$/, '')
  const dir = (app.buildAssetsDir ?? '/_nuxt/').replace(/^\/+|\/+$/g, '')
  return `${base}/${[dir, file.replace(/^\/+/, '')].filter(Boolean).join('/')}`
}
