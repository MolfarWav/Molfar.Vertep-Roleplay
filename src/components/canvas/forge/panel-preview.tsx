import { useMemo } from 'react'
import { BarRow, PanelSection, Widget } from '@/components/chat/agent-panels'
import { useT } from '@/hooks/use-t'
import { sampleGridEntries } from '@/lib/agent-grid'
import { sampleState } from '@/lib/agent-template'
import type { AgentPanel, AgentPanelSet, PanelWidget } from '@/lib/agents'
import { WIDGET_KINDS } from '@/lib/forge'

type Obj = Record<string, any>
type State = Record<string, { type: string; item?: Record<string, string> }>

const FITS_A_BAR = new Set(['meter', 'number', 'counter', 'text'])

/**
 * A panel the way the chat will draw it, from the real widgets and sample values: in the floating window, or in a bar
 * above the chat. Nothing in it is live: the buttons show and do nothing.
 */
export function PanelPreview({ panel, state, full }: { panel: Obj; state: State; full: boolean }) {
  const t = useT()
  const word = t('fg.pv.word')
  const set = useMemo(() => {
    const own = sampleState(state, full, word)
    // a board needs entries that name its tiles and its states, which the plain sample values do not
    for (const w of Array.isArray(panel.widgets) ? panel.widgets : []) if (w?.w === 'grid' && typeof w.bind === 'string' && state[w.bind]) own[w.bind] = sampleGridEntries(w, full)
    // an html widget the model draws shows a made-up drawing, so the author sees what survives the allow-list
    for (const w of Array.isArray(panel.widgets) ? panel.widgets : []) if (w?.w === 'html' && typeof w.bind === 'string' && state[w.bind]?.type === 'text' && full) own[w.bind] = `<div style="padding:8px;border-radius:6px;background:#26304f;color:#f4e9c8"><b>${word}</b><br>${word} 1 · ${word} 2</div>`
    return { name: '', schema: state as AgentPanelSet['schema'], own, prev: null }
  }, [state, full, word, panel.widgets])
  const widgets = (Array.isArray(panel.widgets) ? panel.widgets : []).filter((w: Obj): w is PanelWidget => (WIDGET_KINDS as readonly string[]).includes(String(w?.w)))
  const bar = panel.place === 'top1' || panel.place === 'top2'
  const shape: AgentPanel = { id: String(panel.id), title: String(panel.title ?? ''), widgets }
  return (
    <div className="flex flex-col gap-1" data-testid="forge-panel-preview">
      <span className="text-caption font-medium text-muted-foreground">{t('fg.pv.title')}</span>
      {bar ? (
        <>
          <div className="rounded-md border border-border bg-card" data-testid="forge-preview-bar">
            <BarRow>{widgets.map((w, i) => <Widget key={i} w={w} set={set} chatId={null} compact />)}</BarRow>
          </div>
          {widgets.some((w) => !FITS_A_BAR.has(w.w)) && <p className="text-caption leading-snug text-muted-foreground">{t('fg.pv.barNone')}</p>}
        </>
      ) : (
        <div className="w-[min(360px,100%)] rounded-md border border-border bg-card p-3" data-testid="forge-preview-float">
          <PanelSection set={set} panel={shape} chatId={null} />
        </div>
      )}
    </div>
  )
}
