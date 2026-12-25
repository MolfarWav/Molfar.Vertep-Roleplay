
import { useCallback, useEffect, useState } from 'react'
import { SquaresFour, CircleNotch, ArrowsClockwise, ShieldWarning, Globe, Sparkle, ChatCircle, Clock, Code, type Icon as PhosphorIcon } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { fetchEnginePlugins, type EnginePluginInfo } from '@/lib/engine'
import { useT } from '@/hooks/use-t'
import { pluginText } from '@/lib/plugin-text'
import { cn } from '@/lib/utils'

/** What a permission means for the player. The rest (files of its own, addresses inside the engine) say nothing to them
 *  and stand under Details. */
const PLAIN: readonly (readonly ['llm' | 'hooks' | 'schedule' | 'network' | 'script', PhosphorIcon, string])[] = [
  ['llm', Sparkle, 'bg-violet-500/15 text-violet-700 dark:text-violet-300'],
  ['hooks', ChatCircle, 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
  ['schedule', Clock, 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
  ['network', Globe, 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
  ['script', Code, 'bg-muted text-foreground'],
]

/**
 * Read-only view of the plugins running behind this app — this app's bundled
 * plugins plus any user-scope ones. Installing (git import) and capability
 * grants are engine-side concerns; nothing here can change either.
 */
export function PluginsTab() {
  const t = useT()
  const [plugins, setPlugins] = useState<EnginePluginInfo[] | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    try { setPlugins(await fetchEnginePlugins()) } finally { setBusy(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          {t('u.pluginsTab.intro')}
        </p>
        <Button variant="ghost" size="icon-sm" aria-label={t('u.pluginsTab.refreshPlugins')} onClick={() => void load()} disabled={busy}>
          {busy ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowsClockwise className="size-4" aria-hidden="true" />}
        </Button>
      </div>

      {plugins !== null && plugins.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('u.pluginsTab.noPlugins')}</p>
      )}

      {plugins?.map((p) => {
        const own = p.source.startsWith('app:')
        // grants only gate git-imported plugins (origin "imported") — bundled
        // ones are trusted as-is, so their manifest permissions ARE the caps
        const imported = p.needsApproval
        const caps = imported ? p.grantedCapabilities : (p.manifest.permissions ?? [])
        const name = pluginText(p.manifest.name ?? p.id)
        const hosts = p.manifest.networkHosts ?? []
        const plain = PLAIN.filter(([cap]) => caps.includes(cap))
        return (
          <Card key={`${p.source}/${p.id}`} className="py-0">
            <CardContent className="flex flex-col gap-2.5 p-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <SquaresFour className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <h3 className="min-w-0 break-words text-sm font-medium">{name}</h3>
                {imported && <Badge variant="outline" className="text-caption">{t('u.pluginsTab.imported')}</Badge>}
                {p.disabled && <Badge variant="secondary" className="text-caption">{t('u.pluginsTab.off')}</Badge>}
              </div>

              {p.manifest.description && (
                <p className="text-xs leading-relaxed text-muted-foreground">{pluginText(p.manifest.description)}</p>
              )}

              {plain.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {plain.map(([cap, Icon, tone]) => (
                    <li key={cap} className={cn('flex items-center gap-1.5 rounded-full px-2 py-1 text-caption', tone)}>
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />{t(`plug.cap.${cap}`)}
                    </li>
                  ))}
                </ul>
              )}
              {imported && p.pendingCapabilities.length > 0 && (
                <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                  <ShieldWarning className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{t('plug.pending', { caps: p.pendingCapabilities.join(', ') })}
                </p>
              )}

              <details className="text-caption text-muted-foreground">
                <summary className="flex min-h-6 w-fit cursor-pointer items-center underline decoration-dotted underline-offset-2 hover:text-foreground max-md:min-h-10">{t('plug.details')}</summary>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:font-mono">
                  <dt>{t('plug.d.id')}</dt><dd>{p.id}{p.manifest.version ? ` ${p.manifest.version}` : ''}</dd>
                  <dt>{t('plug.d.from')}</dt><dd>{own ? t('u.pluginsTab.thisApp') : t('u.pluginsTab.userAllApps')}</dd>
                  <dt>{t('plug.d.caps')}</dt><dd>{caps.length ? caps.join(', ') : t('u.pluginsTab.noCapabilities')}</dd>
                  {hosts.length > 0 && <><dt>{t('plug.d.hosts')}</dt><dd>{hosts.join(', ')}</dd></>}
                </dl>
              </details>
            </CardContent>
          </Card>
        )
      })}
    </section>
  )
}
