export async function parseJsonSafe<T>(res: Response): Promise<{ ok: boolean; data: T | null; rawError?: string }> {
  const text = await res.text();
  if (!text) {
    return { ok: res.ok, data: null };
  }
  try {
    return { ok: res.ok, data: JSON.parse(text) as T };
  } catch {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isHtml = contentType.includes('text/html') || text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html');
    return {
      ok: false,
      data: null,
      rawError: isHtml
        ? 'هذا الرابط يعمل كواجهة ثابتة بدون خادم خلفي (API).'
        : res.status >= 500
        ? 'حدث خطأ في خادم الاستضافة أثناء معالجة الطلب.'
        : 'تعذر قراءة استجابة الخادم. تأكد من إعادة نشر آخر نسخة من الموقع.',
    };
  }
}
