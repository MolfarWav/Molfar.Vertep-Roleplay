import { useMemo, useState } from 'react'
import { ArrowCounterClockwise, Check, X, CaretDown, CaretRight } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useT, useRelativeTime } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import type { LitChat, LitFact, LitProposal } from './litopys-api'
import { acceptLitProposal, rejectLitProposal, undoLitProposal } from './litopys-api'
import type { TabProps } from './ledger-facts'
import { usePinFlow, WhensLine } from './ledger-facts'
import type { MsgKey } from '@/lib/i18n'

const opKeys: Record<string, MsgKey> = {
  merge: 'lit.op.merge',
  retire: 'lit.op.retire',
  rewrite: 'lit.op.rewrite',
  pin: 'lit.op.pin',
  add: 'lit.op.add',
}

const whyKeys: Record<string, MsgKey> = {
  widens: 'lit.why.widens',
  protected: 'lit.why.protected',
  kind: 'lit.why.kind',
  change: 'lit.why.change',
  belief: 'lit.why.belief',
  contradicts: 'lit.why.contradicts',
}
/** The sentence for a why code; a code this app does not know (a newer plugin) reads as a plain wait. */
export const whyKey = (why: string): MsgKey => whyKeys[why] ?? 'lit.why.other'

const pstatusKeys: Record<string, MsgKey> = {
  pending: 'lit.pstatus.pending',
  accepted: 'lit.pstatus.accepted',
  rejected: 'lit.pstatus.rejected',
  expired: 'lit.pstatus.expired',
}

/** Can the Undo of a proposal applied by itself still be offered. */
export const canUndo = (p: LitProposal | undefined): p is LitProposal => !!p && p.auto === true && p.status === 'accepted'

/** The Undo of a proposal applied by itself: the fact goes back to what it was, unless it changed since. */
export function UndoAuto({ chat, proposal, onChat, onRefresh }: { chat: LitChat; proposal: LitProposal; onChat: (c: LitChat) => void; onRefresh: () => void }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      onChat(await undoLitProposal(chat.chatId, proposal.id))
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      toast.error(msg === 'changed since' ? t('lit.undoChanged') : msg === 'target gone' ? t('lit.targetGone') : msg)
      onRefresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" variant="outline" className="min-h-10 md:min-h-8" disabled={busy} onClick={() => void run()} data-testid="proposal-undo">
      <ArrowCounterClockwise className="size-3.5" aria-hidden="true" />
      {t('lit.undo')}
    </Button>
  )
}

function resolveFacts(chat: LitChat, ids: string[]) {
  return ids.map((id) => chat.facts.find((f) => f.id === id))
}

interface ProposalRowProps {
  chat: LitChat
  proposal: LitProposal
  onChat: (c: LitChat) => void
  onRefresh: () => void
  pin: (fact: LitFact, proposalId?: string) => Promise<void>
  busy: boolean
  setBusy: (v: boolean) => void
}

