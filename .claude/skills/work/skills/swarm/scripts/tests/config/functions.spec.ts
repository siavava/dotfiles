import { afterAll, expect, test } from 'bun:test'
import { existsSync, writeFileSync } from 'node:fs'

import { makeFolder, removeFolder } from '@skills/common/testing'

import { loadConfig, namesOf, openConfig, useRepo, wordsOf } from '#config'

import { makeFixture } from '../support/fixture.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

test('a space divides build output, but not the name of a section', () => {
  expect(wordsOf(['dist build', ' target '])).toEqual(['dist', 'build', 'target'])
  expect(namesOf(['Test plan', ' Why ', ''])).toEqual(['Test plan', 'Why'])
})

test('openConfig and useRepo make their folders', () => {
  const fixture = makeFixture(root)
  const before = process.env.SWARM_CONFIG
  process.env.SWARM_CONFIG = `${root}/notes/swarm.json`
  writeFileSync(process.env.SWARM_CONFIG, JSON.stringify(fixture))

  try {
    const loaded = loadConfig()
    expect(existsSync(fixture.scratch)).toBe(false)
    expect(openConfig()).toEqual(loaded)
    expect(existsSync(fixture.scratch)).toBe(true)

    const repo = useRepo(loaded, 'api')
    expect(repo.messages).toBe(`${fixture.state}/msgs/api`)
    expect(existsSync(repo.messages)).toBe(true)
    expect(repo.base).toBe('main')
    expect(() => useRepo(loaded, 'constructor'))
      .toThrow('config: no repository "constructor" in the configuration')
  } finally {
    if (before === undefined) {
      delete process.env.SWARM_CONFIG
    } else {
      process.env.SWARM_CONFIG = before
    }
  }
})
