import { EFFORTS, MODELS } from '../../shared/config'
import type { BotInput } from '../../shared/types'

type Choice = Pick<BotInput, 'model' | 'effort'>

export function ModelPicker({ value, onChange }: { value: Choice; onChange: (patch: Partial<Choice>) => void }) {
  return (
    <div className="flex gap-2">
      <label className="flex flex-1 flex-col gap-1">Modèle
        <select className="field" value={value.model} onChange={(e) => onChange({ model: e.target.value as Choice['model'] })}>
          {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label} ({m.hint})</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">Effort
        <select className="field" value={value.effort ?? ''} onChange={(e) => onChange({ effort: (e.target.value || undefined) as Choice['effort'] })}>
          <option value="">Par défaut</option>
          {EFFORTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </label>
    </div>
  )
}
