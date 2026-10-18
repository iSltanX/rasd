import { render } from 'preact'
import { afterEach, describe, expect, it } from 'vitest'

import {
  ExportModal,
  IMAGE_ONLY_REASON,
  NO_NOTES_REASON,
  STRIPPED_REASON,
  type ExportModalProps,
} from '@/pages/export/ExportModal'

let container: HTMLDivElement | null = null

afterEach(() => {
  if (container) {
    render(null, container)
    container.remove()
    container = null
  }
})

function mount(over: Partial<ExportModalProps>) {
  const noop = () => undefined
  container = document.createElement('div')
  document.body.appendChild(container)
  render(
    <ExportModal
      title="لقطة"
      scale={1}
      format="png"
      quality="high"
      pdf={{ size: 'a4', orientation: 'landscape', split: 'multi' }}
      pdfSummary={{ pages: 3, bytes: 1_100_000 }}
      includeNotes
      includePageMeta={false}
      noteCount={2}
      stripMetadata={false}
      width={1280}
      height={800}
      blocked={null}
      busy={false}
      error={null}
      onScale={noop}
      onFormat={noop}
      onQuality={noop}
      onPdf={noop}
      onIncludeNotes={noop}
      onIncludePageMeta={noop}
      onDownload={noop}
      onCopy={noop}
      onClose={noop}
      {...over}
    />,
    container,
  )
  return container
}

/** أوّل عنصر في جسم النافذة — التنبيه في رأسها كما في `export / error` و`cancelled`. */
const firstInBody = (root: HTMLElement) =>
  root.querySelector('section[aria-labelledby="export-format-label"]')?.parentElement
    ?.firstElementChild ?? null

describe('ExportModal — الفشل والإلغاء في رأس النافذة', () => {
  it('الفشل تنبيه خطر أوّل الجسم، بخطّاف `data-export-error` ونصّ السبب', () => {
    const root = mount({ error: 'نفدت ذاكرة القماش' })
    const first = firstInBody(root)
    expect(first?.hasAttribute('data-export-error')).toBe(true)
    expect(first?.textContent).toContain('تعذّر حفظ الملف')
    expect(first?.textContent).toContain('نفدت ذاكرة القماش')
  })

  it('الإلغاء يُقال ولا تعود النافذة صامتة', () => {
    const root = mount({ cancelled: true })
    const first = firstInBody(root)
    expect(first?.hasAttribute('data-export-cancelled')).toBe(true)
    expect(first?.textContent).toContain('أُلغي التصدير')
  })

  it('بلا فشل ولا إلغاء ⟵ لا تنبيه، ولا `data-export-error` (يقرأ غيابه `verify:editor`)', () => {
    const root = mount({})
    expect(root.querySelector('[data-export-error]')).toBeNull()
    expect(root.querySelector('[data-export-cancelled]')).toBeNull()
  })
})

/**
 * `export / pdf` (`290:480`): PDF تعمل، وخياراتها تحلّ محلّ الدقّة والجودة، ومفتاحا الوثيقة يعملان معها
 * ويُعطَّلان مع الصور بسببٍ مرئيّ.
 */
describe('ExportModal — PDF', () => {
  const toggle = (root: HTMLElement, id: string) =>
    root.querySelector<HTMLElement>(`[data-export-toggle="${id}"]`)!

  it('ثلاث صيغ تعمل كلّها — لا PDF معطَّلة ولا «قريبًا»', () => {
    const root = mount({})
    const tiles = [...root.querySelectorAll<HTMLInputElement>('[data-export-format]')]
    expect(tiles.map((t) => t.dataset.exportFormat)).toEqual(['png', 'webp', 'pdf'])
    expect(tiles.every((t) => !t.disabled)).toBe(true)
    expect(root.textContent).not.toContain('قريبًا')
  })

  it('مع PDF: «خيارات PDF» بحجم الصفحة والاتجاه والتقسيم، والملخّص بعدد الصفحات هنديًّا', () => {
    const root = mount({ format: 'pdf' })
    expect(root.querySelector('#export-options-label')?.textContent).toBe('خيارات PDF')
    expect(root.querySelector('[data-export-page-size]')).not.toBeNull()
    expect(root.querySelector('[data-export-orientation]')).not.toBeNull()
    expect(root.querySelector('[data-export-split]')).not.toBeNull()
    expect(root.querySelector('[data-export-scale-select]')).toBeNull()
    expect(root.textContent).toContain('بلا قطع سطر')
    const summary = root.querySelector<HTMLElement>('[data-export-pages]')!
    expect(summary.dataset.exportPages).toBe('3')
    expect(summary.textContent).toContain('٣ صفحات')
    // الحافظة لا تقبل PDF، والإطار يرسم «تنزيل» وحده.
    expect([...root.querySelectorAll('button')].map((b) => b.textContent?.trim())).not.toContain(
      'انسخ إلى الحافظة',
    )
  })

  it('**خصائص الملف تُقال قبل التصدير**: ما يُكتب في قاموس Info وكيف يُحذف', () => {
    const row = mount({ format: 'pdf' }).querySelector<HTMLElement>('[data-export-properties]')!
    expect(row.dataset.exportProperties).toBe('written')
    expect(row.textContent).toContain('الرابط')
  })

  it('ومع الحذف يقول إنها محذوفة', () => {
    const row = mount({ format: 'pdf', stripMetadata: true }).querySelector<HTMLElement>(
      '[data-export-properties]',
    )!
    expect(row.dataset.exportProperties).toBe('stripped')
  })

  it('والصور بلا هذا السطر — لا قاموس فيها', () => {
    expect(mount({ format: 'png' }).querySelector('[data-export-properties]')).toBeNull()
  })

  it('مفتاحا الوثيقة يعملان مع PDF', () => {
    const root = mount({ format: 'pdf' })
    expect(toggle(root, 'notes').hasAttribute('data-export-toggle-disabled')).toBe(false)
    expect(toggle(root, 'page-meta').hasAttribute('data-export-toggle-disabled')).toBe(false)
  })

  it('ومع الصور معطَّلان وسببهما نصٌّ مرئيّ يدلّ على PDF', () => {
    const root = mount({ format: 'png' })
    expect(toggle(root, 'notes').hasAttribute('data-export-toggle-disabled')).toBe(true)
    expect(toggle(root, 'notes').textContent).toContain(IMAGE_ONLY_REASON.notes)
    expect(toggle(root, 'page-meta').textContent).toContain(IMAGE_ONLY_REASON.pageMeta)
  })

  it('**«بيانات الصفحة» تُعطَّل مع الحذف بسببه**، وقائمة الملاحظات بلا ملاحظات بسببها', () => {
    const root = mount({ format: 'pdf', stripMetadata: true, noteCount: 0 })
    expect(toggle(root, 'page-meta').hasAttribute('data-export-toggle-disabled')).toBe(true)
    expect(toggle(root, 'page-meta').textContent).toContain(STRIPPED_REASON)
    expect(toggle(root, 'notes').textContent).toContain(NO_NOTES_REASON)
  })
})

