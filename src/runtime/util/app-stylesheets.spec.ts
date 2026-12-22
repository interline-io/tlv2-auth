import { describe, it, expect } from 'vitest'
import { buildAssetUrl, entryStylesheets } from './app-stylesheets'

describe('entryStylesheets', () => {
  it('takes the CSS of the entry chunks only, once each', () => {
    expect(entryStylesheets({
      'node_modules/nuxt/dist/app/entry.js': { isEntry: true, css: ['entry.BurdaGJk.css'] },
      'virtual:nuxt:client-extra.js': { isEntry: true, css: ['entry.BurdaGJk.css', 'extra.x1.css'] },
      'app/layouts/default.vue': { css: ['default.Di8QFvYQ.css'] },
      'app/pages/maps.vue': { isEntry: false, css: ['maps.a1.css'] },
      'entry.BurdaGJk.css': {},
    })).toEqual(['entry.BurdaGJk.css', 'extra.x1.css'])
  })

  it('is empty for a manifest without entry CSS', () => {
    expect(entryStylesheets({})).toEqual([])
    expect(entryStylesheets({ 'entry.js': { isEntry: true } })).toEqual([])
  })
})

describe('buildAssetUrl', () => {
  it.each([
    [{ baseURL: '/', buildAssetsDir: '/_nuxt/' }, '/_nuxt/entry.css'],
    [{}, '/_nuxt/entry.css'],
    [{ baseURL: '/app/', buildAssetsDir: '/_nuxt/' }, '/app/_nuxt/entry.css'],
    [{ baseURL: '/app', buildAssetsDir: '_assets' }, '/app/_assets/entry.css'],
    [{ baseURL: '/', buildAssetsDir: '/_nuxt/', cdnURL: 'https://cdn.example/' }, 'https://cdn.example/_nuxt/entry.css'],
    [{ baseURL: '/app/', buildAssetsDir: '/_nuxt/', cdnURL: 'https://cdn.example/site' }, 'https://cdn.example/site/_nuxt/entry.css'],
    [{ baseURL: '/', buildAssetsDir: '/' }, '/entry.css'],
  ])('builds the URL for %j', (app, expected) => {
    expect(buildAssetUrl('entry.css', app)).toBe(expected)
  })
})
