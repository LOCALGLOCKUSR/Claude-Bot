import { ACCESSORIES, BODIES, bodyPath, EYE_OFFSET, EYES, MOUTHS, rectPath, type Avatar } from '../../shared/avatar'

export type Mood = 'idle' | 'thinking' | 'working' | 'error'

export function AvatarView({ avatar, size = 32, mood = 'idle' }: { avatar: Avatar; size?: number; mood?: Mood }) {
  const eyes = mood === 'thinking' ? 'lines' : mood === 'working' ? 'big' : avatar.eyes
  const mouth = mood === 'thinking' || mood === 'error' ? 'flat' : mood === 'working' ? 'open' : avatar.mouth
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true"
      className={mood === 'thinking' ? 'float' : mood === 'working' ? 'busy' : ''}>
      <path d={bodyPath(BODIES[avatar.body])} fill={mood === 'error' ? '#B9B9B0' : avatar.color} />
      <path d={rectPath(EYES[eyes])} fill="#0B1410" transform={`translate(0 ${EYE_OFFSET[avatar.body] ?? 0})`} />
      <path d={rectPath(MOUTHS[mouth])} fill="#0B1410" />
      <path d={rectPath(ACCESSORIES[avatar.accessory])} fill="#FFD166" />
    </svg>
  )
}

export function Tile({ avatar, size = 40, mood }: { avatar: Avatar; size?: number; mood?: Mood }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-xl bg-[#20231F]" style={{ width: size, height: size }}>
      <AvatarView avatar={avatar} size={Math.round(size * 0.75)} mood={mood} />
    </span>
  )
}
