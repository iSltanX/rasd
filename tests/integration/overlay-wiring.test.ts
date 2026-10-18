import { fakeBrowser } from '@webext-core/fake-browser'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { startOverlay } from '@/content'
import { hasFullPageSession, prepareFullPage } from '@/content/tools/full-page'
import { resetHandlers } from '@/shared/messaging/rpc'
import { patchSettings, resetSettingsCache } from '@/shared/settings'

/**
 * ربط `content/index.ts` كما يُقلع فعلًا — `startOverlay` الحقيقي بكل ما فيه، والرسائل وحدها مقلَّدة.
 * الدوالّ مختبَرة منفردةً في `page-report.test.ts` و`notices.test.ts`؛ وهذا يثبت أنها موصولة: حذفُ
 * تسجيل `pagehide`، أو إشعار `Esc`، أو قصر خطأ القطّارة على وضعها، يُسقطه.
 */

interface Sent {
  readonly type: string
  readonly payload: unknown
}

let sent: Sent[] = []
let frameReply: () => unknown = () => new Promise(() => {})
let teardown: (() => void) | null = null

beforeEach(() => {
  fakeBrowser.reset()
  resetSettingsCache()
  resetHandlers()
  sent = []
  frameReply = () => new Promise(() => {})
  Object.assign(globalThis.chrome.runtime, {
    sendMessage: vi.fn((envelope: { type: string; payload: unknown }) => {
      sent.push({ type: envelope.type, payload: envelope.payload })
      if (envelope.type === 'colour/frame') return frameReply()
      return Promise.resolve({ ok: true, value: { ok: true } })
    }),
  })
})

afterEach(() => {
  teardown?.()
  teardown = null
})

const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms))

async function boot() {
  const started = await startOverlay()
  if (!started.ok) throw new Error(started.error.message)
  teardown = () => started.value.teardown()
  await settle()
  return started.value
}

const press = (code: string) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }))

/** رسالة من الخلفية إلى سكربت المحتوى كما تصل فعلًا — عبر مستمع `onMessage` الحقيقي. */
async function fromBackground(type: string, payload: unknown): Promise<void> {
  // ما تعيده المستمعات لا يهمّ — المستقبِل يعمل في مهمّة، و`settle` بعده ينتظر أثره.
  void (await fakeBrowser.runtime.onMessage.trigger(
    { __rasd: 1, id: `bg-${type}`, type, payload },
    {},
    () => undefined,
  ))
}

const reports = () =>
  sent.filter((m) => m.type === 'mode/report').map((m) => (m.payload as { mode: string }).mode)

