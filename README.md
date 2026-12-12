# 三次函數的圖形

高中數學課程摘要與課堂討論板。學生可用手機相機掃描 QR Code 閱讀公開內容，並使用老師提供的班級碼和自選暱稱發文、回覆。

## 本機預覽

使用 Node.js 24 和 pnpm 11.25.0。

```text
pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1
```

瀏覽開發指令顯示的網址。未設定 Supabase 時，網站顯示唯讀示範。設定雲端後會顯示專案中的討論，空白專案會顯示空清單。可用 `pnpm build` 和 `pnpm preview` 驗證靜態輸出。

## 連接 Supabase

1. 建立專用的 Supabase 專案，確認 Data API 已啟用。新專案先執行 [初始資料表和權限](supabase/initial-schema.sql)，再執行 [班級碼遷移](supabase/classroom-access.sql)。既有討論板只套用班級碼遷移。
2. 在 Supabase Auth 的提供者設定啟用 Anonymous Sign-ins。課前以同一出口 IP 模擬加入並核對 Auth → Rate Limits 的匿名登入上限。每個新的瀏覽器身分都會用掉一次匿名登入額度。
3. 在 GitHub Repository → Settings → Secrets and variables → Actions → Variables 加入 `SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`。本機可複製 `.env.example` 為 `.env.local` 並填入相同的公開設定。
4. 在 GitHub Pages 選擇 GitHub Actions，推送 `main` 或重新執行 Pages 工作流程。以無痕訪客及兩個獨立瀏覽器驗證閱讀、加入、發文和回覆，再用手機掃描分享視窗內的 QR Code。

## 管理班級碼

以 Supabase 專案管理者身分執行以下 SQL。新碼預設有效七天，執行一次便會撤銷上一組碼及其成員的寫入資格。

```sql
select code, expires_at from classroom_private.issue_code();
```

將這次傳回的班級碼另行交給學生。把討論板網址交給全班時，可直接使用「分享討論板」的 QR Code。提前關閉發文可執行以下指令。關閉後既有討論仍可閱讀，管理者也可在 Table Editor 使用 `is_hidden` 隱藏內容。

```sql
select classroom_private.close_class();
```
