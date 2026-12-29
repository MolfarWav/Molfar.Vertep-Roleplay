import { useState } from 'react'
import { toast } from 'sonner'
import { CircleNotch, Megaphone } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { j } from '@/lib/engine'
import { useT } from '@/hooks/use-t'
import { newsCalls, type NewsReply } from '@/lib/same-news'

/** "Same news, different reaction" (#404): the player writes one piece of news, each unmuted
 *  member answers once with the group's chat model, and the answers stand side by side.
 *  Nothing is saved: it is a check that the members sound different. */
export function SameNews({ groupId, activeMembers }: { groupId: string; activeMembers: number }) {
  const t = useT()
  const [news, setNews] = useState('')
  const [busy, setBusy] = useState(false)
  const [replies, setReplies] = useState<NewsReply[] | null>(null)
  const calls = newsCalls(activeMembers)

  const run = async () => {
    setBusy(true)
    try {
      const r = await j<{ ok?: boolean; replies?: NewsReply[]; error?: string }>('/profile/group-news', {
        method: 'POST',
        body: JSON.stringify({ groupId, news }),
      })
      if (r.ok && r.replies) setReplies(r.replies)
      else toast.error(t('group.gen.failed', { error: r.error ?? 'no answer' }))
    } catch (e) {
      toast.error(t('group.gen.failed', { error: String((e as Error).message ?? e) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2" data-testid="group-same-news">
      <p className="text-xs text-muted-foreground">{t('group.news.hint')}</p>
      <Label htmlFor="group-news-text">{t('group.news.label')}</Label>
      <Textarea
        id="group-news-text"
        rows={3}
        value={news}
        onChange={(e) => setNews(e.target.value)}
        placeholder={t('group.news.placeholder')}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="max-sm:h-10" onClick={() => void run()} disabled={busy || !news.trim() || calls === 0} data-testid="group-same-news-run">
          {busy ? <CircleNotch className="size-3.5 animate-spin" aria-hidden="true" /> : <Megaphone className="size-3.5" aria-hidden="true" />}
          {t('group.news.run')}
        </Button>
        <span className="text-xs text-muted-foreground" data-testid="group-same-news-calls">
          {calls === 0 ? t('group.news.none') : t('group.news.calls', { n: calls })}
          {activeMembers > calls ? ` ${t('group.news.capped', { n: calls })}` : ''}
        </span>
      </div>
      {replies && (
        <div className="grid gap-2 sm:grid-cols-2" aria-live="polite">
          {replies.map((r) => (
            <div key={r.id} className="space-y-1 rounded-lg border border-border bg-card p-2" data-testid={`group-same-news-reply-${r.id}`}>
              <p className="text-sm font-medium">{r.name}</p>
              {r.text
                ? <p className="whitespace-pre-wrap text-sm">{r.text}</p>
                : <p className="text-xs text-destructive">{t('group.news.failed', { error: r.error ?? '' })}</p>}
            </div>
          ))}
        </div>
      )}
      {replies && <p className="text-xs text-muted-foreground">{t('group.news.notSaved')}</p>}
    </div>
  )
}
