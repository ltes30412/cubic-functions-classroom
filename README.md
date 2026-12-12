# 三次函數的圖形

高中數學課程摘要與課堂討論板。學生可用手機相機掃描 QR Code 閱讀公開內容，並使用 Google 登入後以暱稱發文和回覆。

## 本機預覽

使用 Node.js 24 和 pnpm 11.25.0。

```text
pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1
```

瀏覽開發指令顯示的網址。未設定 Supabase 時，網站顯示唯讀示範。設定雲端後會顯示專案中的討論，空白專案會顯示空清單。可用 `pnpm build` 和 `pnpm preview` 驗證靜態輸出。

## 連接 Supabase 與 Google

1. 建立專用的 Supabase 專案。在 SQL Editor 對新專案執行一次 [初始資料表和權限](supabase/initial-schema.sql)，確認 Data API 已啟用。管理者可在 Table Editor 將討論或回覆的 `is_hidden` 設為 `true`。
2. 在 Google Cloud 建立 Web application OAuth client。依 Supabase 的 Google provider 畫面將專案的 OAuth callback URL 加入 Google 的 Authorized redirect URIs，再將 Google client ID 和 secret 設在 Supabase 的 Google provider。以實際要登入的帳號測試 Google OAuth 同意畫面。
3. 在 Supabase 的 Auth URL Configuration，將 GitHub Pages 網址設為 Site URL，並加入頁面回跳網址 `https://ltes30412.github.io/cubic-functions-classroom/discussion.html`。若要測試本機登入，再加入 `http://127.0.0.1:5173/discussion.html`。此專案的登入方式設為 Google。
4. 在 GitHub Repository → Settings → Secrets and variables → Actions → Variables 加入 `SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`。本機可複製 `.env.example` 為 `.env.local` 並填入相同的公開設定。Google client secret 和 Supabase 高權限金鑰只保存在各自管理端。
5. 在 GitHub Pages 設定選擇 GitHub Actions，推送 `main` 或重新執行 Pages 工作流程。用無痕訪客與兩個 Google 帳號驗收閱讀、新增、回覆與隱藏，再用手機掃描正式網站的 QR Code。
