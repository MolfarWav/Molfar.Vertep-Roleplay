import { DEFAULT_AVATAR, cn } from '@/lib/utils'
import type { Character } from '@/lib/types'

/** A chat's portrait: the card's, or for a group a collage of its members (violet ring). `size` is a side in pixels;
 *  'fill' takes the width it is given and stays square (a cover on the Chats shelf). */
export function ChatAvatar({ owner, members, size }: { owner: Character | undefined; members: Character[]; size: number | 'fill' }) {
  const fill = size === 'fill'
  const box = fill ? 'aspect-square w-full rounded-lg' : 'shrink-0 rounded-md'
  const style = fill ? undefined : { width: size, height: size }
  if (owner?.isGroup && members.length > 0 && !owner.group?.avatar) {
    const shown = members.slice(0, 3)
    return (
      <span
        className={cn('grid gap-px overflow-hidden bg-group ring-2 ring-group/80', box, shown.length > 1 ? 'grid-cols-2' : 'grid-cols-1', shown.length === 3 && 'grid-rows-2')}
        style={style}
        aria-hidden="true"
      >
        {shown.map((m, i) => (
          <img key={m.id} src={m.avatar || DEFAULT_AVATAR} alt="" loading="lazy" className={cn('size-full min-h-0 min-w-0 object-cover', shown.length === 3 && i === 0 && 'row-span-2')} />
        ))}
      </span>
    )
  }
  // the character list may leave big portraits out and send them when a screen asks (wantAvatars)
  if (owner?.avatarLazy) return <span className={cn('block animate-pulse bg-muted', box)} style={style} aria-hidden="true" />
  return (
    <img
      src={owner?.avatar || DEFAULT_AVATAR}
      alt=""
      loading="lazy"
      className={cn('object-cover', box, owner?.isGroup && 'ring-2 ring-group/80')}
      style={style}
    />
  )
}
