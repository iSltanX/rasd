<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="Docs/Brand/svg/rasd-lockup-horizontal-dark.svg">
    <img src="Docs/Brand/svg/rasd-lockup-horizontal-light.svg" alt="رصد" width="220">
  </picture>
</p>

<h3 align="center">افحص الواجهة كما تُرسم</h3>

<p align="center">
  إضافة متصفّح للفحص البصري، عربيةٌ أوّلًا: تلتقط وتقيس وتفحص وتقارن فوق الصفحة نفسها،<br>
  وتحفظ ما وجدته على جهازك، وتسلّمه للمطوّر بصيغٍ يفهمها.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/%D8%B1%D8%B5%D8%AF/kliiljnklheljhabgdefbdmkcmdkddce"><b>Chrome Web Store</b></a> · <a href="https://microsoftedge.microsoft.com/addons/detail/rasd/jlkfnipcgpidefhcgcplhicojkejmked"><b>Microsoft Edge Add-ons</b></a> · <a href="https://addons.mozilla.org/en-US/firefox/addon/%D8%B1%D8%B5%D8%AF-rasd/"><b>Firefox Add-ons</b></a><br>
  <sub>الإصدار 2.0.0 · Version 2.0.0 — <a href="https://github.com/iSltanX/rasd/releases/latest">حزم الإصدار · Release packages</a></sub>
</p>

<p align="center">
  <a href="#english">English</a> · <a href="Docs/Privacy.md">الخصوصية</a> · <a href="#developer">للمطوّر</a>
</p>

<p><img src="Docs/Launch/readme/browsers-ar.png" alt="يعمل في Chrome وEdge وBrave وOpera وVivaldi وFirefox" width="100%"></p>

<p><img src="Docs/Launch/readme/hero-ar.png" alt="العنوان تحت حدود تحديد رصد، وقياسٌ حيّ بين عنصرين في صفحة عربية بتكبير الفجوة 32px" width="100%"></p>

## ما يفعله رصد

<p><img src="Docs/Launch/readme/inspect-ar.png" alt="لوحة الفحص: العرض المحسوب 254.66px" width="100%"></p>

الفحص يقرأ الأنماط المحسوبة والصندوق والخط واللون والإتاحة لأي عنصر، ويُنزّلها CSS أو Tailwind أو JSON.

<p><img src="Docs/Launch/readme/colours-ar.png" alt="البكسل تحت القطّارة مكبَّرًا: #2B7FFF" width="100%"></p>

القطّارة تقرأ اللون كما يُرسم ومتغيّر CSS الذي جاء منه، ومعها لوحة ألوان الصفحة وتدرّجاتها وتدقيق التباين في الصفحة كاملة.

<p><img src="Docs/Launch/readme/compare-ar.png" alt="المقارنة بالتقسيم فوق الصفحة الحيّة: 1.7% من البكسلات مختلفة" width="100%"></p>

المقارنة تضع تصميمًا أو لقطة فوق الصفحة — تقسيم وتراكب وشفافية ووميض — بنسبة البكسلات المختلفة واستثناء المناطق
المتغيّرة وتقرير PDF.

<p><img src="Docs/Launch/readme/editor-ar.png" alt="المحرّر: حجبٌ بالتغطية والضبابية مخبوزٌ في البكسلات" width="100%"></p>

المحرّر: ملاحظات مرقّمة وأسهم ونصوص وقصّ، وحجبٌ يُخبز في بكسلات الصورة فلا يُستعاد من الملفّ.

<p>
  <img src="Docs/Launch/readme/library-ar.png" alt="المكتبة: كل شيء على هذا الجهاز" width="49%">
  <img src="Docs/Launch/readme/capture-ar.png" alt="الالتقاط: منطقة بأبعادها" width="49%">
</p>

ومعها القياس بين عنصرين بالبكسل، والمشكلات المربوطة بالعنصر، والتسليم: صورٌ وتقارير ودليل خطوات وحزمة Markdown
وJSON، وصفحة مشاركة تُفتح بلا إنترنت.

