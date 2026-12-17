'use server'

import { revalidatePath } from 'next/cache'
import * as noteService from '@/lib/services/notes'
import { folderInputSchema, noteInputSchema } from '@/lib/validation/workspace'
import { z } from 'zod'
import { ok, withUser } from './helpers'

export async function createNoteAction(input: unknown) {
  return withUser(async (user) => {
    const data = noteInputSchema.parse(input)
    const note = await noteService.createNote(user.id, data)
    revalidatePath('/notes')
    revalidatePath('/overview')
    return ok(note)
  })
}

export async function updateNoteAction(id: string, input: unknown) {
  return withUser(async (user) => {
    const data = noteInputSchema.partial().parse(input)
    const note = await noteService.updateNote(user.id, id, data)
    revalidatePath('/notes')
    revalidatePath(`/notes/${id}`)
    return ok(note)
  })
}

export async function deleteNoteAction(id: string) {
  return withUser(async (user) => {
    await noteService.deleteNote(user.id, id)
    revalidatePath('/notes')
    revalidatePath('/overview')
    return ok()
  })
}

export async function togglePinNoteAction(id: string, isPinned: boolean) {
  return withUser(async (user) => {
    const parsed = z.boolean().parse(isPinned)
    const note = await noteService.updateNote(user.id, id, { isPinned: parsed })
    revalidatePath('/notes')
    return ok(note)
  })
}

export async function createFolderAction(input: unknown) {
  return withUser(async (user) => {
    const data = folderInputSchema.parse(input)
    const folder = await noteService.createFolder(user.id, data)
    revalidatePath('/notes')
    return ok(folder)
  })
}

export async function deleteFolderAction(id: string) {
  return withUser(async (user) => {
    await noteService.deleteFolder(user.id, id)
    revalidatePath('/notes')
    return ok()
  })
}
