import { Cases, type Case } from './pr-cases.ts'

const cases = new Cases('ready')
const { swarm } = cases

const READY: Case[] = [
  {
    name: 'ready: the order of the file',
    args: ['ready', cases.watchFile],
    code: 0,
    has: ['!! the package waits for: A1', 'free: '],
    set: () => swarm.write(
      'watch.txt',
      'READY\napi#5 five checks=2\napi#1 one checks=2\napi#2  two\nNOT READY\n- api#1 one: no',
    ),
  },
  {
    name: 'ready: an unknown repository and no slug',
    args: ['ready', cases.watchFile],
    code: 0,
    has: ["STOP: '' is not a slug", 'no repository "web"'],
    set: () => swarm.write('watch.txt', 'web#5 five checks=2\napi#1 \napi#1 one'),
  },
  {
    name: 'ready: nothing shared',
    args: ['ready', cases.watchFile],
    code: 0,
    has: ['HTTP 502', 'the open pull requests are not known'],
    set: () => {
      swarm.write('watch.txt', 'api#1 one checks=2\napi#2 two checks=2\n')
      cases.broken('pr list')()
    },
  },
  {
    name: 'ready: no row',
    args: ['ready', cases.watchFile],
    code: 0,
    set: () => swarm.write('watch.txt', 'none\n'),
  },
  {
    name: 'ready: no file',
    args: ['ready', cases.watchFile],
    code: 2,
    has: ['# usage: '],
  },
]

cases.describe('the other commands', READY)
