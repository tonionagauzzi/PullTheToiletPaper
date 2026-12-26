import { describe, expect, test } from 'vitest'
import type { Paper, PaperStep, Vec3 } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'

class FakePaper implements Paper {
  settled = true
  wants = 0
  resets = 0
  steps: PaperStep[] = []
  grab(_point: Vec3): void {}
  demand(_hand: Vec3): number { return this.wants }
  advance(step: PaperStep): void { this.steps.push(step) }
  reset(): void { this.resets++ }
}

class StraightPaper extends FakePaper {
  private held = 0
  override grab(at: Vec3): void { this.held = 0.36 - at.y }
  override demand(hand: Vec3): number { return Math.max(0, 0.36 - hand.y - this.held) }
  override advance(step: PaperStep): void { this.held += step.feed }
}

const point: Vec3 = { x: 0, y: 0.3, z: 0.055 }

function start(wants: number) {
  const paper = new FakePaper()
  const session = new Session(paper)
  expect(session.grab(point)).toBe(true)
  paper.wants = wants
  return { paper, session }
}

function finish(wants = 1) {
  const started = start(wants)
  started.session.advance(304)
  expect(started.session.state).toBe('empty')
  return started
}

describe('引く', () => {
  test('最初は止まっていて、つかむと dragging になる', () => {
    const session = new Session(new FakePaper())
    expect(session).toMatchObject({ state: 'ready', remaining: 10, pulled: 0, idle: true })
    session.grab(point)
    expect(session).toMatchObject({ state: 'dragging', idle: false })
    expect(session.grab(point)).toBe(false)
  })

  test('1 刻みに出す長さは 0.033 m まで', () => {
    const { paper, session } = start(1)
    session.advance(1)
    expect(session.pulled).toBeCloseTo(0.033, 10)
    expect(paper.steps[0].feed).toBe(0.033)
    expect(paper.steps[0].remaining).toBeCloseTo(9.967, 10)
  })

  test('指の位置は、1 フレームの刻みの数で前回の位置から補間する', () => {
    const { paper, session } = start(0)
    session.moveHand({ x: 0.04, y: 0.2, z: 0.095 })
    session.advance(4)
    const hands = paper.steps.map((step) => step.hand!)
    expect(hands.map((hand) => hand.x)).toEqual([0.01, 0.02, 0.03, 0.04].map((x) => expect.closeTo(x, 10)))
    expect(hands.map((hand) => hand.y)).toEqual([0.275, 0.25, 0.225, 0.2].map((y) => expect.closeTo(y, 10)))
  })

  test('指を大きく下げると、1 刻みの上限で出続け、指に追いつくまで止まらない', () => {
    const session = new Session(new StraightPaper())
    session.grab(point)
    session.moveHand({ x: 0, y: -0.4, z: 0.178 })
    for (let step = 1; step <= 21; step++) {
      session.advance(1)
      expect(session.pulled).toBeCloseTo(0.033 * step, 10)
    }
    session.advance(5)
    expect(session.pulled).toBeCloseTo(0.7, 10)
  })

  test('大きく下げる操作を繰り返すと、残りがなくなるまで出る', () => {
    const session = new Session(new StraightPaper())
    for (let drag = 1; drag <= 14; drag++) {
      session.grab(point)
      session.moveHand({ x: 0, y: -0.4, z: 0.178 })
      for (let step = 0; step < 30; step++) session.advance(1)
      expect(session.pulled).toBeCloseTo(0.7 * drag, 8)
      session.release(true)
    }
    session.grab(point)
    session.moveHand({ x: 0, y: -0.4, z: 0.178 })
    session.advance(30)
    expect(session).toMatchObject({ state: 'empty', pulled: 10 })
  })

  test.each([1e6, Infinity])('指の位置が %d m 離れても、手はロールから各方向に 0.8 m までに留まる', (far) => {
    const { paper, session } = start(0)
    session.moveHand({ x: far, y: -far, z: far })
    session.advance(1)
    const below = paper.steps.at(-1)!.hand!
    expect(below.x).toBeCloseTo(0.8, 10)
    expect(below.y).toBeCloseTo(-0.44, 10)
    expect(below.z).toBeCloseTo(0.8, 10)
    session.moveHand({ x: -far, y: far, z: -far })
    session.advance(1)
    const above = paper.steps.at(-1)!.hand!
    expect(above.x).toBeCloseTo(-0.8, 10)
    expect(above.y).toBeCloseTo(1.16, 10)
    expect(above.z).toBeCloseTo(-0.8, 10)
  })
})

