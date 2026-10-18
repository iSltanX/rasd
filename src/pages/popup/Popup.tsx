import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'

import { formatHuman } from '@/shared/bidi'
import {
  CHANNELS,
  openChannel,
  send,
  sendToTab,
  type ActivationFailure,
  type ToolName,
} from '@/shared/messaging'
import { originPatternFor, requestHostPermission } from '@/shared/permissions'
import { selectPopupState, type PopupContext, type PopupStateName } from '@/shared/popup-state'
import { openReport } from '@/shared/report-link'
import { getSession, watchSession, type SessionState } from '@/shared/storage/session'

import { SHARE_PARAM } from '../share/param'

import {
  copyCaptureImage,
  loadRecent,
  POPUP_MARKS,
  savedStatusLine,
  type PopupLoad,
} from './context'
import { Footer } from './parts/Footer'
import { Header } from './parts/Header'
import styles from './Popup.module.css'
import { Cancelled } from './views/Cancelled'
import { CaptureError } from './views/CaptureError'
import { Capturing } from './views/Capturing'
import { Default } from './views/Default'
import { FirstRun } from './views/FirstRun'
import { LiveMode } from './views/LiveMode'
import { Offline } from './views/Offline'
import { Permission } from './views/Permission'
import { Restricted } from './views/Restricted'
import { Success, type SuccessAction } from './views/Success'

import type { JSX } from 'preact'

type Loaded = PopupLoad

/** مهمّتان بالعرض نفسه — فكتابةٌ في الجلسة لا تمسّ المهمّة (وضع تبويبٍ آخر) لا تعيد رسم النافذة. */
function sameJob(a: PopupContext['job'], b: PopupContext['job']): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.kind === b.kind && a.done === b.done && a.total === b.total
}

/** مضيف التبويب ومساره الأوّل كما يكتبه الإطار: `figma.com / design-systems`. */
function pageLabel(url: string): string {
  try {
    const u = new URL(url)
    const first = u.pathname.split('/').find(Boolean)
    const host = u.hostname.replace(/^www\./, '') || u.protocol + '//'
    return first ? `${host} / ${first}` : host
  } catch {
    return url
  }
}

/** سطر الحالة تحت الاسم لكل حالة — نصوص ترويسات `13 — Extension Popup`. */
const STATUS_BY_STATE: Record<PopupStateName, (l: Loaded) => string> = {
  default: (l) => pageLabel(l.origin),
  // الإطار يكتب عنوان الصفحة الممنوعة (`chrome://settings`)، والسبب في جسم الحالة.
  restricted: (l) => l.origin,
  offline: () => 'لا يوجد اتصال',
  'first-run': () => 'جاهز في هذه الصفحة',
  permission: () => 'لم يُمنح الإذن',
  capturing: (l) =>
    l.context.job
      ? `تجميع المقطع ${formatHuman(l.context.job.done)} من ${formatHuman(l.context.job.total)}`
      : '',
  'inspect-active': () => 'مرّر فوق أي عنصر لفحصه',
  colors: () => 'مرّر فوق أي نقطة والتقط لونها',
}

/**
 * نصّ شاشة «لم تبدأ الأداة» بسبب الرفض. `busy` يقول ما يقع فعلًا — التقاطٌ كامل جارٍ، ربّما في تبويب
 * آخر لا تعرضه هذه النافذة — لا «تعذّر تشغيل رصد في هذه الصفحة» التي توحي بأن الصفحة هي العلّة.
 */
function activationMessage(reason: ActivationFailure | null): string {
  if (reason === 'no-receiver') return 'تعذّر بدء الأداة — أعد تحميل الصفحة ثم حاول.'
  if (reason === 'busy') return 'ثمّة التقاط كامل جارٍ بالفعل. انتظر حتى ينتهي ثم حاول.'
  return 'تعذّر تشغيل رصد في هذه الصفحة.'
}

