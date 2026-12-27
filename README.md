# 證件安心印

寄證件影本（身分證、健保卡、駕照、存摺封面）前，一鍵加上「僅供○○使用，他用無效」＋日期的斜向平鋪浮水印。**照片只在手機本機處理，不會上傳。**

純前端 PWA（Vanilla JS + Canvas），無框架、無 CDN、無追蹤、無任何網路請求。

## 功能
- 拍照或從相簿選取（可多張，正反面可合成一張或各自輸出）
- 用途範本：銀行開戶、申辦門號、租屋、求職應徵、保險理賠、旅行社/機票、飯店入住、政府申辦、自訂
- 日期（民國／西元，可關閉）、顏色（紅/黑/藍/灰）、透明度、字級、密度、角度
- 手指拖曳矩形塗黑遮蔽，可復原
- 輸出 JPEG（品質 0.9，長邊上限 2400px），優先開啟系統分享選單，不支援時改為下載
- Service Worker 離線快取，可「加入主畫面」

## 本機預覽
```bash
cd apps/id-watermark   # 本資料夾
python3 -m http.server 8000
```
瀏覽器開 <http://localhost:8000>。Service Worker 需要 `localhost` 或 HTTPS。
手機測試：同一個 Wi‑Fi 下開 `http://<電腦IP>:8000`（此時無 SW 與分享功能，建議部署後以 HTTPS 測試）。

## 部署到 GitHub Pages
1. 將本資料夾內容推到 GitHub repo（檔案放在 repo 根目錄，或 `docs/` 資料夾）。
2. Repo → Settings → Pages → Source 選 `Deploy from a branch`，Branch 選 `main`，資料夾選 `/ (root)` 或 `/docs`。
3. 等待數分鐘，開啟 `https://<帳號>.github.io/<repo>/`。
4. iPhone Safari：分享 → 加入主畫面；Android Chrome：選單 → 安裝應用程式。

所有路徑皆為相對路徑，可直接放在子路徑下。更新程式後請調整 `sw.js` 的 `CACHE` 版本字串（如 `id-watermark-v2`）以更新離線快取。

## 重新產生圖示
```bash
python3 tools/make_icons.py
```

## 檔案
`index.html`、`app.js`、`style.css`、`manifest.webmanifest`、`sw.js`、`icons/`、`tools/make_icons.py`

## 免責
浮水印可降低影本被盜用的風險，但不能完全杜絕。請依主管機關（如內政部警政署刑事警察局、金融監督管理委員會）公告之最新建議辦理。
