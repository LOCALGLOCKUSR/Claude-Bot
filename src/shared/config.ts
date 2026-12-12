/** Single place for the displayed name (rename here before a public release). */
export const APP_NAME = 'Claude Bot'
export const MAX_INSTRUCTIONS = 8000
export const MAX_MESSAGE = 100_000

export const MODELS = [
  { id: 'sonnet', label: 'Sonnet 5.5', hint: 'équilibré' },
  { id: 'haiku', label: 'Haiku 5.5', hint: 'rapide' },
  { id: 'opus', label: 'Opus 5.5', hint: 'puissant' },
  { id: 'fable', label: 'Fable 5.2', hint: 'selon ton forfait' },
] as const
/** How long the model thinks. None chosen means the model's own default. */
export const EFFORTS = [
  { id: 'low', label: 'Faible' },
  { id: 'medium', label: 'Moyen' },
  { id: 'high', label: 'Élevé' },
  { id: 'xhigh', label: 'Très élevé' },
  { id: 'max', label: 'Maximum' },
] as const
