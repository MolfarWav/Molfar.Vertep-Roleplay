
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import type { Preset } from '@/lib/types'
import { PromptFormatSection } from './prompt-format-section'
import type { MsgKey } from '@/lib/i18n'

/**
 * Prompt-shaping settings that sit between the prompt manager and the samplers:
 * how names are attached to turns and an optional structural pass over the
 * final message list. Every control here is wired engine-side.
 */
export function ShapingPanel({ preset }: { preset: Preset }) {
  const updatePreset = useApp((s) => s.updatePreset)
  const ro = preset.readOnly
  const t = useT()
  const up = (patch: Partial<Preset>) => updatePreset(preset.id, patch)
  const upPP = (patch: Partial<Preset['promptPostProcessing']>) =>
    updatePreset(preset.id, { promptPostProcessing: { ...preset.promptPostProcessing, ...patch } })
  const upCH = (patch: Partial<Preset['compactHistory']>) =>
    updatePreset(preset.id, { compactHistory: { ...preset.compactHistory, ...patch } })

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      {/* ── Character names behavior ── */}
      <section className="flex flex-col gap-1.5">
        <Label className="text-xs">{t('u.shapingPanel.characterNamesBehavior')}</Label>
        <Select
          value={preset.namesBehavior}
          onValueChange={(v) => v && up({ namesBehavior: v as Preset['namesBehavior'] })}
          disabled={ro}
        >
          <SelectTrigger className="h-8 text-xs" aria-label={t('u.shapingPanel.characterNamesBehavior')}>
            <SelectValue>{(v) => { const k = NAMES_LABELS[v as Preset['namesBehavior']]; return k ? t(k) : String(v) }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(NAMES_LABELS) as Preset['namesBehavior'][]).map((k) => (
              <SelectItem key={k} value={k}>{t(NAMES_LABELS[k])}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-caption leading-relaxed text-muted-foreground">
          {t(NAMES_HELP[preset.namesBehavior])}
        </p>
        <NamesPreview behavior={preset.namesBehavior} />
      </section>

      {/* ── Verbosity ── */}
      <section className="flex flex-col gap-1.5 border-t border-border pt-4">
        <Label className="text-xs">{t('u.shapingPanel.verbosity')}</Label>
        <Select
          value={preset.verbosity}
          onValueChange={(v) => v && up({ verbosity: v as Preset['verbosity'] })}
          disabled={ro}
        >
          <SelectTrigger className="h-8 text-xs" aria-label={t('u.shapingPanel.verbosity')}>
            <SelectValue>{(v) => { const k = VERBOSITY_LABELS[v as Preset['verbosity']]; return k ? t(k) : String(v) }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(VERBOSITY_LABELS) as Preset['verbosity'][]).map((k) => (
              <SelectItem key={k} value={k}>{t(VERBOSITY_LABELS[k])}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-caption leading-relaxed text-muted-foreground">
          {t('u.shapingPanel.verbosityHint')}
        </p>
      </section>

      {/* ── Continue prefill ── */}
      <section className="flex flex-col gap-1.5 border-t border-border pt-4">
        <label className="flex items-start justify-between gap-3">
          <span className="text-sm">
            {t('u.shapingPanel.continuePrefill')}
            <span className="mt-0.5 block text-caption font-normal leading-relaxed text-muted-foreground">
              {t('u.shapingPanel.continuePrefillHint')}
            </span>
          </span>
          <Switch
            checked={preset.continuePrefill}
            onCheckedChange={(v) => up({ continuePrefill: v })}
            disabled={ro}
            aria-label={t('u.shapingPanel.continuePrefill')}
          />
        </label>
      </section>

      {/* ── Compact system messages ── */}
      <section className="flex flex-col gap-1.5 border-t border-border pt-4">
        <label className="flex items-start justify-between gap-3">
          <span className="text-sm">
            {t('u.shapingPanel.compactSystemMessages')}
            <span className="mt-0.5 block text-caption font-normal leading-relaxed text-muted-foreground">
              {t('u.shapingPanel.compactSystemMessagesHint')}
            </span>
          </span>
          <Switch
            checked={preset.squashSystemMessages}
            onCheckedChange={(v) => up({ squashSystemMessages: v })}
            disabled={ro}
            aria-label={t('u.shapingPanel.compactSystemMessages')}
          />
        </label>
      </section>

      {/* ── Stage directions: the role of the [[...]] instruction (Molfar.Vertep#368) ── */}
      <section className="flex flex-col gap-1.5 border-t border-border pt-4">
        <Label className="text-xs">{t('sd.role')}</Label>
        <Select
          value={preset.stageDirectionsRole}
          onValueChange={(v) => v && up({ stageDirectionsRole: v as Preset['stageDirectionsRole'] })}
          disabled={ro}
        >
          <SelectTrigger className="h-8 text-xs" aria-label={t('sd.role')}>
            <SelectValue>{(v) => (v === 'user' ? t('sd.roleUser') : t('sd.roleSystem'))}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="system">{t('sd.roleSystem')}</SelectItem>
            <SelectItem value="user">{t('sd.roleUser')}</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs leading-relaxed text-muted-foreground">{t('sd.roleHint')}</p>
      </section>

      {/* ── Compact chat history ── */}
      <section className="flex flex-col gap-2 border-t border-border pt-4">
        <label className="flex items-start justify-between gap-3">
          <span className="text-sm">
            {t('u.shapingPanel.compactChatHistory')}
            <span className="mt-0.5 block text-caption font-normal leading-relaxed text-muted-foreground">
              {t('u.shapingPanel.compactChatHistoryHint')}
            </span>
          </span>
          <Switch
            checked={preset.compactHistory.enabled}
            onCheckedChange={(enabled) => upCH({ enabled })}
            disabled={ro}
            aria-label={t('u.shapingPanel.compactChatHistory')}
          />
        </label>

        {preset.compactHistory.enabled && (
          <div className="flex flex-col gap-3 rounded-md border border-border p-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('u.shapingPanel.sendAs')}</Label>
              <Select
                value={preset.compactHistory.role}
                onValueChange={(v) => v && upCH({ role: v as Preset['compactHistory']['role'] })}
                disabled={ro}
              >
                <SelectTrigger className="h-8 text-xs" aria-label={t('u.shapingPanel.compactHistoryRole')}>
                  <SelectValue>{(v) => { const k = COMPACT_ROLE_LABELS[v as Preset['compactHistory']['role']]; return k ? t(k) : String(v) }}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(COMPACT_ROLE_LABELS) as Preset['compactHistory']['role'][]).map((k) => (
                    <SelectItem key={k} value={k}>{t(COMPACT_ROLE_LABELS[k])}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-caption leading-relaxed text-muted-foreground">
                {t(COMPACT_ROLE_HELP[preset.compactHistory.role])}
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('u.shapingPanel.turnSeparator')}</Label>
              <Select
                value={preset.compactHistory.separator}
                onValueChange={(v) => v && upCH({ separator: v as Preset['compactHistory']['separator'] })}
                disabled={ro}
              >
                <SelectTrigger className="h-8 text-xs" aria-label={t('u.shapingPanel.turnSeparator')}>
                  <SelectValue>{(v) => { const k = COMPACT_SEP_LABELS[v as Preset['compactHistory']['separator']]; return k ? t(k) : String(v) }}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(COMPACT_SEP_LABELS) as Preset['compactHistory']['separator'][]).map((k) => (
                    <SelectItem key={k} value={k}>{t(COMPACT_SEP_LABELS[k])}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {([
              ['userPrefix', 'shape.userPrefix'], ['userSuffix', 'shape.userSuffix'],
              ['charPrefix', 'shape.charPrefix'], ['charSuffix', 'shape.charSuffix'],
            ] as const).map(([key, label]) => (
              <div key={key} className="flex flex-col gap-1">
                <Label className="text-xs">{t(label)}</Label>
                <Input
                  value={preset.compactHistory[key]}
                  onChange={(e) => upCH({ [key]: e.target.value })}
                  disabled={ro}
                  className="h-8 font-mono text-xs"
                  aria-label={t(label)}
                />
              </div>
            ))}
            <p className="text-caption leading-relaxed text-muted-foreground">
              {t('shape.macros', { user: '{{user}}', char: '{{char}}' })}
            </p>

            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('u.shapingPanel.stopString')}</Label>
              <Input
                value={preset.compactHistory.stopString}
                onChange={(e) => upCH({ stopString: e.target.value })}
                disabled={ro}
                className="h-8 font-mono text-xs"
                aria-label={t('u.shapingPanel.compactHistoryStopString')}
              />
              <p className="text-caption leading-relaxed text-muted-foreground">
                {t('u.shapingPanel.stopStringHint')}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ── Prompt post-processing ── */}
      <section className="flex flex-col gap-2 border-t border-border pt-4">
        <label className="flex items-start justify-between gap-3">
          <span className="text-sm">
            {t('u.shapingPanel.promptPostProcessing')}
            <span className="mt-0.5 block text-caption font-normal leading-relaxed text-muted-foreground">
              {t('u.shapingPanel.promptPostProcessingHint')}
            </span>
          </span>
          <Switch
            checked={preset.promptPostProcessing.enabled}
            onCheckedChange={(enabled) => upPP({ enabled })}
            disabled={ro}
            aria-label={t('u.shapingPanel.enablePromptPostProcessing')}
          />
        </label>

        {preset.promptPostProcessing.enabled && (
          <div className="flex flex-col gap-3 rounded-md border border-border p-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">{t('u.shapingPanel.structure')}</Label>
              <Select
                value={preset.promptPostProcessing.mode}
                onValueChange={(v) => v && upPP({ mode: v as Preset['promptPostProcessing']['mode'] })}
                disabled={ro}
              >
                <SelectTrigger className="h-8 text-xs" aria-label={t('u.shapingPanel.postProcessingStructure')}>
                  <SelectValue>
                    {(v) => { const k = POST_MODE_LABELS[v as Preset['promptPostProcessing']['mode']]; return k ? t(k) : String(v) }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(Object.keys(POST_MODE_LABELS) as Preset['promptPostProcessing']['mode'][]).map((k) => (
                      <SelectItem key={k} value={k}>{t(POST_MODE_LABELS[k])}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <p className="text-caption leading-relaxed text-muted-foreground">
                {t(POST_MODE_HELP[preset.promptPostProcessing.mode])}
              </p>
            </div>

          </div>
        )}
      </section>

      <PromptFormatSection preset={preset} />
    </div>
  )
}

const COMPACT_ROLE_LABELS: Record<Preset['compactHistory']['role'], MsgKey> = {
  assistant: 'shape.role.  assistant',
  user: 'shape.role.  user',
  system: 'shape.role.  system',
}
const COMPACT_ROLE_HELP: Record<Preset['compactHistory']['role'], MsgKey> = {
  assistant: 'shape.roleHelp.  assistant',
  user: 'shape.roleHelp.  user',
  system: 'shape.roleHelp.  system',
}
const COMPACT_SEP_LABELS: Record<Preset['compactHistory']['separator'], MsgKey> = {
  double: 'shape.sep.  double',
  newline: 'shape.sep.  newline',
  space: 'shape.sep.  space',
}

const POST_MODE_HELP: Record<Preset['promptPostProcessing']['mode'], MsgKey> = {
  none: 'shape.postHelp.  none',
  merge: 'shape.postHelp.  merge',
  semi: 'shape.postHelp.  semi',
  strict: 'shape.postHelp.  strict',
  single: 'shape.postHelp.  single',
}
const POST_MODE_LABELS: Record<string, MsgKey> = {
  none: 'shape.post.  none',
  merge: 'shape.post.  merge',
  semi: 'shape.post.  semi',
  strict: 'shape.post.  strict',
  single: 'shape.post.  single',
}

/** Option labels. Key order here is the order the options are listed in. */
const NAMES_LABELS: Record<Preset['namesBehavior'], MsgKey> = {
  none: 'shape.names.  none',
  default: 'shape.names.  default',
  content: 'shape.names.  content',
  completion: 'shape.names.  completion',
}

const NAMES_HELP: Record<Preset['namesBehavior'], MsgKey> = {
  none: 'shape.namesHelp.  none',
  default: 'shape.namesHelp.  default',
  content: 'shape.namesHelp.  content',
  completion: 'shape.namesHelp.  completion',
}


/**
 * Shows the wire format under each naming mode. Solo and group are shown
 * side by side because "default" is the one mode where they differ — that
 * difference is the entire point of the setting.
 */
const VERBOSITY_LABELS: Record<Preset['verbosity'], MsgKey> = {
  auto: 'shape.verb.  auto',
  low: 'shape.verb.  low',
  medium: 'shape.verb.  medium',
  high: 'shape.verb.  high',
}

function NamesPreview({ behavior }: { behavior: Preset['namesBehavior'] }) {
  const t = useT()
  const body = 'The door was already open when I arrived.'
  // Only "content" prefixes unconditionally; "default" prefixes in groups only.
  const prefixed = (isGroup: boolean) =>
    behavior === 'content' || (behavior === 'default' && isGroup)
      ? `Marcus: ${body}`
      : body
  const roleTag = behavior === 'completion' ? 'assistant · name: "Marcus"' : 'assistant'

  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-muted/40 p-2">
      {([['shape.solo', false], ['shape.groupChat', true]] as const).map(([label, isGroup]) => (
        <div key={label} className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-caption text-muted-foreground">{t(label)}</span>
          <Badge variant="outline" className="shrink-0 text-caption">{roleTag}</Badge>
          <code className="truncate font-mono text-caption text-muted-foreground">
            {prefixed(isGroup)}
          </code>
        </div>
      ))}
    </div>
  )
}
