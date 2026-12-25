import { useCallback, useEffect, useState } from 'react'
import { Plugs } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Switch } from '@/components/ui/switch'
import { fetchAppMcp, setAppMcpUse, type McpServerInfo } from '@/lib/engine'
import { cn } from '@/lib/utils'
import { useT } from '@/hooks/use-t'

const errText = (e: unknown) => String((e as Error)?.message ?? e)

/**
 * MCP tools this app's generations may call. The servers live in the engine:
 * add and share them in Chrysalis settings, then switch one on here to let
 * this app use its tools.
 */
export function McpTab() {
  const t = useT()
  const [servers, setServers] = useState<McpServerInfo[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(() => {
    void fetchAppMcp().then(setServers).catch((e) => { setServers([]); toast.error(errText(e)) })
  }, [])
  useEffect(load, [load])

  const toggle = async (id: string, use: boolean) => {
    setBusy(id)
    try { await setAppMcpUse(id, use) } catch (e) { toast.error(errText(e)) } finally { setBusy(null); load() }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
        <Plugs className="size-4 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium">{t('u.mcpTab.serversTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('u.mcpTab.serversDescription')}</p>
        </div>
      </div>

      {servers === null ? (
        <p className="text-xs text-muted-foreground">{t('u.mcpTab.connecting')}</p>
      ) : servers.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">{t('u.mcpTab.empty')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {servers.map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
              <span className={cn('size-2 shrink-0 rounded-full', s.connected ? 'bg-emerald-500' : s.error ? 'bg-destructive' : 'bg-muted-foreground/40')} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.id}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {s.type} · {s.connected ? t('u.mcpTab.toolsCount', { n: s.tools ?? 0 }) : s.error ? s.error : t('u.mcpTab.notConnected')}
                </p>
              </div>
              <Switch checked={s.use} disabled={busy === s.id} onCheckedChange={(v) => void toggle(s.id, v)} aria-label={t('u.mcpTab.useHere', { name: s.id })} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
