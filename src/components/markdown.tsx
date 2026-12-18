'use client'

import { useMemo } from 'react'
import { cn } from '@/lib/utils'

/**
 * Small, dependency-free markdown renderer for assistant output.
 * Only a safe subset is supported (headings, lists, bold/italic/code, links,
 * blockquotes, hr). Raw HTML is escaped, never executed.
 */
function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inline(value: string) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\W)\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/(^|\W)_([^_]+)_/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
}

export function markdownToHtml(markdown: string) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const output: string[] = []
  let listType: 'ul' | 'ol' | null = null
  let inCode = false

  const closeList = () => {
    if (listType) {
      output.push(`</${listType}>`)
      listType = null
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()

    if (line.startsWith('```')) {
      closeList()
      if (inCode) {
        output.push('</code></pre>')
        inCode = false
      } else {
        output.push('<pre><code>')
        inCode = true
      }
      continue
    }
    if (inCode) {
      output.push(`${escapeHtml(rawLine)}\n`)
      continue
    }
    if (!line.trim()) {
      closeList()
      continue
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      closeList()
      const level = heading[1].length
      output.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      continue
    }
    if (/^[-*]\s+/.test(line)) {
      if (listType !== 'ul') {
        closeList()
        output.push('<ul>')
        listType = 'ul'
      }
      output.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`)
      continue
    }
    if (/^\d+\.\s+/.test(line)) {
      if (listType !== 'ol') {
        closeList()
        output.push('<ol>')
        listType = 'ol'
      }
      output.push(`<li>${inline(line.replace(/^\d+\.\s+/, ''))}</li>`)
      continue
    }
    if (line.startsWith('>')) {
      closeList()
      output.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`)
      continue
    }
    if (/^---+$/.test(line)) {
      closeList()
      output.push('<hr />')
      continue
    }
    closeList()
    output.push(`<p>${inline(line)}</p>`)
  }
  closeList()
  if (inCode) output.push('</code></pre>')
  return output.join('\n')
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const html = useMemo(() => markdownToHtml(content), [content])
  return <div className={cn('prose-nexus', className)} dangerouslySetInnerHTML={{ __html: html }} />
}