## كيف يعمل

<p><img src="Docs/Launch/readme/workflow-ar.png" alt="لاحظ ثمّ قِس ثمّ افحص ثمّ قارن ثمّ وثّق ثمّ سلّم — ولكلّ خطوة قيمتها" width="100%"></p>

## الخصوصية

<p><img src="Docs/Launch/readme/privacy-ar.png" alt="صفر طلب شبكة، وصفر صلاحية دائمة، وصفر حساب، واتّصالان اختياريان" width="100%"></p>

- **محلّيٌّ افتراضيًّا:** «الوضع المحلّي فقط» مفعّل من أوّل تشغيل، وما دام مفعّلًا لا يخرج من رصد طلب شبكة واحد —
  مقيسًا في متصفّح حقيقي.
- **لا صلاحية دائمة على المواقع:** يعمل على الصفحة التي تطلبه عليها بنقرتك.
- **اتّصالان اختياريان فقط**، بنقرتك بعد مراجعة ما سيُرسَل: فتح Issue في مستودعك على GitHub، و«أبلغ عن مشكلة».

التفصيل جملةً جملة بموضعها في الشيفرة: [`Docs/Privacy.md`](Docs/Privacy.md).

## يعمل حيث تعمل أنت

<table dir="rtl">
  <thead>
    <tr><th>المتصفّح</th><th>الإصدار المجرَّب</th><th>المحرّك</th><th>ملاحظة</th></tr>
  </thead>
  <tbody>
    <tr><td><b>Chrome</b></td><td>154.0.8037.93</td><td>Chromium 154</td><td>—</td></tr>
    <tr><td><b>Edge</b></td><td>154.0.4258.53</td><td>Chromium 154</td><td>—</td></tr>
    <tr><td><b>Brave</b></td><td>1.96.59</td><td>Chromium 154</td><td>الألوان بالبكسل دقيقة: القطّارة تفكّ اللقطة بـImageDecoder لا بالقماش فلا يمسّها تمويه البصمة</td></tr>
    <tr><td><b>Opera</b></td><td>136.0.6008.80</td><td>Chromium 152</td><td>ثلاثة اختصارات يحجزها فتُسند يدويًّا</td></tr>
    <tr><td><b>Vivaldi</b></td><td>8.2.4133.80</td><td>Chromium 152</td><td>—</td></tr>
    <tr><td><b>Firefox</b></td><td>157.0</td><td>Gecko 157</td><td>حزمتها الخاصّة من المصدر نفسه، ولا تعمل في النوافذ الخاصّة</td></tr>
  </tbody>
</table>

<p><sub>الحزمة نفسها في كلٍّ منها، مجرَّبةً على macOS في ⁦2026-10-02⁩. الأوامر والفروق في <a href="Docs/Launch/browsers.md"><code>Docs/Launch/browsers.md</code></a>.</sub></p>

## التثبيت

