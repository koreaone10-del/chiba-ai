# Chiba-AI · OpenAI Matrix Cloud (Cloudflare Pages + Workers AI)

منصة ذكاء اصطناعي سحابية احترافية بقالب **OpenAI Matrix** تعمل مباشرة على **Cloudflare Pages** و **Cloudflare Workers AI** بدون الحاجة إلى خادم خارجي أو بطاقة بنكية (10,000 Neurons يومياً مجاناً من Cloudflare).

## المميزات الرئيسية

- **نماذج سحابية حقيقية عبر Cloudflare Workers AI**:
  - **Gemma 4 (4B Active)** (`@cf/google/gemma-4-26b-a4b-it`) — فائق السرعة والسلاسة (خطة مجانية).
  - **GLM-4.7 Flash** (`@cf/zai-org/glm-4.7-flash`) — دعم فائق للعربية و100+ لغة (خطة مجانية).
  - **Qwen 3.8 27B** (`@cf/qwen/qwen3.8-27b`) — تفكير عميق ونطاق سياق طويل يصل إلى **262,144 توكن** (خطة Pro).
  - **Qwen 2.5 Coder 32B** (`@cf/qwen/qwen2.5-coder-32b-instruct`) — متخصص في الأكواد والمشاريع الكبيرة (خطة Pro).
- **خطة مجانية وخطة Pro مدفوعة**:
  - تتبع الحصة اليومية، قفل النماذج الاحترافية، نافذة ترقية وتفعيل بالمفاتيح عبر `/api/plan` ومُتغير البيئة `PRO_ACCESS_KEYS`.
  - مفتاح التجربة الافتراضي: `CHIBA-PRO-2026` (يمكنك تغييره من إعدادات Cloudflare Environment Variables).
- **رفع الملفات الكبيرة وقراءة الأكواد**:
  - سحب وإفلات متعدد الملفات حتى 2MB في الخطة المجانية و20MB في Pro مع تقطيع ذكي للملفات الضخمة وعدّاد التوكنز.
  - تلوين الأكواد، زر نسخ فوري، زر تحميل الملف، و**معاينة مباشرة لملفات HTML/SVG**.
- **نطاق سياق طويل (Long Context)**:
  - شريط قياس حي لاستهلاك التوكنز مع تقليم ذكي تلقائي للمحادثات الطويلة في السيرفر.
- **لغة تلقائية حسب جهاز المستخدم**:
  - يكتشف لغة الجهاز تلقائياً (العربية RTL، الإنجليزية، الفرنسية، الإسبانية) مع إمكانية التبديل اليدوي.

## خطوات النشر السريع على Cloudflare Pages

1. ارفع هذا المستودع إلى GitHub.
2. افتح **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. اختر المستودع واضبط الإعدادات التالية:
   - **Framework preset**: `None`
   - **Build command**: *(اتركه فارغاً)*
   - **Build output directory**: `public`
4. بعد أول نشر، أضف ربط Workers AI:
   - اذهب إلى **Settings → Bindings → Add → Workers AI**
   - اجعل **Variable name** يساوي: `AI`
   - ثم اضغط **Save** وأعد النشر (**Retry deployment**).
5. *(اختياري)* لتغيير مفاتيح تفعيل خطة Pro:
   - اذهب إلى **Settings → Environment Variables** وأضف المتغير `PRO_ACCESS_KEYS` (مفصولاً بفاصلة مثل: `KEY1,KEY2`).
