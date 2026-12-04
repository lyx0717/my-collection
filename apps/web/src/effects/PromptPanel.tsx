import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

interface PromptPanelProps {
  prompt: string
  /** 原始提示词 / 实现提示词 */
  label?: string
}

/**
 * 提示词展示。
 *
 * 默认折叠；展开后原样显示，不转义、不摘要。
 * 原始提示词由用户提供；实现提示词按当前组件整理。
 */
export default function PromptPanel({ prompt, label = '原始提示词' }: PromptPanelProps) {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <section className="fx-prompt" aria-label={label}>
      <button
        type="button"
        className="fx-prompt__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="fx-prompt__title">{label}</span>
        <span className="fx-prompt__meta">{open ? '收起' : `${prompt.length} 字符`}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.8}
          className={`fx-prompt__chevron${open ? ' is-open' : ''}`}
          aria-hidden="true"
        />
      </button>
      <pre id={id} className="fx-prompt__text" hidden={!open}>
        {prompt}
      </pre>
    </section>
  )
}
