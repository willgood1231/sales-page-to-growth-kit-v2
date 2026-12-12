// Cloudflare Pages Function｜放在專案的 functions/api/lead.js
// 作用：接收網頁表單 → 加上密語 → 轉送給 Google Apps Script
// 需要在 Cloudflare Pages「設定 → 環境變數」設定（設完要重新部署）：
//   GOOGLE_SHEET_WEBHOOK_URL = 你的 Apps Script 網頁應用程式網址（結尾 /exec）
//   SHARED_TOKEN             = 與 apps_script_webhook.gs 內相同的長亂碼

export async function onRequestPost({ request, env }) {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const data = await request.json();

    // 只轉送需要的欄位，避免亂塞資料
    const payload = {
      token: env.SHARED_TOKEN,
      project: String(data.project || '').slice(0, 100),
      name: String(data.name || '').slice(0, 100),
      phone: String(data.phone || '').slice(0, 50),
      email: String(data.email || '').slice(0, 200),
      interest: String(data.interest || '').slice(0, 200),
      timeSlot: String(data.timeSlot || '').slice(0, 100),
      note: String(data.note || '').slice(0, 500),
      sourceUrl: String(data.sourceUrl || '').slice(0, 300),
      website: String(data.website || '') // 隱藏欄位陷阱
    };

    const res = await fetch(env.GOOGLE_SHEET_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    const result = await res.json().catch(() => ({ ok: false }));

    return new Response(JSON.stringify({ ok: !!result.ok }), {
      status: result.ok ? 200 : 502,
      headers
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false }), { status: 400, headers });
  }
}