function ProposalRow({ chat, proposal, onChat, onRefresh, pin, busy, setBusy }: ProposalRowProps) {
  const t = useT()
  const rel = useRelativeTime()
  const targets = resolveFacts(chat, proposal.targets)
  const allMissing = targets.every((f) => !f)

  const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

  const handleAccept = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (proposal.op === 'pin') {
        const target = targets.find((f) => f)
        if (target) await pin(target, proposal.id)
        else {
          toast.error(t('lit.targetGone'))
          onRefresh()
        }
      } else {
        const c = await acceptLitProposal(chat.chatId, proposal.id)
        onChat(c)
      }
    } catch (e) {
      const msg = errText(e)
      if (msg === 'target gone') {
        toast.error(t('lit.targetGone'))
        onRefresh()
      } else toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  const handleReject = async () => {
    if (busy) return
    setBusy(true)
    try {
      const c = await rejectLitProposal(chat.chatId, proposal.id)
      onChat(c)
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const settleTime = proposal.settledAt ? rel(proposal.settledAt) : ''

  return (
    <li
      data-testid="proposal-row"
      className={cn('rounded-md border border-border bg-card p-3', proposal.status !== 'pending' && 'opacity-70')}
    >
      <div className="flex flex-col gap-2 @md:flex-row @md:items-start @md:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="text-caption">{t(opKeys[proposal.op] ?? 'lit.op.merge')}</Badge>
            {proposal.status !== 'pending' && (
              <Badge variant="outline" className="text-caption">
                {proposal.undone ? t('lit.pstatus.undone') : proposal.auto ? t('lit.pstatus.auto') : t(pstatusKeys[proposal.status] ?? 'lit.pstatus.pending')}
              </Badge>
            )}
            {proposal.status !== 'pending' && settleTime && (
              <span className="text-caption text-muted-foreground">{settleTime}</span>
            )}
          </div>
          <div className="mt-1.5 text-sm space-y-1">
            {proposal.op === 'rewrite' && targets[0] && (
              <>
                {/* an accepted rewrite already is the fact's text: "now" would just repeat it */}
                {proposal.status !== 'accepted' && <div><span className="text-muted-foreground">{t('lit.now')}</span> {targets[0].text}</div>}
                {proposal.text != null && (
                  <div><span className="text-muted-foreground">{t('lit.proposed')}</span> {proposal.text}</div>
                )}
              </>
            )}
            {proposal.op === 'merge' && (
              <>
                <div className="flex flex-col gap-0.5">
                  {targets.map((f, i) => f && <div key={i} className="text-muted-foreground">· {f.text}</div>)}
                </div>
                {proposal.text != null && (
                  <div><span className="text-muted-foreground">{t('lit.into')}</span> {proposal.text}</div>
                )}
                <WhensLine whens={proposal.whens} />
              </>
            )}
            {proposal.op === 'retire' && targets[0] && (
              <>
                <div>{targets[0].text}</div>
                {proposal.reason && <div className="text-muted-foreground">{t('lit.reason', { text: proposal.reason })}</div>}
              </>
            )}
            {proposal.op === 'pin' && targets[0] && (
              <>
                <div>{targets[0].text}</div>
                <div className="text-muted-foreground">{t('lit.pinWhy')}</div>
              </>
            )}
            {proposal.op === 'add' && (
              <>
                {[...new Set((proposal.facts ?? []).map((d) => d.text))].map((text, i) => <div key={i}>{text}</div>)}
                {(proposal.facts ?? []).some((d) => d.holder) && (
                  <div className="text-muted-foreground">{t('lit.believedBy', { names: (proposal.facts ?? []).map((d) => d.holder).filter(Boolean).join(', ') })}</div>
                )}
              </>
            )}
            {proposal.status === 'pending' && proposal.why && (
              <div className="text-muted-foreground" data-testid="proposal-why">{t('lit.whyWaits', { text: t(whyKey(proposal.why)) })}</div>
            )}
            {allMissing && proposal.op !== 'add' && <div className="text-muted-foreground">{t('lit.factGone')}</div>}
          </div>
        </div>
        {canUndo(proposal) && (
          <div className="flex shrink-0 gap-1.5">
            <UndoAuto chat={chat} proposal={proposal} onChat={onChat} onRefresh={onRefresh} />
          </div>
        )}
        {proposal.status === 'pending' && (
          <div className="flex shrink-0 gap-1.5">
            <Button size="sm" className="min-h-10 md:min-h-8" disabled={busy} onClick={() => void handleAccept()}>
              <Check className="size-3.5" aria-hidden="true" />
              {t('lit.accept')}
            </Button>
            <Button size="sm" variant="ghost" className="min-h-10 md:min-h-8" disabled={busy} onClick={() => void handleReject()}>
              <X className="size-3.5" aria-hidden="true" />
              {t('lit.reject')}
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}

export function ProposalsTab({ chat, onChat, onRefresh }: TabProps) {
  const t = useT()
  const [historyOpen, setHistoryOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const { pin, dialog } = usePinFlow(chat, onChat)

  const pending = useMemo(
    () => chat.proposals.filter((p) => p.status === 'pending').sort((a, b) => (b.at ?? 0) - (a.at ?? 0)),
    [chat.proposals]
  )
  const settled = useMemo(
    () => chat.proposals.filter((p) => p.status !== 'pending').sort((a, b) => (b.settledAt ?? 0) - (a.settledAt ?? 0)),
    [chat.proposals]
  )

  return (
    <div className="@container flex flex-col gap-2">
      {dialog}
      {pending.length === 0 && settled.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('lit.noProposals')}</p>
      ) : (
        <>
          {pending.length === 0 && <p className="text-xs text-muted-foreground">{t('lit.noProposals')}</p>}
          {pending.length > 0 && (
            <ul className="flex flex-col gap-2">
              {pending.map((p) => (
                <ProposalRow
                  key={p.id}
                  chat={chat}
                  proposal={p}
                  onChat={onChat}
                  onRefresh={onRefresh}
                  pin={pin}
                  busy={busyId === p.id}
                  setBusy={(v) => setBusyId(v ? p.id : null)}
                />
              ))}
            </ul>
          )}
          {settled.length > 0 && (
            <Collapsible open={historyOpen} onOpenChange={setHistoryOpen}>
              <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground py-1">
                {historyOpen ? <CaretDown className="size-3" aria-hidden="true" /> : <CaretRight className="size-3" aria-hidden="true" />}
                {t('lit.proposalHistory', { n: settled.length })}
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-1 flex flex-col gap-2">
                  {settled.map((p) => (
                    <ProposalRow
                      key={p.id}
                      chat={chat}
                      proposal={p}
                      onChat={onChat}
                      onRefresh={onRefresh}
                      pin={pin}
                      busy={busyId === p.id}
                      setBusy={(v) => setBusyId(v ? p.id : null)}
                    />
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </>
      )}
    </div>
  )
}
