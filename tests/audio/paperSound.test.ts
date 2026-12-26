import { expect, test } from 'vitest'
import { PaperSound } from '../../src/audio/paperSound'

class FakeParam {
  value = 0
  calls: unknown[][] = []
  setTargetAtTime(...args: number[]) { this.calls.push(['target', ...args]) }
  setValueAtTime(...args: number[]) { this.calls.push(['value', ...args]) }
  cancelScheduledValues(...args: number[]) { this.calls.push(['cancel', ...args]) }
}

class FakeBuffer {
  readonly samples: Float32Array
  readonly sampleRate: number
  constructor(length: number, sampleRate: number) {
    this.samples = new Float32Array(length)
    this.sampleRate = sampleRate
  }
  getChannelData() { return this.samples }
}

class FakeContext extends EventTarget {
  state = 'suspended'
  currentTime = 0
  sampleRate = 100
  destination = { name: 'destination' }
  resumes = 0
  suspends = 0
  created = 0
  started: string[] = []
  edges: [from: string, to: string][] = []
  gains = new Map<string, FakeParam>()
  noise = this.node('noise', { buffer: null as FakeBuffer | null, loop: false })
  filter = this.node('filter', { type: 'lowpass', frequency: new FakeParam(), Q: new FakeParam() })
  oscillator = this.node('oscillator', { type: 'sine', frequency: new FakeParam() })
  node<T extends object>(name: string, extra: T) {
    return {
      name,
      connect: <N extends { name: string }>(next: N) => {
        this.edges.push([name, next.name])
        return next
      },
      start: () => { this.started.push(name) },
      ...extra,
    }
  }
  count<T>(node: T) {
    this.created++
    return node
  }
  pathFrom(name: string): string[] {
    return [name, ...this.edges.filter(([from]) => from === name).flatMap(([, to]) => this.pathFrom(to))]
  }
  gainFrom(name: string): FakeParam {
    return this.gains.get(this.pathFrom(name).find((node) => this.gains.has(node))!)!
  }
  createBuffer(_channels: number, length: number, sampleRate: number) { return new FakeBuffer(length, sampleRate) }
  createBufferSource() { return this.count(this.noise) }
  createOscillator() { return this.count(this.oscillator) }
  createBiquadFilter() { return this.count(this.filter) }
  createGain() {
    const gain = new FakeParam()
    gain.value = 1
    const name = `gain${this.gains.size + 1}`
    this.gains.set(name, gain)
    return this.count(this.node(name, { gain }))
  }
  resume() { this.resumes++; return Promise.reject(new Error('操作ではない')) }
  suspend() { this.suspends++; return Promise.reject(new Error('閉じている')) }
  change(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

function setup() {
  const contexts: FakeContext[] = []
  const create = () => {
    contexts.push(new FakeContext())
    return contexts.at(-1) as unknown as AudioContext
  }
  return { sound: new PaperSound(create, () => 0.75), contexts }
}

function running() {
  const { sound, contexts } = setup()
  sound.unlock()
  const [context] = contexts
  context.change('running')
  const rub = context.gainFrom('noise')
  const turn = context.gainFrom('oscillator')
  return { sound, context, rub, turn, frequency: context.filter.frequency }
}

test('最初の操作で 1 つだけ作り、鳴り始めるまで操作のたびに再開を試す', () => {
  const { sound, contexts } = setup()
  sound.update(1, true)
  sound.suspend()
  expect(contexts).toHaveLength(0)
  sound.unlock()
  sound.unlock()
  expect(contexts).toHaveLength(1)
  expect(contexts[0].resumes).toBe(2)
  contexts[0].change('running')
  sound.unlock()
  expect(contexts[0].resumes).toBe(2)
})

test('鳴り始めた時点では、どちらの音量も 0 である', () => {
  const { rub, turn } = running()
  expect([rub.value, turn.value]).toEqual([0, 0])
})

test('こすれる音は、繰り返す雑音を帯域フィルターと音量に通して出力する', () => {
  const { context } = running()
  const { noise, filter } = context
  expect(context.pathFrom('noise')).toEqual(['noise', 'filter', expect.stringMatching('gain'), 'destination'])
  expect(noise.buffer?.sampleRate).toBe(100)
  expect(noise.buffer?.samples).toEqual(new Float32Array(200).fill(0.5))
  expect(noise.loop).toBe(true)
  expect([filter.type, filter.Q.value, filter.frequency.value]).toEqual(['bandpass', 0.7, 900])
  expect(context.started.filter((name) => name === 'noise')).toHaveLength(1)
})

test('回る音は、220 Hz の三角波を音量に通して出力する', () => {
  const { context } = running()
  const { oscillator } = context
  expect(context.pathFrom('oscillator')).toEqual(['oscillator', expect.stringMatching('gain'), 'destination'])
  expect([oscillator.type, oscillator.frequency.value]).toEqual(['triangle', 220])
  expect(context.started.filter((name) => name === 'oscillator')).toHaveLength(1)
})

test('ノードは最初に作ったものを使い続け、鳴らすたびには作らない', () => {
  const { sound, context } = running()
  const { created } = context
  sound.update(1, true)
  context.change('suspended')
  sound.update(2, true)
  expect(context.created).toBe(created)
})

test('速さが変わったときだけ、音量と周波数をなめらかに変える', () => {
  const { sound, context, rub, frequency } = running()
  context.currentTime = 3
  sound.update(2.5, false)
  sound.update(2.5, false)
  sound.update(0, false)
  expect(rub.calls).toEqual([['target', 0.25, 3, 0.03], ['target', 0, 3, 0.03]])
  expect(frequency.calls).toEqual([['target', 3200, 3, 0.03], ['target', 900, 3, 0.03]])
})

test('回る音は、立ち上げてすぐ 0 に戻す', () => {
  const { sound, context, turn } = running()
  context.currentTime = 3
  sound.update(1, false)
  expect(turn.calls).toEqual([])
  sound.update(1, true)
  expect(turn.calls).toEqual([['target', 0.12, 3, 0.002], ['target', 0, 3.008, 0.02]])
})

test('画面を隠すと、音量を 0 にしてから止める', () => {
  const { sound, context, rub, turn } = running()
  sound.update(1, true)
  let atSuspend: unknown[] = []
  context.suspend = () => {
    atSuspend = [rub.calls.at(-1), turn.calls.at(-1)]
    return FakeContext.prototype.suspend.call(context)
  }
  sound.suspend()
  expect(atSuspend).toEqual([['value', 0, 0], ['value', 0, 0]])
  for (const { calls } of [rub, turn]) expect(calls.slice(-2)).toEqual([['cancel', 0], ['value', 0, 0]])
  expect(context.suspends).toBe(1)
})

test.each(['suspended', 'interrupted'])('%s の間は変化をためず、次の操作で再開し、同じ速さでも音量を送り直す', (state) => {
  const { sound, context, rub, turn } = running()
  sound.update(1, false)
  context.change(state)
  expect(rub.calls.at(-1)).toEqual(['value', 0, 0])
  const before = [rub.calls.length, turn.calls.length]
  sound.update(2, true)
  expect([rub.calls.length, turn.calls.length]).toEqual(before)
  sound.unlock()
  expect(context.resumes).toBe(2)
  context.change('running')
  sound.update(1, false)
  expect(rub.calls).toHaveLength(before[0] + 1)
})

test('AudioContext を作れなくても、例外を出さずに音なしで動く', () => {
  const sound = new PaperSound(() => { throw new Error('使えない') }, () => 0.5)
  expect(() => {
    sound.unlock()
    sound.update(1, true)
    sound.suspend()
  }).not.toThrow()
})
