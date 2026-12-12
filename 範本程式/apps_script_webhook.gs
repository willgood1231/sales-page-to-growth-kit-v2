/**
 * Google Apps Script｜通用表單接收器 v2
 * 功能：收到表單資料 → 寫入 Google 試算表一列 → 寄 Email 通知你
 * 內建防護：隱藏欄位陷阱（website）、共用密語、欄位長度限制、公式注入防護、同時寫入鎖
 *
 * 使用方式：
 *   1. 替換下面三個設定：SHEET_ID、NOTIFY_EMAIL、SHARED_TOKEN
 *   2. 部署 → 新增部署作業 → 網頁應用程式（執行身分：我；誰可以存取：所有人）
 *   3. 修改程式後，要「管理部署作業 → 編輯 → 新版本」才會生效
 *
 * 試算表第一列表頭（照順序）：
 *   送出時間 | 專案名稱 | 姓名 | 聯絡電話 | Email | 想了解的項目 | 方便聯繫時段 | 備註 | 來源網址
 */
const SHEET_ID = 'YOUR_SHEET_ID';
const NOTIFY_EMAIL = 'YOUR_EMAIL@example.com';
const SHARED_TOKEN = 'YOUR_LONG_RANDOM_TOKEN'; // 自己想一串長亂碼，並與 Cloudflare 環境變數 SHARED_TOKEN 相同

const MAX_LEN = 500;

function clean_(v) {
  let s = String(v == null ? '' : v).trim().slice(0, MAX_LEN);
  // 防止試算表把開頭 = + - @ 當公式執行
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse((e.postData && e.postData.contents) || '{}');

    // 1) 密語不符：直接拒絕
    if (data.token !== SHARED_TOKEN) return json_({ ok: false, error: 'unauthorized' });

    // 2) 隱藏欄位陷阱：機器人才會填，假裝成功但不寫入
    if (data.website) return json_({ ok: true });

    const name = clean_(data.name);
    const phone = clean_(data.phone);
    const email = clean_(data.email);
    if (!name || (!phone && !email)) return json_({ ok: false, error: 'missing_fields' });

    const row = [
      Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy/MM/dd HH:mm:ss'),
      clean_(data.project) || '官方網站',
      name,
      phone,
      email,
      clean_(data.interest),
      clean_(data.timeSlot),
      clean_(data.note) || '無',
      clean_(data.sourceUrl)
    ];

    lock.waitLock(10000);
    SpreadsheetApp.openById(SHEET_ID).getSheets()[0].appendRow(row);
    lock.releaseLock();

    const subject = `【${row[1]}】新名單：${name}（${row[5] || '一般詢問'}）`;
    const body = [
      '收到一筆新的名單：',
      '',
      `專案：${row[1]}`,
      `姓名：${name}`,
      `電話：${phone || '（未填）'}`,
      `Email：${email || '（未填）'}`,
      `想了解：${row[5] || '（未填）'}`,
      `方便時段：${row[6] || '（未填）'}`,
      `備註：${row[7]}`,
      `送出時間：${row[0]}`,
      `來源網址：${row[8]}`,
      '',
      `名單總表：https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`
    ].join('\n');
    MailApp.sendEmail(NOTIFY_EMAIL, subject, body);

    return json_({ ok: true });
  } catch (err) {
    try { lock.releaseLock(); } catch (_) {}
    return json_({ ok: false, error: 'server_error' });
  }
}