describe('離す', () => {
  test('1 m/s で離すと約 0.299 m 出て止まり、再びつかめる', () => {
    const { session } = start(1 / 120)
    session.advance(12)
    session.release(false)
    expect(session.state).toBe('coasting')
    session.advance(120)
    expect(session).toMatchObject({ state: 'ready', idle: true })
    expect(session.pulled).toBeCloseTo(0.1 + 0.2988, 3)
    expect(session.grab(point)).toBe(true)
  })

  test('離したときの速さは 2.5 m/s まで', () => {
    const { session } = start(1)
    session.advance(10)
    session.release(false)
    session.advance(180)
    expect(session.pulled).toBeCloseTo(0.33 + 0.9503, 3)
  })

  test('直前の 80 ms の平均を使うので、指を止めてから離すと出ない', () => {
    const halfway = start(1 / 120)
    halfway.session.advance(12)
    halfway.paper.wants = 0
    halfway.session.advance(5)
    halfway.session.release(false)
    halfway.session.advance(120)
    expect(halfway.session.pulled).toBeCloseTo(0.1 + 0.1127, 3)

    const stopped = start(1 / 120)
    stopped.session.advance(12)
    stopped.paper.wants = 0
    stopped.session.advance(10)
    stopped.session.release(false)
    expect(stopped.session.state).toBe('ready')
  })

  test('触れてすぐ離すと、何も出ずに ready へ戻る', () => {
    const { session } = start(1)
    session.release(false)
    session.advance(5)
    expect(session).toMatchObject({ state: 'ready', pulled: 0 })
    expect(session.grab(point)).toBe(true)
  })

  test('取り消されたときは勢いを付けない', () => {
    const { session } = start(1 / 120)
    session.advance(12)
    session.release(true)
    expect(session.state).toBe('ready')
  })

  test('勢いの途中でつかむと、勢いは消えて指に従う', () => {
    const { paper, session } = start(1 / 120)
    session.advance(12)
    session.release(false)
    session.advance(10)
    expect(session.grab(point)).toBe(true)
    paper.wants = 0
    const before = session.pulled
    session.advance(20)
    expect(session).toMatchObject({ state: 'dragging', pulled: before })
    session.release(false)
    expect(session.state).toBe('ready')
  })
})

describe('使い切る', () => {
  test('引く途中で残りが 0 になれば empty になり、ちょうど 10 m で止まる', () => {
    const { session } = start(1)
    session.advance(303)
    expect(session.state).toBe('dragging')
    session.advance(1)
    expect(session).toMatchObject({ state: 'empty', remaining: 0, pulled: 10, idle: false })
  })

  test('勢いの途中で残りが 0 になっても empty になる', () => {
    const { session } = start(1)
    session.advance(300)
    session.release(false)
    expect(session.state).toBe('coasting')
    session.advance(20)
    expect(session).toMatchObject({ state: 'empty', remaining: 0, pulled: 10 })
  })

  test('1.5 秒後にすべて初期値に戻る', () => {
    const { paper, session } = finish()
    session.release(false)
    session.advance(179)
    expect(session.state).toBe('empty')
    session.advance(1)
    expect(session).toMatchObject({ state: 'ready', remaining: 10, pulled: 0, idle: true })
    expect(paper.resets).toBe(1)
  })

  test('empty の間はつかめず、つかんだままの指は紙に渡し続ける', () => {
    const { paper, session } = finish()
    expect(session.grab(point)).toBe(false)
    session.advance(1)
    expect(paper.steps.at(-1)).toMatchObject({ feed: 0, hand: point })
    session.release(false)
    expect(session.state).toBe('empty')
    session.advance(1)
    expect(paper.steps.at(-1)!.hand).toBeNull()
  })

  test('初期化の前から触れていた指では、次の紙を引けない', () => {
    const { session } = finish()
    session.advance(180)
    session.moveHand({ x: 0, y: 0.1, z: 0.055 })
    session.advance(10)
    expect(session).toMatchObject({ state: 'ready', pulled: 0 })
    session.release(false)
    expect(session.state).toBe('ready')
    expect(session.grab(point)).toBe(true)
  })

  test('2 本目のロールも、1 本目と同じ長さで使い切る', () => {
    const { session } = finish()
    session.advance(180)
    session.release(false)
    session.grab(point)
    session.advance(303)
    expect(session.state).toBe('dragging')
    session.advance(1)
    expect(session.state).toBe('empty')
  })
})

test('手つかずなのは、触れていないときと、新しいロールに替わったあとだけ', () => {
  const { paper, session } = start(0)
  expect(session.fresh).toBe(false)
  session.release(false)
  expect(session.fresh).toBe(true)
  session.grab(point)
  paper.wants = 1
  session.advance(10)
  session.release(false)
  expect(session).toMatchObject({ state: 'coasting', fresh: false })
  session.advance(180)
  expect(session).toMatchObject({ state: 'ready', fresh: false })
  session.grab(point)
  session.advance(304)
  expect(session).toMatchObject({ state: 'empty', fresh: false })
  session.advance(180)
  expect(session.fresh).toBe(true)
})
