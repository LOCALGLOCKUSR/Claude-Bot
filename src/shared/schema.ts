import { z } from 'zod'
import { ACCESSORIES, BODIES, COLORS, EYES, MOUTHS } from './avatar'
import { MAX_INSTRUCTIONS, MAX_MESSAGE } from './config'

// The renderer's CSP forbids eval; tell zod not to probe for it.
z.config({ jitless: true })

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]

export const avatarSchema = z.object({
  body: z.enum(keys(BODIES)),
  eyes: z.enum(keys(EYES)),
  mouth: z.enum(keys(MOUTHS)),
  accessory: z.enum(keys(ACCESSORIES)),
  color: z.enum(COLORS),
})
export const modelSchema = z.enum(['sonnet', 'haiku', 'opus'])
export const botInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  role: z.string().trim().max(80),
  instructions: z.string().max(MAX_INSTRUCTIONS),
  model: modelSchema,
  avatar: avatarSchema,
})
export const teamInputSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    managerId: z.string().uuid(),
    memberIds: z.array(z.string().uuid()).min(1).max(6),
  })
  .refine((t) => !t.memberIds.includes(t.managerId) && new Set(t.memberIds).size === t.memberIds.length, 'Membres en double')
export const projectInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  instructions: z.string().max(MAX_INSTRUCTIONS),
  botIds: z.array(z.string().uuid()).max(100),
  teamIds: z.array(z.string().uuid()).max(100),
})
export const sourceKindSchema = z.enum(['file', 'folder'])
export const logoSchema = z.string().max(2_000_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).nullable()
export const botExportSchema = z.object({ format: z.literal('claude-bot/v1'), bot: botInputSchema })
export const idSchema = z.string().uuid()
export const messageSchema = z.string().trim().min(1).max(MAX_MESSAGE)
export const providerSchema = z.enum(['subscription', 'api'])
export const themeSchema = z.enum(['light', 'dark'])
