import { describe, expect, it } from 'vitest'
import { mergeLicenses, packageRoots } from './licenses-plugin.ts'

describe('licenses plugin', () => {
  it('finds each bundled package folder once', () => {
    expect(packageRoots([
      '/x/node_modules/react/index.js',
      '/x/node_modules/react/cjs/react.production.js',
      'C:\\x\\node_modules\\@radix-ui\\react-dialog\\dist\\index.mjs?v=1',
      '/x/node_modules/a/node_modules/b/lib.js',
      '\0vite/preload-helper.js',
      '/x/src/main.tsx',
    ])).toEqual(['/x/node_modules/react', 'C:/x/node_modules/@radix-ui/react-dialog', '/x/node_modules/a/node_modules/b'])
  })

  it('puts the web and app packages in groups and shares identical texts', () => {
    const app = { texts: ['APACHE', 'MIT X'], packages: [{ name: 'tauri', version: '2.0.0', license: 'MIT', text: 1 }] }
    const out = mergeLicenses([
      { name: 'react', version: '19.0.0', license: 'MIT', text: 'MIT X\r\n' },
      { name: 'odd', version: '1.0.0', license: 'ISC', text: null },
    ], app)
    expect(out.texts).toEqual(['APACHE', 'MIT X'])
    expect(out.groups).toEqual([
      { title: 'Web app', packages: [{ name: 'odd', version: '1.0.0', license: 'ISC', text: null }, { name: 'react', version: '19.0.0', license: 'MIT', text: 1 }] },
      { title: 'Android app', packages: app.packages },
    ])
  })
})
