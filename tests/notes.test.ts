import { beforeEach, describe, expect, it } from 'vitest'
import { createFolder, createNote, getNote, listFolders, listNotes, updateNote } from '@/lib/services/notes'
import { noteInputSchema } from '@/lib/validation/workspace'
import { createTestUser } from './helpers/factory'

const baseNote = { content: '<p>Body</p>', plainText: 'Body', folderId: null, projectId: null, tags: [], isPinned: false, title: 'Note' }

describe('notes persistence', () => {
  let userId: string
  let otherId: string
  beforeEach(async () => {
    userId = (await createTestUser()).id
    otherId = (await createTestUser()).id
  })

  it('persists rich text and plain text across reloads', async () => {
    const note = await createNote(userId, noteInputSchema.parse({ ...baseNote, title: 'Architecture', content: '<p>Use <strong>Postgres</strong></p>', plainText: 'Use Postgres' }))
    const reloaded = await getNote(userId, note.id)
    expect(reloaded.content).toContain('<strong>Postgres</strong>')
    expect(reloaded.plainText).toBe('Use Postgres')
  })

  it('autosave-style updates persist and bump updatedAt', async () => {
    const note = await createNote(userId, noteInputSchema.parse(baseNote))
    const updated = await updateNote(userId, note.id, { title: 'Renamed', content: '<p>Autosaved</p>', plainText: 'Autosaved' })
    expect(updated.title).toBe('Renamed')
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(note.updatedAt.getTime())
    expect((await getNote(userId, note.id)).plainText).toBe('Autosaved')
  })

  it('searches by title and body, and filters by folder', async () => {
    const folder = await createFolder(userId, { name: 'Research', color: '#10B981' })
    await createNote(userId, noteInputSchema.parse({ ...baseNote, title: 'Market research', folderId: folder.id }))
    await createNote(userId, noteInputSchema.parse({ ...baseNote, title: 'Meeting notes', folderId: null }))

    expect(await listNotes(userId, { search: 'market' })).toHaveLength(1)
    expect(await listNotes(userId, { folderId: folder.id })).toHaveLength(1)
    expect(await listNotes(otherId)).toHaveLength(0)
    expect(await listFolders(otherId)).toHaveLength(0)
  })

  it('refuses cross-user reads and writes', async () => {
    const note = await createNote(userId, noteInputSchema.parse({ ...baseNote, title: 'Private' }))
    await expect(getNote(otherId, note.id)).rejects.toThrow(/not found/i)
    await expect(updateNote(otherId, note.id, { title: 'Hijacked' })).rejects.toThrow(/not found/i)
  })
})
