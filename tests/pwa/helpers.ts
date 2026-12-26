import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const DIST = join(import.meta.dirname, '../../dist')

// 設定ファイルから読み込むと、設定の誤りをテストで見つけられなくなる
export const BASE = '/PullTheToiletPaper/'

export function readDist(path: string): string {
  return readFileSync(join(DIST, path), 'utf8')
}

export function distFiles(): string[] {
  return readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(DIST, join(entry.parentPath, entry.name)).split(sep).join('/'))
}

export function attributes(html: string, tag: string): Record<string, string>[] {
  const startTags = html.matchAll(new RegExp(`<${tag}(?=[\\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)>`, 'gi'))
  return Array.from(startTags, ([, source]) => {
    const pairs = source.matchAll(/([^\s"'/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g)
    return Object.fromEntries(
      Array.from(pairs, ([, name, double, single, bare]) => [name, double ?? single ?? bare ?? '']),
    )
  })
}

export function metaContent(html: string, name: string): string | undefined {
  return attributes(html, 'meta').find((meta) => meta.name === name)?.content
}