/** فشل عملية يُعرض شاشةً (`popup / error` أو `popup / cancelled`) لا سطرًا في الترويسة. */
interface Failure {
  readonly kind: 'error' | 'cancelled'
  readonly title: string
  readonly message: string
  /** ما يُعاد بـ«أعد المحاولة» أو «التقط من جديد»: أداة، أو إعادة فحص مشكلات الصفحة. */
  readonly retry: ToolName | 'recheck-issues' | null
  /** رمز الفشل كما ردّت الخلفية — يملأ «أبلغ عن المشكلة» مع الأداة. */
  readonly code?: string
}

export function Popup({ initial }: { initial: Promise<Loaded | null> }): JSX.Element | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [dismissedOffline, setDismissedOffline] = useState(false)
  const [firstRunDone, setFirstRunDone] = useState(false)
  const [success, setSuccess] = useState<{ width: number; height: number; id?: string } | null>(
    null,
  )
  const [successThumb, setSuccessThumb] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [liveProgress, setLiveProgress] = useState<{ done: number; total: number } | null>(null)
  /** فشل تفعيل أو التقاط مُبلَّغ عنه — يبقي النافذة مفتوحة ويعرض شاشته. */
  const [failure, setFailure] = useState<Failure | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  /**
   * هل تعرض النافذة التقاطًا جاريًا **لتبويبها** (`session.job` المقروءة عند الفتح)؟ مرجعٌ لا حالة: مستمع القناة
   * أدناه يُركَّب مرّة واحدة فلا يرى حالةً تُضبط بعده. يحكم `interrupted` وحده — انظر مستمع القناة.
   */
  const showsTabJob = useRef(false)
  /**
   * وصلت النافذةَ نهايةُ المهمّة (`done` أو `failed`). `interrupted` بعدها من خلَفٍ أقلع لا يمحوها: عاملٌ مات بين
   * بثّ `done` ومسح المهمّة تبقى بعده يتيمةٌ ملتزمة، والنجاح المعروض صادق (المراجعة المستقلّة).
   */
  const settled = useRef(false)

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // اشتراك حيّ في قناة المهمّة: تقدّم فعلي يحرّك شريط `Capturing`، و`done` بأبعاد صالحة
  // هو المسار الوحيد نحو `success`، و`failed` يعرض `popup / error` أو `popup / cancelled`
  // بحسب رمزه — الإلغاء تُرسله الخلفية `failed` برمز `cancelled` (`lifecycle.ts`).
  //
  // **وتعود القناة إن انقطعت**: الانقطاع والنافذة مفتوحة موتُ العامل، والعودة توقظ خلَفه فيستعيد المهمّة
  // اليتيمة ويبثّ `interrupted` إليها هي — وبلا عودة بقيت على «جارٍ الالتقاط» (تدقيق R4، R4-01).
  useEffect(() => {
    const channel = openChannel(CHANNELS.job, {
      onMessage: (message) => {
        if (!showsTabJob.current || settled.current) return
        if (message.kind === 'progress') {
          setLiveProgress({ done: message.done, total: message.total })
        } else if (message.kind === 'done') {
          const result = message.result as
            { width?: unknown; height?: unknown; id?: unknown } | undefined
          if (typeof result?.width === 'number' && typeof result.height === 'number') {
            settled.current = true
            // المعرّف يُقرأ إن وُجد كي يفتح زرّ «تعليق» اللقطة التي التُقطت
            // للتوّ لا محرّرًا فارغًا. وغيابه لا يُسقط حالة النجاح.
            setSuccess({
              width: result.width,
              height: result.height,
              ...(typeof result.id === 'string' ? { id: result.id } : {}),
            })
          }
        } else if (message.kind === 'failed') {
          // البثّ يصل إلى كل نافذة، وحارس `showsTabJob.current` أعلاه يضمن أن نافذة تبويبٍ آخر لا تعرض
          // فشلًا أو نجاحًا لالتقاطٍ لم يجرِ فيها.
          const interrupted =
            message.code === 'interrupted' || message.code === 'interrupted-saving'
          settled.current = true
          setLiveProgress(null)
          setFailure(
            message.code === 'cancelled'
              ? {
                  kind: 'cancelled',
                  title: 'لم تُحفظ لقطة',
                  message: message.message,
                  retry: 'full-page',
                }
              : {
                  kind: 'error',
                  // `interrupted-saving`: مات العامل بعد بدء الحفظ، فربّما حُفظت — لا «لم تُحفظ» (R4-06).
                  title:
                    message.code === 'interrupted-saving'
                      ? 'تعذّر التأكّد من الحفظ'
                      : 'لم تُحفظ اللقطة',
                  // `interrupted`: عاملٌ مات أثناء الالتقاط فاستعاد خلَفُه الصفحة (`recoverOrphanedJob`) —
                  // الصفحة لم تتوقّف عن الاستجابة، فنصّ الخلفية هو الصادق.
                  message: interrupted
                    ? message.message
                    : 'توقّفت الصفحة عن الاستجابة قبل اكتمال الالتقاط. أعد المحاولة.',
                  retry: 'full-page',
                  code: message.code,
                },
          )
        }
      },
    })
    return () => channel.close()
  }, [])

  // **`useLayoutEffect` لا `useEffect`**: الأخير يُشترَك فيه بعد الإطار التالي،
  // فتنتظر بياناتٌ وصلت إطارًا كاملًا قبل أن تُركَّب. هذا يشترك ساعة التركيب
  // الأول، فيتركّب العرض ساعة وصولها — ميزانية أول عرض 100ms (`loadPopup`).
  useLayoutEffect(() => {
    let cancelled = false
    void initial.then((value) => {
      if (!cancelled && value) {
        showsTabJob.current = value.context.job !== null
        setLoaded(value)
      }
    })
    return () => {
      cancelled = true
    }
  }, [initial])

  // علامة أوّل عرضٍ للبيانات مرّةً واحدة — تحديثات الجلسة الحيّة بعده ليست «أوّل عرض».
  const ready = loaded !== null
  useLayoutEffect(() => {
    if (ready) performance.mark(POPUP_MARKS.commit)
  }, [ready])

  /*
   * مهمّة التبويب من الجلسة **حيّةً** لا كما قُرئت عند الفتح: عاملٌ يموت يمسح خلَفُه المهمّة، وبثّه قد يسبق
   * عودة القناة فلا يصلها — فالجلسة الممسوحة وحدها تُخرج النافذة من «جارٍ الالتقاط» (تدقيق R4، R4-01).
   * و`showsTabJob` يُرفع حين تظهر مهمّة التبويب ولا يُنزَل حين تُمسح: الاستعادة تمسح ثمّ تبثّ `interrupted`.
   */
  const tabId = loaded?.tabId
  useEffect(() => {
    if (tabId === undefined) return undefined
    const apply = (session: SessionState) => {
      const job = session.job && session.job.tabId === tabId ? session.job : null
      if (job) showsTabJob.current = true
      setLoaded((prev) =>
        prev && !sameJob(prev.context.job, job)
          ? { ...prev, context: { ...prev.context, job } }
          : prev,
      )
    }
    const stop = watchSession(apply)
    // ومسحٌ وقع بين قراءة الفتح والاشتراك لا يبلغه حدث — فقراءةٌ واحدة بعد الاشتراك (المراجعة المستقلّة).
    void getSession().then(apply)
    return stop
  }, [tabId])

  // مصغَّرة اللقطة التي حُفظت للتوّ: أحدث سجلّ في المكتبة هو هي.
  useEffect(() => {
    if (!success?.id) return
    let cancelled = false
    void loadRecent().then((recent) => {
      const entry = recent.find((r) => r.record.id === success.id)
      if (!cancelled && entry?.thumbUrl) setSuccessThumb(entry.thumbUrl)
    })
    return () => {
      cancelled = true
    }
  }, [success?.id])

  /*
   * الترويسة والجسم من مصدرٍ واحد: التقدّم الحيّ من القناة إن وصل، وإلا نبض الجلسة. الجلسة لا تُكتب إلا كل
   * `PROGRESS_PERSIST_MS`، فقراءتها في الترويسة وحدها عرضت «تجميع المقطع ٠ من ٠» فوق «المقطع ٣ من ٥٠» (R4-07).
   */
  const context = useMemo<PopupContext | null>(() => {
    if (!loaded) return null
    const { job } = loaded.context
    return {
      ...loaded.context,
      job: job && liveProgress ? { ...job, ...liveProgress } : job,
      online,
    }
  }, [loaded, liveProgress, online])

  const originLabel = useMemo(() => {
    if (!loaded?.origin) return ''
    try {
      return new URL(loaded.origin).hostname
    } catch {
      return loaded.origin
    }
  }, [loaded])

  if (!loaded || !context) return <div class={styles.shell} />

  const selected = selectPopupState(context)
  const stateName: PopupStateName =
    success || failure ? 'default' : selected === 'first-run' && firstRunDone ? 'default' : selected

  const status = failure
    ? failure.kind === 'cancelled'
      ? 'أُلغي الالتقاط'
      : 'تعذّر الالتقاط'
    : success
      ? savedStatusLine(success.width, success.height, Boolean(success.id))
      : STATUS_BY_STATE[stateName]({ ...loaded, context })

  /**
   * **لا تُغلق النافذة إلا على نجاح مؤكَّد.**
   *
   * التفعيل يردّ صادقًا (`boot-failed`/`no-receiver`)، والفشل يُعرض شاشة
   * `popup / error` بإعادة محاولة — لا سطرًا يسهل تفويته في الترويسة.
   */
  const runTool = (tool: ToolName) => {
    setFailure(null)
    void send('tool/activate', { tool, tabId: loaded.tabId }).then((reply) => {
      if (reply.ok && reply.value.started) {
        window.close()
        return
      }
      setFailure({
        kind: 'error',
        title: 'لم تبدأ الأداة',
        message: activationMessage(reply.ok && !reply.value.started ? reply.value.reason : null),
        retry: tool,
        code: reply.ok ? (reply.value.started ? 'unknown' : reply.value.reason) : reply.error.code,
      })
    })
  }

  /**
   * «أعد الفحص» في قسم مشكلات الصفحة: الخلفية تحقن الطبقة وتطلب الفحص، والنتيجة تُعرض في لوحة الطبقة
   * لا هنا — فتُغلق النافذة على البدء وحده. **والفشل يبقيها مفتوحة على شاشة الخطأ** كما في `runTool`.
   */
  const recheckIssues = () => {
    setFailure(null)
    void send('issue/recheck-tab', { tabId: loaded.tabId }).then((reply) => {
      if (reply.ok && reply.value.started) {
        window.close()
        return
      }
      setFailure({
        kind: 'error',
        title: 'لم تبدأ إعادة الفحص',
        message:
          reply.ok && !reply.value.started && reply.value.reason === 'no-receiver'
            ? 'تعذّر بدء الفحص — أعد تحميل الصفحة ثم حاول.'
            : 'تعذّر إعادة فحص مشكلات هذه الصفحة.',
        retry: 'recheck-issues',
        code: reply.ok ? (reply.value.started ? 'unknown' : reply.value.reason) : reply.error.code,
      })
    })
  }

  /** يعيد ما فشل: أداةً أو فحص المشكلات، وبلا مرجع يعود إلى الحالة الافتراضية. */
  const retryFailed = (retry: Failure['retry']) => {
    if (retry === 'recheck-issues') recheckIssues()
    else if (retry) runTool(retry)
    else setFailure(null)
  }

  const exitLiveMode = () => {
    void sendToTab({ tabId: loaded.tabId }, 'mode/set', { mode: 'idle' }).then(() => window.close())
  }

  /**
   * إلغاء مهمّة الالتقاط الكامل — **لا `mode/set idle`**.
   *
   * الحلقة تعيش في الـservice worker ويملكها `AbortController` هناك، فلا يوقفها
   * تبديلُ وضعٍ في الصفحة. `fullpage/cancel` هي التي تصل إليه — وهي رسالة إلى
   * الخلفية (`send`) لا إلى التبويب (`sendToTab`).
   *
   * **والرفض يُقرأ**: `cancelled:false` بعد لحظة الالتزام يعني أن الحفظ بدأ فلا رجعة (D2)، فلا تُغلق النافذة على
   * إلغاءٍ لم يقع — تبقى، ويقول نجاح الحفظ حين يصل إن الإلغاء جاء بعده (تدقيق R4، R4-05).
   */
  const cancelJob = () => {
    void send('fullpage/cancel', undefined).then((reply) => {
      if (reply.ok && !reply.value.cancelled) {
        setNotice('اكتمل الحفظ قبل الإلغاء، فاللقطة محفوظة في المكتبة.')
        return
      }
      window.close()
    })
  }

  const openPage = (page: 'library' | 'settings' | 'onboarding' | 'editor') => {
    void send('page/open', { page }).then(() => window.close())
  }

  /**
   * يفتح المحرر **على لقطة بعينها** — المعرّف يمرّ استعلامًا تبنيه الخلفية. و`share` يفتحه ونافذة المشاركة
   * فوقه: المحرّر يملك المشهد بحجبه وأدوات الخبز، فالمشاركة من هناك لا من النافذة (`STAGES/10`).
   */
  const openEditor = (captureId: string, share = false) => {
    void send('page/open', {
      page: 'editor',
      params: share ? { capture: captureId, [SHARE_PARAM]: '1' } : { capture: captureId },
    }).then(() => window.close())
  }

  const copySuccess = () => {
    if (!success?.id) return
    void copyCaptureImage(success.id).then((outcome) =>
      setNotice(
        outcome === 'copied'
          ? 'نُسخت اللقطة إلى الحافظة.'
          : outcome === 'unsupported'
            ? 'الحافظة تقبل PNG وحدها — افتح اللقطة في المحرّر لنسخها.'
            : 'تعذّر النسخ إلى الحافظة. اللقطة محفوظة في المكتبة.',
      ),
    )
  }

  // بترتيب القراءة في الإطار: تعليق، مقارنة، نسخ، مشاركة. والتعليق والنسخ والمشاركة تحتاج معرّف اللقطة المحفوظة،
  // فبلاه (التصفّح المتخفّي `no-save`) تُعرض معطَّلة بسبب واضح بدل فتح محرّر فارغ أو وسمها «قريبًا».
  const hasSavedCapture = Boolean(success?.id)
  const noSaveReason = 'الحفظ معطَّل في التصفّح المتخفّي'
  const successActions: SuccessAction[] = [
    {
      icon: 'pen',
      label: 'تعليق',
      onClick: () => (success?.id ? openEditor(success.id) : undefined),
      disabled: !hasSavedCapture,
      disabledReason: noSaveReason,
    },
    { icon: 'split-view', label: 'مقارنة', onClick: () => runTool('compare') },
    {
      icon: 'copy',
      label: 'نسخ',
      onClick: copySuccess,
      disabled: !hasSavedCapture,
      disabledReason: noSaveReason,
    },
    {
      icon: 'share',
      label: 'مشاركة',
      onClick: () => (success?.id ? openEditor(success.id, true) : undefined),
      disabled: !hasSavedCapture,
      disabledReason: noSaveReason,
    },
  ]

  let body: JSX.Element

  if (failure) {
    body =
      failure.kind === 'cancelled' ? (
        <Cancelled onRestart={() => retryFailed(failure.retry)} onClose={() => window.close()} />
      ) : (
        <CaptureError
          title={failure.title}
          message={failure.message}
          onRetry={() => retryFailed(failure.retry)}
          onReport={() => {
            openReport({
              tool: failure.retry === 'recheck-issues' ? 'issues' : failure.retry,
              code: failure.code ?? null,
            })
            window.close()
          }}
        />
      )
  } else if (success) {
    body = (
      <Success
        thumbUrl={successThumb}
        actions={successActions}
        saved={hasSavedCapture}
        notice={notice}
        onOpenLibrary={() => openPage('library')}
      />
    )
  } else {
    switch (stateName) {
      case 'restricted':
        body = context.restriction.injectable ? (
          <div class={styles.body} />
        ) : (
          <Restricted
            reason={context.restriction.reason}
            onManageSites={() =>
              void send('page/open', {
                page: 'settings',
                params: { section: 'privacy', view: 'excluded-sites' },
              }).then(() => window.close())
            }
          />
        )
        break

      case 'offline':
        if (dismissedOffline) {
          body = (
            <Default
              onTool={runTool}
              recent={loaded.recent}
              onOpenRecent={openEditor}
              onOpenLibrary={() => openPage('library')}
              pageIssues={loaded.pageIssues}
              onShowIssues={() => runTool('issues')}
              onRecheckIssues={recheckIssues}
            />
          )
        } else {
          body = (
            <Offline
              onContinue={() => setDismissedOffline(true)}
              onRetry={() => setOnline(navigator.onLine)}
            />
          )
        }
        break

      case 'first-run':
        body = (
          <FirstRun
            onStart={() => {
              void send('settings/patch', {
                patch: { onboarding: { completed: true, completedAt: Date.now() } },
              }).then(() => setFirstRunDone(true))
            }}
            onTour={() => openPage('onboarding')}
          />
        )
        break

      case 'permission':
        body = (
          <Permission
            origin={originLabel}
            onAllowOrigin={() => {
              const pattern = originPatternFor(loaded.origin)
              if (!pattern) return
              void requestHostPermission([pattern]).then(() => window.close())
            }}
            onAllowOnce={() => window.close()}
          />
        )
        break

      case 'capturing':
        body = context.job ? (
          <Capturing done={context.job.done} total={context.job.total} onCancel={cancelJob} />
        ) : (
          <div class={styles.body} />
        )
        break

      case 'inspect-active':
        body = (
          <LiveMode
            tone="inspect"
            title="وضع الفحص مُفعّل"
            hint="مرّر فوق أي عنصر في الصفحة لفحصه. تفاصيله في لوح الفحص داخل الصفحة."
            exitLabel="إنهاء الفحص"
            onExit={exitLiveMode}
          />
        )
        break

      case 'colors':
        body = (
          <LiveMode
            tone="colors"
            title="وضع اختيار اللون مُفعّل"
            hint="مرّر فوق أي نقطة في الصفحة والتقط لونها. قيمه وصيغه في لوح الألوان داخل الصفحة."
            exitLabel="إنهاء الاختيار"
            onExit={exitLiveMode}
          />
        )
        break

      default:
        body = (
          <Default
            onTool={runTool}
            recent={loaded.recent}
            onOpenRecent={openEditor}
            onOpenLibrary={() => openPage('library')}
            pageIssues={loaded.pageIssues}
            onShowIssues={() => runTool('issues')}
            onRecheckIssues={recheckIssues}
          />
        )
    }
  }

  const dataState = failure ? failure.kind : success ? 'success' : stateName

  return (
    <div class={styles.shell} data-popup-state={dataState}>
      <Header status={status} onSettings={() => openPage('settings')} />
      <div class={styles.body}>{body}</div>
      <Footer
        version={chrome.runtime.getManifest().version}
        onOpenLibrary={() => openPage('library')}
      />
    </div>
  )
}
