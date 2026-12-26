import { expect, test } from 'vitest'
import { createLengthLabel, formatLength } from '../../src/hud/lengthLabel'

test.each([
  [0, '0.0 m'],
  [0.0999, '0.0 m'],
  [0.1, '0.1 m'],
  [3.4, '3.4 m'],
  [3.4999, '3.4 m'],
  [9.9999, '9.9 m'],
  [10, '10.0 m'],
])('%d m は「%s」と表示する', (pulled, text) => {
  expect(formatLength(pulled)).toBe(text)
})

test('表示が変わったときだけ書き換える', () => {
  const writes: string[] = []
  const label = createLengthLabel({
    get textContent() { return writes.at(-1) ?? null },
    set textContent(text) { writes.push(text ?? '') },
  })
  for (const pulled of [0, 0.05, 0.12, 0.19, 0]) label.update(pulled)
  expect(writes).toEqual(['0.0 m', '0.1 m', '0.0 m'])
})
