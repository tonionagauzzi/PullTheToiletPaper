export function formatLength(pulled: number): string {
  return `${(Math.floor(pulled * 10) / 10).toFixed(1)} m`
}

export function createLengthLabel(element: { textContent: string | null }): { update(pulled: number): void } {
  let shown: string | null = null
  return {
    update(pulled) {
      const text = formatLength(pulled)
      if (text === shown) return
      shown = text
      element.textContent = text
    },
  }
}