describe('ExportFlow — النسخ إلى الحافظة وحفظ حالة التنزيل', () => {
  it('فشل الكتابة في الحافظة لا يعرض «اكتمل التصدير»، والنسخ بعد التنزيل لا يمحو زرّ «افتح المجلّد»', async () => {
    const { vi } = await import('vitest')
    const { fakeBrowser } = await import('@webext-core/fake-browser')
    fakeBrowser.reset()
    const editorExport = await import('@/pages/editor/export')
    const deliverMod = await import('@/pages/export/deliver')
    const routeMod = await import('@/pages/export/route')
    const { ExportFlow } = await import('@/pages/export/ExportFlow')
    const { emptyScene } = await import('@/modules/editor/scene-schema')

    const fakeBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
    const fakeReport = {
      format: 'png' as const,
      width: 200,
      height: 100,
      bytes: 3,
      reencoded: true as const,
      metadataStripped: true as const,
      obscured: [],
      paletteMode: 'dark' as const,
      warnings: [],
    }
    vi.spyOn(editorExport, 'startExport').mockImplementation(() => ({
      bytes: Promise.resolve(fakeBlob as never),
      done: Promise.resolve({ ok: true, value: { blob: fakeBlob as never, report: fakeReport } }),
      cancel: () => undefined,
    }))
    const copySpy = vi
      .spyOn(editorExport, 'copyBaked')
      .mockResolvedValueOnce({
        ok: false,
        error: { code: 'unknown', message: 'رفضت الحافظة الكتابة.' },
      })
      .mockResolvedValueOnce({ ok: true, value: { format: 'png' } as never })
    vi.spyOn(routeMod, 'resolveRoute').mockResolvedValue({ route: 'managed', note: null })
    vi.spyOn(deliverMod, 'deliver').mockResolvedValue({
      route: 'managed',
      downloadId: 77,
      shown: '/Users/test/Downloads/shot.png',
    })

    container = document.createElement('div')
    document.body.appendChild(container)
    render(
      <ExportFlow
        scene={emptyScene({ captureId: 'c1', width: 100, height: 50, dpr: 1 })}
        sourceBlob={fakeBlob}
        style={{} as never}
        layout={{} as never}
        client={{} as never}
        capture={{
          id: 'c1',
          createdAt: 1,
          origin: 'https://example.com',
          url: 'https://example.com/',
          title: 'اختبار',
          kind: 'viewport',
          status: 'ready',
          projectId: null,
          tags: [],
          width: 100,
          height: 50,
          devicePixelRatio: 1,
          favorite: false,
          archived: false,
          trashedAt: null,
        }}
        noteIssues={new Map()}
        onClose={() => undefined}
      />,
      container,
    )

    const root = container
    const findButton = (text: string) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!

    // ١) فشل النسخ إلى الحافظة يعرض الخطأ ولا ينتقل إلى شاشة «اكتمل التصدير».
    findButton('انسخ إلى الحافظة').click()
    await vi.waitFor(() =>
      expect(root.querySelector('[data-export-error]')?.textContent).toContain(
        'رفضت الحافظة الكتابة.',
      ),
    )
    expect(root.querySelector('[data-export-result]')).toBeNull()

    // ٢) التنزيل ينجح ويعرض «افتح المجلّد»، ثمّ النسخ إلى الحافظة من شاشة النجاح يبقي «افتح المجلّد».
    findButton('تنزيل').click()
    await vi.waitFor(() => expect(root.querySelector('[data-export-result]')).not.toBeNull())
    expect(findButton('افتح المجلّد')).toBeDefined()

    findButton('انسخ إلى الحافظة').click()
    await vi.waitFor(() => expect(copySpy).toHaveBeenCalledTimes(2))
    await new Promise((r) => setTimeout(r, 20))
    expect(findButton('افتح المجلّد')).toBeDefined()
    vi.restoreAllMocks()
  })
})
