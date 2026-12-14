# garmin-ubersicht-widget

Mac 桌面上的 Garmin Connect 卡片。用 [Übersicht](https://tracesof.net/uebersicht/) 把四張卡片疊在桌布上、壓在所有視窗底下：**心率、HRV 狀態、本週跑步、本週運動負荷**。資料走 Garmin 官方的 Personal API，不用爬網頁、不用存帳號密碼。

Garmin 官方沒有 Mac 小工具，iPhone 版 Garmin Connect 也沒有主畫面小工具，所以 macOS「iPhone 小工具接力」那條路走不通，才自己做一個。

![screenshot](docs/screenshot.png)

## 卡片內容

| 卡片 | 顯示 |
|---|---|
| 心率 | 今日靜止心率、7 日平均、今日最低到最高、最新一筆讀值與時間、今日心率折線 |
| HRV 狀態 | 昨晚平均、狀態（平衡／不平衡／偏低／差）、週平均、基線區間、5 分鐘高點、七夜長條圖（灰帶＝基線區間，顏色＝當夜狀態） |
| 本週跑步 | 本週公里、次數、移動時間、爬升、上週比較；右上角寫上次跑步的日期、距今幾天與距離；長條圖是到今天為止最近七天的每日公里（與 HRV 卡同一時間軸） |
| 本週運動負荷 | 本週所有活動（跑步、騎乘、重訓…）的運動負荷合計、活動次數、上週比較；無氧、高強度有氧、低強度有氧三類各佔多少；長條圖是到今天為止最近七天的每日負荷，三色堆疊（紫＝無氧、橘＝高強度有氧、淺藍＝低強度有氧） |

運動負荷的三類是照每筆活動的主要效益（`trainingEffectLabel`）把整筆負荷歸到一類：衝刺、無氧能力算無氧；最大攝氧量、乳酸閾值、節奏算高強度有氧；有氧基礎、恢復算低強度有氧（對照表在 `fetch.py` 的 `LOAD_CAT`）。Personal API 只給每筆活動的總負荷，沒有手錶「負荷焦點」那種同一筆活動內再拆分的數字，所以三類的數字和手錶上不會完全一樣。

每週起始日照 Garmin 帳號設定（這裡是星期日），要改在 `fetch.py` 的 `WEEK_START`。「上次」往回找 28 天（`LOOKBACK_DAYS`），再久就顯示「28 天內沒有」。

## 需求

- macOS，[Übersicht](https://tracesof.net/uebersicht/)：`brew install --cask ubersicht`
- Garmin 官方的 [Personal API](https://developer.garmin.com/) 工具 `gc-personal`，裝在一個 venv 裡（預設路徑 `~/garmin-env/bin/gc-personal`）
- 在 Garmin Connect 產生一把 Personal API key，放在 gc-personal 的預設路徑。key 有效期 30 到 180 天或一年，到期重新產生即可。

## 安裝

```bash
git clone https://github.com/mansonliu/garmin-ubersicht-widget.git ~/git/garmin-ubersicht-widget
ln -s ~/git/garmin-ubersicht-widget/garmin.widget "$HOME/Library/Application Support/Übersicht/widgets/garmin.widget"
```

Übersicht 會自動載入。先手動跑一次確認抓得到資料：

```bash
~/garmin-env/bin/python3 ~/git/garmin-ubersicht-widget/garmin.widget/fetch.py | python3 -m json.tool
```

## iPhone 主畫面小工具（Scriptable）

`scriptable/Garmin.js` 是同一組資料的 iPhone 版，用免費 app [Scriptable](https://scriptable.app/) 顯示。手機不碰 Garmin API：`fetch.py` 每次跑完會把同一份 JSON 另存成 iCloud Drive 裡 Scriptable 資料夾的 `garmin-data.json`，iPhone 透過 iCloud 讀這份檔案。資料只經過自己的 iCloud，沒有公開網址。

1. iPhone 裝 Scriptable、打開一次，等 Mac 上出現 `~/Library/Mobile Documents/iCloud~dk~simonbs~Scriptable/Documents`。
2. 把 `scriptable/Garmin.js` 複製進那個資料夾（iCloud 不同步 symlink，要用複製的；改版後再複製一次）。
3. iPhone 主畫面長按 → 加入小工具 → Scriptable → 選尺寸 → 編輯小工具，Script 選 Garmin，Parameter 依下表填。

| 尺寸 | Parameter | 內容 |
|---|---|---|
| 小 | `hrv`（預設）、`hr`、`run`、`load` | 單張卡片 |
| 中 | `body`（預設）、`train` | 心率＋HRV，或跑步＋運動負荷 |
| 大 | 不用填 | 四張卡片 |
| 超大（iOS 27 直式，一整頁） | 不用填 | 四張卡片由上到下，每張左邊數字、右邊七天圖表 |
| 超大（iPad 橫式） | 不用填 | 同樣的寬卡片排成 2×2 |
| 鎖定畫面 | 不用填 | 圓形＝HRV；長方形＝HRV、靜止心率、本週跑量與負荷；單行＝HRV 與跑量 |

Mac 每 15 分鐘整份換掉資料檔，iPhone 碰上 iCloud 還在同步時可能讀到空的或只有一半的檔案；小工具會重試兩次，再不行就沿用手機本機存的上一份成功資料。

限制：只有 Mac 開著、Übersicht 在跑時資料才會更新；資料檔超過 90 分鐘沒更新，小工具會用橘字標「舊資料」。iPhone 小工具多久重畫一次由 iOS 決定，通常比桌面版的 15 分鐘慢。小工具尺寸是照機型寫死的近似值（`baseSizes()`，iPhone 與 iPad 各一張表），新機型若被切邊再補一列。

## 檔案

- `garmin.widget/index.jsx`：畫面。位置在最上面 `className` 的 `top` / `left`（目前對齊左側系統小工具的正下方，直列一排）；刷新間隔 `refreshFrequency`（預設 15 分鐘）。
- `garmin.widget/fetch.py`：呼叫 gc-personal 抓資料，輸出一份 JSON。gc-personal 路徑在檔頭 `GC`。
- `scriptable/Garmin.js`：iPhone 版小工具，見上一節。
- `garmin.widget/cache.json`：上次成功的資料（不進 git）。某段抓失敗時沿用並在卡片標「（舊資料）」，整個失敗會在底部顯示錯誤。

## 踩雷

- Übersicht 剛裝好第一次啟動的程序可能卡住：選單列有圖示，但沒開本機伺服器、沒建桌面視窗，`quit app` 關不掉，`open -a` 只會喚醒它。判定：`lsof -nP -iTCP -sTCP:LISTEN | grep 41416` 沒東西。解法：kill 掉再 `open -a Übersicht`。
- 要確認畫面，不要「隱藏所有 app 再截圖」。列出 Übersicht 的視窗 id，用 `screencapture -x -o -l <id>` 單抓那個視窗。
- 多螢幕或換解析度時位置要重量：系統小工具左緣與底邊的座標，減掉 Übersicht 視窗自己的 y 起點（選單列高度）。

## 授權

MIT