**من المتجر** — [**Chrome Web Store**](https://chromewebstore.google.com/detail/%D8%B1%D8%B5%D8%AF/kliiljnklheljhabgdefbdmkcmdkddce) و[**Microsoft Edge Add-ons**](https://microsoftedge.microsoft.com/addons/detail/rasd/jlkfnipcgpidefhcgcplhicojkejmked)
و[**Firefox Add-ons**](https://addons.mozilla.org/en-US/firefox/addon/%D8%B1%D8%B5%D8%AF-rasd/) (المنشور فيها الإصدار 1.0.1، و2.0.0 يصلها بعد مراجعتها). وOpera Add-ons لم تُنشر بعد؛ يُضاف رابطها هنا حين تُنشر.

**من الحزمة**، للمطوّر والمختبِر:

1. ابنِ الحزمة أو نزّل `rasd-<النسخة>.zip` من [إصدارات GitHub](https://github.com/iSltanX/rasd/releases/latest) وفكّها في مجلّد.
2. افتح صفحة الإضافات في متصفّحك، وفعّل «وضع المطوّر».
3. اختر «تحميل غير مضغوطة» ثمّ المجلّد — تظهر رصد بلا تحذير صلاحيات.
4. ثبّتها في شريط الأدوات، وافتح أي صفحة واضغط الأيقونة.

<a id="developer"></a>

## للمطوّر

```bash
nvm use && corepack enable
pnpm install --frozen-lockfile
pnpm dev        # تطوير مع إعادة تحميل
pnpm build      # أنواع + بناء + فحص الحزمة
pnpm gate:a     # البوّابة المحلّية
```

مبنيّ بـPreact وTypeScript وVite فوق Manifest V3، بلا خادم ولا حساب. البنية والأوامر والحرّاس في
[`Docs/Development.md`](Docs/Development.md).

## Firefox

مدعوم بحزمةٍ خاصّة من المصدر نفسه: `pnpm build:firefox && pnpm zip:firefox`. ولا يعمل في النوافذ الخاصّة.

## الحقوق

رصد برمجية مملوكة لا مفتوحة المصدر (`UNLICENSED`): جميع الحقوق محفوظة، والاطّلاع على هذه الشيفرة لا يمنح ترخيصًا بنسخها
أو تعديلها أو إعادة توزيعها. استعمال الإضافة وفق [اتفاقية الترخيص](https://www.bysltan.com/rasd/legal)، ومكوّنات الطرف
الثالث بتراخيصها ([`licenses/`](licenses/) و`THIRD_PARTY_LICENSES.txt` داخل الحزمة).

---

<a id="english"></a>

## English

<p><img src="Docs/Launch/readme/hero-en.png" alt="The headline under Rasd's selection bounds, and a live measurement on an Arabic page with the 32px gap zoomed" width="100%"></p>

Rasd is an Arabic-first visual inspection extension for people who build and review web interfaces. Capture, measure,
inspect, check colour and compare against a reference right on the live page, keep your findings on your device, and hand
developers what they need.

<p><img src="Docs/Launch/readme/browsers-en.png" alt="Works in Chrome, Edge, Brave, Opera, Vivaldi and Firefox" width="100%"></p>

<p><img src="Docs/Launch/readme/privacy-en.png" alt="Zero network requests, zero permanent site access, zero accounts, two optional connections" width="100%"></p>

- **Local by default** — “Local only” is on from the first run; while it is on, Rasd sends no network request at all.
- **No permanent site access** — it works only on the page where you invoke it.
- **Arabic-first** — the interface is Arabic and right-to-left, in dark and light themes.

**Install** from the [**Chrome Web Store**](https://chromewebstore.google.com/detail/%D8%B1%D8%B5%D8%AF/kliiljnklheljhabgdefbdmkcmdkddce),
[**Microsoft Edge Add-ons**](https://microsoftedge.microsoft.com/addons/detail/rasd/jlkfnipcgpidefhcgcplhicojkejmked) or [**Firefox Add-ons**](https://addons.mozilla.org/en-US/firefox/addon/%D8%B1%D8%B5%D8%AF-rasd/) (version 1.0.1; 2.0.0 reaches them after review).
The published release packages are on [GitHub Releases](https://github.com/iSltanX/rasd/releases/latest).
Opera Add-ons is not published yet; its link will be added here once it is.

**Rights** — Rasd is proprietary software, not open source (`UNLICENSED`). All rights are reserved; reading this code grants no
licence to copy, modify or redistribute it. Using the extension is governed by its
[end-user licence agreement](https://www.bysltan.com/rasd/en/legal), and third-party components keep their own licences
([`licenses/`](licenses/) and `THIRD_PARTY_LICENSES.txt` inside the package).

---

<p align="center"><sub>
  تصميم وتطوير سلطان — Sultan · <a href="https://bysltan.com">bysltan.com</a><br>
  للتواصل: <a href="mailto:iSultanBy@gmail.com">iSultanBy@gmail.com</a><br>
  © 2026 — جميع الحقوق محفوظة.
</sub></p>
