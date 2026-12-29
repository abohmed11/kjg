export async function parseJsonSafe<T>(res: Response): Promise<{ ok: boolean; data: T | null; rawError?: string }> {
  const text = await res.text();
  if (!text) {
    return { ok: res.ok, data: null };
  }
  try {
    return { ok: res.ok, data: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      data: null,
      rawError:
        res.status >= 500
          ? 'حدث خطأ في خادم الاستضافة أثناء معالجة الطلب.'
          : 'تعذر قراءة استجابة الخادم. تأكد من إعادة نشر آخر نسخة من الموقع.',
    };
  }
}
