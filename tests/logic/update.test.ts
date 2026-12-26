import { expect, test } from 'vitest'
import { UpdateGate } from '../../src/logic/update'

test('新しい版がなければ、何もしない', () => {
  const gate = new UpdateGate()
  expect(gate.next(true)).toBe('none')
})

test('手つかずのロールなら、切り替えを 1 回だけ頼み、切り替わったら 1 回だけ再読み込みする', () => {
  const gate = new UpdateGate()
  gate.find()
  expect([gate.next(true), gate.next(true)]).toEqual(['activate', 'none'])
  gate.find()
  expect(gate.next(true)).toBe('none')
  gate.takeOver()
  expect([gate.next(true), gate.next(true)]).toEqual(['reload', 'none'])
  gate.takeOver()
  expect(gate.next(true)).toBe('none')
})

test('遊んでいる間は切り替えも頼まず、手つかずに戻ったら頼む', () => {
  const gate = new UpdateGate()
  gate.find()
  expect(gate.next(false)).toBe('none')
  expect(gate.next(true)).toBe('activate')
})

test('切り替えを頼んだあとにつかまれたら、次に手つかずに戻るまで再読み込みしない', () => {
  const gate = new UpdateGate()
  gate.find()
  gate.next(true)
  gate.takeOver()
  expect(gate.next(false)).toBe('none')
  expect(gate.next(true)).toBe('reload')
})

test('ほかの画面が先に切り替えたときも、手つかずに戻るまで再読み込みしない', () => {
  const gate = new UpdateGate()
  gate.takeOver()
  expect(gate.next(false)).toBe('none')
  expect(gate.next(true)).toBe('reload')
})

test('遊んでいる間に見つかり、ほかの画面が先に切り替えたら、手つかずに戻ったときは切り替えを頼まずに再読み込みする', () => {
  const gate = new UpdateGate()
  gate.find()
  gate.takeOver()
  expect(gate.next(false)).toBe('none')
  expect([gate.next(true), gate.next(true)]).toEqual(['reload', 'none'])
})