describe('ربط الطبقة', () => {
  it('مغادرة المستند تبلّغ الخمول، والتفكيك يزيل المستمع', async () => {
    const session = await boot()
    session.modes.set('inspect')
    await settle()
    sent = []
    window.dispatchEvent(new Event('pagehide'))
    expect(reports()).toEqual(['idle'])

    session.teardown()
    teardown = null
    sent = []
    window.dispatchEvent(new Event('pagehide'))
    expect(reports()).toEqual([])
  })

  it('`Esc` يُخرج بإشعار بالمفتاح الحيّ، والخروج بلا مفتاح بلا إشعار', async () => {
    const session = await boot()
    const notice = () =>
      session.host.layer.querySelector('[data-rasd-ov="notice"]')?.textContent ?? null

    session.modes.set('inspect')
    await settle()
    press('Escape')
    await settle()
    expect(notice()).toContain('خرجت من الفحص')
    expect(notice()).toContain('⌥⇧I')

    session.host.layer.querySelector<HTMLButtonElement>('button[aria-label="إغلاق"]')?.click()
    session.modes.set('inspect')
    await settle()
    session.modes.escape()
    await settle()
    expect(notice()).toBeNull()

    await fakeBrowser.storage.local.set({
      'rasd:settings': { shortcuts: { toolKeys: { inspect: 'KeyJ' } } },
    })
    await settle()
    session.modes.set('inspect')
    await settle()
    press('Escape')
    await settle()
    expect(notice()).toContain('⌥⇧J')
  })

  it('القطّارة لا تلتقط الشاشة خارج وضعها، وتلتقطها عند دخوله', async () => {
    const session = await boot()
    const frames = () => sent.filter((m) => m.type === 'colour/frame').length

    // كل وضع غير اللون: التمرير يطلب إطارًا، ولا لقطة — اللقطة تُخفي الطبقة.
    for (const mode of ['idle', 'compare', 'measure'] as const) {
      session.modes.set(mode)
      await settle()
      window.dispatchEvent(new Event('scroll'))
      await settle(200)
    }
    expect(frames()).toBe(0)

    // الدخول وحده يطلب اللقطة، بلا حركة مؤشِّر ولا تمرير.
    session.modes.set('colour')
    await settle(200)
    expect(frames()).toBe(1)
  })

  it('خطأ القطّارة لا يظهر خارج وضع اللون، ويبقى ظاهرًا فيه', async () => {
    frameReply = () =>
      Promise.resolve({ ok: false, error: { code: 'unknown', message: 'تعذّر الالتقاط' } })
    const session = await boot()
    const text = () => session.host.layer.textContent ?? ''

    session.modes.set('colour')
    await settle(200)
    expect(session.host.layer.querySelector('[data-rasd-ov="colour-error"]')).not.toBeNull()
    expect(session.host.layer.querySelector('[data-rasd-ov="notice"]')).toBeNull()

    session.modes.set('idle')
    await settle()
    window.dispatchEvent(new Event('scroll'))
    await settle(200)
    expect(text()).not.toContain('تعذّرت قراءة اللون')
    expect(session.host.layer.querySelector('[data-rasd-ov="colour-error"]')).toBeNull()
  })

  it('`Esc` يُلغي التقاط الظاهر المؤجَّل كلّه — الدخول التالي إلى المنطقة لا يبدأ عدًّا', async () => {
    await patchSettings({ capture: { delaySeconds: 3 } } as never)
    const session = await boot()
    const countdown = () => session.host.layer.querySelector('[data-rasd-ov="countdown"]')

    await fromBackground('capture/start', { kind: 'viewport' })
    await settle()
    expect(session.modes.mode.peek()).toBe('area')
    expect(countdown()).not.toBeNull()

    press('Escape')
    await settle()
    expect(countdown()).toBeNull()

    session.modes.set('idle')
    await settle()
    session.modes.set('area')
    await settle()
    expect(countdown()).toBeNull()
  })

  it('مغادرة المنطقة إلى أداة أخرى أثناء العدّ تُلغيه أيضًا', async () => {
    await patchSettings({ capture: { delaySeconds: 3 } } as never)
    const session = await boot()
    const countdown = () => session.host.layer.querySelector('[data-rasd-ov="countdown"]')

    await fromBackground('capture/start', { kind: 'viewport' })
    await settle()
    expect(countdown()).not.toBeNull()

    session.modes.set('measure')
    await settle()
    session.modes.set('area')
    await settle()
    expect(countdown()).toBeNull()
  })

  // المراجعة المستقلّة لـ`STAGES/04`: رفضُ الدخول إلى المنطقة (سحبٌ جارٍ في أداة أخرى) كان يُبقي
  // التقاطًا مؤجَّلًا مسلَّحًا، فيبدأ العدّ عند دخولٍ لاحق لم يُطلب له ويُحفظ الظاهر كلّه.
  it('أمر التقاط يُرفض دخوله إلى المنطقة لا يُسلِّح عدًّا لدخولٍ لاحق', async () => {
    await patchSettings({ capture: { delaySeconds: 3 } } as never)
    const session = await boot()
    const countdown = () => session.host.layer.querySelector('[data-rasd-ov="countdown"]')

    session.modes.set('measure')
    session.modes.busy.value = true
    await settle()
    await fromBackground('capture/start', { kind: 'viewport' })
    await settle()
    expect(session.modes.mode.peek()).toBe('measure')
    expect(countdown()).toBeNull()

    session.modes.busy.value = false
    session.modes.set('area')
    await settle()
    expect(countdown()).toBeNull()
  })

  it('تأجيل الالتقاط يُقرأ حيًّا — تغييره والطبقة قائمة يسري على الالتقاط التالي', async () => {
    const session = await boot()
    const countdown = () => session.host.layer.querySelector('[data-rasd-ov="countdown"]')

    await patchSettings({ capture: { delaySeconds: 3 } } as never)
    await settle()
    await fromBackground('capture/start', { kind: 'viewport' })
    await settle()
    expect(countdown()).not.toBeNull()
  })

  /**
   * تدقيق Copilot، N2 — مؤكَّد في كروم: نقرةٌ في إطار فرعي ثمّ تحديد منطقة، فيذهب `↵` إلى الإطار ولا
   * يُحفظ شيء. الأدوات تكبت `pointerdown` على الطبقة (كي لا يُحدَّد نصّ الصفحة)، فيكبت معه انتقال
   * التركيز الطبيعي خارج الإطار، ومستمع المفاتيح على النافذة العليا وحدها.
   */
  it('**الضغط على الطبقة يُخرج التركيز من إطارٍ فرعي** — فيصل `↵` و`Esc` إلى رصد', async () => {
    const session = await boot()
    session.modes.set('area')
    await settle()
    const frame = document.createElement('iframe')
    document.body.append(frame)
    frame.focus()
    expect(document.activeElement, 'التمهيد: التركيز في الإطار').toBe(frame)
    const blur = vi.spyOn(frame, 'blur')

    session.host.layer.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }),
    )

    expect(blur).toHaveBeenCalledTimes(1)
    expect(document.activeElement).not.toBe(frame)
    frame.remove()
  })

  it('**وإطارٌ داخل جذر ظلّ مفتوح يُخرج منه التركيز كذلك** — `activeElement` يقف عند المضيف', async () => {
    const session = await boot()
    session.modes.set('area')
    await settle()
    const embed = document.createElement('my-embed')
    const frame = document.createElement('iframe')
    embed.attachShadow({ mode: 'open' }).append(frame)
    document.body.append(embed)
    frame.focus()
    expect(document.activeElement, 'التمهيد: المستند يرى المضيف لا الإطار').toBe(embed)
    const blur = vi.spyOn(frame, 'blur')

    session.host.layer.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }),
    )

    expect(blur).toHaveBeenCalledTimes(1)
    embed.remove()
  })

  it('ولا يمسّ تركيزًا ليس في إطار — ضابط', async () => {
    const session = await boot()
    session.modes.set('area')
    await settle()
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    const blur = vi.spyOn(field, 'blur')

    session.host.layer.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }),
    )

    expect(blur).not.toHaveBeenCalled()
    field.remove()
  })

  /**
   * تدقيق R4، R4-02 — مؤكَّد في كروم 10/10: نقرةٌ في إطار ثمّ تفعيل أداة ثمّ `Esc` **قبل أي ضغطة على الطبقة**،
   * فيذهب `Esc` إلى الإطار وتبقى الأداة. التفعيل نفسه يُخرج التركيز من الإطار كما تُخرجه الضغطة على الطبقة.
   */
  it('**تفعيل أداة والتركيز في إطارٍ فرعي يُخرجه منه** — فيصل `Esc` قبل أي ضغطة على الطبقة', async () => {
    const session = await boot()
    const frame = document.createElement('iframe')
    document.body.append(frame)
    frame.focus()
    expect(document.activeElement, 'التمهيد: التركيز في الإطار').toBe(frame)
    const blur = vi.spyOn(frame, 'blur')

    session.modes.set('area')
    await settle()

    expect(blur).toHaveBeenCalled()
    press('Escape')
    await settle()
    expect(session.modes.mode.value).toBe('idle')
    frame.remove()
  })

  it('والتفعيل لا يمسّ حقلًا مركَّزًا في الصفحة نفسها — ضابط', async () => {
    const session = await boot()
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    const blur = vi.spyOn(field, 'blur')

    session.modes.set('inspect')
    await settle()

    expect(blur).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(field)
    field.remove()
  })

  /**
   * تدقيق R4، R4-03 — مؤكَّد في كروم 10/10: إطارٌ داخل جذر ظلّ **مغلق** يُسقط `↵`. `shadowRoot` في الجذر المغلق
   * `null`، فيقف البحث عند المضيف. سكربت المحتوى يملك ما لا تملكه الصفحة: `chrome.dom.openOrClosedShadowRoot`
   * (كروم) و`Element.openOrClosedShadowRoot` (Firefox) — `shadowRootOf` في `platform/capabilities.ts`.
   */
  it('**وإطارٌ داخل جذر ظلّ مغلق يُخرج منه التركيز كذلك**', async () => {
    const session = await boot()
    session.modes.set('area')
    await settle()
    const embed = document.createElement('my-closed-embed')
    const root = embed.attachShadow({ mode: 'closed' })
    const frame = document.createElement('iframe')
    root.append(frame)
    document.body.append(embed)
    Object.assign(globalThis.chrome, {
      dom: { openOrClosedShadowRoot: (el: Element) => (el === embed ? root : el.shadowRoot) },
    })
    try {
      frame.focus()
      expect(document.activeElement, 'التمهيد: المستند يرى المضيف').toBe(embed)
      expect(embed.shadowRoot, 'التمهيد: الجذر مغلق').toBeNull()
      const blur = vi.spyOn(frame, 'blur')

      session.host.layer.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }),
      )

      expect(blur).toHaveBeenCalledTimes(1)
    } finally {
      delete (globalThis.chrome as { dom?: unknown }).dom
      embed.remove()
    }
  })

  /**
   * المراجعة المستقلّة (R4-02): الالتقاط المؤجَّل يمرّ عبر وضع «منطقة»، والتأجيل موجودٌ ليُصوَّر تركيزٌ في حقل —
   * ولو كان في إطار (نموذج دفع). دخولُه لا يُخرج التركيز من الإطار؛ والكلفة أن `Esc` أثناء هذا العدّ يذهب إلى الإطار.
   */
  it('**والتقاط الظاهر المؤجَّل لا يُخرج التركيز من إطار** — حالة التركيز هي ما يُراد تصويره', async () => {
    await patchSettings({ capture: { delaySeconds: 3 } } as never)
    const session = await boot()
    const frame = document.createElement('iframe')
    document.body.append(frame)
    frame.focus()
    const blur = vi.spyOn(frame, 'blur')

    await fromBackground('capture/start', { kind: 'viewport' })
    await settle()

    expect(session.modes.mode.peek(), 'التمهيد: العدّ في وضع «منطقة»').toBe('area')
    expect(blur).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(frame)
    frame.remove()
  })

  it('عدّ المنطقة المؤجَّل يجعل الطبقة خاملة للمؤشِّر ولا يفسد المستطيل بالنقر، و`Esc` يُلغي العدّ وحده ويبقي التحديد', async () => {
    await patchSettings({ capture: { delaySeconds: 3 } } as never)
    const session = await boot()
    const countdown = () => session.host.layer.querySelector('[data-rasd-ov="countdown"]')

    session.modes.set('area')
    await settle()
    expect(session.host.layer.hasAttribute('data-rasd-interactive')).toBe(true)

    // يرسم مستطيلًا 120×80 في وضع المنطقة
    session.host.layer.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: 20,
        clientY: 30,
        button: 0,
        pointerId: 1,
        bubbles: true,
      }),
    )
    session.host.layer.dispatchEvent(
      new PointerEvent('pointermove', {
        clientX: 140,
        clientY: 110,
        pointerId: 1,
        bubbles: true,
      }),
    )
    session.host.layer.dispatchEvent(
      new PointerEvent('pointerup', {
        clientX: 140,
        clientY: 110,
        pointerId: 1,
        bubbles: true,
      }),
    )
    await settle()
    expect(session.area.state.phase.peek()).toBe('ready')
    expect(session.area.state.rect.peek()).toMatchObject({ width: 120, height: 80 })

    // يبدأ العدّ بـ Enter
    press('Enter')
    await settle()
    expect(countdown()).not.toBeNull()
    expect(
      session.host.layer.hasAttribute('data-rasd-interactive'),
      'الطبقة خاملة للمؤشِّر أثناء العدّ كي تمرّ النقرات إلى الصفحة',
    ).toBe(false)

    // نقرة أثناء العدّ لا تفسد المستطيل المحدَّد
    session.host.layer.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: 300,
        clientY: 300,
        button: 0,
        pointerId: 2,
        bubbles: true,
      }),
    )
    session.host.layer.dispatchEvent(
      new PointerEvent('pointerup', {
        clientX: 300,
        clientY: 300,
        pointerId: 2,
        bubbles: true,
      }),
    )
    expect(session.area.state.rect.peek()).toMatchObject({ width: 120, height: 80 })

    // Esc أثناء عدّ منطقة محدَّدة يلغي العدّ وحده ويبقي المستطيل المختار في وضع المنطقة
    press('Escape')
    await settle()
    expect(countdown()).toBeNull()
    expect(session.modes.mode.peek()).toBe('area')
    expect(session.area.state.phase.peek()).toBe('ready')
    expect(session.area.state.rect.peek()).toMatchObject({ width: 120, height: 80 })
    expect(session.host.layer.hasAttribute('data-rasd-interactive')).toBe(true)
  })

  it('إغلاق لوحة المقارنة يحرّر `objectUrl` للمرجع، وإغلاق معرض المقاسات لا يبطل عنوان المرجع الحيّ', async () => {
    const TINY_PNG =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=='
    Object.assign(globalThis.chrome.runtime, {
      sendMessage: vi.fn((envelope: { type: string; payload: unknown }) => {
        sent.push({ type: envelope.type, payload: envelope.payload })
        if (envelope.type === 'reference/set') {
          return Promise.resolve({
            ok: true,
            value: {
              base64: TINY_PNG,
              mime: 'image/png',
              exclusions: [],
              suggested: [],
            },
          })
        }
        if (envelope.type === 'reference/load') {
          return Promise.resolve({ ok: true, value: null })
        }
        return Promise.resolve({ ok: true, value: { ok: true } })
      }),
    })

    const revoked: string[] = []
    let seq = 0
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:ref/${++seq}`)
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => {
      revoked.push(u)
    })
    const origImage = globalThis.Image
    class FakeImage {
      naturalWidth = 100
      naturalHeight = 80
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_v: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('Image', FakeImage)

    try {
      const session = await boot()
      session.modes.set('compare')
      await settle()

      // يرفع صورة مرجع مباشرة عبر drop على compare-idle لتفعيل ComparePanel
      const dropZone = session.host.layer.querySelector('.rasd-ov-cmp-dropzone')
      expect(dropZone).not.toBeNull()
      const file = new File([new Uint8Array([137, 80, 78, 71])], 'ref.png', { type: 'image/png' })
      const dt = { files: [file], types: ['Files'] }
      const dropEvent = new Event('drop', { bubbles: true, cancelable: true })
      Object.defineProperty(dropEvent, 'dataTransfer', { value: dt })
      dropZone?.dispatchEvent(dropEvent)
      await settle(100)

      const firstUrl = session.compare.state.reference.peek()?.url
      expect(firstUrl).toBe('blob:ref/1')

      // يفتح معرض المقاسات ويسقط صورة جديدة على المقاس الحيّ ثم يغلق المعرض
      session.host.layer.querySelector<HTMLButtonElement>('.rasd-ov-cmp-vp-btn')?.click()
      await settle(80)
      const galleryDropZones = session.host.layer.querySelectorAll<HTMLElement>(
        '.rasd-ov-vpg-thumb-empty',
      )
      expect(galleryDropZones.length).toBeGreaterThan(0)
      for (const zone of galleryDropZones) {
        const gDrop = new Event('drop', { bubbles: true, cancelable: true })
        Object.defineProperty(gDrop, 'dataTransfer', { value: dt })
        zone.dispatchEvent(gDrop)
      }
      await settle(100)
      const activeUrl = session.compare.state.reference.peek()?.url
      expect(activeUrl).toBeDefined()
      expect(activeUrl).not.toBe(firstUrl)

      // يغلق معرض المقاسات: يجب ألّا يُبطَل عنوان المرجع الحيّ
      session.host.layer
        .querySelector<HTMLButtonElement>(
          '[data-rasd-ov="viewport-gallery"] button[aria-label="إغلاق"]',
        )
        ?.click()
      await settle()
      expect(revoked).not.toContain(activeUrl)

      // يغلق لوحة المقارنة بزرّ الإغلاق: يجب أن يُحرَّر عنوان المرجع الحيّ
      const closeBtn = session.host.layer.querySelector<HTMLButtonElement>(
        '[data-rasd-ov="compare-panel"] button[aria-label="إغلاق"]',
      )
      expect(closeBtn).not.toBeNull()
      closeBtn?.click()
      await settle()
      expect(session.compare.state.reference.peek()).toBeNull()
      expect(revoked).toContain(activeUrl)
    } finally {
      createSpy.mockRestore()
      revokeSpy.mockRestore()
      vi.stubGlobal('Image', origImage)
    }
  })

  it('تفكيك الطبقة أثناء جلسة التقاط كامل ينهي الجلسة ويستعيد DOM الصفحة', async () => {
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    Object.defineProperty(document, 'images', {
      value: [],
      configurable: true,
    })
    Object.defineProperty(document, 'fonts', {
      value: { ready: Promise.resolve() },
      configurable: true,
    })
    try {
      const session = await boot()
      await prepareFullPage(window, session.host.hostEl)
      expect(hasFullPageSession()).toBe(true)

      session.teardown()
      teardown = null
      expect(hasFullPageSession()).toBe(false)
    } finally {
      scrollSpy.mockRestore()
    }
  })

  it('تحريك مقبض الفاصل `.rasd-ov-split-handle` بالأسهم في طور التقسيم لا يزيح صورة المرجع (`compare.nudge`)', async () => {
    const session = await boot()
    session.modes.set('compare')
    session.compare.state.reference.value = {
      url: 'blob:ref/split',
      naturalWidth: 400,
      naturalHeight: 300,
    }
    session.compare.setDisplayMode('split')
    await settle()

    const handle = session.host.layer.querySelector('.rasd-ov-split-handle') as HTMLElement
    expect(handle).not.toBeNull()
    const beforeTx = session.compare.state.transform.value.tx
    const beforeSplit = session.compare.state.splitPosition.value

    handle.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    )
    await settle()

    // مقبض التقسيم وحده يتحرّك، وإزاحة المرجع تبقى ثابتة
    expect(session.compare.state.splitPosition.value).not.toBe(beforeSplit)
    expect(session.compare.state.transform.value.tx).toBe(beforeTx)
  })
})
