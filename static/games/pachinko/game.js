// 柏青哥 Pachinko — Canvas 物理、帳號存檔、排行榜、主題切換、Fever 大獎。
//
// 資料層（Data Layer）：目前用 localStorage 保存多帳號存檔與排行榜。
// 未來要換 Firebase / Supabase 時，只需替換下方 DB 物件的
// load()/save() 實作（改成 async 讀寫雲端），遊戲邏輯不用動。
// 密碼以 SHA-256 雜湊儲存，僅為前端示範用途，正式上線請改後端驗證。

const DB_KEY = "pachinko:db:v1";
const SESSION_KEY = "pachinko:session:v1";

const DB = {
  load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return { users: {} };
  },
  save(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* ignore */ }
  },
};

async function hashPassword(pw) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pachinko:" + pw));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    let h = 0; // 非安全環境 fallback（示範用）
    for (const c of pw) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return "weak:" + h.toString(16);
  }
}

const BOTS = [
  { name: "鋼珠大師・阿哲", balls: 1280, best: 860, fever: 7 },
  { name: "霓虹小櫻", balls: 940, best: 720, fever: 5 },
  { name: "昭和老爹", balls: 760, best: 540, fever: 4 },
  { name: "星塵旅人", balls: 430, best: 390, fever: 2 },
  { name: "新手小啵", balls: 180, best: 150, fever: 1 },
];


/* ---------- i18n（繁中 / 日文 / 英文） ----------
   語言由外殼寫入 localStorage "arcade:lang"（zh/ja/en，預設 zh），
   切換語言後重載頁面生效。 */
const LANG = (() => {
  try {
    const v = localStorage.getItem("arcade:lang");
    return ["zh", "ja", "en"].includes(v) ? v : "zh";
  } catch (e) { return "zh"; }
})();
const I18N = {
  zh: {
    guest: "訪客", balls: "鋼珠", best: "最高分", rank: "🏆 排行榜", refill: "補充鋼珠",
    account: "切換帳號 / 登出", theme: "主題背景", upload: "上傳背景照片", dark: "背景暗度",
    blur: "模糊度", character: "中間角色", charStyle: "角色風格", style3d: "🧊 3D 寫實", style2d: "🎨 2D 動漫", bgStyle: "背景風格", bg3d: "🌆 3D 場景", bg2d: "🖼️ 2D 動漫", bgClassic: "🎰 經典", mute: "靜音", difficulty: "機台難度",
    diffEasy: "🌱 簡單", diffNormal: "⚖️ 普通", diffHard: "🔥 困難", diffChanged: "已切換為{0}機台", speed: "發射速度", power: "力道",
    speedTitle: "拖曳旋轉或滾輪調整發射速度", powerTitle: "拖曳旋轉或滾輪調整力道",
    dialHint: "全自動發射（右側出珠）・速度轉到 0 暫停・通常力道瞄準啟動口，Fever 轉滿全力走左通道",
    loginTitle: "🎰 柏青哥登入", username: "帳號名稱", password: "密碼",
    loginBtn: "登入 / 註冊", authHint: "新帳號自動註冊並送 1000 顆鋼珠；存檔保存在這台裝置。",
    guestBtn: "先以訪客玩", rankTitle: "🏆 排行榜", tabBalls: "目前鋼珠數",
    tabBest: "歷史最高分", tabFever: "最大連莊數", reset: "清除示範資料 / 重置本機榜單",
    themeCyber: "賽博龐克霓虹", themeShowa: "經典日式昭和", themeCosmic: "宇宙星空", themeCustom: "自訂上傳",
    charTrex: "🦖 咆哮暴龍", charDragon: "🐉 火龍", charCat: "🐱 招財貓", charRobot: "🤖 機器人", charBubble: "🫧 泡泡",
    wrongPassword: "密碼不正確", stillBalls: "還有鋼珠，先打完再補", relief: "補充 +500 顆",
    guestYou: "訪客（你）", myRank: "你的目前排名：第 {0} 名（{1}）",
    confirmReset: "確定清除本機所有帳號存檔與榜單？",
    lcdAim: "通常發射瞄準啟動口！", modeNormal: "通常時・通常發射",
    modeFever: "大當中・全力！ {0}R", modeRush: "RUSH 剩 {0} 次・全力", modeJitan: "時短 剩 {0} 次・全力",
    noBalls: "沒鋼珠了，按補充鋼珠（+500）", reach: "聽牌了！", drawing: "抽選中…",
    jackpotMsg: "大獎！{0}{0}{0} 自動全力發射中", jackpotFlash: "🎉 大當 {0}{0}{0}！自動全力發射中",
    keepFull: "繼續全力發射！", backNormal: "回到通常時…通常發射",
    backNormalFlash: "回到通常時，力道調回通常",
    rushMsg: "進入 RUSH！繼續全力發射", rushFlash: "🔥 RUSH！本次大當共 +{0} 顆",
    jitanMsg: "進入時短！全力發射", jitanFlash: "時短！本次大當共 +{0} 顆",
    round: "第 {0} 回合", tulip: "鬱金香",
    roarTrex: "吼——！", roarDragon: "嗷——！", roarCat: "喵！", roarRobot: "嗶嗶！",
    boardTitle: "柏青哥 PACHINKO", feverFull: "◀ Fever 全力", normalShot: "通常發射 ▶",
    hold: "保留", heso: "啟動口", attacker: "大入賞口", out: "回收口", feverMode: "大獎模式",
    full: "全力", normal: "通常", paused: "暫停", perSec: "{0} 顆/秒",
    pity: "保底 {0}/{1}", layout: "盤面佈局", layoutClassic: "🏛️ 經典", layoutWaterfall: "🌊 瀑布", layoutFortress: "🏰 要塞", layoutOcean: "🌊 海洋風", layoutStorm: "🌀 暴風風", layoutRetro: "🪶 昭和羽根風", settings: "⚙️ 設定", warp: "傳送門", denchu: "⚡電鬱金香", layoutDescClassic: "天釘→風車→道釘→命釘的標準實機結構，左右對稱好上手", layoutDescWaterfall: "雙斜坡把球導向中央，4 風車分流", layoutDescFortress: "兩側密釘城牆，口袋派彩高但難進", layoutDescOcean: "波浪釘陣+傳送門直達舞台，鬱金香寬、回血穩", layoutDescStorm: "螺旋釘臂+4 風車，口袋窄派彩高，高風險高報酬", layoutDescRetro: "昭和羽根物風：釘距寬、3 鬱金香，節奏悠閒", layoutChanged: "已切換為{0}盤面", signinTitle: "📅 7 日簽到", signinDay: "第 {0} 天", signinClaim: "領取 +{0} 顆", signinDone: "簽到獎勵 +{0} 顆！", signinHint: "每日首次進入領取，斷簽不歸零", energy: "技能能量", skillMagnet: "磁力", skillSlow: "減速", skillDouble: "雙倍", skillShield: "護盾", skillOn: "{0}啟動！", noEnergy: "能量不足", chance: "🔥 連打！", chanceHint: "點滿 {0} 下必成功翻盤！{1}/{0}", chanceWin: "機會翻盤成功！", chanceSuccess: "🔥 連打成功！期待度UP", chanceFail: "💔 連打失敗…", chanceFailWeak: "連打未滿…失敗", goldBall: "✨ 金珠！派彩 x3", holdHot: "保留變色！期待度上升", shieldGain: "護盾：保底 +20",
    shape: "盤面外形", shapeTomb: "🪦 墓碑型", shapeCircle: "⭕ 正圓形", shapeChamfer: "⬢ 切角長方", shapeSpire: "▲ 尖頂墓碑", topper: "框體頂飾", topperNone: "無", topperTrex: "🦖 暴龍頭", topperDragon: "🐉 龍角", topperCat: "🐱 貓耳", topperRobot: "📡 天線", topperBubble: "🫧 泡泡冠", fxFreq: "先読み頻率", fxLow: "少", fxStd: "標準", fxHigh: "多", fullFx: "全屏先読み演出", fullAuto: "依主題自動", fullBubbles: "🫧 泡泡群", fullStars: "⭐ 星群", fullMeteor: "☄️ 流星雨", fullOff: "關閉", yakumono: "角色役物動作告知", holdColorOn: "保留變色", layoutBiglcd: "📺 大液晶", layoutHane: "🪶 真羽根", layoutDescBiglcd: "大液晶佔 55%，釘陣只剩兩側窄帶+下部，接近實機", layoutDescHane: "真羽根玩法：羽根開合拾球，進中央 V 入賞大獎+Fever", vWin: "🎯 V 入賞！", yakumonoHot: "角色役物動作！期待度上升",
    shape: "盤面形状", shapeTomb: "🪦 墓石型", shapeCircle: "⭕ 正円", shapeChamfer: "⬢ 面取り長方形", shapeSpire: "▲ 尖塔墓石", topper: "枠トップ飾り", topperNone: "なし", topperTrex: "🦖 恐竜ヘッド", topperDragon: "🐉 竜の角", topperCat: "🐱 猫耳", topperRobot: "📡 アンテナ", topperBubble: "🫧 泡の冠", fxFreq: "先読み頻度", fxLow: "少なめ", fxStd: "標準", fxHigh: "多め", fullFx: "全画面先読み演出", fullAuto: "テーマ自動", fullBubbles: "🫧 泡群", fullStars: "⭐ 星群", fullMeteor: "☄️ 流星雨", fullOff: "オフ", yakumono: "キャラ役物告知", holdColorOn: "保留変化", layoutBiglcd: "📺 大液晶", layoutHane: "🪶 本格羽根", layoutDescBiglcd: "大液晶55%、釘は両側の細帯+下部のみ、実機風", layoutDescHane: "羽根が開閉して玉を拾い、中央V入賞で大当たり+Fever", vWin: "🎯 V入賞！", yakumonoHot: "役物が動いた！期待度アップ",
    shape: "Board shape", shapeTomb: "🪦 Tombstone", shapeCircle: "⭕ Circle", shapeChamfer: "⬢ Chamfered", shapeSpire: "▲ Spire tomb", topper: "Cabinet topper", topperNone: "None", topperTrex: "🦖 Dino head", topperDragon: "🐉 Dragon horns", topperCat: "🐱 Cat ears", topperRobot: "📡 Antenna", topperBubble: "🫧 Bubble crown", fxFreq: "Pre-read frequency", fxLow: "Low", fxStd: "Standard", fxHigh: "High", fullFx: "Full-screen pre-read", fullAuto: "Auto by theme", fullBubbles: "🫧 Bubble swarm", fullStars: "⭐ Star swarm", fullMeteor: "☄️ Meteor rain", fullOff: "Off", yakumono: "Character gimmick tell", holdColorOn: "Hold color change", layoutBiglcd: "📺 Big LCD", layoutHane: "🪶 True Wings", layoutDescBiglcd: "55% LCD, pins only in side bands + bottom, like real machines", layoutDescHane: "Wings open/close to scoop balls; center V wins big + Fever", vWin: "🎯 V WIN!", yakumonoHot: "Gimmick moved! Expectation up",
    upTitle: "🃏 升級三選一", upHint: "每發射 200 顆觸發，升級本局有效、可疊加", upProgress: "升級 {0}/200", upReset: "重置本局升級", upGot: "獲得升級：{0} Lv{1}", upLv: "Lv{0}",
    up_heso: "🎯 命釘擴張", up_heso_d: "啟動口判定寬度 +10%", up_pay: "💰 派彩強化", up_pay_d: "所有派彩 +8%", up_odds: "🍀 幸運星", up_odds_d: "大當機率 +15%", up_pity: "⏩ 保底加速", up_pity_d: "保底累積速度 +25%", up_energy: "⚡ 能量湧泉", up_energy_d: "技能能量取得 +40%", up_gold: "✨ 金珠召喚", up_gold_d: "金珠出現率 +0.7%", up_tulip: "🌷 鬱金香親和", up_tulip_d: "鬱金香更常開啟", up_cd: "❄️ 冷卻縮減", up_cd_d: "技能冷卻 -15%", up_magnet: "🧲 磁力增幅", up_magnet_d: "磁力範圍與吸力提升", up_double: "⏱️ 雙倍延長", up_double_d: "雙倍派彩持續 +2 秒", up_chance: "🔥 連打之魂", up_chance_d: "連打所需 -1 下（最低 8 下，點滿必成功）", up_free: "🆓 免費發射", up_free_d: "4% 發射不耗鋼珠", up_funnel: "🌀 舞台漏斗", up_funnel_d: "舞台導向啟動口更強", up_attacker: "🏹 大入賞擴張", up_attacker_d: "大入賞口寬度 +8%",
    lcdFx: "液晶背景動畫", lcdDance: "💃 角色跳舞", lcdVolcano: "🌋 火山爆發", lcdFireworks: "🎆 煙火", lcdAurora: "🌌 極光", lcdNone: "無",
    bgm: "背景音樂", bgmElectro: "🎹 輕快電子", bgmEnka: "🎤 昭和演歌風", bgmJazz: "🎷 爵士", bgmSpace: "🪐 太空氛圍", bgmOff: "關閉", bgmVol: "音樂音量", muteBgm: "背景音樂靜音", muteSfx: "音效靜音",
    refillBtn: "補充 +500（剩 {0} 次）", dailyTitle: "📋 每日任務（合計 +1000）", dailyShots: "發射 {0}/{1}（+{2}）", dailyAwards: "入賞 {0}/{1}（+{2}）", dailyJackpot: "大當 {0}/{1}（+{2}）", dailyDone: "✓ 已領", dailyGuestHint: "🔒 登入後開啟每日任務", dailyClaimed: "📋 每日任務完成 +{0} 顆！", gameOverTitle: "🎮 遊戲結束", gameOverScore: "本局最高分", gameOverJackpots: "大當次數", gameOverShots: "發射數", restart: "🔄 重來（1000 顆）",
    modeInfinite: "♾️ 無限模式", modeCampaign: "⚔️ 闖關模式", pickModeTitle: "🎮 選擇模式", pickInfiniteDesc: "一直射鋼珠累積分數，挑戰排行榜最高分", pickCampaignDesc: "20 關魔王等你挑戰，打倒魔王晉級下一關", skillsReset: "🔄 技能已重置", stageRefill: "🎁 過關補充 +{0} 顆鋼珠！", stageTitle: "⚔️ 選擇關卡", stageN: "第 {0} 關", bossHp: "魔王 HP", weak: "弱點：{0}", weakPocket: "一般口", weakTulip: "鬱金香", weakHeso: "啟動口", weakAttacker: "大入賞口", bossDown: "🎉 擊敗 {0}！獎勵 +{1} 顆", bossHit: "造成 {0} 傷害", bossSteal: "魔王偷走 {0} 顆鋼珠！", bossSeal: "魔王封印洞口！", bossDrain: "魔王吸走技能能量！", bossShield: "魔王護盾中，免傷！", bossEnrage: "魔王狂暴，反擊加速！", bossRebirth: "🔥 涅槃！魔王復活並狂暴！", bossFakeHit: "假弱點！沒有傷害加倍…", bossShieldBreak: "💥 Fever 大招破盾！", bossFakeWeak: "？{0}", sealed: "洞口被封印…", locked: "🔒 未解鎖", cleared: "✓ 已通關", verified: "✓ 已驗證", ballMult: "倍率", close: "關閉", menu: "選單", multPerShot: "每發 {0} 顆", multChanged: "倍率 ×{0}：每發扣 {0} 顆、派彩與傷害同步 ×{0}", multDown: "鋼珠不足，自動降為 ×{0}", serverRank: "伺服器驗證榜", localRank: "本機榜（未驗證）",
    botNames: ["鋼珠大師・阿哲", "霓虹小櫻", "昭和老爹", "星塵旅人", "新手小啵"],
  },
  ja: {
    guest: "ゲスト", balls: "持ち玉", best: "最高得点", rank: "🏆 ランキング", refill: "玉を補充",
    account: "アカウント切替 / ログアウト", theme: "背景テーマ", upload: "背景写真をアップロード", dark: "背景の暗さ",
    blur: "ぼかし", character: "中央キャラ", charStyle: "キャラスタイル", style3d: "🧊 3D リアル", style2d: "🎨 2D アニメ", bgStyle: "背景スタイル", bg3d: "🌆 3D シーン", bg2d: "🖼️ 2D アニメ", bgClassic: "🎰 クラシック", mute: "ミュート", difficulty: "台の難易度",
    diffEasy: "🌱 簡単", diffNormal: "⚖️ 普通", diffHard: "🔥 辛口", diffChanged: "難易度を{0}に変更しました", speed: "発射速度", power: "打ち出しの強さ",
    speedTitle: "ドラッグ回転またはホイールで発射速度を調整", powerTitle: "ドラッグ回転またはホイールで強さを調整",
    dialHint: "全自動発射（右側から発射）・速度0で一時停止・通常はヘソ狙い、FeverはMAXで左ルート",
    loginTitle: "🎰 パチンコ ログイン", username: "アカウント名", password: "パスワード",
    loginBtn: "ログイン / 新規登録", authHint: "新規アカウントは自動登録され、玉1000個プレゼント。セーブはこの端末に保存されます。",
    guestBtn: "ゲストで遊ぶ", rankTitle: "🏆 ランキング", tabBalls: "現在の持ち玉",
    tabBest: "最高得点", tabFever: "最大連チャン", reset: "ローカルランキングをリセット",
    themeCyber: "サイバーパンク・ネオン", themeShowa: "昭和レトロ", themeCosmic: "宇宙", themeCustom: "カスタム",
    charTrex: "🦖 咆哮ティラノ", charDragon: "🐉 火龍", charCat: "🐱 招き猫", charRobot: "🤖 ロボット", charBubble: "🫧 シャボン玉",
    wrongPassword: "パスワードが違います", stillBalls: "まだ玉があります。打ち切ってから補充してください", relief: "補充 +500個",
    guestYou: "ゲスト（あなた）", myRank: "あなたの順位：{0}位（{1}）",
    confirmReset: "ローカルのアカウントとランキングをすべて消去しますか？",
    lcdAim: "通常打ちでヘソを狙え！", modeNormal: "通常時・通常打ち",
    modeFever: "大当たり中・MAX打ち！ {0}R", modeRush: "RUSH 残り{0}回・MAX打ち", modeJitan: "時短 残り{0}回・MAX打ち",
    noBalls: "玉がありません。補充してください（+500）", reach: "リーチ！", drawing: "抽選中…",
    jackpotMsg: "大当たり！{0}{0}{0} 自動MAX打ち中", jackpotFlash: "🎉 大当たり {0}{0}{0}！自動MAX打ち中",
    keepFull: "MAX打ち継続！", backNormal: "通常時へ…通常打ち",
    backNormalFlash: "通常時へ戻りました。強さを通常に",
    rushMsg: "RUSH突入！MAX打ち継続", rushFlash: "🔥 RUSH！今回の大当たり合計 +{0}個",
    jitanMsg: "時短突入！MAX打ち", jitanFlash: "時短！今回の大当たり合計 +{0}個",
    round: "第{0}ラウンド", tulip: "チューリップ",
    roarTrex: "ガオー！", roarDragon: "グオォ！", roarCat: "ニャー！", roarRobot: "ピピッ！",
    boardTitle: "パチンコ PACHINKO", feverFull: "◀ Fever MAX", normalShot: "通常打ち ▶",
    hold: "保留", heso: "ヘソ", attacker: "アタッカー", out: "アウト", feverMode: "大当たりモード",
    full: "MAX", normal: "通常", paused: "一時停止", perSec: "{0}個/秒",
    pity: "天井 {0}/{1}", layout: "盤面レイアウト", layoutClassic: "🏛️ クラシック", layoutWaterfall: "🌊 ウォーターフォール", layoutFortress: "🏰 要塞", layoutOcean: "🌊 海洋風", layoutStorm: "🌀 暴風風", layoutRetro: "🪶 昭和羽根風", settings: "⚙️ 設定", warp: "傳送門", denchu: "⚡電鬱金香", layoutDescClassic: "天釘→風車→道釘→命釘的標準實機結構，左右對稱好上手", layoutDescWaterfall: "雙斜坡把球導向中央，4 風車分流", layoutDescFortress: "兩側密釘城牆，口袋派彩高但難進", layoutDescOcean: "波浪釘陣+傳送門直達舞台，鬱金香寬、回血穩", layoutDescStorm: "螺旋釘臂+4 風車，口袋窄派彩高，高風險高報酬", layoutDescRetro: "昭和羽根物風：釘距寬、3 鬱金香，節奏悠閒", layoutChanged: "盤面を{0}に変更", signinTitle: "📅 7日ログイン", signinDay: "{0}日目", signinClaim: "+{0}個を受け取る", signinDone: "ログインボーナス +{0}個！", signinHint: "毎日初回入場で受取、途切れてもリセットなし", energy: "スキルエネルギー", skillMagnet: "磁力", skillSlow: "減速", skillDouble: "2倍", skillShield: "シールド", skillOn: "{0}発動！", noEnergy: "エネルギー不足", chance: "🔥 連打！", chanceHint: "{0}回連打MAXで必ず逆転！{1}/{0}", chanceWin: "逆転成功！", chanceSuccess: "🔥 連打成功！期待度アップ", chanceFail: "💔 連打失敗…", chanceFailWeak: "連打不足…失敗", goldBall: "✨ 金玉！払い出しx3", holdHot: "保留変化！期待度アップ", shieldGain: "シールド：天井+20",
    upTitle: "🃏 強化を3つから選択", upHint: "200発ごとに発生、今回のプレイ中有効・重ねがけ可", upProgress: "強化 {0}/200", upReset: "今回の強化をリセット", upGot: "強化獲得：{0} Lv{1}", upLv: "Lv{0}",
    up_heso: "🎯 命釘拡張", up_heso_d: "ヘソ判定幅 +10%", up_pay: "💰 払い出し強化", up_pay_d: "全払い出し +8%", up_odds: "🍀 ラッキースター", up_odds_d: "大当たり確率 +15%", up_pity: "⏩ 天井加速", up_pity_d: "天井蓄積速度 +25%", up_energy: "⚡ エネルギー泉", up_energy_d: "スキルエネルギー獲得 +40%", up_gold: "✨ 金玉召喚", up_gold_d: "金玉出現率 +0.7%", up_tulip: "🌷 チューリップ親和", up_tulip_d: "チューリップが開きやすく", up_cd: "❄️ クールダウン短縮", up_cd_d: "スキルCD -15%", up_magnet: "🧲 磁力増幅", up_magnet_d: "磁力の範囲と吸引力アップ", up_double: "⏱️ 2倍延長", up_double_d: "2倍払い出し持続 +2秒", up_chance: "🔥 連打の魂", up_chance_d: "連打必要回数 -1（最低8回、MAXで必ず逆転）", up_free: "🆓 無料発射", up_free_d: "4%で玉を消費せず発射", up_funnel: "🌀 ステージ漏斗", up_funnel_d: "ステージのヘソ誘導が強く", up_attacker: "🏹 アタッカー拡張", up_attacker_d: "アタッカー幅 +8%",
    lcdFx: "液晶背景アニメ", lcdDance: "💃 キャラダンス", lcdVolcano: "🌋 火山噴火", lcdFireworks: "🎆 花火", lcdAurora: "🌌 オーロラ", lcdNone: "なし",
    bgm: "BGM", bgmElectro: "🎹 軽快エレクトロ", bgmEnka: "🎤 昭和演歌風", bgmJazz: "🎷 ジャズ", bgmSpace: "🪐 宇宙アンビエント", bgmOff: "オフ", bgmVol: "音楽音量", muteBgm: "BGMミュート", muteSfx: "効果音ミュート",
    refillBtn: "補充 +500（残り{0}回）", dailyTitle: "📋 デイリー任務（合計+1000）", dailyShots: "発射 {0}/{1}（+{2}）", dailyAwards: "入賞 {0}/{1}（+{2}）", dailyJackpot: "大当たり {0}/{1}（+{2}）", dailyDone: "✓ 受取済", dailyGuestHint: "🔒 ログイン後にデイリー任務が開きます", dailyClaimed: "📋 デイリー任務達成 +{0}個！", gameOverTitle: "🎮 ゲームオーバー", gameOverScore: "今回の最高得点", gameOverJackpots: "大当たり回数", gameOverShots: "発射数", restart: "🔄 リスタート（1000個）",
    modeInfinite: "♾️ 無限モード", modeCampaign: "⚔️ ステージモード", pickModeTitle: "🎮 モード選択", pickInfiniteDesc: "玉を打ち続けてスコアを稼ぎ、ランキング上位を目指そう", pickCampaignDesc: "全20ステージのボスを倒して次へ進もう", skillsReset: "🔄 スキルをリセット", stageRefill: "🎁 クリア補充 +{0}個！", stageTitle: "⚔️ ステージ選択", stageN: "ステージ {0}", bossHp: "ボス HP", weak: "弱点：{0}", weakPocket: "一般口", weakTulip: "チューリップ", weakHeso: "ヘソ", weakAttacker: "アタッカー", bossDown: "🎉 {0} を倒した！報酬 +{1}個", bossHit: "{0} ダメージ", bossSteal: "ボスが玉{0}個を盗んだ！", bossSeal: "ボスが入賞口を封印！", bossDrain: "ボスがエネルギーを吸収！", bossShield: "ボスシールド中、無効！", bossEnrage: "ボス激怒、反撃加速！", bossRebirth: "🔥 涅槃！ボスが復活し激怒！", bossFakeHit: "偽の弱点！ダメージ倍増なし…", bossShieldBreak: "💥 Fever大技でシールド破壊！", bossFakeWeak: "？{0}", sealed: "封印中…", locked: "🔒 未解放", cleared: "✓ クリア済", verified: "✓ 検証済", ballMult: "倍率", close: "閉じる", menu: "メニュー", multPerShot: "1発 {0}個", multChanged: "倍率 ×{0}：1発 {0}個消費、払い出しとダメージも ×{0}", multDown: "玉不足のため ×{0} に自動変更", serverRank: "サーバー検証ランキング", localRank: "ローカル（未検証）",
    botNames: ["玉の達人・ア哲", "ネオン小桜", "昭和の親父", "星屑トラベラー", "新人ポポ"],
  },
  en: {
    guest: "Guest", balls: "Balls", best: "Best", rank: "🏆 Leaderboard", refill: "Refill balls",
    account: "Switch account / Log out", theme: "Theme", upload: "Upload background photo", dark: "Background darkness",
    blur: "Blur", character: "Center character", charStyle: "Character style", style3d: "🧊 3D Realistic", style2d: "🎨 2D Anime", bgStyle: "Background style", bg3d: "🌆 3D Scene", bg2d: "🖼️ 2D Anime", bgClassic: "🎰 Classic", mute: "Mute", difficulty: "Machine difficulty",
    diffEasy: "🌱 Easy", diffNormal: "⚖️ Normal", diffHard: "🔥 Hard", diffChanged: "Switched to {0} machine", speed: "Fire rate", power: "Power",
    speedTitle: "Drag to rotate or scroll to adjust fire rate", powerTitle: "Drag to rotate or scroll to adjust power",
    dialHint: "Fully automatic fire (right-side launch) · rate 0 pauses · normal power aims at the start pocket, Fever = full power down the left lane",
    loginTitle: "🎰 Pachinko Login", username: "Username", password: "Password",
    loginBtn: "Log in / Register", authHint: "New accounts are created automatically with 1000 free balls. Saves stay on this device.",
    guestBtn: "Play as guest", rankTitle: "🏆 Leaderboard", tabBalls: "Current balls",
    tabBest: "Best score", tabFever: "Max jackpot chain", reset: "Clear demo data / reset local board",
    themeCyber: "Cyberpunk Neon", themeShowa: "Classic Showa", themeCosmic: "Cosmic Space", themeCustom: "Custom upload",
    charTrex: "🦖 Roaring T-Rex", charDragon: "🐉 Fire Dragon", charCat: "🐱 Lucky Cat", charRobot: "🤖 Robot", charBubble: "🫧 Bubble",
    wrongPassword: "Incorrect password", stillBalls: "You still have balls — use them up first", relief: "Refill +500 balls",
    guestYou: "Guest (you)", myRank: "Your rank: #{0} ({1})",
    confirmReset: "Delete all local accounts and leaderboard data?",
    lcdAim: "Aim for the start pocket!", modeNormal: "Normal · normal shot",
    modeFever: "JACKPOT · FULL POWER! {0}R", modeRush: "RUSH {0} spins left · FULL", modeJitan: "Time-saver {0} left · FULL",
    noBalls: "Out of balls — hit Refill (+500)", reach: "REACH!", drawing: "Drawing…",
    jackpotMsg: "JACKPOT! {0}{0}{0} Auto full power!", jackpotFlash: "🎉 JACKPOT {0}{0}{0}! Auto full power!",
    keepFull: "Keep firing full power!", backNormal: "Back to normal… normal shot",
    backNormalFlash: "Back to normal — ease the power down",
    rushMsg: "RUSH! Keep full power", rushFlash: "🔥 RUSH! Jackpot total +{0} balls",
    jitanMsg: "Time-saver! Full power", jitanFlash: "Time-saver! Jackpot total +{0} balls",
    round: "Round {0}", tulip: "Tulip",
    roarTrex: "ROAR!", roarDragon: "GRAAAH!", roarCat: "Meow!", roarRobot: "Beep beep!",
    boardTitle: "PACHINKO", feverFull: "◀ Fever FULL", normalShot: "Normal shot ▶",
    hold: "Hold", heso: "START", attacker: "ATTACKER", out: "OUT", feverMode: "JACKPOT MODE",
    full: "FULL", normal: "Normal", paused: "Paused", perSec: "{0}/sec",
    pity: "Pity {0}/{1}", layout: "Board layout", layoutClassic: "🏛️ Classic", layoutWaterfall: "🌊 Waterfall", layoutFortress: "🏰 Fortress", layoutOcean: "🌊 Ocean", layoutStorm: "🌀 Storm", layoutRetro: "🪶 Showa Wing", settings: "⚙️ Settings", warp: "WARP", denchu: "⚡E-TULIP", layoutDescClassic: "Standard real-machine flow: top pins → windmills → paths → life pins", layoutDescWaterfall: "Twin slopes funnel balls to center, 4 windmills", layoutDescFortress: "Dense side walls, high payouts but hard to enter", layoutDescOcean: "Wave pin rows + warp straight to the stage, wide tulips", layoutDescStorm: "Spiral pin arms + 4 windmills, narrow high-pay pockets", layoutDescRetro: "Showa wing-machine style: wide pin spacing, 3 tulips", layoutChanged: "Switched to {0} board", signinTitle: "📅 7-Day Check-in", signinDay: "Day {0}", signinClaim: "Claim +{0} balls", signinDone: "Check-in bonus +{0} balls!", signinHint: "Claim on first visit each day; missing a day does not reset", energy: "Skill energy", skillMagnet: "Magnet", skillSlow: "Slow-mo", skillDouble: "Double", skillShield: "Shield", skillOn: "{0} activated!", noEnergy: "Not enough energy", chance: "🔥 MASH!", chanceHint: "Fill {0} taps = guaranteed comeback! {1}/{0}", chanceWin: "Comeback success!", chanceSuccess: "🔥 MASH SUCCESS! Expectation UP", chanceFail: "💔 Mash failed...", chanceFailWeak: "Meter not full... failed", goldBall: "✨ Gold ball! Payout x3", holdHot: "Hold changed color! Expectation up", shieldGain: "Shield: pity +20",
    upTitle: "🃏 Pick 1 of 3 Upgrades", upHint: "Every 200 shots. Upgrades stack for this run", upProgress: "Upgrade {0}/200", upReset: "Reset run upgrades", upGot: "Upgrade: {0} Lv{1}", upLv: "Lv{0}",
    up_heso: "🎯 Wide Life Pins", up_heso_d: "Start pocket width +10%", up_pay: "💰 Payout Boost", up_pay_d: "All payouts +8%", up_odds: "🍀 Lucky Star", up_odds_d: "Jackpot chance +15%", up_pity: "⏩ Pity Rush", up_pity_d: "Pity builds 25% faster", up_energy: "⚡ Energy Spring", up_energy_d: "Skill energy gain +40%", up_gold: "✨ Gold Summon", up_gold_d: "Gold ball rate +0.7%", up_tulip: "🌷 Tulip Friend", up_tulip_d: "Tulips open more often", up_cd: "❄️ Cooldown Cut", up_cd_d: "Skill cooldowns -15%", up_magnet: "🧲 Magnet Amp", up_magnet_d: "Magnet range & pull up", up_double: "⏱️ Double Extend", up_double_d: "Double payout lasts +2s", up_chance: "🔥 Mash Soul", up_chance_d: "Mash taps needed -1 (min 8, full = guaranteed)", up_free: "🆓 Free Shot", up_free_d: "4% shots cost no ball", up_funnel: "🌀 Stage Funnel", up_funnel_d: "Stage guides balls to start pocket", up_attacker: "🏹 Wide Attacker", up_attacker_d: "Attacker width +8%",
    lcdFx: "LCD background animation", lcdDance: "💃 Character dance", lcdVolcano: "🌋 Volcano", lcdFireworks: "🎆 Fireworks", lcdAurora: "🌌 Aurora", lcdNone: "None",
    bgm: "Background music", bgmElectro: "🎹 Upbeat Electro", bgmEnka: "🎤 Showa Enka", bgmJazz: "🎷 Jazz", bgmSpace: "🪐 Space Ambient", bgmOff: "Off", bgmVol: "Music volume", muteBgm: "Mute music", muteSfx: "Mute sound FX",
    refillBtn: "Refill +500 ({0} left)", dailyTitle: "📋 Daily tasks (+1000 total)", dailyShots: "Shots {0}/{1} (+{2})", dailyAwards: "Prizes {0}/{1} (+{2})", dailyJackpot: "Jackpots {0}/{1} (+{2})", dailyDone: "✓ Claimed", dailyGuestHint: "🔒 Log in to unlock daily tasks", dailyClaimed: "📋 Daily task done +{0} balls!", gameOverTitle: "🎮 Game Over", gameOverScore: "Best score this run", gameOverJackpots: "Jackpots", gameOverShots: "Shots fired", restart: "🔄 Restart (1000 balls)",
    modeInfinite: "♾️ Endless", modeCampaign: "⚔️ Campaign", pickModeTitle: "🎮 Choose Mode", pickInfiniteDesc: "Keep firing balls to build your score and climb the leaderboard", pickCampaignDesc: "Battle bosses across 20 stages — defeat each to advance", skillsReset: "🔄 Skills reset", stageRefill: "🎁 Stage clear refill +{0} balls!", stageTitle: "⚔️ Select Stage", stageN: "Stage {0}", bossHp: "Boss HP", weak: "Weak: {0}", weakPocket: "Pockets", weakTulip: "Tulips", weakHeso: "Start pocket", weakAttacker: "Attacker", bossDown: "🎉 Defeated {0}! +{1} balls", bossHit: "{0} damage", bossSteal: "Boss stole {0} balls!", bossSeal: "Boss sealed the pockets!", bossDrain: "Boss drained skill energy!", bossShield: "Boss shielded — no damage!", bossEnrage: "Boss enraged — faster counters!", bossRebirth: "🔥 Nirvana! The boss revived enraged!", bossFakeHit: "Fake weakness — no bonus damage…", bossShieldBreak: "💥 Fever smashed the shield!", bossFakeWeak: "?{0}", sealed: "Sealed…", locked: "🔒 Locked", cleared: "✓ Cleared", verified: "✓ Verified", ballMult: "Multiplier", close: "Close", menu: "Menu", multPerShot: "{0} / shot", multChanged: "Multiplier ×{0}: each shot costs {0}, payouts & damage ×{0}", multDown: "Not enough balls — dropped to ×{0}", serverRank: "Server-verified board", localRank: "Local board (unverified)",
    botNames: ["Ball Master A-Zhe", "Neon Sakura", "Showa Old-timer", "Stardust Traveler", "Rookie Bobo"],
  },
};
const T = I18N[LANG];
const t = (key, ...args) => {
  let str = T[key] ?? I18N.zh[key] ?? key;
  args.forEach((v, i) => { str = str.split("{" + i + "}").join(v); });
  return str;
};

const THEMES = {
  cyber: { labelKey: "themeCyber", bg: ["#0b0620", "#1b0f3a", "#0a1a33"], neon: "#00f5ff", neon2: "#ff2ea6", pin: "#9be7ff", ball: "#e8fbff", accent: "#ffe74c" },
  showa: { labelKey: "themeShowa", bg: ["#2b1408", "#4a2410", "#1d0d05"], neon: "#ffb347", neon2: "#ff5a3c", pin: "#ffd9a0", ball: "#fff3d6", accent: "#ffcf5c" },
  cosmic: { labelKey: "themeCosmic", bg: ["#020617", "#0b1030", "#160b2e"], neon: "#8b7bff", neon2: "#3ee6c4", pin: "#cfd8ff", ball: "#ffffff", accent: "#ffd166" },
  custom: { labelKey: "themeCustom", bg: ["#101418", "#1a2129", "#0c0f13"], neon: "#4aa8c7", neon2: "#ffb347", pin: "#e6f2f8", ball: "#ffffff", accent: "#ffe74c" },
};

/* 機台難度：大當機率 / RUSH 機率 / 派彩倍率 / 鬱金香開啟門檻（sin 值，越低越常開）/
   啟動口判定寬度倍率 / 保底天井 / 舞台漏斗強度 / 鬱金香寬[關,開] / 一般口寬度倍率。
   平衡基準（物理模擬實測入賞率 + 期望值估算，1.6 顆/秒）：
   簡單約打平微增、普通約 -8 顆/分、困難約 -26 顆/分。 */
const DIFFICULTIES = {
  easy:   { labelKey: "diffEasy",   odds: 159, rushOdds: 40, pay: 1,    tulipThr: 0.55, hesoScale: 0.52, pityMax: 200, funnel: 1.1, tulipW: [10, 22], pocketScale: 0.34 },
  normal: { labelKey: "diffNormal", odds: 319, rushOdds: 50, pay: 1,    tulipThr: 0.85, hesoScale: 0.42, pityMax: 300, funnel: 0.8, tulipW: [10, 20], pocketScale: 0.30 },
  hard:   { labelKey: "diffHard",   odds: 399, rushOdds: 60, pay: 0.85, tulipThr: 0.92, hesoScale: 0.34, pityMax: 380, funnel: 0.5, tulipW: [8, 16],  pocketScale: 0.26 },
};
const GUEST_DIFF_KEY = "pachinko:difficulty:v1";
const GUEST_KEY = "pachinko:guest:v2";
const LAYOUTS = { classic: "layoutClassic", waterfall: "layoutWaterfall", fortress: "layoutFortress", ocean: "layoutOcean", storm: "layoutStorm", retro: "layoutRetro", biglcd: "layoutBiglcd", hane: "layoutHane" };
const LAYOUT_DESCS = { classic: "layoutDescClassic", waterfall: "layoutDescWaterfall", fortress: "layoutDescFortress", ocean: "layoutDescOcean", storm: "layoutDescStorm", retro: "layoutDescRetro", biglcd: "layoutDescBiglcd", hane: "layoutDescHane" };
const SHAPES = { tomb: "shapeTomb", circle: "shapeCircle", chamfer: "shapeChamfer", spire: "shapeSpire" };
const TOPPERS = { none: "topperNone", trex: "topperTrex", dragon: "topperDragon", cat: "topperCat", robot: "topperRobot", bubble: "topperBubble" };
const FXFREQS = { low: "fxLow", std: "fxStd", high: "fxHigh" };
const FULLFXS = { auto: "fullAuto", bubbles: "fullBubbles", stars: "fullStars", meteor: "fullMeteor", off: "fullOff" };
const SIGNIN_REWARDS = [10, 15, 20, 30, 40, 55, 70]; // 新經濟：簽到縮小（每日任務為主要補給）
/* 鋼珠經濟：開局 1000、補充 +500 x2/局、每日任務合計 +1000（自動入帳） */
const START_BALLS = 1000, REFILL_AMOUNT = 500, REFILL_MAX = 2;
const DAILY_TASKS = [
  { key: "shots", goal: 500, reward: 300, labelKey: "dailyShots" },
  { key: "awards", goal: 50, reward: 300, labelKey: "dailyAwards" },
  { key: "jackpots", goal: 1, reward: 400, labelKey: "dailyJackpot" },
];
const todayStr = () => { const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
/* Roguelike 升級池：每發射 200 顆三選一，本局有效可疊加（幅度克制，避免鋼珠無限膨脹） */
const UPGRADES = ["heso","pay","odds","pity","energy","gold","tulip","cd","magnet","double","chance","free","funnel","attacker"];
const UP_MAX = 5;
const LCDFXS = { dance: "lcdDance", volcano: "lcdVolcano", fireworks: "lcdFireworks", aurora: "lcdAurora", none: "lcdNone" };
const BGM_TRACKS = { electro: "bgmElectro", enka: "bgmEnka", jazz: "bgmJazz", space: "bgmSpace", off: "bgmOff" };
/* 闖關模式 20 關（設計見 CAMPAIGN-DESIGN.md）：魔王依「看起來強弱」弱→強重排（v2），
   HP/獎勵/反擊間隔用關卡階梯重算、反擊招式保留魔王身分並依新關卡縮放強度。
   每隻魔王專屬場景：layout 基礎佈局 + motif 釘陣紋樣（buildLayout 參數化）、
   pal 色盤 [bg0,bg1,bg2,neon,neon2,pin,accent]（2D/3D/經典背景都套）、amb 氛圍粒子種類、
   bgm [曲目, bpm倍率, 移調半音, 波形, 旋律位移, 鼓型]（程序化引擎參數化，進關自動套、離開恢復）。
   sprite 魔王（mushroom/snowman/owl/whale/octopus/fox/qilin/turtle/spider/phoenix）有立繪+GLB，
   不再以關卡號判定，改依 def.sprite。舊存檔進度以 OLD_CAMPAIGN_ORDER 映射（normalizeMe）。 */
const CAMPAIGN = [
  { id: "bubble1", name: "泡泡小卒・噗噗", char: "bubble", tint: "#4fc3f7", theme: "custom", layout: "ocean", motif: "rings", amb: "bubbles",
    pal: ["#06283d", "#0b4a6e", "#041a2a", "#4fc3f7", "#81d4fa", "#cfeeff", "#fff59d"], bgm: ["electro", 0.92, 0, "sine", 0, "soft"],
    hp: 300, weak: "pocket", counter: "steal", counterN: 5, every: 25, reward: 300 },
  { id: "mushroom", name: "蘑菇騎士・傘盾", names: { zh: "蘑菇騎士・傘盾", ja: "キノコ騎士・傘盾", en: "Mushroom Knight Umbrellashield" }, sprite: "mushroom", char: "bubble", tint: "#c62828", theme: "custom", layout: "retro", motif: "spores", amb: "spores",
    pal: ["#14260f", "#274d1a", "#0b1808", "#aed581", "#ef5350", "#f1f8e9", "#ffd54f"], bgm: ["enka", 0.95, 2, "triangle", 3, "soft"],
    hp: 500, weak: "pocket", counter: "combo", every: 24, reward: 400,
    actions: [{ kind: "shield", dur: 4 }] }, // 森林城堡：小盾牆（Fever 大招可破盾）
  { id: "cat1", name: "招財見習・小判丸", char: "cat", tint: "#ffd700", theme: "showa", layout: "classic", motif: "coins", amb: "coins",
    pal: ["#2b1408", "#5a2d0c", "#1d0d05", "#ffb347", "#ff5a3c", "#ffd9a0", "#ffd700"], bgm: ["enka", 1.05, 4, "triangle", 5, "soft"],
    hp: 800, weak: "tulip", counter: "steal", counterN: 8, every: 23, reward: 500 },
  { id: "snowman", name: "雪人武士・霜刀", names: { zh: "雪人武士・霜刀", ja: "雪だるま武士・霜刀", en: "Snowman Samurai Frostblade" }, sprite: "snowman", char: "robot", tint: "#b3e5fc", theme: "cosmic", layout: "fortress", motif: "diamond", amb: "snow",
    pal: ["#0a1e33", "#163d5e", "#06121f", "#81d4fa", "#e1f5fe", "#ffffff", "#ff8a65"], bgm: ["space", 1.1, 7, "sine", 4, "none"],
    hp: 1200, weak: "heso", counter: "combo", every: 22, reward: 650,
    actions: [{ kind: "seal", types: ["heso"], dur: 6 }, { kind: "steal", n: 10 }] }, // 雪原道場：凍結封啟動口+偷珠
  { id: "robot1", name: "鐵皮守衛・嗶嗶兵", char: "robot", tint: "#b0bec5", theme: "cyber", layout: "fortress", motif: "rivets", amb: "sparks",
    pal: ["#101820", "#22303d", "#0a0f14", "#90caf9", "#ffca28", "#eceff1", "#4fc3f7"], bgm: ["electro", 1.0, -2, "square", 7, "four"],
    hp: 1800, weak: "heso", counter: "drain", counterN: 30, every: 21, reward: 800 },
  { id: "owl", name: "忍者貓頭鷹・夜羽", names: { zh: "忍者貓頭鷹・夜羽", ja: "忍者フクロウ・夜羽", en: "Ninja Owl Yoruha" }, sprite: "owl", char: "cat", tint: "#2e7d32", theme: "custom", layout: "classic", motif: "feathers", amb: "leaves",
    pal: ["#0b1a12", "#173d28", "#06100a", "#69f0ae", "#ffd54f", "#dcedc8", "#a5d6a7"], bgm: ["jazz", 0.9, -4, "triangle", 6, "soft"],
    hp: 2600, weak: "heso", counter: "combo", every: 20, reward: 1000,
    actions: [{ kind: "seal", types: ["tulip"], dur: 6 }, { kind: "steal", n: 12 }] }, // 竹林夜月：煙霧封鬱金香+偷珠
  { id: "whale", name: "蒸汽鯨魚・鍋爐丸", names: { zh: "蒸汽鯨魚・鍋爐丸", ja: "蒸気クジラ・ボイラー丸", en: "Steam Whale Boilermaru" }, sprite: "whale", char: "bubble", tint: "#8d6e63", theme: "showa", layout: "waterfall", motif: "waves", amb: "steam",
    pal: ["#1c1410", "#3d2a1a", "#120c08", "#ffab40", "#4db6ac", "#ffe0b2", "#ffcc80"], bgm: ["jazz", 0.85, -7, "sine", 9, "swing"],
    hp: 3600, weak: "attacker", counter: "combo", every: 19, reward: 1250,
    actions: [{ kind: "seal", types: ["pocket"], dur: 7 }, { kind: "drain", n: 35 }] }, // 蒸汽港灣：蒸汽封一般口+吸能量
  { id: "trex1", name: "沼澤暴龍・泥牙", char: "trex", tint: "#558b2f", theme: "custom", layout: "waterfall", motif: "teeth", amb: "spores",
    pal: ["#16210c", "#2e4218", "#0d1507", "#9ccc65", "#c0ca33", "#e8f5d0", "#ffecb3"], bgm: ["electro", 0.9, -5, "sawtooth", 4, "four"],
    hp: 5000, weak: "pocket", counter: "combo", every: 18, reward: 1500,
    actions: [{ kind: "seal", types: ["pocket", "tulip"], dur: 6 }] }, // 沼澤：泥沼封洞
  { id: "bubble2", name: "深海泡泡王・渦潮", char: "bubble", tint: "#1565c0", theme: "custom", layout: "ocean", motif: "abyss", amb: "bubbles",
    pal: ["#020d24", "#07305e", "#010714", "#29b6f6", "#7e57c2", "#b3e5fc", "#80deea"], bgm: ["space", 0.9, -3, "sine", 7, "none"],
    hp: 7000, weak: "tulip", counter: "combo", every: 16, reward: 2000,
    actions: [{ kind: "drain", n: 40 }, { kind: "steal", n: 15 }] }, // 深海渦潮：吸能量+偷珠
  { id: "cat2", name: "幻影招財・夜小判", char: "cat", tint: "#ab47bc", theme: "cosmic", layout: "biglcd", motif: "coins2", amb: "stars",
    pal: ["#160a2e", "#2d1454", "#0d061c", "#ba68c8", "#ffd700", "#f3e5f5", "#ff80ab"], bgm: ["jazz", 1.1, 3, "triangle", 11, "swing"],
    hp: 10000, weak: "heso", counter: "shield", counterN: 5, every: 14, reward: 3000 },
  { id: "robot2", name: "要塞機甲・鐵壁號", char: "robot", tint: "#42a5f5", theme: "cyber", layout: "fortress", motif: "grid", amb: "sparks",
    pal: ["#081222", "#12294d", "#050b16", "#42a5f5", "#ff5252", "#dbeafe", "#90caf9"], bgm: ["electro", 1.08, 2, "square", 10, "four"],
    hp: 13000, weak: "attacker", counter: "combo", every: 14, reward: 4000,
    actions: [{ kind: "seal", types: ["pocket", "tulip"], dur: 8 }] }, // 要塞：鐵壁封洞
  { id: "octopus", name: "深海章魚・墨腕", names: { zh: "深海章魚・墨腕", ja: "深海タコ・墨腕", en: "Abyss Octopus Inkarm" }, sprite: "octopus", char: "bubble", tint: "#6a1b9a", theme: "custom", layout: "ocean", motif: "tentacles", amb: "bubbles",
    pal: ["#12042b", "#2a0a52", "#0a0218", "#ab47bc", "#26c6da", "#e1bee7", "#ffd700"], bgm: ["space", 0.95, -5, "sine", 10, "none"],
    hp: 17000, weak: "rotate", weakEvery: 30, counter: "combo", every: 13.3, reward: 5000,
    actions: [{ kind: "seal", types: ["pocket", "tulip"], dur: 8 }] }, // 深海神殿：墨汁雙重封洞
  { id: "dragon1", name: "熔岩火龍・燼翼", char: "dragon", tint: "#ff5722", theme: "cyber", layout: "storm", motif: "flames", amb: "embers",
    pal: ["#260a04", "#4d1608", "#180603", "#ff7043", "#ffc107", "#ffe0b2", "#ff5252"], bgm: ["electro", 1.12, 5, "sawtooth", 13, "four"],
    hp: 22000, weak: "tulip", counter: "steal", counterN: 25, every: 12.7, reward: 6000 },
  { id: "fox", name: "星塵狐狸・星尾", names: { zh: "星塵狐狸・星尾", ja: "星屑キツネ・星尾", en: "Stardust Fox Startail" }, sprite: "fox", char: "cat", tint: "#ff8f00", theme: "cosmic", layout: "storm", motif: "tails", amb: "stars",
    pal: ["#0d1030", "#1d2158", "#080a20", "#7986cb", "#ff8f00", "#e8eaf6", "#ffd54f"], bgm: ["space", 1.15, 7, "triangle", 13, "soft"],
    hp: 29000, weak: "rotate", weakEvery: 20, counter: "combo", every: 12, reward: 7500,
    actions: [{ kind: "drain", n: 40 }, { kind: "steal", n: 20 }] }, // 星空神社：幻影吸能量+偷珠
  { id: "trex2", name: "隕星暴龍・星骸", char: "trex", tint: "#7e57c2", theme: "cosmic", layout: "biglcd", motif: "craters", amb: "meteors",
    pal: ["#140b2e", "#2a1858", "#0b0620", "#9575cd", "#4dd0e1", "#ede7f6", "#ffb74d"], bgm: ["electro", 1.05, -3, "sawtooth", 6, "four"],
    hp: 38000, weak: "heso", counter: "combo", every: 11.3, reward: 9000,
    actions: [{ kind: "enrage" }, { kind: "steal", n: 25 }] }, // 隕星：狂暴+偷珠
  { id: "qilin", name: "雷電麒麟・霆角", names: { zh: "雷電麒麟・霆角", ja: "雷電麒麟・霆角", en: "Lightning Qilin Thunderhorn" }, sprite: "qilin", char: "dragon", tint: "#fdd835", theme: "cyber", layout: "storm", motif: "lightning", amb: "sparks",
    pal: ["#0a1026", "#182450", "#060a18", "#fdd835", "#42a5f5", "#fffde7", "#ffee58"], bgm: ["electro", 1.2, 7, "square", 14, "four"],
    hp: 50000, weak: "tulip", counter: "combo", every: 10.7, reward: 11000,
    actions: [{ kind: "sealRandom", dur: 6 }, { kind: "enrage" }] }, // 雷雲高原：連鎖閃電封隨機洞+狂暴
  { id: "turtle", name: "熔岩烏龜・熔殼", names: { zh: "熔岩烏龜・熔殼", ja: "溶岩ガメ・溶殻", en: "Lava Turtle Meltedshell" }, sprite: "turtle", char: "trex", tint: "#e64a19", theme: "cyber", layout: "biglcd", motif: "hex", amb: "embers",
    pal: ["#1a0505", "#3d0d06", "#100303", "#ff5722", "#ff9800", "#ffccbc", "#ffd54f"], bgm: ["enka", 0.8, -7, "sawtooth", 8, "four"],
    hp: 65000, weak: "attacker", weakEvery: 20, fakeWeak: true, counter: "combo", every: 10, reward: 13000,
    actions: [{ kind: "shield", dur: 6 }, { kind: "steal", n: 30, doubleIfShield: true }] }, // 熔岩洞窟：熔殼護盾+偷珠（護盾期間偷珠加倍）+假弱點
  { id: "spider", name: "機械蜘蛛・鋼絲", names: { zh: "機械蜘蛛・鋼絲", ja: "機械グモ・鋼糸", en: "Mech Spider Steelwire" }, sprite: "spider", char: "robot", tint: "#546e7a", theme: "cyber", layout: "fortress", motif: "web", amb: "sparks",
    pal: ["#0c1014", "#1d262e", "#070a0d", "#90a4ae", "#ff1744", "#eceff1", "#ffd740"], bgm: ["jazz", 1.15, -2, "square", 4, "swing"],
    hp: 85000, weak: "tulip", weakEvery: 20, fakeWeak: true, counter: "combo", every: 9.3, reward: 16000,
    actions: [{ kind: "seal", types: ["pocket", "tulip", "heso"], dur: 8 }, { kind: "enrage" }] }, // 機械巢穴：蛛網三重封洞+狂暴+假弱點
  { id: "dragon2", name: "終焉火龍・燼皇", char: "dragon", tint: "#212121", theme: "cosmic", layout: "hane", motif: "flames2", amb: "embers",
    pal: ["#0d0503", "#2b0f06", "#070302", "#ff9100", "#d50000", "#ffe0b2", "#ffd700"], bgm: ["electro", 1.18, -4, "sawtooth", 2, "four"],
    hp: 110000, weak: "rotate", weakEvery: 15, fakeWeak: true, counter: "combo", every: 8.7, reward: 20000,
    actionSets: [ // 終焉：全招式輪替+假弱點
      [{ kind: "steal", n: 35 }],
      [{ kind: "seal", types: ["pocket", "tulip"], dur: 8 }],
      [{ kind: "drain", n: 50 }],
      [{ kind: "shield", dur: 6 }],
      [{ kind: "fake" }, { kind: "steal", n: 20 }],
    ] },
  { id: "phoenix", name: "翡翠鳳凰・翠焰", names: { zh: "翡翠鳳凰・翠焰", ja: "翡翠鳳凰・翠炎", en: "Jade Phoenix Jadeflame" }, sprite: "phoenix", char: "dragon", tint: "#00c853", theme: "cosmic", layout: "hane", motif: "fan", amb: "feathers",
    pal: ["#03251a", "#0a4d33", "#02170f", "#00e676", "#ffd700", "#e0f2e9", "#69f0ae"], bgm: ["space", 1.05, 9, "sine", 5, "soft"],
    hp: 150000, weak: "rotate", weakEvery: 15, fakeWeak: true, rebirth: 1, counter: "combo", every: 8, reward: 30000,
    actionSets: [ // 翡翠天宮：全招式輪替 + 涅槃復活一次（30% HP）
      [{ kind: "steal", n: 35 }],
      [{ kind: "seal", types: ["pocket", "tulip"], dur: 8 }],
      [{ kind: "drain", n: 50 }],
      [{ kind: "shield", dur: 6 }],
      [{ kind: "fake" }, { kind: "steal", n: 20 }],
    ] },
];
/* v1 舊順序（重排前）魔王 id，舊存檔進度映射用 */
const OLD_CAMPAIGN_ORDER = ["bubble1","cat1","robot1","trex1","dragon1","cat2","robot2","bubble2","trex2","dragon2",
  "owl","whale","mushroom","qilin","octopus","snowman","turtle","fox","spider","phoenix"];
const BALL_MULTS = [1, 5, 10, 30]; // 倍率：射一發扣相對倍數珠，派彩/傷害/得分同倍
const HOLD_COLORS = { white: "#f5f7fa", blue: "#29b6f6", green: "#66bb6a", red: "#ef5350", gold: "#ffd700" };

export default {
  mount(root, ctx) {
    root.innerHTML = `
    <div class="pk-wrap">
      <div class="pk-main">
        <div class="pk-machine" id="pk-machine">
      <div class="pk-hud">
        <span class="pk-stat">${t("balls")} <b id="pk-balls">1000</b></span>
        <span class="pk-stat">${t("best")} <b id="pk-best">0</b></span>
        <span class="pk-stat pk-hud-state" id="pk-fever-state">${t("modeNormal")}</span>
        <span class="pk-stat pk-pity" id="pk-pity"></span>
        <button type="button" id="pk-menu-btn" aria-haspopup="dialog" aria-label="${t("menu")}">☰</button>
      </div>
          <div class="pk-stage">
          <div class="pk-boss" id="pk-boss" hidden>
          <div class="pk-boss-head"><b id="pk-boss-name"></b><span id="pk-boss-weak"></span></div>
          <div class="pk-boss-track"><i id="pk-boss-hp"></i></div>
          <small id="pk-boss-hp-num"></small>
        </div>
          <canvas id="pk-canvas" width="480" height="720"></canvas>
          <div class="pk-banner" id="pk-banner" hidden>FEVER!</div>
          <button id="pk-chance" hidden>${t("chance")}<span class="pk-chance-bar"><i id="pk-chance-fill"></i></span><small id="pk-chance-hint"></small></button>
          </div>
        <aside class="pk-side pk-console">
          <div class="pk-skills">
            <div class="pk-energy" title="${t("energy")}"><span>⚡</span><div class="pk-energy-track"><i id="pk-energy-fill"></i></div><b id="pk-energy-num">0</b></div>
            <div class="pk-skill-row">
              <button class="pk-skill" data-skill="magnet">🧲<small>${t("skillMagnet")} 30</small></button>
              <button class="pk-skill" data-skill="slow">⏳<small>${t("skillSlow")} 25</small></button>
              <button class="pk-skill" data-skill="double">✨<small>${t("skillDouble")} 60</small></button>
              <button class="pk-skill" data-skill="shield">🛡️<small>${t("skillShield")} 35</small></button>
            </div>
            <div class="pk-upgrades"><span id="pk-up-progress"></span><span id="pk-up-icons"></span></div>
          </div>
          <div class="pk-dials">
            <div class="pk-dial">
              <div class="pk-knob" id="pk-speed-knob" title="${t("speedTitle")}">
                <div class="pk-knob-mark"></div><div class="pk-knob-cap"></div>
              </div>
              <div class="pk-dial-label">${t("speed")}</div>
              <div class="pk-dial-value" id="pk-speed-value">${t("perSec", "1.6")}</div>
            </div>
            <div class="pk-mult-wrap">
              <div class="pk-mult" role="group" aria-label="${t("ballMult")}" title="${t("ballMult")}">
                ${[1,5,10,30].map((m) => `<button type="button" data-mult="${m}" aria-pressed="false">×${m}</button>`).join("")}
              </div>
              <div class="pk-dial-label">${t("ballMult")}</div>
              <div class="pk-dial-value" id="pk-mult-value"></div>
            </div>
            <div class="pk-dial">
              <div class="pk-knob" id="pk-power-knob" title="${t("powerTitle")}">
                <div class="pk-knob-mark"></div><div class="pk-knob-cap"></div>
              </div>
              <div class="pk-dial-label">${t("power")}</div>
              <div class="pk-dial-value" id="pk-power-value">42%</div>
            </div>
          </div>
        </aside>
        </div>
      </div>

      <div class="pk-modal" id="pk-menu-modal" hidden role="dialog" aria-modal="true" aria-label="${t("menu")}">
        <div class="pk-box pk-menu-box">
          <button class="pk-close" id="pk-menu-close" aria-label="${t("close")}">✕</button>
          <h3>☰ ${t("menu")}</h3>
          <p class="pk-menu-player">👤 <b id="pk-name">${t("guest")}</b></p>
          <span class="pk-mode-toggle pk-menu-modes">
            <button id="pk-mode-infinite">${t("modeInfinite")}</button>
            <button id="pk-mode-campaign">${t("modeCampaign")}</button>
          </span>
          <div class="pk-menu-actions">
            <button id="pk-rank-btn">${t("rank")}</button>
            <button id="pk-refill">${t("refill")}</button>
            <button type="button" id="pk-settings-btn" aria-haspopup="dialog">${t("settings")}</button>
            <button id="pk-account-btn">${t("account")}</button>
          </div>
          <div class="pk-daily"><b>${t("dailyTitle")}</b><div id="pk-daily-list"></div></div>
        </div>
      </div>

      <div class="pk-modal" id="pk-settings-modal" hidden role="dialog" aria-modal="true" aria-label="${t("settings")}">
        <div class="pk-box pk-settings-box">
          <button class="pk-close" id="pk-settings-close" aria-label="${t("close")}">✕</button>
          <h3>${t("settings")}</h3>
          <div id="pk-settings-panel">
          <label>${t("theme")}
            <select id="pk-theme">
              ${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${t(v.labelKey)}</option>`).join("")}
            </select>
          </label>
          <div id="pk-custom-box" hidden>
            <label>${t("upload")}<input type="file" id="pk-upload" accept="image/*"></label>
            <label>${t("dark")}<input type="range" id="pk-dark" min="0" max="90" value="55"></label>
            <label>${t("blur")}<input type="range" id="pk-blur" min="0" max="12" value="2"></label>
          </div>
          <label>${t("character")}
            <select id="pk-character">
              <option value="trex">${t("charTrex")}</option>
              <option value="dragon">${t("charDragon")}</option>
              <option value="cat">${t("charCat")}</option>
              <option value="robot">${t("charRobot")}</option>
              <option value="bubble">${t("charBubble")}</option>
            </select>
          </label>
          <label>${t("charStyle")}
            <select id="pk-charstyle">
              <option value="3d">${t("style3d")}</option>
              <option value="2d">${t("style2d")}</option>
            </select>
          </label>
          <label>${t("bgStyle")}
            <select id="pk-bgstyle">
              <option value="3d">${t("bg3d")}</option>
              <option value="2d">${t("bg2d")}</option>
              <option value="classic">${t("bgClassic")}</option>
            </select>
          </label>
          <label>${t("difficulty")}
            <select id="pk-difficulty">
              ${Object.entries(DIFFICULTIES).map(([k, v]) => `<option value="${k}">${t(v.labelKey)}</option>`).join("")}
            </select>
          </label>
          <label>${t("layout")}
            <select id="pk-layout">
              ${Object.entries(LAYOUTS).map(([k, v]) => `<option value="${k}">${t(v)}</option>`).join("")}
            </select>
          </label>
          <small id="pk-layout-desc" class="pk-layout-desc"></small>
          <label>${t("shape")}<select id="pk-shape">${Object.entries(SHAPES).map(([k,v])=>`<option value="${k}">${t(v)}</option>`).join("")}</select></label>
          <label>${t("topper")}<select id="pk-topper">${Object.entries(TOPPERS).map(([k,v])=>`<option value="${k}">${t(v)}</option>`).join("")}</select></label>
          <label>${t("fxFreq")}<select id="pk-fxfreq">${Object.entries(FXFREQS).map(([k,v])=>`<option value="${k}">${t(v)}</option>`).join("")}</select></label>
          <label>${t("fullFx")}<select id="pk-fullfx">${Object.entries(FULLFXS).map(([k,v])=>`<option value="${k}">${t(v)}</option>`).join("")}</select></label>
          <label class="pk-row"><input type="checkbox" id="pk-yakumono" checked> ${t("yakumono")}</label>
          <label class="pk-row"><input type="checkbox" id="pk-holdcolor" checked> ${t("holdColorOn")}</label>
          <label>${t("lcdFx")}<select id="pk-lcdfx">${Object.entries(LCDFXS).map(([k,v])=>`<option value="${k}">${t(v)}</option>`).join("")}</select></label>
          <label>${t("bgm")}<select id="pk-bgm">${Object.entries(BGM_TRACKS).map(([k,v])=>`<option value="${k}">${t(v)}</option>`).join("")}</select></label>
          <label>${t("bgmVol")}<input type="range" id="pk-bgm-vol" min="0" max="100" value="60"></label>
          <label class="pk-row"><input type="checkbox" id="pk-mute-bgm"> ${t("muteBgm")}</label>
          <label class="pk-row"><input type="checkbox" id="pk-mute"> ${t("muteSfx")}</label>
          <button type="button" id="pk-up-reset">${t("upReset")}</button>
          <div class="pk-dial-hint">${t("dialHint")}</div>
          </div>
        </div>
      </div>

      <div class="pk-modal" id="pk-auth" hidden>
        <div class="pk-box">
          <h3>${t("loginTitle")}</h3>
          <form id="pk-auth-form">
            <label>${t("username")}<input name="username" required maxlength="20" autocomplete="username"></label>
            <label>${t("password")}<input name="password" type="password" required minlength="4" autocomplete="current-password"></label>
            <p class="pk-error" id="pk-auth-error"></p>
            <button class="pk-primary" type="submit">${t("loginBtn")}</button>
          </form>
          <p class="hint">${t("authHint")}</p>
          <button id="pk-guest">${t("guestBtn")}</button>
        </div>
      </div>

      <div class="pk-modal" id="pk-signin" hidden>
        <div class="pk-box pk-signin-box">
          <h3>${t("signinTitle")}</h3>
          <div class="pk-signin-days" id="pk-signin-days"></div>
          <p class="hint">${t("signinHint")}</p>
          <button class="pk-primary" id="pk-signin-claim"></button>
        </div>
      </div>

      <div class="pk-modal" id="pk-upgrade" hidden>
        <div class="pk-box pk-upgrade-box">
          <h3>${t("upTitle")}</h3>
          <p class="hint">${t("upHint")}</p>
          <div class="pk-upgrade-cards" id="pk-upgrade-cards"></div>
        </div>
      </div>

      <div class="pk-modal" id="pk-gameover" hidden>
        <div class="pk-box pk-gameover-box">
          <h3>${t("gameOverTitle")}</h3>
          <button class="pk-primary" id="pk-restart">${t("restart")}</button>
        </div>
      </div>

      <div class="pk-modal" id="pk-stage-modal" hidden>
        <div class="pk-box pk-stage-box">
          <button class="pk-close" id="pk-stage-close">✕</button>
          <h3>${t("stageTitle")}</h3>
          <div class="pk-stage-grid" id="pk-stage-grid"></div>
        </div>
      </div>
      <div class="pk-modal" id="pk-mode-pick" hidden>
        <div class="pk-box pk-mode-pick-box">
          <h3>${t("pickModeTitle")}</h3>
          <button class="pk-mode-card pk-mode-card-infinite" id="pk-pick-infinite">
            <b>${t("modeInfinite")}</b><small>${t("pickInfiniteDesc")}</small>
          </button>
          <button class="pk-mode-card pk-mode-card-campaign" id="pk-pick-campaign">
            <b>${t("modeCampaign")}</b><small>${t("pickCampaignDesc")}</small>
          </button>
        </div>
      </div>
      <div class="pk-modal" id="pk-rank" hidden>
        <div class="pk-box pk-rank-box">
          <button class="pk-close" id="pk-rank-close">✕</button>
          <h3>${t("rankTitle")}</h3>
          <div class="pk-tabs">
            <button data-tab="balls" class="active">${t("tabBalls")}</button>
            <button data-tab="best">${t("tabBest")}</button>
            <button data-tab="fever">${t("tabFever")}</button>
          </div>
          <ol class="pk-rank-list" id="pk-rank-list"></ol>
          <p class="pk-my-rank" id="pk-my-rank"></p>
          <button id="pk-reset-board" class="pk-danger">${t("reset")}</button>
        </div>
      </div>
    </div>`;

    const $ = (id) => root.querySelector("#" + id);
    const canvas = $("pk-canvas");
    const g = canvas.getContext("2d");
    const W = 480, H = 720;
    // 魔王扣血數字專用前置透明畫布：盤面貼圖在 z=0，魔王立繪 renderOrder 9 / GLB 10，
    // 若數字畫在盤面上會被魔王身體遮住；改畫到 renderOrder 25 的前置平面（見 initThree）。
    const dmgCanvas = document.createElement("canvas");
    dmgCanvas.width = W * 2; dmgCanvas.height = H * 2;
    const dmgCtx = dmgCanvas.getContext("2d");
    dmgCtx.scale(2, 2);

    /* ---------- 帳號與存檔 ---------- */
    let db = DB.load();
    let customImg = null;
    let me = null; // { name, balls, best, feverMax, theme, customBg, dark, blur }
    let sessionScore = 0; // 本次連續得分（算歷史最高單次）
    // 技能狀態（能量存帳號，冷卻/持續時間為本次遊玩）
    const SKILLS = {
      magnet: { cost: 30, cd: 20, dur: 5, labelKey: "skillMagnet" },
      slow:   { cost: 25, cd: 25, dur: 5, labelKey: "skillSlow" },
      double: { cost: 60, cd: 60, dur: 8, labelKey: "skillDouble" },
      shield: { cost: 35, cd: 30, dur: 0, labelKey: "skillShield" },
    };
    const skillCd = { magnet: 0, slow: 0, double: 0, shield: 0 };
    const skillOn = { magnet: 0, slow: 0, double: 0 };
    const upLv = (id) => (me && me.runUpgrades && me.runUpgrades[id]) | 0;
    let upgradeOpen = false;
    let pendingUpgrades = 0; // 已滿 200 發待跳的三選一佇列（不漏不重複）
    let currentLayout = null;
    function normalizeMe(m) { // 舊存檔相容：補齊新欄位
      m.pity = m.pity | 0; m.energy = Math.max(0, Math.min(100, m.energy | 0));
      m.lastSignin = m.lastSignin || ""; m.signinDay = m.signinDay | 0;
      if (!LAYOUTS[m.layout]) m.layout = "classic";
      if (!SHAPES[m.shape]) m.shape = "tomb";
      if (!TOPPERS[m.topper]) m.topper = "trex";
      if (!FXFREQS[m.fxFreq]) m.fxFreq = "std";
      if (!FULLFXS[m.fullFx]) m.fullFx = "auto";
      if (m.yakumono === undefined) m.yakumono = true;
      if (m.holdColorOn === undefined) m.holdColorOn = true;
      if (!m.character) m.character = "trex";
      if (m.charStyle !== "2d" && m.charStyle !== "3d") m.charStyle = "3d";
      if (!["3d", "2d", "classic"].includes(m.bgStyle)) m.bgStyle = "classic";
      if (m.playMode !== "campaign") m.playMode = "infinite";
      if (!m.campaign || typeof m.campaign !== "object") m.campaign = {};
      if (!Array.isArray(m.campaign.cleared)) m.campaign.cleared = [];
      m.campaign.cleared = m.campaign.cleared.filter((n) => n >= 1 && n <= CAMPAIGN.length);
      if (m.campaign.ver !== 2) { // 魔王重排 v2：舊進度依魔王身分映射到新關卡，不遺失
        const newStageOf = (oldStage) => {
          const id = OLD_CAMPAIGN_ORDER[oldStage - 1];
          const i = CAMPAIGN.findIndex((d) => d.id === id);
          return i >= 0 ? i + 1 : oldStage;
        };
        const hadProgress = (m.campaign.unlocked | 0) > 1 || m.campaign.cleared.length > 0;
        if (hadProgress) {
          m.campaign.cleared = [...new Set(m.campaign.cleared.map(newStageOf))].sort((a, b) => a - b);
          const maxCleared = m.campaign.cleared.length ? Math.max(...m.campaign.cleared) : 0;
          m.campaign.unlocked = Math.max(m.campaign.unlocked | 0 || 1,
            Math.min(CAMPAIGN.length, maxCleared + 1)); // 已通關的下一關必解鎖，且不低於舊解鎖數
          m.campaign.stage = newStageOf(Math.max(1, Math.min(CAMPAIGN.length, m.campaign.stage | 0 || 1)));
        }
        m.campaign.ver = 2;
      }
      m.campaign.unlocked = Math.max(1, Math.min(CAMPAIGN.length, m.campaign.unlocked | 0 || 1));
      m.campaign.stage = Math.max(1, Math.min(CAMPAIGN.length, m.campaign.stage | 0 || 1));
      if (!BALL_MULTS.includes(m.ballMult)) m.ballMult = 1;
      if (!m.runUpgrades || typeof m.runUpgrades !== "object") m.runUpgrades = {};
      for (const k of Object.keys(m.runUpgrades)) if (!UPGRADES.includes(k)) delete m.runUpgrades[k];
      m.runShots = Math.max(0, m.runShots | 0);
      if (!LCDFXS[m.lcdFx]) m.lcdFx = "dance";
      if (!BGM_TRACKS[m.bgmTrack]) m.bgmTrack = "electro";
      m.bgmVol = m.bgmVol === undefined ? 60 : Math.max(0, Math.min(100, m.bgmVol | 0));
      m.muteBgm = !!m.muteBgm; m.muteSfx = !!m.muteSfx;
      m.refillsLeft = m.refillsLeft === undefined ? REFILL_MAX
        : Math.max(0, Math.min(REFILL_MAX, m.refillsLeft | 0));
      if (!m.runStats || typeof m.runStats !== "object") m.runStats = {};
      m.runStats = { score: Math.max(0, m.runStats.score | 0),
        jackpots: Math.max(0, m.runStats.jackpots | 0), shots: Math.max(0, m.runStats.shots | 0),
        wshots: Math.max(0, m.runStats.wshots | 0) }; // wshots=倍率加權發射數（防刷分上限同步乘倍率）
      ensureDaily(m);
      return m;
    }
    function ensureDaily(m) { // 每日任務：日期字串存帳號，跨日重置進度與領取
      if (!m.daily || typeof m.daily !== "object" || m.daily.date !== todayStr())
        m.daily = { date: todayStr(), shots: 0, awards: 0, jackpots: 0, claimed: {} };
      if (!m.daily.claimed || typeof m.daily.claimed !== "object") m.daily.claimed = {};
      for (const task of DAILY_TASKS) m.daily[task.key] = Math.max(0, m.daily[task.key] | 0);
      return m.daily;
    }
    const isMember = () => !!(me && !me.guest); // 沿用既有 guest 判定：登入會員才有每日任務
    let dailySig = "";
    function renderDaily() {
      const el = $("pk-daily-list"); if (!el || !me) return;
      const box = el.parentElement; // .pk-daily 容器
      if (!isMember()) { // 訪客：整個每日任務區塊隱藏（不佔手機一屏高度）
        if (box) box.style.display = "none";
        dailySig = "guest";
        return;
      }
      if (box) box.style.display = "";
      ensureDaily(me);
      const sig = DAILY_TASKS.map((task) => me.daily[task.key] + (me.daily.claimed[task.key] ? "c" : "")).join("|");
      if (sig === dailySig) return; dailySig = sig;
      el.innerHTML = DAILY_TASKS.map((task) => {
        const done = !!me.daily.claimed[task.key];
        return `<div class="pk-daily-row${done ? " done" : ""}"><span>${t(task.labelKey,
          Math.min(me.daily[task.key], task.goal), task.goal, task.reward)}</span>${done ? `<em>${t("dailyDone")}</em>` : ""}</div>`;
      }).join("");
    }
    function dailyAdd(key, n = 1) { // 進度累積；達標自動入帳+提示（訪客不累積不發獎）
      if (!isMember()) return;
      ensureDaily(me);
      me.daily[key] = (me.daily[key] | 0) + n;
      for (const task of DAILY_TASKS) {
        if (task.key === key && !me.daily.claimed[key] && me.daily[key] >= task.goal) {
          me.daily.claimed[key] = true;
          me.balls += task.reward;
          setTimeout(() => flash(t("dailyClaimed", task.reward), "win"), 950);
        }
      }
      renderDaily();
    }
    function updateRefillBtn() {
      const btn = $("pk-refill"); if (!btn) return;
      const left = me ? me.refillsLeft : REFILL_MAX;
      btn.textContent = t("refillBtn", left);
      btn.disabled = !me || left <= 0;
    }
    let gameOverShown = false;
    function checkGameOver() { // 歸零+補充用完+場上無球+非 Fever+無抽選/保留 才結算
      if (!me || gameOverShown || me.balls > 0 || me.refillsLeft > 0) return;
      if (mode === "fever" || spin || holds.length || balls.some((b) => !b.done)) return;
      if (!$("pk-auth").hidden || !$("pk-signin").hidden || upgradeOpen || pendingUpgrades > 0) return;
      gameOverShown = true; // runStats 僅供內部防刷分結算，不再顯示發射/入賞/大當統計
      $("pk-gameover").hidden = false;
      acCheckpoint(true);
      saveMe();
    }
    function guestSave() {
      try { localStorage.setItem(GUEST_KEY, JSON.stringify({
        balls: me.balls, best: me.best, feverMax: me.feverMax,
        refillsLeft: me.refillsLeft, runStats: me.runStats,
        pity: me.pity, energy: me.energy, lastSignin: me.lastSignin,
        signinDay: me.signinDay, character: me.character, charStyle: me.charStyle, bgStyle: me.bgStyle, ballMult: me.ballMult, playMode: me.playMode, campaign: me.campaign, layout: me.layout, difficulty: me.difficulty, shape: me.shape, topper: me.topper, fxFreq: me.fxFreq, fullFx: me.fullFx, yakumono: me.yakumono, holdColorOn: me.holdColorOn, runUpgrades: me.runUpgrades, runShots: me.runShots, pendingUpgrades, lcdFx: me.lcdFx, bgmTrack: me.bgmTrack, bgmVol: me.bgmVol, muteBgm: me.muteBgm, muteSfx: me.muteSfx })); } catch (e) { /* ignore */ }
    }
    function guestLoad() {
      try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || {}; } catch (e) { return {}; }
    }

    function saveMe() {
      if (!me) return;
      if (me.guest) { guestSave(); return; }
      db.users[me.name] = { ...db.users[me.name], balls: me.balls, best: me.best,
        feverMax: me.feverMax, theme: me.theme, customBg: me.customBg || null,
        dark: me.dark, blur: me.blur, character: me.character || "trex", charStyle: me.charStyle || "3d", bgStyle: me.bgStyle || "classic", ballMult: me.ballMult || 1, playMode: me.playMode, campaign: me.campaign,
        difficulty: me.difficulty || "normal", refillsLeft: me.refillsLeft, daily: me.daily, runStats: me.runStats, pity: me.pity | 0, energy: me.energy | 0,
        lastSignin: me.lastSignin || "", signinDay: me.signinDay | 0, layout: me.layout || "classic", shape: me.shape, topper: me.topper, fxFreq: me.fxFreq, fullFx: me.fullFx, yakumono: me.yakumono, holdColorOn: me.holdColorOn, runUpgrades: me.runUpgrades || {}, runShots: me.runShots | 0, pendingUpgrades: pendingUpgrades | 0, lcdFx: me.lcdFx, bgmTrack: me.bgmTrack, bgmVol: me.bgmVol, muteBgm: me.muteBgm, muteSfx: me.muteSfx };
      DB.save(db);
    }
    const diff = () => DIFFICULTIES[(me && me.difficulty) || "normal"] || DIFFICULTIES.normal;
    function applyMe() {
      $("pk-name").textContent = me && !me.guest ? me.name : t("guest");
      $("pk-balls").textContent = me ? me.balls : 0;
      $("pk-best").textContent = me ? me.best : 0;
      $("pk-theme").value = me ? me.theme : "cyber";
      $("pk-character").value = (me && me.character) || "trex";
      $("pk-charstyle").value = (me && me.charStyle) || "3d";
      $("pk-bgstyle").value = (me && me.bgStyle) || "classic";
      $("pk-difficulty").value = (me && me.difficulty) || "normal";
      $("pk-layout").value = (me && me.layout) || "classic";
      $("pk-shape").value = (me && me.shape) || "tomb";
      $("pk-topper").value = (me && me.topper) || "trex";
      $("pk-fxfreq").value = (me && me.fxFreq) || "std";
      $("pk-fullfx").value = (me && me.fullFx) || "auto";
      $("pk-lcdfx").value = (me && me.lcdFx) || "dance";
      $("pk-bgm").value = (me && me.bgmTrack) || "electro";
      $("pk-bgm-vol").value = me ? me.bgmVol : 60;
      $("pk-mute-bgm").checked = !!(me && me.muteBgm);
      $("pk-mute").checked = !!(me && me.muteSfx);
      renderUpgrades(); updateRefillBtn(); renderDaily(); if (typeof renderMult === "function") renderMult();
      $("pk-yakumono").checked = !me || me.yakumono !== false;
      $("pk-holdcolor").checked = !me || me.holdColorOn !== false;
      if (typeof updateLayoutDesc === "function") updateLayoutDesc();
      if (me) $("pk-pity").textContent = t("pity", Math.min(Math.floor(me.pity || 0), diff().pityMax), diff().pityMax);
      updateSkillUI();
      $("pk-custom-box").hidden = !me || me.theme !== "custom";
      if (me) { $("pk-dark").value = me.dark; $("pk-blur").value = me.blur; loadCustomBg(); }
    }
    async function login(name, password) {
      const hash = await hashPassword(password);
      const existing = db.users[name];
      if (existing && existing.pw !== hash) throw new Error(t("wrongPassword"));
      if (!existing) {
        db.users[name] = { pw: hash, balls: START_BALLS, best: 0, feverMax: 0, refillsLeft: REFILL_MAX,
          theme: "cyber", customBg: null, dark: 55, blur: 2, difficulty: "normal" };
        DB.save(db);
      }
      const u = db.users[name];
      me = normalizeMe({ name, balls: u.balls, best: u.best, feverMax: u.feverMax,
        theme: u.theme || "cyber", customBg: u.customBg, dark: u.dark ?? 55, blur: u.blur ?? 2,
        character: u.character || "trex", charStyle: u.charStyle, bgStyle: u.bgStyle, ballMult: u.ballMult, playMode: u.playMode, campaign: u.campaign, difficulty: DIFFICULTIES[u.difficulty] ? u.difficulty : "normal",
        pity: u.pity, energy: u.energy, lastSignin: u.lastSignin, signinDay: u.signinDay, layout: u.layout, shape: u.shape, topper: u.topper, fxFreq: u.fxFreq, fullFx: u.fullFx, yakumono: u.yakumono, holdColorOn: u.holdColorOn, runUpgrades: u.runUpgrades, runShots: u.runShots, refillsLeft: u.refillsLeft, daily: u.daily, runStats: u.runStats, lcdFx: u.lcdFx, bgmTrack: u.bgmTrack, bgmVol: u.bgmVol, muteBgm: u.muteBgm, muteSfx: u.muteSfx });
      try { localStorage.setItem(SESSION_KEY, name); } catch (e) { /* ignore */ }
      pendingUpgrades = Math.max(0, u.pendingUpgrades | 0); upgradeOpen = false; $("pk-upgrade").hidden = true;
      sessionScore = 0;
      applyMe();
    }
    function guest() {
      const saved = guestLoad();
      let diff = "normal";
      try { const v = localStorage.getItem(GUEST_DIFF_KEY); if (DIFFICULTIES[v]) diff = v; } catch (e) { /* ignore */ }
      if (DIFFICULTIES[saved.difficulty]) diff = saved.difficulty;
      me = normalizeMe({ name: t("guest"), guest: true, balls: saved.balls ?? START_BALLS, best: saved.best | 0, feverMax: saved.feverMax | 0,
        theme: "cyber", customBg: null, dark: 55, blur: 2, difficulty: diff, character: saved.character, charStyle: saved.charStyle, bgStyle: saved.bgStyle, ballMult: saved.ballMult, playMode: saved.playMode, campaign: saved.campaign,
        pity: saved.pity, energy: saved.energy, lastSignin: saved.lastSignin,
        signinDay: saved.signinDay, layout: saved.layout, shape: saved.shape, topper: saved.topper, fxFreq: saved.fxFreq, fullFx: saved.fullFx, yakumono: saved.yakumono, holdColorOn: saved.holdColorOn, runUpgrades: saved.runUpgrades, runShots: saved.runShots, refillsLeft: saved.refillsLeft, runStats: saved.runStats, lcdFx: saved.lcdFx, bgmTrack: saved.bgmTrack, bgmVol: saved.bgmVol, muteBgm: saved.muteBgm, muteSfx: saved.muteSfx });
      pendingUpgrades = Math.max(0, saved.pendingUpgrades | 0); upgradeOpen = false; $("pk-upgrade").hidden = true;
      applyMe();
    }

    $("pk-auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      try {
        await login(String(data.username).trim(), String(data.password));
        $("pk-auth").hidden = true;
        setLayout(me.layout); showModePick();
        $("pk-auth-error").textContent = "";
      } catch (err) {
        $("pk-auth-error").textContent = err.message;
      }
    });
    $("pk-guest").addEventListener("click", () => { guest(); $("pk-auth").hidden = true; setLayout(me.layout); showModePick(); });
    $("pk-account-btn").addEventListener("click", () => {
      $("pk-menu-modal").hidden = true;
      saveMe();
      try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
      $("pk-auth").hidden = false;
    });
    $("pk-refill").addEventListener("click", () => {
      if (!me || me.refillsLeft <= 0) return;
      me.refillsLeft--; me.balls += REFILL_AMOUNT; $("pk-menu-modal").hidden = true;
      saveMe(); applyMe(); flash(t("relief"));
    });
    $("pk-restart").addEventListener("click", () => { // 重來：1000 顆+補充 2 次+本局升級/統計重置（每日任務與保底保留）
      if (!me) return;
      me.balls = START_BALLS; me.refillsLeft = REFILL_MAX;
      me.runUpgrades = {}; me.runShots = 0; pendingUpgrades = 0;
      me.runStats = { score: 0, jackpots: 0, shots: 0, wshots: 0 };
      sessionScore = 0; gameOverShown = false;
      mode = "normal"; chain = 0; spin = null; holds.length = 0; balls = [];
      $("pk-gameover").hidden = true;
      setModeLabel(); saveMe(); applyMe(); acStartRun();
    });

    // 還原上次登入
    const lastUser = (() => { try { return localStorage.getItem(SESSION_KEY); } catch (e) { return null; } })();
    if (lastUser && db.users[lastUser]) {
      const u = db.users[lastUser];
      me = normalizeMe({ name: lastUser, balls: u.balls, best: u.best, feverMax: u.feverMax,
        theme: u.theme || "cyber", customBg: u.customBg, dark: u.dark ?? 55, blur: u.blur ?? 2,
        character: u.character || "trex", charStyle: u.charStyle, bgStyle: u.bgStyle, ballMult: u.ballMult, playMode: u.playMode, campaign: u.campaign, difficulty: DIFFICULTIES[u.difficulty] ? u.difficulty : "normal",
        pity: u.pity, energy: u.energy, lastSignin: u.lastSignin, signinDay: u.signinDay, layout: u.layout, shape: u.shape, topper: u.topper, fxFreq: u.fxFreq, fullFx: u.fullFx, yakumono: u.yakumono, holdColorOn: u.holdColorOn, runUpgrades: u.runUpgrades, runShots: u.runShots, refillsLeft: u.refillsLeft, daily: u.daily, runStats: u.runStats, lcdFx: u.lcdFx, bgmTrack: u.bgmTrack, bgmVol: u.bgmVol, muteBgm: u.muteBgm, muteSfx: u.muteSfx });
      applyMe();
    } else {
      guest();
      $("pk-auth").hidden = false;
    }

    /* ---------- 排行榜 ---------- */
    let rankTab = "balls";
    function rankRows() {
      const rows = BOTS.map((b, i) => ({ ...b, name: T.botNames[i] || b.name, bot: true }));
      if (serverRankRows) for (const r of serverRankRows)
        rows.push({ name: r.name, balls: r.balls, best: r.best, fever: r.fever, bot: false, verified: true });
      for (const [name, u] of Object.entries(db.users)) {
        rows.push({ name, balls: u.balls, best: u.best, fever: u.feverMax, bot: false });
      }
      if (me && me.guest) rows.push({ name: t("guestYou"), balls: me.balls, best: me.best, fever: me.feverMax, bot: false });
      rows.sort((a, b) => b[rankTab] - a[rankTab]);
      return rows;
    }
    function renderRank() {
      saveMe();
      const rows = rankRows();
      const medals = ["👑", "🥈", "🥉"];
      const myName = me ? (me.guest ? t("guestYou") : me.name) : "";
      $("pk-rank-list").innerHTML = rows.slice(0, 10).map((r, i) =>
        `<li class="${r.name === myName ? "me" : ""}">
           <span class="pk-rank-no">${medals[i] || i + 1}</span>
           <span class="pk-rank-name">${r.name}${r.bot ? ' <em>Bot</em>' : r.verified ? ' <em>' + t("verified") + '</em>' : ""}</span>
           <b>${r[rankTab]}</b>
         </li>`).join("");
      const myIdx = rows.findIndex((r) => r.name === myName);
      $("pk-my-rank").textContent = myIdx >= 0
        ? t("myRank", myIdx + 1, rows[myIdx][rankTab]) : "";
    }
    $("pk-rank-btn").addEventListener("click", () => { $("pk-menu-modal").hidden = true; renderRank(); fetchServerRank(); $("pk-rank").hidden = false; });
    $("pk-rank-close").addEventListener("click", () => { $("pk-rank").hidden = true; });
    root.querySelectorAll(".pk-tabs button").forEach((btn) =>
      btn.addEventListener("click", () => {
        root.querySelectorAll(".pk-tabs button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        rankTab = btn.dataset.tab;
        renderRank();
      }));
    $("pk-reset-board").addEventListener("click", () => {
      if (!confirm(t("confirmReset"))) return;
      db = { users: {} }; DB.save(db);
      try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
      guest(); renderRank();
    });

    /* ---------- 主題與自訂背景 ---------- */
    function loadCustomBg() {
      customImg = null;
      if (me && me.customBg) {
        const img = new Image();
        img.onload = () => { customImg = img; };
        img.src = me.customBg;
      }
    }
    $("pk-character").addEventListener("change", (e) => {
      if (me) { me.character = e.target.value; saveMe(); }
      if (three && (!me || me.charStyle !== "2d")) {
        loadGlbCharacters(three.THREE, three.characters3d, e.target.value);
      }
    });
    $("pk-charstyle").addEventListener("change", (e) => {
      if (!me) return;
      me.charStyle = e.target.value === "2d" ? "2d" : "3d"; // 即時生效：renderThree 每幀依此切換顯示
      saveMe();
      if (me.charStyle === "2d") ensureSprites();
      else if (three) loadGlbCharacters(three.THREE, three.characters3d, me.character || "trex");
    });
    $("pk-bgstyle").addEventListener("change", (e) => {
      if (!me) return;
      me.bgStyle = ["3d", "2d", "classic"].includes(e.target.value) ? e.target.value : "classic";
      saveMe(); // 即時生效：draw/renderThree 每幀依此切換
      if (me.bgStyle === "2d") ensureBgs();
    });
    $("pk-difficulty").addEventListener("change", (e) => {
      if (!me || !DIFFICULTIES[e.target.value]) return;
      me.difficulty = e.target.value; // 即時生效：抽選/派彩/鬱金香/啟動口都即時讀 diff()
      if (me.guest) { try { localStorage.setItem(GUEST_DIFF_KEY, me.difficulty); } catch (err) { /* ignore */ } }
      else saveMe();
      lcdMsg = t("diffChanged", t(DIFFICULTIES[me.difficulty].labelKey));
      flash(lcdMsg);
    });
    $("pk-theme").addEventListener("change", (e) => {
      if (!me) return;
      me.theme = e.target.value;
      $("pk-custom-box").hidden = me.theme !== "custom";
      saveMe();
    });
    $("pk-upload").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file || !me) return;
      const reader = new FileReader();
      reader.onload = () => {
        // 縮圖後存 localStorage，避免爆容量
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          const scale = Math.min(1, 720 / img.width);
          c.width = img.width * scale; c.height = img.height * scale;
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          me.customBg = c.toDataURL("image/jpeg", 0.72);
          loadCustomBg(); saveMe();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    $("pk-dark").addEventListener("input", (e) => { if (me) { me.dark = +e.target.value; saveMe(); } });
    $("pk-blur").addEventListener("input", (e) => { if (me) { me.blur = +e.target.value; saveMe(); } });

    /* ---------- 音效（Web Audio 合成） ---------- */
    let actx = null;
    function tone(freq, dur, type = "sine", gain = 0.08, slide = 0) {
      if (me ? me.muteSfx : $("pk-mute").checked) return; // 音效靜音（與 BGM 分開）
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const o = actx.createOscillator(), gn = actx.createGain();
        o.type = type; o.frequency.value = freq;
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), actx.currentTime + dur);
        gn.gain.setValueAtTime(gain, actx.currentTime);
        gn.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
        o.connect(gn).connect(actx.destination);
        o.start(); o.stop(actx.currentTime + dur);
      } catch (e) { /* ignore */ }
    }
    const sfx = {
      launch: () => tone(220, 0.18, "square", 0.05, 520),
      pin: () => tone(1800 + Math.random() * 1400, 0.05, "triangle", 0.03),
      score: () => { tone(880, 0.12, "sine", 0.07); setTimeout(() => tone(1320, 0.16, "sine", 0.07), 70); },
      fever: () => [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.22, "square", 0.06), i * 110)),
      reelStop: () => { tone(1180, 0.1, "triangle", 0.09); tone(590, 0.14, "sine", 0.06); },
    };
    /* 聲光同步 BGM：聽牌心跳鼓點、Fever 琶音循環（tone 內建靜音檢查） */
    let bgmTimer = null, bgmStep = 0;
    function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }
    function startBgm(kind) {
      stopBgm(); bgmStep = 0;
      if (kind === "reach") {
        bgmTimer = setInterval(() => { // 心跳：低頻雙擊，越接近停輪越急
          tone(58, 0.16, "sine", 0.16, -18);
          setTimeout(() => tone(52, 0.13, "sine", 0.11, -14), 150);
          lightFlash = Math.max(lightFlash, 0.55);
        }, 520);
      }
      // Fever 熱血版由 BGM  sequencer 自動加速/升調/加鼓，不再用琶音循環
    }

    /* ---------- 背景音樂：WebAudio 程序生成 4 曲，Fever 自動熱血版 ----------
       每曲：bpm / 波形 / 16 步旋律（音階級數，0=休止）/ 和弦根音進行（4 小節）/ 鼓型。
       sequencer 以 lookahead 排程，Fever 時 tempo x1.35、升 2 半音、鼓更密。 */
    const BGM_DEFS = {
      electro: { bpm: 128, wave: "square", base: 220, scale: [0,2,3,5,7,8,10,12,14,15],
        roots: [0, -4, 3, -2], mel: [8,0,7,8, 10,0,8,7, 6,0,6,8, 7,0,5,0], bass: [1,0,1,0,1,0,1,1], drum: "four" },
      enka: { bpm: 84, wave: "triangle", base: 196, scale: [0,2,4,7,9,12,14,16,19],
        roots: [0, 5, 7, 4], mel: [5,0,0,4, 5,0,6,0, 7,0,6,5, 4,0,0,0], bass: [1,0,0,0,1,0,0,0], drum: "soft" },
      jazz: { bpm: 100, wave: "sine", base: 174.61, scale: [0,2,3,5,7,9,10,12,14,15,17],
        roots: [0, 7, 5, 2], mel: [0,5,0,7, 8,0,7,5, 0,6,0,8, 7,0,5,0], bass: [1,1,1,1,1,1,1,1], drum: "swing" },
      space: { bpm: 60, wave: "sine", base: 130.81, scale: [0,2,4,7,9,12,14,16,19,21],
        roots: [0, -3, 5, 7], mel: [5,0,0,0, 7,0,0,6, 5,0,0,0, 4,0,0,0], bass: [1,0,0,0,0,0,0,0], drum: "none" },
    };
    let musicTimer = null, musicStep = 0, musicNextT = 0;
    function toneAt(freq, at, dur, type, gain, slide = 0) {
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const o = actx.createOscillator(), gn = actx.createGain();
        o.type = type; o.frequency.value = freq;
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), at + dur);
        gn.gain.setValueAtTime(gain, at);
        gn.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(gn).connect(actx.destination);
        o.start(at); o.stop(at + dur);
      } catch (e) { /* ignore */ }
    }
    function noiseAt(at, dur, gain, hp) { // 鼓：噪聲
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const len = Math.max(1, actx.sampleRate * dur);
        const buf = actx.createBuffer(1, len, actx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = actx.createBufferSource(); src.buffer = buf;
        const f = actx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp;
        const gn = actx.createGain(); gn.gain.value = gain;
        src.connect(f).connect(gn).connect(actx.destination);
        src.start(at);
      } catch (e) { /* ignore */ }
    }
    function bossBgmDef() { // 魔王專屬 BGM：曲目/bpm/移調/波形/旋律位移/鼓型依魔王屬性（尊重玩家靜音與關閉）
      if (!boss || !boss.def.bgm) return null;
      if (boss._bgmDef) return boss._bgmDef;
      const [track, bpmMul, transpose, wave, melShift, drum] = boss.def.bgm;
      const base = BGM_DEFS[track] || BGM_DEFS.electro;
      const mel = base.mel.map((_, i) => base.mel[(i + (melShift || 0)) % base.mel.length]);
      boss._bgmDef = { ...base, bpm: Math.round(base.bpm * (bpmMul || 1)), transpose: transpose || 0,
        wave: wave || base.wave, mel, drum: drum || base.drum, track };
      return boss._bgmDef;
    }
    function musicTick() {
      if (!me || me.muteBgm || me.bgmTrack === "off" || !BGM_DEFS[me.bgmTrack]) return;
      const def = bossBgmDef() || BGM_DEFS[me.bgmTrack]; // 闖關自動套魔王曲，離開恢復玩家選曲
      const effTrack = def.track || me.bgmTrack;
      const fever = mode === "fever" || mode === "rush";
      const bpm = def.bpm * (fever ? 1.35 : 1);
      const stepDur = 60 / bpm / 2; // 八分音符
      const vol = (me.bgmVol / 100) * 0.5;
      if (!actx) return;
      while (musicNextT < actx.currentTime + 0.18) {
        const at = Math.max(musicNextT, actx.currentTime + 0.01);
        const bar = Math.floor(musicStep / 16) % 4, st = musicStep % 16;
        const root = def.roots[bar] + (def.transpose || 0) + (fever ? 2 : 0);
        const semi = (n) => def.base * Math.pow(2, n / 12);
        const swing = def.drum === "swing" && st % 2 === 1 ? stepDur * 0.32 : 0;
        const deg = def.mel[st];
        if (deg) toneAt(semi(root + def.scale[deg - 1] + 12), at + swing, stepDur * 1.7,
          def.wave, 0.055 * vol * 2, effTrack === "enka" ? 6 : 0);
        if (st % 2 === 0 && def.bass[st / 2]) // 低音（jazz 走路低音逐拍變化）
          toneAt(semi(root + (def.drum === "swing" ? [0, 4, 7, 11][(st / 2) % 4] : 0)),
            at, stepDur * 1.8, "triangle", 0.085 * vol * 2);
        if (st === 0) for (const iv of [0, 4, 7]) // 小節和弦墊
          toneAt(semi(root + iv + 12), at, stepDur * (effTrack === "space" ? 15 : 7),
            "sine", (effTrack === "space" ? 0.045 : 0.02) * vol * 2);
        if (def.drum !== "none" || fever) { // 鼓
          if (st % 4 === 0 || (fever && st % 2 === 0)) toneAt(120, at, 0.12, "sine", 0.11 * vol * 2, -70);
          if (st % 8 === 4) noiseAt(at, 0.09, 0.05 * vol * 2, 1800);
          if (st % 2 === 1 || fever) noiseAt(at + swing, 0.03, 0.018 * vol * 2, 7000);
        }
        if (fever && st % 4 === 0) lightFlash = Math.max(lightFlash, 0.45);
        musicStep++;
        musicNextT = at + stepDur;
      }
    }
    function startMusic() { // 需使用者手勢後才有 actx；之後常駐 sequencer
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === "suspended") actx.resume();
      } catch (e) { return; }
      if (!musicTimer) { musicNextT = actx.currentTime + 0.05; musicTimer = setInterval(musicTick, 60); }
    }
    root.addEventListener("pointerdown", startMusic);
    for (const [id, key] of [["pk-lcdfx", "lcdFx"], ["pk-bgm", "bgmTrack"]])
      $(id).addEventListener("change", (e) => { if (me) { me[key] = e.target.value; saveMe(); startMusic(); } });
    $("pk-bgm-vol").addEventListener("input", (e) => { if (me) { me.bgmVol = +e.target.value; saveMe(); } });
    $("pk-mute-bgm").addEventListener("change", (e) => { if (me) { me.muteBgm = e.target.checked; saveMe(); } });
    $("pk-mute").addEventListener("change", (e) => { if (me) { me.muteSfx = e.target.checked; saveMe(); } });

    /* ---------- 實機盤面（鏡像版：右側發射） ----------
       通常發射：力道約 42%，鋼珠沿右軌道上弧、從盤面中間偏右落下，
             經釘子與風車，最後瞄準液晶下方的啟動口。
       進啟動口：+2 顆並進行一次抽選（結果在進洞瞬間決定），
             液晶老虎機滾輪只是演出；保留最多 4 個（保留玉）。
       大當：三個數字相同，畫面指示全力發射，力道轉滿，
             鋼珠走左側通道進大入賞口，每顆 +8，
             每回合進 10 顆換下一回合。奇數大當進 RUSH（ST），
             偶數大當進時短，左側電鬱金香開啟。
       操作：全自動發射，左滾輪=速度（0-4 顆/秒），右滾輪=力道。 */
    const BALL_R = 6, PIN_R = 2.6;
    let LCD = { x: 124, y: 138, w: 232, h: 212 }; // 大液晶布局時放大（液晶佔盤面約 55%）
    const HESO = { x: W / 2, y: 448, w: 46 };
    const ATTACKER = { x: 88, y: 612, w: 116 }; // 鏡像後在左側：全力發射走左通道進大入賞口
    let three = null;
    const to3D = (x, y, z = 0) => [(x - W / 2) * 0.01, (H / 2 - y) * 0.01, z];
    const pins = [];
    const windmills = [], tulips = [], generalPockets = [];
    /* 盤面佈局 x3：經典（原盤面）/ 瀑布（斜坡分流+4 風車）/ 要塞（兩側密釘+高派彩口袋）
       物理/2D 繪圖/3D 釘子風車共用同一份座標，切換時同步重建。 */
    let warpGate = null;
    let wingMode = false; // 真羽根：中央羽根開合 + V 入賞 // ワープ入口（液晶旁）→ 舞台（液晶下方）→ 啟動口，實機近道
    function buildLayout(name, motif = "") {
      pins.length = 0; windmills.length = 0; tulips.length = 0; generalPockets.length = 0;
      warpGate = null; wingMode = false;
      const seen = new Set();
      const add = (x, y) => { // 去重 + 避開液晶/左全力通道/啟動口上方舞台
        x = Math.round(x); y = Math.round(y);
        if (x < 34 || x > W - 34 || y < 84 || y > 600) return;
        if (x > LCD.x - 14 && x < LCD.x + LCD.w + 14 && y > LCD.y - 12 && y < LCD.y + LCD.h + 18) return;
        if (x < 70 && y > 336) return; // 左側全力通道（電鬱金香/大入賞口）留空
        if (y > 398 && Math.abs(x - W / 2) < 34) return; // 舞台→命釘區
        const k = x + "," + y;
        if (seen.has(k)) return;
        seen.add(k); pins.push({ x, y });
      };
      const row = (y, x0, x1, step, wave = 0) => {
        for (let x = x0; x <= x1; x += step) add(x, y + (wave ? Math.sin(x / 46) * wave : 0));
      };
      const path = (x0, y0, x1, y1, n) => { // 道釘：風車→啟動口的導引釘列
        for (let i = 0; i <= n; i++) add(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
      };
      const mirrorPath = (x0, y0, x1, y1, n) => { path(x0, y0, x1, y1, n); path(W - x0, y0, W - x1, y1, n); };
      /* 實機共通骨架（鏡像版）：天釘（最上排）→ 風車 → 寄り釘（液晶兩側）
         → 道釘（導向中央）→ 舞台 → 命釘（啟動口正上方一對）+ ジャンプ釘（兩側）
         一般入賞口在下部左右，電鬱金香在左通道，大入賞口左下。 */
      const skeleton = (step) => {
        row(92, 78, W - 78, 30); // 天釘
        for (let y = 168; y <= 336; y += step) { add(104, y); add(W - 104, y + step / 2); } // 寄り釘
        mirrorPath(88, 356, 196, 408, 4); // 道釘
        mirrorPath(76, 404, 168, 452, 4);
        row(500, 120, W - 90, step);
        row(556, 150, W - 80, step);
      };
      if (name === "waterfall") {
        skeleton(36);
        for (let i = 0; i < 7; i++) { add(92 + i * 18, 368 + i * 14); add(388 - i * 18, 368 + i * 14); } // 斜坡加密並往中央收束
        windmills.push({ x: 72, y: 252, a: 0, v: 0 }, { x: 408, y: 252, a: 0, v: 0 },
                       { x: 118, y: 462, a: 0, v: 0 }, { x: 362, y: 462, a: 0, v: 0 });
        tulips.push({ x: 104, y: 540 }, { x: 376, y: 540 });
        generalPockets.push({ x: 424, y: 612, w: 36, pay: 2 }, { x: 336, y: 630, w: 44, pay: 3 },
                            { x: 240, y: 630, w: 44, pay: 3 }, { x: 162, y: 612, w: 40, pay: 2 });
      } else if (name === "fortress") {
        skeleton(30);
        for (let y = 350; y <= 510; y += 30) { add(80, y); add(400, y); }
        row(470, 110, W - 110, 30);
        windmills.push({ x: 64, y: 300, a: 0, v: 0 }, { x: 416, y: 300, a: 0, v: 0 });
        tulips.push({ x: 76, y: 548 }, { x: 404, y: 548 });
        generalPockets.push({ x: 418, y: 612, w: 36, pay: 3 }, { x: 330, y: 628, w: 40, pay: 3 },
                            { x: 240, y: 628, w: 40, pay: 4 }, { x: 162, y: 612, w: 36, pay: 3 });
      } else if (name === "ocean") { // 海洋風：波浪釘陣 + ワープ/ステージ + 寬鬱金香
        row(92, 78, W - 78, 30);
        for (let y = 380; y <= 580; y += 38) row(y, 84, W - 70, 36, 9);
        for (let y = 168; y <= 336; y += 36) { add(104, y); add(W - 104, y + 18); }
        mirrorPath(88, 356, 196, 408, 4);
        warpGate = { x: 392, y: 158 };
        windmills.push({ x: 76, y: 262, a: 0, v: 0 }, { x: 404, y: 262, a: 0, v: 0 }, { x: 240, y: 520, a: 0, v: 0 });
        tulips.push({ x: 96, y: 540 }, { x: 384, y: 540 });
        generalPockets.push({ x: 420, y: 612, w: 42, pay: 2 }, { x: 332, y: 630, w: 46, pay: 3 },
                            { x: 240, y: 630, w: 46, pay: 2 }, { x: 162, y: 612, w: 40, pay: 2 });
      } else if (name === "storm") { // 暴風風：螺旋釘臂 + 4 風車 + 窄口高派彩
        skeleton(32);
        for (let i = 0; i < 14; i++) { // 液晶兩側螺旋臂
          const a = i * 0.55, r = 26 + i * 7;
          add(92 + Math.cos(a) * r * 0.55, 300 + Math.sin(a) * r);
          add(W - 92 - Math.cos(a) * r * 0.55, 300 + Math.sin(a) * r);
        }
        warpGate = { x: 392, y: 158 };
        windmills.push({ x: 70, y: 210, a: 0, v: 0 }, { x: 410, y: 210, a: 0, v: 0 },
                       { x: 110, y: 470, a: 0, v: 0 }, { x: 370, y: 470, a: 0, v: 0 });
        tulips.push({ x: 92, y: 544 }, { x: 388, y: 544 });
        generalPockets.push({ x: 422, y: 612, w: 32, pay: 3 }, { x: 334, y: 630, w: 36, pay: 4 },
                            { x: 240, y: 630, w: 36, pay: 3 }, { x: 164, y: 612, w: 32, pay: 3 });
      } else if (name === "retro") { // 昭和羽根風：寬釘距 + 3 鬱金香 + 低派彩悠閒
        row(96, 84, W - 84, 42);
        for (let y = 400; y <= 580; y += 46) row(y, 96, W - 80, 44);
        for (let y = 180; y <= 330; y += 44) { add(102, y); add(W - 102, y + 22); }
        mirrorPath(90, 364, 198, 412, 3);
        windmills.push({ x: 80, y: 286, a: 0, v: 0 }, { x: 400, y: 286, a: 0, v: 0 });
        tulips.push({ x: 96, y: 536 }, { x: 240, y: 566 }, { x: 384, y: 536 });
        generalPockets.push({ x: 418, y: 612, w: 44, pay: 2 }, { x: 330, y: 630, w: 48, pay: 2 },
                            { x: 240, y: 630, w: 48, pay: 2 }, { x: 162, y: 612, w: 42, pay: 2 });
      } else if (name === "biglcd") { // 大液晶窄釘帶：液晶 55%，釘只在兩側窄帶+下部
        row(92, 70, W - 70, 30);
        for (let y = 150; y <= 380; y += 34) { add(62, y); add(92, y + 17); add(W - 62, y); add(W - 92, y + 17); }
        mirrorPath(80, 400, 196, 420, 4);
        row(500, 110, W - 80, 36); row(556, 140, W - 80, 36);
        warpGate = { x: 424, y: 150 };
        windmills.push({ x: 76, y: 270, a: 0, v: 0 }, { x: 404, y: 270, a: 0, v: 0 });
        tulips.push({ x: 88, y: 532 }, { x: 392, y: 532 });
        generalPockets.push({ x: 418, y: 612, w: 40, pay: 2 }, { x: 330, y: 628, w: 44, pay: 3 },
                            { x: 240, y: 628, w: 44, pay: 3 }, { x: 162, y: 612, w: 40, pay: 2 });
      } else if (name === "hane") { // 真羽根：寬釘距、中央羽根+V，低派彩口袋
        wingMode = true;
        row(96, 84, W - 84, 44);
        for (let y = 180; y <= 340; y += 46) { add(100, y); add(W - 100, y + 23); }
        mirrorPath(90, 370, 180, 430, 3);
        row(520, 90, 170, 40); row(520, 310, 390, 40);
        windmills.push({ x: 80, y: 286, a: 0, v: 0 }, { x: 400, y: 286, a: 0, v: 0 });
        tulips.push({ x: 96, y: 560 }, { x: 384, y: 560 });
        generalPockets.push({ x: 418, y: 612, w: 44, pay: 2 }, { x: 330, y: 630, w: 48, pay: 2 },
                            { x: 240, y: 630, w: 48, pay: 2 }, { x: 162, y: 612, w: 42, pay: 2 });
      } else { // classic：標準實機
        skeleton(34);
        warpGate = { x: 392, y: 158 };
        windmills.push({ x: 84, y: 262, a: 0, v: 0 }, { x: 396, y: 262, a: 0, v: 0 });
        tulips.push({ x: 88, y: 532 }, { x: 392, y: 532 });
        generalPockets.push({ x: 418, y: 612, w: 40, pay: 2 }, { x: 330, y: 628, w: 44, pay: 2 },
                            { x: 240, y: 628, w: 44, pay: 3 }, { x: 162, y: 612, w: 40, pay: 2 });
      }
      /* 魔王專屬釘陣紋樣（motif）：基礎佈局之上疊加與魔王屬性相關的釘陣，
         add() 已避開液晶/左通道/舞台，每隻魔王盤面配置皆不同。 */
      if (motif) {
        const ring = (cx, cy, r, n) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2;
          add(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
        const zig = (x0, y0, dx, dy, n, amp) => { for (let i = 0; i <= n; i++)
          add(x0 + dx * i + (i % 2 ? amp : -amp), y0 + dy * i); };
        if (motif === "rings") { ring(104, 300, 30, 8); ring(376, 300, 30, 8); ring(104, 470, 24, 7); ring(376, 470, 24, 7); }
        else if (motif === "abyss") { ring(100, 290, 44, 10); ring(380, 290, 44, 10); ring(240, 540, 52, 9); }
        else if (motif === "craters") { ring(92, 240, 26, 7); ring(388, 240, 26, 7); ring(120, 500, 34, 8); ring(360, 500, 34, 8); }
        else if (motif === "spores") { for (const [cx, cy] of [[96,280],[384,280],[140,470],[340,470],[240,540]])
          { add(cx, cy); ring(cx, cy, 20, 6); } }
        else if (motif === "coins" || motif === "coins2") {
          for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
            const a = Math.PI * (0.15 + i * 0.175);
            add(110 + Math.cos(a) * (46 + r * 22), 470 - Math.sin(a) * (46 + r * 22));
            add(370 - Math.cos(a) * (46 + r * 22), 470 - Math.sin(a) * (46 + r * 22)); } }
        else if (motif === "diamond") { for (let y = 400; y <= 580; y += 30)
          for (let x = 84; x <= 396; x += 30) if (((x + y) / 30) % 2 === 0) add(x, y); }
        else if (motif === "rivets") { for (let y = 360; y <= 560; y += 28) { add(62, y); add(418, y); }
          row(430, 96, 384, 36); row(520, 96, 384, 36); }
        else if (motif === "grid") { for (let y = 380; y <= 560; y += 30) row(y, 76, 404, 30);
          for (let x = 76; x <= 404; x += 30) for (let y = 380; y <= 560; y += 60) add(x, y + 15); }
        else if (motif === "feathers") { for (let r = 0; r < 4; r++) {
          path(70, 400 + r * 44, 190, 440 + r * 44, 5); path(410, 400 + r * 44, 290, 440 + r * 44, 5); } }
        else if (motif === "waves") { for (let y = 410; y <= 570; y += 40) row(y, 80, 400, 32, 12); }
        else if (motif === "teeth") { zig(90, 420, 30, 0, 10, 0); for (let i = 0; i <= 10; i++) add(90 + i * 30, 420 + (i % 2 ? 26 : 0));
          for (let i = 0; i <= 10; i++) add(90 + i * 30, 520 + (i % 2 ? 0 : 26)); }
        else if (motif === "tentacles") { for (let y = 380; y <= 580; y += 24) {
          add(96 + Math.sin(y / 42) * 26, y); add(384 - Math.sin(y / 42) * 26, y);
          add(160 + Math.cos(y / 50) * 20, y + 12); add(320 - Math.cos(y / 50) * 20, y + 12); } }
        else if (motif === "flames" || motif === "flames2") {
          const big = motif === "flames2" ? 1.35 : 1;
          for (let i = 0; i < 16; i++) { const a = i * 0.62, r = (20 + i * 6.5) * big;
            add(96 + Math.cos(a) * r * 0.6, 440 + Math.sin(a) * r);
            add(384 - Math.cos(a) * r * 0.6, 440 + Math.sin(a) * r); } }
        else if (motif === "tails") { for (let k = -3; k <= 3; k++)
          for (let i = 1; i <= 5; i++) add(240 + k * i * 17, 590 - i * 34 - Math.abs(k) * i * 4); }
        else if (motif === "lightning") { zig(104, 380, 4, 26, 8, 22); zig(376, 380, -4, 26, 8, 22); zig(240, 470, 0, 22, 5, 18); }
        else if (motif === "hex") { for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++)
          add(96 + c * 48 + (r % 2) * 24, 420 + r * 36); }
        else if (motif === "web") { for (const [cx, cy] of [[56, 120], [424, 120]]) {
          for (let k = 0; k < 5; k++) { const a = (cx < 240 ? 0.25 : Math.PI - 0.25) + (cx < 240 ? 1 : -1) * k * 0.32;
            for (let r = 44; r <= 150; r += 35) add(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.25); } }
          ring(110, 480, 40, 9); ring(370, 480, 40, 9); }
        else if (motif === "fan") { for (const r of [70, 110, 150]) for (let i = 0; i <= 8; i++) {
          const a = Math.PI * (0.12 + i * 0.095);
          add(240 + Math.cos(a) * r * 1.25, 600 - Math.sin(a) * r); } }
      }
      // 命釘（啟動口正上方一對，開口決定回轉率）+ ジャンプ釘（兩側跳入）
      pins.push({ x: HESO.x - 19, y: 424 }, { x: HESO.x + 19, y: 424 },
                { x: HESO.x - 52, y: 436 }, { x: HESO.x + 52, y: 436 });
    }
    function rebuildThreeLayout() {
      if (!three || !three.pinMesh) return;
      const { THREE, pinMesh, wmMeshes } = three;
      const dummy = new THREE.Object3D();
      pinMesh.count = Math.min(pins.length, pinMesh.instanceMatrix.count);
      pins.slice(0, pinMesh.count).forEach((pin, i) => {
        const [x, y] = to3D(pin.x, pin.y);
        dummy.position.set(x, y, 0.1); dummy.updateMatrix();
        pinMesh.setMatrixAt(i, dummy.matrix);
      });
      pinMesh.instanceMatrix.needsUpdate = true;
      wmMeshes.forEach((grp, i) => {
        const wm = windmills[i];
        grp.visible = !!wm;
        if (wm) { const [x, y] = to3D(wm.x, wm.y); grp.position.set(x, y, 0.16); }
      });
    }
    let currentMotif = "";
    function setLayout(name, motif = "") {
      if (!LAYOUTS[name]) name = "classic";
      if (name === currentLayout && motif === currentMotif) return;
      currentLayout = name; currentMotif = motif;
      LCD = name === "biglcd" ? { x: 84, y: 122, w: 312, h: 282 } : { x: 124, y: 138, w: 232, h: 212 };
      buildLayout(name, motif);
      rebuildThreeLayout();
    }


    /* ---------- 盤面外形（墓碑/正圓/切角/尖頂）+ 演出自訂 ---------- */
    const shapeOf = () => (me && me.shape) || "tomb";
    function shapePath(ctx) {
      const sh = shapeOf();
      ctx.beginPath();
      if (sh === "circle") ctx.ellipse(W / 2, 381, 226, 305, 0, 0, Math.PI * 2);
      else if (sh === "chamfer") {
        ctx.moveTo(84, 76); ctx.lineTo(W - 84, 76); ctx.lineTo(W - 14, 146);
        ctx.lineTo(W - 14, 616); ctx.lineTo(W - 84, 686); ctx.lineTo(84, 686);
        ctx.lineTo(14, 616); ctx.lineTo(14, 146); ctx.closePath();
      } else if (sh === "spire") {
        ctx.moveTo(W / 2, 58); ctx.lineTo(W - 14, 222); ctx.lineTo(W - 14, 686);
        ctx.lineTo(14, 686); ctx.lineTo(14, 222); ctx.closePath();
      } else { // tomb 墓碑型圓弧頂
        ctx.moveTo(14, 686); ctx.lineTo(14, 300);
        ctx.arc(W / 2, 300, 226, Math.PI, 0);
        ctx.lineTo(W - 14, 686); ctx.closePath();
      }
    }
    function collideShape(b, dt = 0.016) { // 鋼珠活動範圍依外形（上半部邊界；下部口袋區不擋）
      if (b.y > 570 || b.x > 428) return;
      const sh = shapeOf();
      if (sh === "tomb" && b.y < 300) { // 圓弧頂：徑向約束在弧內 + 向內反彈，避免沿弧滑到兩側死角
        const dx = b.x - W / 2, dy = b.y - 300, d = Math.hypot(dx, dy), max = 226 - BALL_R;
        if (d > max && d > 0.1) {
          const nx = dx / d, ny = dy / d;
          b.x = W / 2 + nx * max; b.y = 300 + ny * max;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) { b.vx -= 1.55 * dot * nx; b.vy -= 1.55 * dot * ny; }
          if (Math.hypot(b.vx, b.vy) < 170) { b.vx -= nx * 300 * dt; b.vy += 130 * dt; } // 貼邊慢球向內+向下輕推
        }
        return;
      }
      if (sh === "circle") {
        const dx = (b.x - W / 2) / 220, dy = (b.y - 381) / 299, d = Math.hypot(dx, dy);
        if (d > 1 && b.y < 520) {
          b.x = W / 2 + dx / d * 220; b.y = 381 + dy / d * 299;
          const nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
          if (dot > 0) { b.vx -= 1.6 * dot * nx; b.vy -= 1.6 * dot * ny; }
          if (Math.hypot(b.vx, b.vy) < 170) { b.vx -= nx * 260 * dt; b.vy += 110 * dt; }
        }
        return;
      }
      let topY = 76;
      if (sh === "spire") topY = 58 + Math.abs(b.x - W / 2) * 0.73;
      else if (sh === "chamfer") topY = b.x < 84 ? 76 + (84 - b.x) : b.x > W - 84 ? 76 + (b.x - (W - 84)) : 76;
      if (b.y < topY + BALL_R) {
        b.y = topY + BALL_R; b.vy = Math.abs(b.vy) * 0.55;
        b.vx += (W / 2 - b.x) * 1.1 * dt; // 斜邊上給一點向中央的切向速度，不貼邊滑落
      }
    }
    let chanceFxUntil = 0;
    function expLevel() { // 期待度 0-3，誠實對應抽選結果/保留顏色
      if (performance.now() < chanceFxUntil) return 3; // 連打成功：角色役物大動作
      if (spin && spin.hit) return 3;
      if (spin && spin.reach) return 2;
      if (holds.some((h) => h.holdColor === "gold" || h.holdColor === "red")) return 2;
      if (holds.some((h) => h.holdColor === "green")) return 1;
      return 0;
    }
    function dispHoldColor(c) { // 演出カスタム：保留變色開關 + 先読み頻率決定顯示強度
      if (!me || me.holdColorOn === false) return "white";
      if (me.fxFreq === "low") return (c === "red" || c === "gold") ? c : "white";
      if (me.fxFreq === "high") return c;
      return c === "blue" ? "white" : c;
    }
    /* ---------- 角色攻擊動畫（程序化 windup→strike→recover，非單純晃動） ----------
       觸發：命中入賞 / 期待等級上升 / 魔王反擊 / 定時 idle 招式。
       3D GLB（無骨骼）與 2D sprite 共用 holder 變形曲線 + 既有粒子/平面特效圖層；
       無 WebGL 時 drawCharacter 以 canvas 位移/縮放 + 平面特效呈現同一曲線。 */
    let charAtk = null; // { kind, t0, dur, power }
    let lastExpLvl = 0, nextIdleAtkAt = performance.now() + 7000;
    function triggerCharAttack(power = 1) {
      const now = performance.now();
      if (charAtk && now - charAtk.t0 < charAtk.dur && power <= charAtk.power) return; // 同級/較弱不重啟，較強招式才打斷
      charAtk = { kind: (me && me.character) || "trex", t0: now, dur: 780 + power * 160, power };
      nextIdleAtkAt = now + 6500 + Math.random() * 4500; // 出招後重置 idle 計時
    }
    function charAtkPose(now) { // {kind,power,p,wind,strike,lunge,squash}；無招式回 null
      if (!charAtk) return null;
      const p = (now - charAtk.t0) / charAtk.dur;
      if (p >= 1) { charAtk = null; return null; }
      const easeOut = (x) => 1 - Math.pow(1 - x, 3);
      const easeInOut = (x) => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
      let lunge, wind = 0, strike = 0;
      if (p < 0.30) { wind = easeInOut(p / 0.30); lunge = -0.38 * wind; } // 蓄力：後縮
      else if (p < 0.52) { strike = easeOut((p - 0.30) / 0.22); lunge = -0.38 + 1.38 * strike; } // 命中：快速前衝
      else { const r = easeInOut((p - 0.52) / 0.48); strike = 1 - r; lunge = 1 - r; } // 收招：回位
      return { kind: charAtk.kind, power: charAtk.power, p, wind, strike, lunge,
        squash: wind * 0.16 - strike * 0.10 }; // 蓄力壓扁、命中拉長
    }
    function charAtkTick(now) { // 主迴圈：期待等級上升 + 定時 idle 招式
      const lvl = expLevel();
      if (lvl > lastExpLvl && lvl >= 1) triggerCharAttack(1 + lvl * 0.5);
      lastExpLvl = lvl;
      if (now >= nextIdleAtkAt && me && $("pk-auth").hidden) triggerCharAttack(0.7);
    }
    let fxParts = [];
    function triggerFullFx() { // 全屏先読み：原創泡泡群/星群/流星雨（不抄任何 IP 圖案）
      if (!me || me.fullFx === "off") return;
      let kind = me.fullFx;
      if (kind === "auto") kind = me.theme === "cosmic" ? "stars" : me.theme === "showa" ? "meteor" : "bubbles";
      for (let i = 0; i < 46; i++) fxParts.push({ kind, x: -30 - Math.random() * 260,
        y: 90 + Math.random() * 520, vx: 260 + Math.random() * 220, vy: (Math.random() - 0.5) * 60,
        r: 5 + Math.random() * 13, life: 1, ph: Math.random() * 6.28 });
      lightFlash = Math.max(lightFlash, 1);
    }
    let balls = [], sparks = [], floaters = [], confetti = [], pocketFlashes = [];
    let bossFx = []; // 闖關攻擊特效：{kind:beam|flame|missile, x,y,tx,ty,t,dur,dmg,weak}
    let feverTextT = 0;
    let power = 0.42, fireRate = 1.6, lastFire = 0; // 全自動發射：速度 0-4 顆/秒（0=停）
    let mode = "normal"; // normal | fever | rush | jitan
    let feverRounds = 0, feverRoundBalls = 0, feverTotal = 0, feverRoundT = 0, feverTotalRounds = 0;
    let stSpinsLeft = 0, chain = 0;
    let shake = 0;
    let lightFlash = 0; // 聲光同步閃爍強度（得分/聽牌/Fever 觸發，逐幀衰減）
    const holds = []; // 保留玉（最多 4）
    let spin = null;  // { result, reach, t, dur, digits, reels:[{from,to,stopAt}] }
    const reelPos = [6, 6, 6]; // 老虎機滾輪連續位移，待機停 7-7-7 後緩慢捲動
    const REEL_ORDER = [0.42, 0.68, 0.97]; // 停輪順序：左 → 右 → 中
    let lcdMsg = t("lcdAim");
    let lcdFace = "🫧";
    let awardStreak = 0, lastAwardAt = 0, burnUntil = 0; // 連續入賞燃燒
    const isBurning = () => mode === "fever" || mode === "rush" || performance.now() < burnUntil;
    /* ---------- 雙模式：無限 / 闖關（設計見 CAMPAIGN-DESIGN.md） ---------- */
    let boss = null; // {stage, def, hp, maxHp, sealed:{洞型:until}, shieldUntil, nextCounter, enraged, weakIdx, fakeWeak, rebirthsLeft, counterIdx}
    const bossName = (def) => (def.names && (def.names[LANG] || def.names.zh)) || def.name; // 11-20 三語名，1-10 沿用原名
    const isSealed = (kind) => !!(boss && boss.sealed && performance.now() < (boss.sealed[kind] || 0));
    const WEAK_TYPES = ["pocket", "tulip", "heso", "attacker"];
    let savedPrefs = null; // 進闖關前的無限模式偏好，離開時恢復
    const weakOf = () => !boss ? null
      : boss.def.weak === "rotate" ? WEAK_TYPES[boss.weakIdx % 4]
      : boss.def.weak;
    const weakLabel = (k) => t({ pocket: "weakPocket", tulip: "weakTulip", heso: "weakHeso", attacker: "weakAttacker" }[k] || "weakPocket");
    function syncBossUI() {
      const el = $("pk-boss"); if (!el) return;
      el.hidden = !boss;
      $("pk-mode-infinite").classList.toggle("active", !boss);
      $("pk-mode-campaign").classList.toggle("active", !!boss);
      if (!boss) return;
      $("pk-boss-name").textContent = `⚔️ ${t("stageN", boss.stage)} ${bossName(boss.def)}`;
      // 假弱點（18 關起）：真弱點亮色、假弱點淡色+？，靠深淺分辨；打中假弱點不加倍
      $("pk-boss-weak").innerHTML = t("weak", weakLabel(weakOf()))
        + (boss.fakeWeak && boss.fakeWeak !== weakOf()
          ? ` <span class="pk-boss-weak-fake">${t("bossFakeWeak", weakLabel(boss.fakeWeak))}</span>` : "");
      $("pk-boss-hp").style.width = Math.max(0, boss.hp / boss.maxHp * 100) + "%";
      $("pk-boss-hp-num").textContent = `${t("bossHp")} ${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
    }
    function resetSkills() { // 切換模式：Roguelike 升級 + 主動技能能量/冷卻/持續全部重來
      if (!me) return;
      me.runUpgrades = {}; me.runShots = 0; pendingUpgrades = 0; me.energy = 0;
      for (const k in skillCd) skillCd[k] = 0;
      for (const k in skillOn) skillOn[k] = 0;
      upgradeOpen = false; $("pk-upgrade").hidden = true;
      renderUpgrades(); updateSkillUI();
    }
    function spawnBossFx(dmg, kind, weak) { // 從盤面下方朝魔王（液晶中央）發射
      const fxKind = kind === "jackpot" || kind === "v" ? "missile"
        : kind === "heso" || kind === "attacker" ? "beam"
        : kind === "tulip" ? "flame"
        : ["beam", "flame", "missile"][Math.floor(Math.random() * 3)];
      const n = kind === "jackpot" ? 5 : weak ? 3 : 1;
      for (let i = 0; i < n; i++)
        bossFx.push({ kind: fxKind, x: W / 2 + (i - (n - 1) / 2) * 56 + (Math.random() - 0.5) * 24,
          y: H - 46, tx: LCD.x + LCD.w / 2 + (Math.random() - 0.5) * 90,
          ty: LCD.y + LCD.h * 0.42 + (Math.random() - 0.5) * 60,
          t: -i * 0.09, dur: fxKind === "beam" ? 0.22 : 0.42, dmg: i === 0 ? dmg : 0, weak });
      if (bossFx.length > 40) bossFx.splice(0, bossFx.length - 40);
    }
    function themeOf() { // 闖關中套魔王專屬色盤（2D/3D/經典背景皆然），離開自動恢復玩家主題
      const base = THEMES[me ? me.theme : "cyber"];
      if (!boss || !boss.def.pal) return base;
      const p = boss.def.pal;
      return { ...base, bg: [p[0], p[1], p[2]], neon: p[3], neon2: p[4], pin: p[5], accent: p[6] };
    }
    function drawBossAmbience(now) { // 魔王氛圍粒子（雪/餘燼/泡泡/星塵/落葉/金幣…），三種背景風格都畫
      if (!boss) return;
      const kind = boss.def.amb, th = themeOf();
      g.save(); shapePath(g); g.clip();
      const fall = ["snow", "leaves", "coins", "feathers", "meteors", "spores"].includes(kind);
      for (let i = 0; i < 42; i++) {
        const seed = i * 137.5, sp = 0.014 + (i % 5) * 0.006;
        const x = 24 + ((seed + Math.sin(now / 900 + i) * 18) % (W - 48) + W - 48) % (W - 48);
        const rawY = fall ? (i * 89.3 + now * sp) : (i * 89.3 - now * sp * 1.4);
        const y = 80 + ((rawY % (H - 130)) + H - 130) % (H - 130);
        const r = kind === "steam" ? 7 + (i % 4) * 3 : 2 + (i % 4);
        g.globalAlpha = 0.16 + 0.3 * Math.abs(Math.sin(now / 700 + i * 1.9));
        g.fillStyle = i % 3 ? th.accent : th.neon;
        g.strokeStyle = g.fillStyle;
        if (kind === "snow") { g.lineWidth = 1.4; g.beginPath();
          for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + now / 1600;
            g.moveTo(x - Math.cos(a) * r * 1.7, y - Math.sin(a) * r * 1.7);
            g.lineTo(x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 1.7); } g.stroke(); }
        else if (kind === "coins") { g.beginPath(); g.arc(x, y, r + 2.5, 0, Math.PI * 2); g.fill();
          g.globalAlpha *= 0.7; g.fillStyle = "#8a5a00"; g.beginPath(); g.arc(x, y, r * 0.55, 0, Math.PI * 2); g.fill(); }
        else if (kind === "leaves" || kind === "feathers") { g.save(); g.translate(x, y);
          g.rotate(Math.sin(now / 800 + i) * 0.9); g.beginPath();
          g.ellipse(0, 0, r * 2.1, r * 0.85, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
        else if (kind === "stars" || kind === "meteors") { g.beginPath();
          g.moveTo(x, y - r * 2.2); g.lineTo(x + r * 0.7, y); g.lineTo(x, y + r * 2.2); g.lineTo(x - r * 0.7, y);
          g.closePath(); g.fill();
          if (kind === "meteors") { g.lineWidth = 1.6; g.beginPath();
            g.moveTo(x, y); g.lineTo(x + 16, y - 22); g.stroke(); } }
        else if (kind === "bubbles" || kind === "steam") { g.lineWidth = 1.5; g.beginPath();
          g.arc(x, y, r + 2, 0, Math.PI * 2); g.stroke();
          g.globalAlpha *= 0.8; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2); g.fill(); }
        else { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } // embers/sparks/spores
      }
      g.globalAlpha = 1; g.restore();
    }
    function bossDamage(amount, kind) {
      if (!boss || amount <= 0) return;
      const now = performance.now();
      if (now < boss.shieldUntil && kind !== "jackpot") { flash(t("bossShield")); return; }
      if (now < boss.shieldUntil && kind === "jackpot") { boss.shieldUntil = 0; flash(t("bossShieldBreak"), "win"); } // Fever 大招破盾
      const weak = kind === weakOf();
      let dmg = amount;
      if (weak) dmg *= 3;
      else if (boss.fakeWeak && kind === boss.fakeWeak) flash(t("bossFakeHit")); // 假弱點：不加倍
      // 11-20 關傷害加成 ×(1+(關-10)×0.35)；Fever 大招為固定值成長（finishSpin），不重複乘加成
      if (boss.stage > 10 && kind !== "jackpot") dmg *= 1 + (boss.stage - 10) * 0.35;
      boss.hp -= dmg;
      spawnBossFx(Math.round(dmg), kind, weak);
      shake = Math.max(shake, 5); lightFlash = Math.max(lightFlash, 0.7);
      if (boss.hp <= 0) {
        if (boss.rebirthsLeft > 0) { // 涅槃（20 關）：復活一次、回復 30% HP 並狂暴，第二次歸零才過關
          boss.rebirthsLeft--; boss.hp = Math.round(boss.maxHp * 0.3); boss.enraged = true;
          boss.shieldUntil = 0; boss.sealed = {};
          flash(t("bossRebirth")); shake = Math.max(shake, 14); lightFlash = 1.3;
          triggerCharAttack(2.2); syncBossUI(); return;
        }
        const def = boss.def, stage = boss.stage;
        const first = !me.campaign.cleared.includes(stage);
        if (first) me.campaign.cleared.push(stage);
        me.campaign.unlocked = Math.max(me.campaign.unlocked, Math.min(CAMPAIGN.length, stage + 1));
        const reward = first ? def.reward : Math.round(def.reward / 2);
        me.balls += reward;
        const refill = stage < CAMPAIGN.length ? Math.max(0, START_BALLS - me.balls) : 0; // 進下一關補到至少 1000 顆，確保夠打
        if (refill > 0) me.balls += refill;
        flash(t("bossDown", bossName(def), reward), "win");
        if (refill > 0) setTimeout(() => flash(t("stageRefill", refill), "win"), 1900);
        boss = null; saveMe(); applyMe(); syncBossUI();
        if (stage < CAMPAIGN.length) setTimeout(() => { if (me && me.playMode === "campaign") startStage(stage + 1); }, 1600);
        return;
      }
      syncBossUI();
    }
    function setFakeWeak() { // 假弱點：隨機挑一個非真弱點洞型顯示（淡色），持續到下次輪替/反擊
      const others = WEAK_TYPES.filter((k) => k !== weakOf());
      boss.fakeWeak = others[Math.floor(Math.random() * others.length)];
      syncBossUI();
    }
    function bossCounterTick(dt) {
      if (!boss || !me) return;
      boss.nextCounter -= dt;
      if (boss.def.weak === "rotate") {
        boss.weakT = (boss.weakT || 0) + dt;
        if (boss.weakT > (boss.def.weakEvery || 20)) {
          boss.weakT = 0; boss.weakIdx++;
          if (boss.def.fakeWeak) { // 18 關起：輪替時偶爾（60%）刷新假弱點
            if (Math.random() < 0.6) setFakeWeak(); else { boss.fakeWeak = null; syncBossUI(); }
          } else syncBossUI();
        }
      }
      if (boss.nextCounter > 0) return;
      const def = boss.def;
      boss.nextCounter = def.every * (boss.enraged ? (boss.stage > 10 ? 0.6 : 0.55) : 1);
      const now = performance.now();
      // 反擊清單：11-20 複合 actions / 20 關 actionSets 輪替；1-10 沿用單一 counter
      let actions;
      if (def.actionSets) actions = def.actionSets[boss.counterIdx++ % def.actionSets.length];
      else if (def.actions) actions = def.actions;
      else {
        let kind = def.counter;
        if (kind === "rotate") kind = ["steal", "seal", "drain", "shield"][boss.weakIdx % 4];
        actions = [{ kind, n: def.counterN, dur: def.counterN }];
      }
      const msgs = [];
      for (const a of actions) {
        if (a.kind === "steal") {
          let want = a.n || 15;
          if (a.doubleIfShield && now < boss.shieldUntil) want *= 2; // 熔殼：護盾期間偷珠加倍
          const n = Math.min(me.balls, want);
          me.balls -= n; msgs.push(t("bossSteal", n));
        } else if (a.kind === "seal" || a.kind === "sealRandom") {
          const types = a.kind === "sealRandom"
            ? [WEAK_TYPES[Math.floor(Math.random() * WEAK_TYPES.length)]]
            : (a.types || ["pocket", "tulip"]); // 1-10 舊封洞=一般口+鬱金香
          for (const ty of types) boss.sealed[ty] = now + (a.dur || 6) * 1000; // 雙重/三重封洞
          msgs.push(t("bossSeal"));
        } else if (a.kind === "drain") {
          me.energy = Math.max(0, (me.energy | 0) - (a.n || 30));
          msgs.push(t("bossDrain")); updateSkillUI();
        } else if (a.kind === "shield") {
          boss.shieldUntil = now + (a.dur || 5) * 1000; msgs.push(t("bossShield"));
        } else if (a.kind === "enrage") {
          if (!boss.enraged) msgs.push(t("bossEnrage"));
          boss.enraged = true;
        } else if (a.kind === "fake") {
          setFakeWeak();
        }
      }
      if (msgs.length) flash(msgs.join(" "));
      shake = Math.max(shake, 8); saveMe(); applyMe();
      triggerCharAttack(1.8); // 魔王反擊出招（闖關時角色即魔王）
    }
    function startStage(stage, fromModeSwitch) {
      if (!me) return;
      if (fromModeSwitch) resetSkills();
      stage = Math.max(1, Math.min(CAMPAIGN.length, stage));
      const def = CAMPAIGN[stage - 1];
      if (!savedPrefs) savedPrefs = { character: me.character, theme: me.theme, layout: me.layout };
      me.playMode = "campaign"; me.campaign.stage = stage;
      me.character = def.char; me.theme = def.theme;
      boss = { stage, def, hp: def.hp, maxHp: def.hp, sealed: {}, shieldUntil: 0,
               nextCounter: def.every, enraged: false, weakIdx: 0, weakT: 0,
               fakeWeak: null, rebirthsLeft: def.rebirth || 0, counterIdx: 0 };
      if (def.sprite) ensureBossSprites(); // sprite 魔王才懶載入 bosses.js（約 976KB）
      if (BOSS_GLB[def.sprite]) ensureBossGlb(def.sprite); // sprite 魔王 GLB（Three 未就緒時 renderThree 補觸發）
      if (def.fakeWeak) setFakeWeak(); // 18/20 關開局即有假弱點（淡色）
      setLayout(def.layout, def.motif); applyMe(); saveMe(); syncBossUI(); // 專屬佈局+釘陣紋樣
      flash(`⚔️ ${t("stageN", stage)} ${bossName(def)}` + (fromModeSwitch ? " · " + t("skillsReset") : ""));
    }
    function exitCampaign() {
      boss = null; bossFx = [];
      resetSkills(); flash(t("skillsReset"));
      if (me) {
        me.playMode = "infinite";
        if (savedPrefs) { me.character = savedPrefs.character; me.theme = savedPrefs.theme; setLayout(savedPrefs.layout); }
        saveMe(); applyMe();
      }
      savedPrefs = null; syncBossUI();
      acStartRun();
    }
    function renderStages() {
      if (!me) return;
      $("pk-stage-grid").innerHTML = CAMPAIGN.map((def, i) => {
        const stage = i + 1, locked = stage > me.campaign.unlocked;
        const cleared = me.campaign.cleared.includes(stage);
        return `<button class="pk-stage-btn" data-stage="${stage}" ${locked ? "disabled" : ""}>
          <b>${t("stageN", stage)}</b><span>${locked ? t("locked") : bossName(def)}</span>
          <small>${locked ? "" : "HP " + def.hp + (cleared ? " · " + t("cleared") : "")}</small></button>`;
      }).join("");
      root.querySelectorAll(".pk-stage-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          $("pk-stage-modal").hidden = true;
          startStage(+btn.dataset.stage, !boss);
        }));
    }
    function showModePick() { if (me) $("pk-mode-pick").hidden = false; }
    function pickInfinite() {
      $("pk-mode-pick").hidden = true;
      if (boss || (me && me.playMode === "campaign")) exitCampaign();
      else { resetSkills(); if (me) { me.playMode = "infinite"; saveMe(); applyMe(); } syncBossUI(); acStartRun(); }
      checkSignin();
    }
    function pickCampaign() {
      $("pk-mode-pick").hidden = true;
      resetSkills();
      renderStages(); $("pk-stage-modal").hidden = false;
      checkSignin();
    }
    function renderMult() { // 倍率選擇器即時狀態：目前倍率明顯、餘額不足的選項標示（點了射擊時仍會自動降倍）
      root.querySelectorAll(".pk-mult button").forEach((btn) => {
        const m = +btn.dataset.mult, on = !!me && m === me.ballMult;
        btn.classList.toggle("active", on);
        if (btn.setAttribute) btn.setAttribute("aria-pressed", String(on));
        btn.classList.toggle("cant", !!me && me.balls < m);
        btn.title = me && me.balls < m ? t("multDown", m) : t("multPerShot", m);
      });
      const v = $("pk-mult-value");
      if (v) v.textContent = me ? t("multPerShot", me.ballMult || 1) : "";
    }
    root.querySelectorAll(".pk-mult button").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (!me || !BALL_MULTS.includes(+btn.dataset.mult)) return;
        me.ballMult = +btn.dataset.mult;
        renderMult(); saveMe(); flash(t("multChanged", me.ballMult));
        acDigestInput("m" + me.ballMult); startMusic();
      }));
    $("pk-pick-infinite").addEventListener("click", pickInfinite);
    $("pk-pick-campaign").addEventListener("click", pickCampaign);
    $("pk-mode-infinite").addEventListener("click", () => { $("pk-menu-modal").hidden = true; if (boss || (me && me.playMode === "campaign")) exitCampaign(); });
    $("pk-mode-campaign").addEventListener("click", () => { $("pk-menu-modal").hidden = true; renderStages(); $("pk-stage-modal").hidden = false; });
    $("pk-stage-close").addEventListener("click", () => { $("pk-stage-modal").hidden = true; });

    /* ---------- 無限模式防刷分客戶端（設計見 ANTI-CHEAT.md） ----------
       伺服器簽章 run token + 定期 checkpoint + hash 鏈；失敗靜默降級本機榜。 */
    let acRun = null; // {token, chain, seq, baseShots, baseScore, baseJackpots, digest, timer}
    const acHash = async (str) => {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    };
    function acDigestInput(s) { // 輸入摘要滾動 hash（力道/速度/技能等事件）
      if (!acRun) return;
      let h = acRun.digestN || 0;
      for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      acRun.digestN = h;
    }
    async function acStartRun() {
      if (!me || me.playMode === "campaign" || !window.crypto || !crypto.subtle) return;
      try {
        const r = await fetch("/api/pk/run/start", { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: me.guest ? t("guest") : me.name }) });
        if (!r.ok) return;
        const data = await r.json();
        if (acRun && acRun.timer) clearInterval(acRun.timer);
        acRun = { token: data.token, chain: data.seed, seq: 0, digestN: 0,
          baseShots: me.runStats.shots, baseWshots: me.runStats.wshots | 0, baseScore: me.runStats.score,
          baseJackpots: me.runStats.jackpots, timer: null };
        acRun.timer = setInterval(() => acCheckpoint(false), 15000);
      } catch (e) { /* 離線：本機榜後備 */ }
    }
    async function acCheckpoint(finish) {
      if (!acRun || !me) return;
      const seq = acRun.seq + 1;
      const shots = me.runStats.shots - acRun.baseShots;
      const score = me.runStats.score - acRun.baseScore;
      const digest = String(acRun.digestN >>> 0);
      const chain = await acHash(`${acRun.chain}|${seq}|${shots}|${score}|${digest}`);
      try {
        const r = await fetch(finish ? "/api/pk/run/finish" : "/api/pk/run/checkpoint", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: acRun.token, seq, shots, score,
            wshots: (me.runStats.wshots | 0) - (acRun.baseWshots | 0), // 倍率加權發射數，伺服器上限同步乘倍率
            balls: me.balls, jackpots: me.runStats.jackpots - acRun.baseJackpots,
            fever: me.feverMax | 0, digest, chain }) });
        if (r.ok) { acRun.seq = seq; acRun.chain = chain; }
        else if (r.status === 422 || r.status === 409) { // 被標記/已結束：停止上報
          clearInterval(acRun.timer); acRun = null;
        }
      } catch (e) { /* 網路失敗下次再試（seq 未推進，鏈保持連續） */ }
      if (finish && acRun) { clearInterval(acRun.timer); acRun = null; }
    }
    let serverRankRows = null;
    async function fetchServerRank() {
      try {
        const r = await fetch("/api/pk/leaderboard");
        if (!r.ok) return;
        const data = await r.json();
        if (Array.isArray(data.rows)) { serverRankRows = data.rows; renderRank(); }
      } catch (e) { /* 本機榜後備 */ }
    }
    setLayout((me && me.layout) || "classic");
    syncBossUI(); // 進場先選模式，選完才開始（不自動進上次模式）
    if ($("pk-auth").hidden) showModePick();
    function updateLayoutDesc() {
      const el = $("pk-layout-desc");
      if (el) el.textContent = t(LAYOUT_DESCS[currentLayout] || "layoutDescClassic");
    }
    updateLayoutDesc();
    $("pk-layout").addEventListener("change", (e) => {
      if (!me || !LAYOUTS[e.target.value]) return;
      me.layout = e.target.value; setLayout(me.layout); saveMe(); updateLayoutDesc();
      lcdMsg = t("layoutChanged", t(LAYOUTS[me.layout])); flash(lcdMsg);
    });
    for (const [id, key, valid] of [["pk-shape","shape",SHAPES],["pk-topper","topper",TOPPERS],
        ["pk-fxfreq","fxFreq",FXFREQS],["pk-fullfx","fullFx",FULLFXS]])
      $(id).addEventListener("change", (e) => { if (me && valid[e.target.value]) { me[key] = e.target.value; saveMe(); } });
    $("pk-yakumono").addEventListener("change", (e) => { if (me) { me.yakumono = e.target.checked; saveMe(); } });
    $("pk-holdcolor").addEventListener("change", (e) => { if (me) { me.holdColorOn = e.target.checked; saveMe(); } });
    { // 設定獨立 dialog：置中 modal + 遮罩，不展開擠壓版面（避免機台縮放抖動）
      const modal = $("pk-settings-modal");
      const menuModal = $("pk-menu-modal");
      const closeMenu = () => { menuModal.hidden = true; $("pk-menu-btn").focus(); };
      $("pk-menu-btn").addEventListener("click", () => { renderDaily(); updateRefillBtn(); menuModal.hidden = false; $("pk-menu-close").focus(); });
      $("pk-menu-close").addEventListener("click", closeMenu);
      menuModal.addEventListener("click", (e) => { if (e.target === menuModal) closeMenu(); });
      root.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menuModal.hidden) closeMenu(); });
      const openSettings = () => { menuModal.hidden = true; modal.hidden = false; $("pk-settings-close").focus(); };
      const closeSettings = () => { modal.hidden = true; $("pk-menu-btn").focus(); };
      $("pk-settings-btn").addEventListener("click", openSettings);
      $("pk-settings-close").addEventListener("click", closeSettings);
      modal.addEventListener("click", (e) => { if (e.target === modal) closeSettings(); }); // 點遮罩關閉
      root.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeSettings(); });
    }

    /* ---------- Roguelike 升級：每 200 發三選一 ---------- */
    function renderUpgrades() {
      const prog = $("pk-up-progress"), icons = $("pk-up-icons");
      if (!prog || !icons) return;
      prog.textContent = t("upProgress", me ? (me.runShots | 0) % 200 : 0);
      icons.innerHTML = UPGRADES.filter((id) => upLv(id) > 0)
        .map((id) => `<span class="pk-up-icon" title="${t("up_" + id)}">${t("up_" + id).split(" ")[0]}<b>${upLv(id)}</b></span>`).join("");
    }
    function maybeOpenUpgrade() { // 每滿 200 發立即跳三選一（射出當下 + 主迴圈每幀強制檢查）
      if (!me) return;
      let converted = false;
      while ((me.runShots | 0) >= 200) { me.runShots -= 200; pendingUpgrades++; converted = true; } // 超出部分進佇列不丟棄（Fever 連射/舊存檔）
      if (converted) saveMe(); // 佇列已持久化：面板開著時重整/切頁不遺失升級
      if (upgradeOpen && $("pk-upgrade").hidden) upgradeOpen = false; // 旗標自癒：modal 已關但旗標卡住時重置
      if (!pendingUpgrades || upgradeOpen) return;
      // Fever 中也立即跳（modal 開啟期間發射暫停）；僅登入/簽到/排行榜/結算/選模式等彈窗擋住時留在佇列
      if (!$("pk-auth").hidden || !$("pk-signin").hidden || !$("pk-rank").hidden || !$("pk-gameover").hidden || !$("pk-mode-pick").hidden || !$("pk-stage-modal").hidden || !$("pk-settings-modal").hidden || !$("pk-menu-modal").hidden) return;
      const pool = UPGRADES.filter((id) => upLv(id) < UP_MAX);
      if (!pool.length) { pendingUpgrades = 0; saveMe(); renderUpgrades(); return; }
      const picks = [];
      while (picks.length < Math.min(3, pool.length)) {
        const id = pool[Math.floor(Math.random() * pool.length)];
        if (!picks.includes(id)) picks.push(id);
      }
      upgradeOpen = true;
      $("pk-upgrade-cards").innerHTML = picks.map((id) =>
        `<button class="pk-upgrade-card" data-up="${id}">
           <span class="pk-up-emoji">${t("up_" + id).split(" ")[0]}</span>
           <b>${t("up_" + id).split(" ").slice(1).join(" ")}</b>
           <small>${t("up_" + id + "_d")}</small>
           <em>${t("upLv", upLv(id))} → ${t("upLv", upLv(id) + 1)}</em>
         </button>`).join("");
      $("pk-upgrade-cards").querySelectorAll(".pk-upgrade-card").forEach((btn) =>
        btn.addEventListener("click", () => {
          const id = btn.dataset.up;
          me.runUpgrades[id] = upLv(id) + 1;
          pendingUpgrades = Math.max(0, pendingUpgrades - 1); // 消耗佇列一組；runShots 餘數保留累積下一組
          upgradeOpen = false;
          $("pk-upgrade").hidden = true;
          flash(t("upGot", t("up_" + id), me.runUpgrades[id]), "win");
          lightFlash = Math.max(lightFlash, 1);
          [659, 880, 1174].forEach((f, i) => setTimeout(() => tone(f, 0.18, "triangle", 0.08), i * 90));
          saveMe(); applyMe();
          maybeOpenUpgrade(); // 佇列還有下一組就接著跳，不漏
        }));
      $("pk-upgrade").hidden = false;
      sfx.fever();
    }
    $("pk-up-reset").addEventListener("click", () => {
      if (!me) return;
      me.runUpgrades = {}; me.runShots = 0; pendingUpgrades = 0; saveMe(); applyMe();
    });

    /* ---------- 技能系統 ---------- */
    function gainEnergy(n) {
      if (!me) return;
      me.energy = Math.max(0, Math.min(100, (me.energy | 0) + n * (1 + 0.4 * upLv("energy"))));
    }
    function updateSkillUI() {
      const en = me ? me.energy | 0 : 0;
      const fill = $("pk-energy-fill"); if (!fill) return;
      fill.style.width = en + "%";
      $("pk-energy-num").textContent = en;
      root.querySelectorAll(".pk-skill").forEach((btn) => {
        const k = btn.dataset.skill, sk = SKILLS[k];
        if (!sk) return;
        const cd = skillCd[k];
        btn.disabled = cd > 0 || en < sk.cost;
        btn.classList.toggle("active", (skillOn[k] || 0) > 0);
        btn.style.setProperty("--cd", cd > 0 ? Math.round(cd / sk.cd * 100) + "%" : "0%");
        btn.title = cd > 0 ? Math.ceil(cd) + "s" : t(sk.labelKey) + " ⚡" + sk.cost;
      });
    }
    function useSkill(k) {
      const sk = SKILLS[k];
      if (!me || !sk || skillCd[k] > 0) return;
      if ((me.energy | 0) < sk.cost) { flash(t("noEnergy")); return; }
      me.energy -= sk.cost; skillCd[k] = sk.cd * Math.pow(0.85, upLv("cd"));
      if (k === "shield") {
        me.pity = Math.min(diff().pityMax - 1, (me.pity || 0) + 20);
        flash(t("shieldGain"));
        const pityEl = $("pk-pity"); // 保底計數跳動特效
        pityEl.classList.remove("pk-pity-pop"); void pityEl.offsetWidth; pityEl.classList.add("pk-pity-pop");
        for (let i = 0; i < 36; i++) confetti.push({ x: W / 2 + (Math.random() - 0.5) * 220, y: 96,
          vx: (Math.random() - 0.5) * 160, vy: 40 + Math.random() * 120, rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 10, life: 1, color: ["#ffd166", "#ffe74c", "#ffffff"][i % 3] });
      } else {
        skillOn[k] = sk.dur + (k === "double" ? 2 * upLv("double") : 0);
        flash(t("skillOn", { magnet: "🧲", slow: "⏳", double: "✨", shield: "🛡️" }[k] + " " + t(sk.labelKey)));
      }
      lightFlash = Math.max(lightFlash, 0.8);
      tone(660, 0.14, "triangle", 0.09, 440);
      saveMe(); applyMe();
    }
    root.querySelectorAll(".pk-skill").forEach((btn) =>
      btn.addEventListener("click", () => useSkill(btn.dataset.skill)));

    /* ---------- 7 日簽到 ---------- */
    function checkSignin() {
      if (!me || me.lastSignin === todayStr() || !$("pk-auth").hidden) return;
      const day = (me.signinDay % 7) + 1; // 斷簽不歸零，停在下一格
      $("pk-signin-days").innerHTML = SIGNIN_REWARDS.map((r, i) =>
        `<div class="pk-signin-day${i + 1 === day ? " today" : ""}${i + 1 < day ? " done" : ""}">
           <small>${t("signinDay", i + 1)}</small><b>+${r}</b></div>`).join("");
      $("pk-signin-claim").textContent = t("signinClaim", SIGNIN_REWARDS[day - 1]);
      $("pk-signin").hidden = false;
    }
    $("pk-signin-claim").addEventListener("click", () => {
      if (!me || me.lastSignin === todayStr()) { $("pk-signin").hidden = true; return; }
      const day = (me.signinDay % 7) + 1;
      me.signinDay = day; me.lastSignin = todayStr();
      me.balls += SIGNIN_REWARDS[day - 1];
      $("pk-signin").hidden = true;
      flash(t("signinDone", SIGNIN_REWARDS[day - 1]));
      sfx.fever(); saveMe(); applyMe();
    });

    /* ---------- 機會按鈕：聽牌連打，點滿必成功翻盤 ---------- */
    const chanceGoal = () => Math.max(8, 12 - upLv("chance")); // 滿格 12 下；連打之魂每級 -1、最低 8
    function syncChanceHint() {
      const el = $("pk-chance-hint"); if (!el) return;
      el.textContent = t("chanceHint", chanceGoal(), (spin && spin.chanceClicks) | 0);
    }
    function chanceFx(success, weak) { // 成功/失敗特效當下播放，明確區分
      if (success) {
        flash(t("chanceSuccess"), "win");
        lightFlash = 1.4; shake = Math.max(shake, 8);
        chanceFxUntil = performance.now() + 2600; // 角色役物大動作
        [659, 880, 1174, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.2, "square", 0.07), i * 90));
        for (let i = 0; i < 90; i++) { // 金光粒子爆發
          const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 340;
          confetti.push({ x: W / 2, y: 430, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 170,
            rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14, life: 1.1 + Math.random(),
            color: ["#ffd700", "#fff3b0", "#ffb300", "#ffffff"][i % 4] });
        }
      } else {
        flash(t(weak ? "chanceFailWeak" : "chanceFail"), "fail");
        lightFlash = 0; shake = Math.max(shake, weak ? 3 : 6);
        tone(330, 0.35, "sawtooth", 0.06, -190); // 低沉下滑
        setTimeout(() => tone(196, 0.45, "sawtooth", 0.05, -80), 160);
        for (let i = 0; i < (weak ? 22 : 45); i++) { // 灰暗碎裂粒子往下掉
          confetti.push({ x: W / 2 + (Math.random() - 0.5) * 190, y: 410 + Math.random() * 50,
            vx: (Math.random() - 0.5) * 90, vy: 30 + Math.random() * 90,
            rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 8, life: 0.9 + Math.random() * 0.6,
            color: ["#5a5a66", "#3c3c46", "#7a7a88"][i % 3] });
        }
      }
    }
    $("pk-chance").addEventListener("click", () => {
      if (!spin || !spin.reach || spin.chanceDone) return;
      spin.chanceClicks = (spin.chanceClicks || 0) + 1;
      lightFlash = Math.max(lightFlash, 0.45);
      tone(520 + spin.chanceClicks * 70, 0.09, "square", 0.06);
      $("pk-chance-fill").style.width = Math.min(100, spin.chanceClicks / chanceGoal() * 100) + "%";
      syncChanceHint();
      if (spin.chanceClicks >= chanceGoal()) { // 點滿必成功：金光特效+中間輪改中獎數字，框立刻消失
        spin.chanceDone = true; spin.chanceRolled = true;
        $("pk-chance").hidden = true;
        const success = true;
        if (!spin.hit) { // 結果先套用，揭曉時呈現
          spin.hit = true; spin.digits[2] = spin.digits[0];
          const r = spin.reels[2];
          r.to += ((spin.digits[2] - 1 - Math.floor(r.to)) % 9 + 9) % 9;
        }
        chanceFx(success, false);
      }
    });
    function syncChanceBtn() {
      const show = !!(spin && spin.reach && !spin.chanceDone && mode !== "fever");
      const btn = $("pk-chance");
      if (show && btn.hidden) { $("pk-chance-fill").style.width = "0%"; syncChanceHint(); }
      btn.hidden = !show;
    }

    function flash(text, cls) {
      const b = $("pk-banner");
      b.textContent = text; b.hidden = false;
      b.className = "pk-banner" + (cls ? " " + cls : "");
      clearTimeout(flash._t);
      flash._t = setTimeout(() => { b.hidden = true; }, 1800);
    }
    function setModeLabel() {
      const label = { normal: t("modeNormal"), fever: t("modeFever", feverRounds),
        rush: t("modeRush", stSpinsLeft), jitan: t("modeJitan", stSpinsLeft) }[mode];
      $("pk-fever-state").textContent = label;
      $("pk-machine").classList.toggle("fever", mode === "fever" || mode === "rush");
    }

    // 發射軌道（鏡像版）：右側直軌上行 → 繞頂部圓弧 → 沿頂部通道向左橫移 →
    // 從上方落入盤面。力道決定落點：通常力道落在正中間偏右上方，
    // 全力落在左側通道進大入賞口；力道太小爬不到頂會滾回退珠。
    const RAIL = { x: W - 34, topY: 128, cx: W - 116, cy: 128, r: 82, startY: H - 64 };
    const RAIL_VERT = RAIL.startY - RAIL.topY;
    const RAIL_ARC = Math.PI / 2 * RAIL.r;
    function railPos(sDist) {
      if (sDist < RAIL_VERT) return { x: RAIL.x, y: RAIL.startY - sDist };
      if (sDist < RAIL_VERT + RAIL_ARC) {
        const a = -(sDist - RAIL_VERT) / RAIL.r; // 0 → -π/2（頂點）
        return { x: RAIL.cx + Math.cos(a) * RAIL.r, y: RAIL.cy + Math.sin(a) * RAIL.r };
      }
      return { x: RAIL.cx - (sDist - RAIL_VERT - RAIL_ARC), y: RAIL.cy - RAIL.r };
    }
    function fire() {
      // Fever 不再自動補珠：歸零就等回合逾時結束，之後走補充/遊戲結束流程
      if (!me || me.balls <= 0) {
        lastFire = performance.now();
        if (lastFire - (fire._warn || 0) > 3000) { flash(t("noBalls")); fire._warn = lastFire; }
        return;
      }
      // 倍率：射一發扣相對倍數珠；餘額不足自動降到可負擔的最高倍率
      let mult = BALL_MULTS.includes(me.ballMult) ? me.ballMult : 1;
      if (me.balls < mult) {
        mult = [...BALL_MULTS].reverse().find((m) => me.balls >= m) || 1;
        me.ballMult = mult; renderMult();
        flash(t("multDown", mult));
      }
      if (Math.random() >= 0.04 * upLv("free")) me.balls -= mult; // 免費發射升級（整發免費）
      me.runShots = (me.runShots | 0) + 1;
      me.runStats.shots++; me.runStats.wshots = (me.runStats.wshots | 0) + mult;
      dailyAdd("shots");
      saveMe(); applyMe();
      const effPower = mode === "fever" ? Math.max(power, 0.95) : power; // Fever 自動全力，不用轉滾輪
      balls.push({
        x: RAIL.x, y: RAIL.startY, vx: 0, vy: 0, power: effPower,
        rail: true, railS: 0, railV: 760 + effPower * 1050,
        exitX: 342 - effPower * 235, // 通常≈243（中間偏右）、全力≈107（左通道）
        trail: [], slowTime: 0, done: false, mult, // 倍率隨球走：切換倍率不影響已射出的球
        gold: mode === "normal" && Math.random() < 0.01 + 0.007 * upLv("gold"),
      });
      if (balls[balls.length - 1].gold) flash(t("goldBall"));
      acDigestInput("f" + Math.round(effPower * 100) + ":" + Math.round(fireRate * 10) + "x" + mult);
      sfx.launch();
      lastFire = performance.now();
      maybeOpenUpgrade(); // 第 200 顆射出當下立即跳三選一，不等下一幀/事件
    }
    function stepRail(b, dt) {
      const onClimb = b.railS < RAIL_VERT + RAIL_ARC * 0.7;
      b.railV -= (onClimb ? 840 : 90) * dt; // 上行受重力減速，頂部通道只剩摩擦
      b.railS += b.railV * dt;
      if (b.railV <= 0 && b.railS < RAIL_VERT + RAIL_ARC) {
        // 爬不到頂：沿軌道滾回發射區退珠
        b.railS -= 320 * dt;
        const pos = railPos(Math.max(0, b.railS));
        b.x = pos.x; b.y = pos.y;
        if (b.railS <= 0) { b.done = true; b.y = H + 40; me.balls += b.mult || 1; saveMe(); applyMe(); } // 滾回退珠退整發倍率
        return;
      }
      const pos = railPos(b.railS);
      b.x = pos.x; b.y = pos.y;
      if (b.x <= b.exitX && b.railS > RAIL_VERT + RAIL_ARC) {
        // 從頂部通道落下進入盤面
        b.rail = false;
        b.vx = (b.power ?? power) > 0.8 ? -60 : 70 + Math.random() * 50; // 通常落下時帶向右分速（鏡像）
        b.vy = 26;
      }
    }
    function award(n, label, fx, fy, mult = 1, kind = "pocket", ballMult = 1) {
      if (isSealed(kind)) { flash(t("sealed")); return 0; } // 封洞（含雙重/三重）：該洞型無派彩無傷害
      n = Math.max(1, Math.round(n * diff().pay * (1 + 0.08 * upLv("pay")) * mult * ballMult * (skillOn.double > 0 ? 2 : 1))); // 難度 x 金珠x3 x 倍率珠 x 雙倍技能；傷害/得分同步乘倍
      gainEnergy(1);
      const nowMs = performance.now();
      awardStreak = nowMs - lastAwardAt < 8000 ? awardStreak + 1 : 1;
      lastAwardAt = nowMs;
      if (awardStreak >= 3) burnUntil = nowMs + 6000; // 連續入賞鋼珠燃燒 6 秒
      me.balls += n;
      me.runStats.score += n; dailyAdd("awards");
      sessionScore += n;
      if (sessionScore > me.best) me.best = sessionScore;
      saveMe(); applyMe();
      sfx.score();
      lightFlash = Math.max(lightFlash, 0.45);
      if (fx !== undefined) {
        floaters.push({ x: fx, y: fy, text: "+" + n, life: 1 });
        pocketFlashes.push({ x: fx, y: fy + 10, life: 1 });
      }
      if (label) flash(`${label} +${n}`);
      bossDamage(n * ({ pocket: 1, tulip: 2, heso: 3, attacker: 4, v: 8 }[kind] || 1), kind);
      triggerCharAttack(kind === "attacker" || kind === "v" ? 1.6 : kind === "heso" || kind === "tulip" ? 1.2 : 1); // 命中入賞出招
      return n;
    }

    /* 抽選：進啟動口瞬間決定，液晶演出只是呈現結果 */
    function holdColorFor(hit, reach) {
      // 先読み顏色由結果+噪聲決定，誠實對應期待度：金=必大當；紅≈85%+聽牌以上；綠聽牌濃厚；藍/白多通常
      const r = Math.random();
      if (hit) return r < 0.4 ? "gold" : r < 0.8 ? "red" : "green";
      if (reach) return r < 0.25 ? "red" : r < 0.6 ? "green" : r < 0.85 ? "blue" : "white";
      return r < 0.01 ? "red" : r < 0.1 ? "green" : r < 0.3 ? "blue" : "white";
    }
    function drawLottery() {
      const d = diff();
      const odds = (mode === "rush" ? d.rushOdds : d.odds) / (1 + 0.15 * upLv("odds"));
      gainEnergy(1);
      let hit = Math.random() < 1 / odds;
      if (!hit && (me.pity || 0) + 1 >= d.pityMax) hit = true; // 保底天井必大當
      if (hit) me.pity = 0; else me.pity = (me.pity || 0) + 1 + 0.25 * upLv("pity");
      saveMe(); applyMe();
      const digit = 1 + Math.floor(Math.random() * 9);
      if (hit) return { hit: true, digits: [digit, digit, digit], reach: true, holdColor: holdColorFor(true, true) };
      const reach = Math.random() < 0.08; // 聽牌率 18%→8%：補償連打點滿必成功（普通大當率約 1/172→1/23，積極連打假設）
      if (reach) {
        let third = 1 + Math.floor(Math.random() * 9);
        if (third === digit) third = digit % 9 + 1;
        return { hit: false, digits: [digit, digit, third], reach: true, holdColor: holdColorFor(false, true) };
      }
      return { hit: false, digits: [digit, 1 + Math.floor(Math.random() * 9), 1 + Math.floor(Math.random() * 9)], reach: false, holdColor: holdColorFor(false, false) };
    }
    function startSpin(result) {
      const dur = result.reach ? 4.2 : 2.2;
      // 每輪捲動位移：快速轉多圈再減速，終點對齊結果數字（不跳字）
      const reels = result.digits.map((d, i) => {
        const from = reelPos[i];
        const travel = (i === 2 && result.reach) ? 21 : 11 + i * 4;
        let to = from + travel;
        to += ((d - 1 - Math.floor(to)) % 9 + 9) % 9; // 對齊 floor(to)%9+1 === d
        if (to - from < travel) to += 9;
        return { from, to, stopAt: dur * REEL_ORDER[i] };
      });
      spin = { ...result, t: 0, dur, reels };
      lcdFace = result.reach ? "😲" : "🫧";
      lcdMsg = result.reach ? t("reach") : t("drawing");
      if (result.reach && mode !== "fever") { startBgm("reach"); lightFlash = 0.9; }
      if (mode === "rush" || mode === "jitan") {
        stSpinsLeft--;
        setModeLabel();
      }
    }
    function onHeso(mult = 1, ballMult = 1) {
      if (isSealed("heso")) { flash(t("sealed")); return; } // 凍結/蛛網封啟動口：不抽選
      award(2, null, HESO.x, HESO.y - 8, mult, "heso", ballMult);
      const result = drawLottery();
      result.mult = ballMult; // Fever 大招傷害乘觸發球倍率（保留玉亦然）
      const dispC = dispHoldColor(result.holdColor);
      if (["green", "red", "gold"].includes(dispC)) { // 先読み告知（依演出カスタム）
        lightFlash = Math.max(lightFlash, dispC === "gold" ? 1.2 : 0.85);
        pocketFlashes.push({ x: HESO.x, y: HESO.y, life: 1.4 });
        [880, 1174, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.14, "triangle", 0.09), i * 80));
        if (dispC !== "green") flash(t("holdHot"));
        const fxThr = me.fxFreq === "low" ? ["gold"] : me.fxFreq === "high" ? ["green", "red", "gold"] : ["red", "gold"];
        if (fxThr.includes(dispC)) triggerFullFx();
        if (me.yakumono !== false && (dispC === "red" || dispC === "gold")) flash(t("yakumonoHot"));
      }
      if (spin) {
        if (holds.length < 4) holds.push(result);
        // 保留滿了再進洞就浪費，這是實機的止打時機
      } else startSpin(result);
    }
    function finishSpin() {
      const wasHit = spin.hit, digit = spin.digits[0], spinMult = spin.mult || 1;
      const chanceWeakFail = spin.reach && !spin.chanceRolled && !wasHit;
      spin = null;
      if (chanceWeakFail) chanceFx(false, true);
      stopBgm();
      if (wasHit) {
        chain++;
        me.runStats.jackpots++; dailyAdd("jackpots");
        gainEnergy(10);
        if (chain > me.feverMax) me.feverMax = chain;
        mode = "fever";
        feverRounds = feverTotalRounds = digit % 2 === 1 ? 5 : 3;
        feverRoundBalls = 0; feverTotal = 0; feverRoundT = 0;
        shake = 18; sfx.fever(); feverTextT = 2.6; lightFlash = 1.4; startBgm("fever");
        for (let i = 0; i < 130; i++) {
          const a = Math.random() * Math.PI * 2, v = 130 + Math.random() * 380;
          confetti.push({ x: W / 2, y: 300, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 190,
            rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14, life: 1.4 + Math.random(),
            color: ["#ffd700","#ff4081","#00e5ff","#76ff03","#ff9100"][i % 5] });
        }
        bossDamage((boss && boss.stage > 10 ? 800 + (boss.stage - 10) * 400 : 120 + (boss ? boss.stage * 60 : 0)) * spinMult, "jackpot"); // Fever 大招 ×觸發球倍率；11-20 關 800+(關-10)×400
        lcdFace = "🎉"; lcdMsg = t("jackpotMsg", digit);
        flash(t("jackpotFlash", digit));
        saveMe(); applyMe();
      } else {
        lcdFace = "🫧"; lcdMsg = mode === "normal" ? t("lcdAim") : t("keepFull");
        if ((mode === "rush" || mode === "jitan") && stSpinsLeft <= 0 && holds.length === 0) {
          mode = "normal"; chain = 0;
          lcdMsg = t("backNormal");
          flash(t("backNormalFlash"));
        }
      }
      setModeLabel();
      if (holds.length) startSpin(holds.shift());
    }
    function endFever() {
      stopBgm(); lightFlash = 1;
      if (feverTotalRounds >= 5) {
        mode = "rush"; stSpinsLeft = 30;
        lcdMsg = t("rushMsg");
        flash(t("rushFlash", feverTotal));
      } else {
        mode = "jitan"; stSpinsLeft = 20;
        lcdMsg = t("jitanMsg");
        flash(t("jitanFlash", feverTotal));
      }
      setModeLabel();
    }

    /* ---------- 物理 ---------- */
    function step(dt) {
      const GRAV = 980;
      for (const wm of windmills) { wm.a += wm.v * dt; wm.v *= (1 - 1.6 * dt); }
      for (const b of balls) {
        if (b.rail) { stepRail(b, dt); b.trail.push({x:b.x,y:b.y}); if (b.trail.length>8) b.trail.shift(); continue; }
        b.vy += GRAV * dt;
        if (skillOn.magnet > 0 && b.y > 300) { // 磁力：吸向啟動口（升級加範圍/吸力）
          const dx = HESO.x - b.x, dy = HESO.y - b.y, dd = Math.hypot(dx, dy) || 1;
          const range = 210 + 40 * upLv("magnet"), pull = 980 * (1 + 0.25 * upLv("magnet"));
          if (dd < range) { const f = pull * (1 - dd / range * 0.55); b.vx += dx / dd * f * dt; b.vy += dy / dd * f * 0.55 * dt;
            if (Math.random() < 0.5 && sparks.length < 140) sparks.push({ x: b.x, y: b.y, life: 0.55 }); }
        }
        b.vx *= (1 - 0.1 * dt);
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > (skillOn.slow > 0 ? 22 : isBurning() || b.gold ? 16 : 8)) b.trail.shift();

        // 機台邊框硬性夾限：鋼珠絕不跑出框外
        if (b.x < BALL_R + 18) { b.x = BALL_R + 18; b.vx = Math.max(Math.abs(b.vx) * 0.7, 55); }
        if (b.x > W - BALL_R - 18) { b.x = W - BALL_R - 18; b.vx = -Math.max(Math.abs(b.vx) * 0.7, 55); }
        if (b.y < BALL_R + 34) { b.y = BALL_R + 34; b.vy = Math.abs(b.vy) * 0.55; }
        collideShape(b, dt);
        // 液晶只是顯示面、不是實體牆：鋼珠直接從螢幕/角色前方滾過（2D 繪圖順序與
        // 3D 球的 depthTest/renderOrder 都保證球在液晶與角色之上），不被推開或消失。
        // 中央役物：分流從頂部正中間落下的鋼珠
        {
          const dx = b.x - W / 2, dy = b.y - 118, d = Math.hypot(dx, dy);
          if (d < BALL_R + 15 && d > 0.1) {
            const nx = dx / d, ny = dy / d;
            b.x = W / 2 + nx * (BALL_R + 15); b.y = 118 + ny * (BALL_R + 15);
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) { b.vx -= 1.8 * dot * nx; b.vy -= 1.8 * dot * ny; b.vx = (Math.random() < 0.62 ? 110 : -95); sfx.pin(); } // 役物略偏向右分流（鏡像）
          }
        }
        // 舞台：液晶下方斜面把球導向啟動口
        if (b.y > 392 && b.y < 448 && Math.abs(b.x - W / 2) < 92 && b.vy > 0) {
          b.vx += (W / 2 - b.x) * diff().funnel * (1 + 0.2 * upLv("funnel")) * dt;
        }
        // 瀑布漏斗：斜坡區給向中央的導向加速度，球不往兩側死角堆
        if (currentLayout === "waterfall" && b.y > 336 && b.y < 478 && Math.abs(b.x - W / 2) > 56) {
          b.vx += Math.sign(W / 2 - b.x) * 175 * dt;
        }
        // ワープ：入口（液晶旁）→ ステージ（液晶下方舞台）→ 滾向啟動口
        if (warpGate && !b.warped && Math.hypot(b.x - warpGate.x, b.y - warpGate.y) < 17) {
          b.warped = true;
          b.x = W / 2 + (Math.random() - 0.5) * 60; b.y = 384;
          b.vx = (Math.random() - 0.5) * 60; b.vy = 40;
          pocketFlashes.push({ x: warpGate.x, y: warpGate.y, life: 1.2 });
          pocketFlashes.push({ x: b.x, y: b.y, life: 1.2 });
          sfx.pin();
        }
        // 釘子
        for (const pin of pins) {
          const dx = b.x - pin.x, dy = b.y - pin.y;
          const d2 = dx * dx + dy * dy, min = BALL_R + PIN_R;
          if (d2 < min * min && d2 > 0.01) {
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
            b.x = pin.x + nx * min; b.y = pin.y + ny * min;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 1.7 * dot * nx; b.vy -= 1.7 * dot * ny;
              b.vx += (Math.random() - 0.5) * 22;
              if (Math.abs(dot) > 110) { sfx.pin(); sparks.push({ x: pin.x, y: pin.y, life: 1 }); }
            }
          }
        }
        // 風車：葉片踢球
        for (const wm of windmills) {
          const dx = b.x - wm.x, dy = b.y - wm.y, d = Math.hypot(dx, dy);
          if (d < 26 && d > 1) {
            wm.v += (b.vx * -dy / d + b.vy * dx / d) * 0.02;
            b.vx += (-dy / d) * 90 + (dx / d) * 40;
            b.vy += (dx / d) * 40 - 30;
            b.x = wm.x + dx / d * 27; b.y = wm.y + dy / d * 27;
            sfx.pin();
          }
        }
        // 防卡珠 watchdog（全布局）：低速 2 秒或 3 秒幾乎沒位移（貼邊/卡釘縫）就往中央輕推
        const speed = Math.hypot(b.vx, b.vy);
        if (!b.done && b.y < H - 24) {
          if (b.anchorX === undefined || Math.hypot(b.x - b.anchorX, b.y - b.anchorY) > 14) {
            b.anchorX = b.x; b.anchorY = b.y; b.stuckT = 0;
          } else b.stuckT = (b.stuckT || 0) + dt;
          if (speed < 24) b.slowTime += dt; else b.slowTime = 0;
          if (b.slowTime > 2 || b.stuckT > 3) {
            b.vx += Math.sign(W / 2 - b.x || (Math.random() - 0.5)) * (95 + Math.random() * 75);
            b.vy -= 135;
            b.slowTime = 0; b.stuckT = 0; b.anchorX = b.x; b.anchorY = b.y;
          }
        }

        // 真羽根：中央羽根週期開合拾球，導向 V 入賞
        if (wingMode && !b.done) {
          const open = 0.5 + 0.5 * Math.sin(performance.now() / 620);
          for (const dir of [-1, 1]) {
            const tipX = W / 2 + dir * (34 + open * 46), tipY = 486 - open * 26;
            const dx = b.x - tipX, dy = b.y - tipY, d = Math.hypot(dx, dy);
            if (d < BALL_R + 13 && d > 0.1) {
              b.x = tipX + dx / d * (BALL_R + 13); b.y = tipY + dy / d * (BALL_R + 13);
              b.vx += -dir * 60 * open; b.vy = Math.min(b.vy, 60); // 羽根把球往中央撥
              sfx.pin();
            }
          }
          if (Math.abs(b.x - W / 2) < 24 && b.y > 548 && b.y < 580) {
            b.done = true; b.y = H + 40;
            award(60, t("vWin"), W / 2, 540, b.gold ? 3 : 1, "v", b.mult || 1);
            if (mode === "normal") { // V 入賞即大當 Fever
              me.runStats.jackpots++; dailyAdd("jackpots"); saveMe();
              mode = "fever"; feverRounds = feverTotalRounds = 3;
              feverRoundBalls = 0; feverTotal = 0; feverRoundT = 0;
              feverTextT = 2.6; sfx.fever(); startBgm("fever"); setModeLabel();
            }
          }
        }
        // 入賞判定
        if (!b.done) {
          if (Math.abs(b.x - HESO.x) < (HESO.w * diff().hesoScale * (1 + 0.10 * upLv("heso"))) / 2 && b.y > HESO.y && b.y < HESO.y + 26) {
            b.done = true; b.y = H + 40; onHeso(b.gold ? 3 : 1, b.mult || 1);
          } else if (mode === "fever" && Math.abs(b.x - ATTACKER.x) < ATTACKER.w * (1 + 0.08 * upLv("attacker")) / 2 &&
                     b.y > ATTACKER.y - 8 && b.y < ATTACKER.y + 30) {
            b.done = true; b.y = H + 40;
            feverTotal += award(8, null, ATTACKER.x, ATTACKER.y - 10, b.gold ? 3 : 1, "attacker", b.mult || 1);
            if (++feverRoundBalls >= 10) {
              feverRoundBalls = 0; feverRoundT = 0;
              if (--feverRounds <= 0) endFever();
              else { flash(t("round", feverRounds)); setModeLabel(); }
            }
          } else {
            const tulipOpen = (mode === "rush" || mode === "jitan") ||
              Math.sin(performance.now() / 1400) > diff().tulipThr - 0.04 * upLv("tulip"); // 簡單常開 / 普通下調 / 困難少開
            for (const tu of tulips) {
              const w = (mode === "rush" || mode === "jitan") ? diff().tulipW[1] + 10
                      : tulipOpen ? diff().tulipW[1] : diff().tulipW[0];
              if (Math.abs(b.x - tu.x) < w / 2 && b.y > tu.y && b.y < tu.y + 24) {
                b.done = true; b.y = H + 40;
                if (tu.x < W / 2 && (mode === "rush" || mode === "jitan")) { award(1, null, tu.x, tu.y - 16, b.gold ? 3 : 1, "tulip", b.mult || 1); onHeso(1, b.mult || 1); }
                else award(2, t("tulip"), tu.x, tu.y - 16, b.gold ? 3 : 1, "tulip", b.mult || 1);
              }
            }
            for (const p of generalPockets) {
              if (!b.done && Math.abs(b.x - p.x) < p.w * diff().pocketScale / 2 && b.y > p.y && b.y < p.y + 24) {
                b.done = true; b.y = H + 40; award(p.pay, null, p.x, p.y - 8, b.gold ? 3 : 1, "pocket", b.mult || 1);
              }
            }
          }
        }
      }
      if (skillOn.double > 0 && confetti.length < 200) // 雙倍：金珠雨
        for (let i = 0; i < 3; i++) confetti.push({ x: 30 + Math.random() * (W - 60), y: 60 + Math.random() * 40,
          vx: (Math.random() - 0.5) * 40, vy: 90 + Math.random() * 130, rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 12, life: 1.6, color: ["#ffd700", "#fff3b0", "#ffb300"][i % 3] });
      if (isBurning() && sparks.length < 90) for (const b of balls)
        if (!b.rail && Math.random() < 0.35) sparks.push({ x: b.x + (Math.random() - 0.5) * 8, y: b.y + 4, life: 0.7 });
      balls = balls.filter((b) => b.y < H + 30);
      sparks = sparks.filter((s) => (s.life -= dt * 3.2) > 0);
      bossFx = bossFx.filter((f) => {
        f.t += dt;
        if (f.t >= f.dur && !f.hit) { // 命中魔王：爆發粒子 + 傷害數字
          f.hit = true;
          for (let i = 0; i < (f.weak ? 26 : 14); i++) {
            const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 220;
            confetti.push({ x: f.tx, y: f.ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
              rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12, life: 0.9,
              color: f.kind === "flame" ? ["#ff5722", "#ff9800", "#ffc107"][i % 3]
                : f.kind === "beam" ? ["#00e5ff", "#ffffff", "#69f0ae"][i % 3]
                : ["#ffd700", "#ff4081", "#ffffff"][i % 3] });
          }
          if (f.dmg > 0) floaters.push({ x: f.tx, y: f.ty - 30, text: "-" + f.dmg + (f.weak ? "!" : ""), life: 1.15, big: f.weak, bossDmg: true });
          shake = Math.max(shake, f.weak ? 7 : 4);
          return false;
        }
        return f.t < f.dur;
      });
      floaters = floaters.filter((f) => { f.y -= 42 * dt; return (f.life -= dt * 0.9) > 0; });
      pocketFlashes = pocketFlashes.filter((f) => (f.life -= dt * 2.4) > 0);
      confetti = confetti.filter((c) => {
        c.vy += 620 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
        return (c.life -= dt * 0.55) > 0 && c.y < H + 20;
      });
      if (feverTextT > 0) feverTextT -= dt;
      fxParts = fxParts.filter((f) => { f.x += f.vx * dt; f.y += f.vy * dt + Math.sin(performance.now() / 300 + f.ph) * 26 * dt; return f.x < W + 60; });
      if (mode === "fever") {
        feverRoundT += dt;
        if (feverRoundT > 10) { // 逾時自動進下一回合，絕不卡住
          feverRoundT = 0; feverRoundBalls = 0;
          if (--feverRounds <= 0) endFever(); else setModeLabel();
        }
      }
      if (spin) {
        spin.t += dt;
        spin.reels.forEach((r, i) => {
          const p = Math.min(1, spin.t / r.stopAt);
          if (p >= 1 && !r.stopped) { r.stopped = true; sfx.reelStop(); lightFlash = Math.max(lightFlash, 0.5); }
          // easeOutQuart：起步快、尾段慢；聽牌最後一輪尾段更拖，製造懸念
          const ease = (i === 2 && spin.reach)
            ? 1 - Math.pow(1 - p, 5)
            : 1 - Math.pow(1 - p, 4);
          reelPos[i] = r.from + (r.to - r.from) * ease;
        });
        if (spin.t >= spin.dur) finishSpin();
      } else {
        // 待機：三輪緩慢捲動（錯開速度），不凍結
        reelPos[0] += dt * 0.22; reelPos[1] += dt * 0.3; reelPos[2] += dt * 0.26;
      }
    }

    /* 液晶背景動畫：跳舞/火山/煙火/極光，強度分級 通常0.35<抽選1<聽牌2<Fever3 */
    const lcdIntensity = () => mode === "fever" || mode === "rush" ? 3 : (spin && spin.reach) ? 2 : spin ? 1 : 0.35;
    const prand = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    function drawLcdFx(now) {
      const kind = me ? me.lcdFx : "dance";
      if (!kind || kind === "none") return;
      const lv = lcdIntensity(), tsec = now / 1000;
      g.save();
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.clip();
      if (kind === "dance") { // 音符粒子上升搖擺
        const n = Math.round(6 + lv * 7);
        g.textAlign = "center";
        for (let i = 0; i < n; i++) {
          const cyc = (tsec * (0.14 + lv * 0.05) + prand(i + 3)) % 1;
          const x = LCD.x + 18 + prand(i + 11) * (LCD.w - 36) + Math.sin(tsec * 3 + i * 1.7) * 12;
          const y = LCD.y + LCD.h - 16 - cyc * (LCD.h - 30);
          g.globalAlpha = Math.sin(cyc * Math.PI) * (0.35 + lv * 0.2);
          g.font = (13 + prand(i + 7) * 12 + lv * 2) + "px sans-serif";
          g.fillStyle = ["#ffe74c", "#ff8ac2", "#7df9ff", "#b6ff7d"][i % 4];
          g.fillText(["♪", "♫", "♬", "♩"][i % 4], x, y);
        }
        g.globalAlpha = 1;
      } else if (kind === "volcano") { // 火山剪影 + 岩漿噴發
        const bx = W / 2, by = LCD.y + LCD.h;
        g.fillStyle = "rgba(38,16,10,.92)";
        g.beginPath();
        g.moveTo(bx - 105, by); g.lineTo(bx - 26, by - 74); g.lineTo(bx - 12, by - 66);
        g.lineTo(bx + 12, by - 66); g.lineTo(bx + 26, by - 74); g.lineTo(bx + 105, by);
        g.closePath(); g.fill();
        const lava = g.createRadialGradient(bx, by - 68, 2, bx, by - 68, 30 + lv * 10);
        lava.addColorStop(0, "rgba(255,220,120,.95)"); lava.addColorStop(0.5, "rgba(255,90,20,.75)"); lava.addColorStop(1, "rgba(255,60,0,0)");
        g.fillStyle = lava; g.beginPath(); g.arc(bx, by - 68, 30 + lv * 10, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(255,110,30,.85)"; g.lineWidth = 3; // 岩漿流
        for (const dir of [-1, 1]) { g.beginPath(); g.moveTo(bx + dir * 8, by - 66);
          g.quadraticCurveTo(bx + dir * 34, by - 40, bx + dir * (52 + Math.sin(tsec * 2 + dir) * 5), by - 4); g.stroke(); }
        const n = Math.round(8 + lv * 16); // 噴發粒子（拋物線）
        for (let i = 0; i < n; i++) {
          const cyc = (tsec * (0.5 + lv * 0.22) + prand(i + 21)) % 1;
          const vx = (prand(i + 31) - 0.5) * (70 + lv * 45), vy = -(120 + lv * 55 + prand(i + 41) * 70);
          const x = bx + vx * cyc, y = by - 68 + vy * cyc + 230 * cyc * cyc;
          g.globalAlpha = (1 - cyc) * 0.95;
          g.fillStyle = ["#ffd54d", "#ff7043", "#ff3d00", "#fff59d"][i % 4];
          g.beginPath(); g.arc(x, y, 2 + prand(i + 51) * 3.4, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
        if (lv >= 3) shake = Math.max(shake, 2.2); // Fever 火山震動
      } else if (kind === "fireworks") { // 煙火綻放
        const bursts = lv >= 2 ? 3 : 2;
        for (let bIdx = 0; bIdx < bursts; bIdx++) {
          const cyc = (tsec * (0.32 + lv * 0.1) + bIdx / bursts + prand(bIdx + 61)) % 1;
          const seed = Math.floor(tsec * (0.32 + lv * 0.1) + bIdx / bursts) * 10 + bIdx;
          const cx = LCD.x + 40 + prand(seed + 1) * (LCD.w - 80), cy = LCD.y + 34 + prand(seed + 2) * 74;
          const col = ["#ffd700", "#ff5aa2", "#4dd0ff", "#9dff57", "#c792ff"][Math.floor(prand(seed + 3) * 5)];
          const R = cyc * (34 + lv * 13);
          g.globalAlpha = Math.max(0, 1 - cyc) * (0.4 + lv * 0.2);
          g.strokeStyle = col; g.lineWidth = 2;
          for (let i = 0; i < 14; i++) {
            const a = i / 14 * Math.PI * 2;
            g.beginPath();
            g.moveTo(cx + Math.cos(a) * R * 0.72, cy + Math.sin(a) * R * 0.72 + cyc * cyc * 16);
            g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R + cyc * cyc * 22);
            g.stroke();
          }
        }
        g.globalAlpha = 1;
      } else if (kind === "aurora") { // 極光波浪帶
        for (let band = 0; band < 3; band++) {
          const hue = [150, 190, 275][band] + Math.sin(tsec * 0.4 + band) * 22;
          g.fillStyle = `hsla(${hue} 95% 65% / ${0.10 + lv * 0.055})`;
          g.beginPath();
          for (let x = 0; x <= LCD.w; x += 6) {
            const y = LCD.y + 26 + band * 24 + Math.sin(x / 34 + tsec * (0.7 + lv * 0.35) + band * 1.9) * (11 + lv * 4);
            x === 0 ? g.moveTo(LCD.x + x, y) : g.lineTo(LCD.x + x, y);
          }
          for (let x = LCD.w; x >= 0; x -= 6)
            g.lineTo(LCD.x + x, LCD.y + 58 + band * 24 + Math.sin(x / 34 + tsec * (0.7 + lv * 0.35) + band * 1.9) * (11 + lv * 4));
          g.closePath(); g.fill();
        }
      }
      g.restore();
    }

    /* 中間角色：可更換，暴龍會持續咆哮（縮放+震動+聲波+吼字） */
    const CHARACTERS = {
      trex: { emoji: "🦖", roarKey: "roarTrex", roars: true },
      dragon: { emoji: "🐉", roarKey: "roarDragon", roars: true },
      cat: { emoji: "🐱", roarKey: "roarCat", roars: false },
      robot: { emoji: "🤖", roarKey: "roarRobot", roars: false },
      bubble: { emoji: "🫧", roarKey: "", roars: false },
    };
    function drawCharAtkFx2d(atk) { // 命中階段的平面特效（座標為角色中心）
      const st = atk.strike, kind = atk.kind;
      g.save();
      if (kind === "dragon") { // 火焰粒子噴射錐
        for (let i = 0; i < 26; i++) {
          const life = (atk.p * 2.2 + (i * 0.618) % 1) % 1;
          const x = 24 + life * 95 * st, y = -4 + Math.sin(i * 39.7) * life * 26 - life * life * 18;
          g.globalAlpha = (1 - life) * 0.9 * st;
          g.fillStyle = i % 3 ? "#ff7a1a" : "#ffe98a";
          g.beginPath(); g.arc(x, y, 3 + life * 9, 0, 6.29); g.fill();
        }
      } else if (kind === "cat") { // 爪子伸出揮擊 + 金幣
        const sw = -atk.wind * 0.9 + st * 1.6;
        g.translate(34, -6); g.rotate(sw);
        g.fillStyle = "#fff3d6"; g.fillRect(-6, -52, 13, 52);
        g.fillStyle = "#ff9ec4"; g.beginPath(); g.arc(0, -56, 15, 0, 6.29); g.fill();
        for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(i * 11, -70, 5.5, 0, 6.29); g.fill(); }
        g.rotate(-sw); g.translate(-34, 6);
        g.fillStyle = "#ffd94d";
        for (let i = 0; i < 14; i++) {
          const life = (atk.p * 1.6 + (i * 0.37) % 1) % 1;
          g.globalAlpha = (1 - life) * st;
          g.beginPath(); g.arc(-50 + (i * 53) % 100, -58 + life * 105, 5, 0, 6.29); g.fill();
        }
      } else if (kind === "trex") { // 咆哮衝擊波環
        for (let i = 0; i < 3; i++) {
          const life = Math.min(1, atk.p * 1.9 - i * 0.18);
          if (life <= 0) continue;
          g.globalAlpha = (1 - life) * 0.85 * st;
          g.strokeStyle = "#ffd75e"; g.lineWidth = 4 - i;
          g.beginPath(); g.arc(16, -4, 22 + life * 88, -0.85, 0.85); g.stroke();
          g.beginPath(); g.arc(-16, -4, 22 + life * 88, Math.PI - 0.85, Math.PI + 0.85); g.stroke();
        }
      } else if (kind === "robot") { // 雷射束 + 手臂平面擺動
        g.globalAlpha = 0.9 * st; g.lineCap = "round";
        for (const ex of [-13, 13]) {
          g.strokeStyle = "#ff2ea6"; g.lineWidth = 5;
          g.beginPath(); g.moveTo(ex, -14); g.lineTo(ex * 3.4, 34 + st * 26); g.stroke();
          g.strokeStyle = "#ffe3f4"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(ex, -14); g.lineTo(ex * 3.4, 34 + st * 26); g.stroke();
        }
        g.globalAlpha = st;
        g.translate(-36, 8); g.rotate(atk.wind * 0.8 - st * 1.5);
        g.fillStyle = "#b0bec5"; g.fillRect(-6, 0, 12, 44);
        g.fillStyle = "#18c8f0"; g.beginPath(); g.arc(0, 50, 11, 0, 6.29); g.fill();
      } else if (kind === "bubble") { // 分裂小泡彈跳
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * 6.29, rr = 26 + st * 46;
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.8 - Math.abs(Math.sin(atk.p * 9 + i)) * 14 * st;
          g.globalAlpha = 0.75 * st;
          g.fillStyle = "rgba(160,225,255,.55)"; g.strokeStyle = "#dff6ff"; g.lineWidth = 1.6;
          g.beginPath(); g.arc(x, y, 6 + (i % 3) * 3.5, 0, 6.29); g.fill(); g.stroke();
        }
      }
      g.restore(); g.globalAlpha = 1;
    }
    function drawCharacter(now) {
      const ch = CHARACTERS[(me && me.character) || "trex"] || CHARACTERS.trex;
      const excited = spin && spin.reach || mode === "fever" || mode === "rush" || expLevel() >= 2;
      const roarCycle = (now % 2400) / 2400;
      const roaring = ch.roars && (excited || roarCycle < 0.32);
      const lvl = (!me || me.yakumono !== false) ? expLevel() : 0; // 役物動作強度對應期待度
      const dancing = me && me.lcdFx === "dance" && lcdIntensity() >= 1;
      const danceAmp = dancing ? lcdIntensity() : 0;
      const cx = W / 2 + (dancing ? Math.sin(now / 190) * 13 * danceAmp * 0.55 : 0);
      const cy = LCD.y + 50 + Math.sin(now / 380) * 3 - lvl * 3
        - (dancing ? Math.abs(Math.sin(now / 190)) * 9 * danceAmp * 0.6 : 0);
      const atk = charAtkPose(now);
      const atkOn = atk && atk.kind === ((me && me.character) || "trex") ? atk : null;
      g.save();
      g.translate(cx, cy);
      if (atkOn) { // 攻擊曲線：蓄力後縮壓扁 → 命中前衝拉長 → 收招（2D sprite/emoji 同步）
        const L = atkOn.lunge * (0.7 + atkOn.power * 0.3);
        g.translate(L * 14, atkOn.wind * 5 - atkOn.strike * 7);
        g.rotate(-atkOn.wind * 0.10 + atkOn.strike * 0.14);
        g.scale(1 + atkOn.squash + atkOn.strike * 0.10, 1 - atkOn.squash + atkOn.strike * 0.06);
      }
      if (dancing) g.rotate(Math.sin(now / 190) * 0.14 * danceAmp * 0.6);
      if (lvl > 0) { const sc = 1 + lvl * 0.13 + Math.sin(now / 90) * 0.03 * lvl; g.scale(sc, sc); }
      if (roaring) {
        const pulse = 1 + Math.sin(now / 55) * 0.07;
        g.scale(pulse, pulse);
        g.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3);
        // 聲波
        g.strokeStyle = "rgba(255,231,76,.9)"; g.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const r = 26 + ((now / 6 + i * 17) % 50);
          g.globalAlpha = Math.max(0, 1 - r / 110);
          g.beginPath(); g.arc(20, -6, r, -0.7, 0.7); g.stroke();
          g.beginPath(); g.arc(-20, -6, r, Math.PI - 0.7, Math.PI + 0.7); g.stroke();
        }
        g.globalAlpha = 1;
      }
      const bossSpriteImg = boss && boss.def.sprite ? bossImgs[boss.def.sprite] : null;
      const bossSpriteShown = !!(bossSpriteImg && bossSpriteImg.complete && bossSpriteImg.naturalWidth);
      if (!three) { // Three 可用時改由 3D 模型/sprite 平面呈現，避免重疊
        const kind2 = (me && me.character) || "trex";
        const img = bossSpriteShown ? bossSpriteImg
          : me && me.charStyle === "2d" ? spriteImgs[kind2] : null;
        if (img && img.complete && img.naturalWidth) { // 無 WebGL：11-20 魔王立繪 / 2D 動漫風
          const ih = bossSpriteShown ? 134 : 118, iw = ih * img.naturalWidth / img.naturalHeight;
          g.drawImage(img, -iw / 2, -ih / 2 + 8, iw, ih);
        } else {
          g.font = "50px sans-serif"; g.textAlign = "center";
          g.fillText(ch.emoji, 0, 18);
        }
      }
      if (!three && atkOn && atkOn.strike > 0.05) drawCharAtkFx2d(atkOn); // 無 WebGL：平面特效圖層
      if (roaring && ch.roarKey && !bossSpriteShown) { // 魔王立繪不喊後備角色的吼字
        g.font = "bold 16px sans-serif"; g.fillStyle = "#ffe74c";
        g.shadowColor = "#ff5722"; g.shadowBlur = 12;
        g.fillText(t(ch.roarKey), 0, -30);
        g.shadowBlur = 0;
      }
      g.restore();
    }

    /* 吃角子老虎機滾輪：三個直式窗格，數字條連續捲動（reelPos 位移驅動）
       窗格在液晶下半部（LCD.y+126 起），角色縮小在上方，互不遮擋 */
    const REEL = { w: 56, h: 96, cell: 32, gap: 64 }; // 每窗顯示 3 個數字（上/中讀線/下），cell=h/3
    function drawReels(now, theme) {
      const reelTop = LCD.y + LCD.h - 110; // 窗高 96，底部維持 LCD 下緣內 14px
      const housingW = REEL.gap * 2 + REEL.w + 20;
      const hx = W / 2 - housingW / 2, hy = reelTop - 7;
      g.save();
      // 舞台遮擋橫條：液晶下緣平台，讓角色下半身截斷看起來是站在舞台後（設計而非裁切）
      const stageY = hy - 13;
      const stage = g.createLinearGradient(0, stageY, 0, stageY + 16);
      stage.addColorStop(0, "#5a6c96"); stage.addColorStop(0.35, "#232f52"); stage.addColorStop(1, "#101830");
      g.fillStyle = stage;
      g.beginPath();
      g.moveTo(LCD.x + 6, stageY + 16); g.lineTo(LCD.x + 26, stageY);
      g.lineTo(LCD.x + LCD.w - 26, stageY); g.lineTo(LCD.x + LCD.w - 6, stageY + 16);
      g.closePath(); g.fill();
      g.strokeStyle = theme.accent; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(LCD.x + 26, stageY); g.lineTo(LCD.x + LCD.w - 26, stageY); g.stroke();
      for (let i = 0; i < 9; i++) { // 舞台前緣燈點
        g.fillStyle = i % 2 ? theme.accent : "#ffe74c";
        g.beginPath(); g.arc(LCD.x + 34 + i * (LCD.w - 68) / 8, stageY + 9, 2.4, 0, Math.PI * 2); g.fill();
      }
      // 外殼：深色金屬框 + 投影
      g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 14; g.shadowOffsetY = 4;
      const shell = g.createLinearGradient(hx, hy, hx, hy + REEL.h + 14);
      shell.addColorStop(0, "#4a5878"); shell.addColorStop(0.45, "#141c33"); shell.addColorStop(1, "#2c3a5c");
      g.fillStyle = shell;
      g.beginPath(); g.roundRect(hx, hy, housingW, REEL.h + 14, 14); g.fill();
      g.shadowBlur = 0; g.shadowOffsetY = 0;
      g.strokeStyle = theme.accent; g.lineWidth = 2;
      g.beginPath(); g.roundRect(hx, hy, housingW, REEL.h + 14, 14); g.stroke();
      // 外殼螺絲
      for (const [sx, sy] of [[hx + 9, hy + 9], [hx + housingW - 9, hy + 9],
                              [hx + 9, hy + REEL.h + 5], [hx + housingW - 9, hy + REEL.h + 5]]) {
        const sg = g.createRadialGradient(sx - 1, sy - 1, 0.5, sx, sy, 4);
        sg.addColorStop(0, "#fff"); sg.addColorStop(1, "#4a5568");
        g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 3.4, 0, Math.PI * 2); g.fill();
      }
      const centerY = reelTop + REEL.h / 2;
      for (let i = 0; i < 3; i++) {
        const cx = W / 2 + (i - 1) * REEL.gap;
        const x = cx - REEL.w / 2;
        // 窗格底：米白數字條 + 圓柱弧面明暗（左右暗、中間亮）
        g.save();
        g.beginPath(); g.roundRect(x, reelTop, REEL.w, REEL.h, 9); g.clip();
        const strip = g.createLinearGradient(x, 0, x + REEL.w, 0);
        strip.addColorStop(0, "#cfc4a8"); strip.addColorStop(0.22, "#fffdf4");
        strip.addColorStop(0.5, "#ffffff"); strip.addColorStop(0.78, "#fff6e0");
        strip.addColorStop(1, "#c9bb9c");
        g.fillStyle = strip; g.fillRect(x, reelTop, REEL.w, REEL.h);
        // 數字條：連續位移捲動，中央格為讀取數字
        const pos = reelPos[i], base = Math.floor(pos), frac = pos - base;
        g.textAlign = "center"; g.textBaseline = "middle";
        for (let k = -2; k <= 2; k++) {
          const d = ((base + k) % 9 + 9) % 9 + 1;
          const y = centerY + (k + frac) * REEL.cell;
          g.font = "bold 27px sans-serif";
          g.fillStyle = d === 7 ? "#d32f2f" : "#1a2a6b";
          g.fillText(String(d), cx, y + 1);
          // 格線
          g.strokeStyle = "rgba(90,80,60,.35)"; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x + 3, y + REEL.cell / 2); g.lineTo(x + REEL.w - 3, y + REEL.cell / 2); g.stroke();
        }
        // 上下漸層遮罩（滾輪弧面陰影）
        const mask = g.createLinearGradient(0, reelTop, 0, reelTop + REEL.h);
        mask.addColorStop(0, "rgba(10,8,20,.5)"); mask.addColorStop(0.2, "rgba(10,8,20,0)");
        mask.addColorStop(0.8, "rgba(10,8,20,0)"); mask.addColorStop(1, "rgba(10,8,20,.5)");
        g.fillStyle = mask; g.fillRect(x, reelTop, REEL.w, REEL.h);
        // 玻璃反光斜紋
        g.fillStyle = "rgba(255,255,255,.16)";
        g.beginPath();
        g.moveTo(x + 8, reelTop + REEL.h); g.lineTo(x + 26, reelTop);
        g.lineTo(x + 38, reelTop); g.lineTo(x + 20, reelTop + REEL.h);
        g.closePath(); g.fill();
        g.restore();
        // 窗格金屬邊框 + 內陰影
        const frame = g.createLinearGradient(x, reelTop, x, reelTop + REEL.h);
        frame.addColorStop(0, "#e8edf2"); frame.addColorStop(0.5, "#7d8aa0"); frame.addColorStop(1, "#dbe2ea");
        g.strokeStyle = frame; g.lineWidth = 3;
        g.beginPath(); g.roundRect(x, reelTop, REEL.w, REEL.h, 9); g.stroke();
        g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(x + 2.5, reelTop + 2.5, REEL.w - 5, REEL.h - 5, 7); g.stroke();
      }
      // 中央讀取線 + 兩側三角指示
      g.strokeStyle = "rgba(229,57,53,.85)"; g.lineWidth = 2;
      g.shadowColor = "#e53935"; g.shadowBlur = 6;
      g.beginPath(); g.moveTo(hx + 6, centerY); g.lineTo(hx + housingW - 6, centerY); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = "#e53935";
      for (const dir of [-1, 1]) {
        const tx = W / 2 + dir * (housingW / 2 - 2);
        g.beginPath();
        g.moveTo(tx, centerY); g.lineTo(tx - dir * 11, centerY - 7); g.lineTo(tx - dir * 11, centerY + 7);
        g.closePath(); g.fill();
      }
      g.restore();
      g.textBaseline = "alphabetic";
    }

    // 前置 overlay 只畫魔王扣血數字（一般黃字 / 弱點紅色大字），樣式與盤面浮動字一致
    function drawBossDmgOverlay() {
      dmgCtx.clearRect(0, 0, W, H);
      dmgCtx.textAlign = "center";
      for (const f of floaters) {
        if (!f.bossDmg) continue;
        dmgCtx.font = f.big ? "900 30px sans-serif" : "bold 19px sans-serif";
        dmgCtx.globalAlpha = Math.max(0, Math.min(1, f.life));
        dmgCtx.lineWidth = 5; dmgCtx.strokeStyle = "rgba(20,8,0,.9)";
        dmgCtx.strokeText(f.text, f.x, f.y);
        dmgCtx.fillStyle = f.big ? "#ff5252" : "#ffe74c";
        dmgCtx.shadowColor = "#ff9100"; dmgCtx.shadowBlur = 10;
        dmgCtx.fillText(f.text, f.x, f.y);
        dmgCtx.shadowBlur = 0;
      }
      dmgCtx.globalAlpha = 1;
    }

    /* ---------- 繪圖：機台外觀 ---------- */
    function draw(now) {
      const theme = themeOf(); // 闖關套魔王色盤
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; // 防上一幀出錯時 transform 洩漏累積成巢狀小機台
      g.save();
      if (shake > 0) {
        g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.88; if (shake < 0.4) shake = 0;
      }
      // 機台框體
      const frame = g.createLinearGradient(0, 0, W, H);
      frame.addColorStop(0, theme.bg[1]); frame.addColorStop(0.5, theme.bg[0]); frame.addColorStop(1, theme.bg[2]);
      g.fillStyle = frame; g.fillRect(-20, -20, W + 40, H + 40);
      if (me && me.theme === "custom" && customImg && me.bgStyle === "classic") {
        g.save();
        g.filter = `blur(${me.blur}px) brightness(${1 - me.dark / 100})`;
        const s = Math.max(W / customImg.width, H / customImg.height);
        g.drawImage(customImg, (W - customImg.width * s) / 2, (H - customImg.height * s) / 2,
          customImg.width * s, customImg.height * s);
        g.restore();
      }
      // 頂部燈飾拱門（追逐閃爍，Fever 彩虹、聽牌粉紅）
      {
        const feverTop = mode === "fever" || mode === "rush";
        const reachTop = !!(spin && spin.reach);
        for (let i = 0; i < 11; i++) {
          const x = 36 + i * ((W - 72) / 10), y = 26 + Math.sin(i / 10 * Math.PI) * -8;
          const chase = 0.5 + 0.5 * Math.sin(now / (feverTop ? 70 : 150) - i * 0.9);
          g.beginPath(); g.arc(x, y + 8, 6 + chase * 2.2, 0, Math.PI * 2);
          g.fillStyle = feverTop ? `hsl(${(now / 6 + i * 33) % 360} 100% 62%)`
            : reachTop ? (chase > 0.5 ? "#ff2ea6" : "#ffe74c")
            : (chase > 0.5 ? theme.accent : theme.neon2);
          g.globalAlpha = 0.55 + chase * 0.45;
          g.shadowColor = g.fillStyle; g.shadowBlur = 6 + chase * 16 + lightFlash * 12;
          g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
        }
      }
      // 盤面背景：深色漸層 + 旋轉放射光束 + 霓虹光暈 + 星塵 + 金屬掃光
      // 顏色隨模式變化：通常冷藍紫（主題色）、聽牌粉紅脈衝、Fever 彩虹
      const reachNow = !!(spin && spin.reach);
      const feverNow = mode === "fever" || mode === "rush";
      const raySpeed = feverNow ? 0.00045 : reachNow ? 0.00022 : 0.00007;
      const rayHue = feverNow ? (now / 14) % 360 : reachNow ? 328 : null;
      const bgStyle = me ? me.bgStyle : "classic";
      if (bgStyle === "3d") { // 面板挖空透出後方 3D 場景（board 材質 transparent）
        g.save(); g.globalCompositeOperation = "destination-out";
        shapePath(g); g.fill(); g.restore();
      }
      const panel = g.createRadialGradient(W/2, 300, 40, W/2, 380, 540);
      if (bgStyle === "3d") { // 半透明壓暗，3D 場景透出但釘/球仍可讀
        panel.addColorStop(0, "rgba(16,22,48,.10)"); panel.addColorStop(0.5, "rgba(10,14,36,.16)");
        panel.addColorStop(1, "rgba(4,6,18,.30)");
        g.save(); shapePath(g); g.clip();
        g.fillStyle = panel; g.fillRect(14, 76, W - 28, H - 110); g.restore();
      } else if (bgStyle === "2d" && bgImgs[me.theme] && bgImgs[me.theme].complete && bgImgs[me.theme].naturalWidth) {
        // 動漫背景 cover 面板，scale 1.08 視差漂移；Fever 加速+彩虹色罩
        const img = bgImgs[me.theme];
        const drift = feverNow ? 2.6 : 1;
        const sc = Math.max((W - 28) / img.naturalWidth, (H - 110) / img.naturalHeight) * 1.08;
        const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
        const dx = W / 2 - dw / 2 + Math.sin(now / (5200 / drift)) * 13;
        const dy = 76 + (H - 110) / 2 - dh / 2 + Math.cos(now / (6800 / drift)) * 17;
        g.save(); shapePath(g); g.clip();
        g.drawImage(img, dx, dy, dw, dh);
        g.fillStyle = feverNow ? `hsla(${(now / 14) % 360} 90% 55% / .10)` : "rgba(4,6,16,.12)";
        g.fillRect(14, 76, W - 28, H - 110); // 壓暗保釘/球可讀性
        g.restore();
      } else {
        const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16);
          return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
        panel.addColorStop(0, hexA(theme.bg[1], .62)); panel.addColorStop(0.5, hexA(theme.bg[0], .72));
        panel.addColorStop(1, "rgba(10,14,30,.82)");
        g.save(); shapePath(g); g.clip();
        g.fillStyle = panel; g.fillRect(14, 76, W - 28, H - 110); g.restore();
      }
      if (boss) { // 魔王色調罩：場景辨識 + 護盾/封印狀態提示
        g.save(); shapePath(g); g.clip();
        g.globalAlpha = 0.14; g.fillStyle = boss.def.tint;
        g.fillRect(14, 76, W - 28, H - 110); g.globalAlpha = 1;
        drawBossAmbience(now);
        if (performance.now() < boss.shieldUntil) {
          g.strokeStyle = "rgba(120,220,255,.8)"; g.lineWidth = 5;
          g.beginPath(); g.arc(W / 2, 250, 150, 0, Math.PI * 2); g.stroke();
        }
        g.restore();
      }
      g.save();
      shapePath(g); g.clip(); // 盤面外形遮罩（墓碑/正圓/切角/尖頂）
      // 放射光束（以液晶為中心旋轉，Fever 加速）
      g.save();
      g.translate(W / 2, 244);
      g.rotate(now * raySpeed);
      const rayAlpha = (feverNow ? 0.16 : reachNow ? 0.13 + Math.sin(now / 130) * 0.06 : 0.07)
        + lightFlash * 0.12;
      for (let i = 0; i < 18; i++) {
        g.rotate(Math.PI / 9);
        const rg = g.createLinearGradient(0, 0, 560, 0);
        const col = rayHue !== null ? `hsla(${(rayHue + i * 14) % 360} 100% 64% / ${rayAlpha})`
                                     : theme.neon + "22";
        rg.addColorStop(0, col); rg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = rg;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(560, -26); g.lineTo(560, 26); g.closePath(); g.fill();
      }
      g.restore();
      // 漂移霓虹光暈（兩團主題色光暈緩慢游移，聽牌轉粉、Fever 彩虹）
      for (let i = 0; i < 3; i++) {
        const gx = W / 2 + Math.sin(now / (2600 + i * 900) + i * 2.2) * 165;
        const gy = 250 + Math.cos(now / (3100 + i * 700) + i * 1.7) * 230;
        const gr = 150 + i * 55;
        const glowC = feverNow ? `hsla(${(now / 12 + i * 120) % 360} 100% 60% / .20)`
          : reachNow ? "rgba(255,46,166,.20)"
          : [theme.neon + "2e", theme.neon2 + "26", theme.accent + "1c"][i];
        const gg = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
        gg.addColorStop(0, glowC); gg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gg; g.fillRect(14, 76, W - 28, H - 110);
      }
      // 菱格金屬暗紋
      g.strokeStyle = "rgba(255,255,255,.04)"; g.lineWidth = 1;
      for (let i = -20; i < 40; i++) {
        g.beginPath(); g.moveTo(i * 28, 76); g.lineTo(i * 28 + 300, H - 34); g.stroke();
        g.beginPath(); g.moveTo(i * 28, 76); g.lineTo(i * 28 - 300, H - 34); g.stroke();
      }
      // 裝飾光環（脈衝）
      for (const [rx, ry, rr] of [[W/2, 212, 196],[W/2, 212, 168],[84, 520, 90],[396, 520, 90]]) {
        g.strokeStyle = reachNow ? "#ff2ea6" : theme.neon;
        g.globalAlpha = 0.12 + Math.sin(now / 650 + rr) * 0.05 + lightFlash * 0.18;
        g.lineWidth = 10;
        g.beginPath(); g.arc(rx, ry, rr, 0, Math.PI * 2); g.stroke();
        g.globalAlpha = 1;
      }
      // 漂浮星塵（確定性偽隨機，向上漂移閃爍）
      for (let i = 0; i < 70; i++) {
        const sx = 20 + ((i * 137.5) % (W - 40));
        const sy = 76 + (((i * 89.3) - now * (0.008 + (i % 5) * 0.004)) % (H - 120) + (H - 120)) % (H - 120);
        g.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(now / 480 + i * 1.7));
        g.fillStyle = feverNow ? `hsl(${(now / 10 + i * 37) % 360} 100% 72%)` : "#cfeaff";
        g.beginPath(); g.arc(sx, sy, i % 7 === 0 ? 2.1 : 1.2, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      // 金屬掃光帶（斜向高光緩慢掃過盤面）
      const sweepX = ((now * (feverNow ? 0.22 : 0.07)) % (W + 420)) - 210;
      const sweep = g.createLinearGradient(sweepX - 90, 0, sweepX + 90, 0);
      sweep.addColorStop(0, "rgba(255,255,255,0)");
      sweep.addColorStop(0.5, `rgba(255,255,255,${0.05 + lightFlash * 0.08})`);
      sweep.addColorStop(1, "rgba(255,255,255,0)");
      g.save();
      g.translate(W / 2, H / 2); g.rotate(-0.42); g.translate(-W / 2, -H / 2);
      g.fillStyle = sweep; g.fillRect(-160, -160, W + 320, H + 320);
      g.restore();
      const vig = g.createRadialGradient(W/2, 380, 240, W/2, 380, 560);
      vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,.20)");
      g.fillStyle = vig; g.fillRect(14, 76, W - 28, H - 110);
      g.restore();
      // 立體金屬外框
      const metal = g.createLinearGradient(0, 0, W, H);
      metal.addColorStop(0, "#8d99ae"); metal.addColorStop(0.25, "#e8edf2");
      metal.addColorStop(0.5, "#5c677d"); metal.addColorStop(0.75, "#dbe2ea"); metal.addColorStop(1, "#7d8597");
      g.fillStyle = "rgba(2,4,10,.30)"; // 外形外側輕壓暗（提亮：背景透出）
      g.beginPath(); g.rect(0, 40, W, H - 40); shapePath(g); g.fill("evenodd");
      g.strokeStyle = metal; g.lineWidth = 13;
      g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 18;
      shapePath(g); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = theme.neon; g.lineWidth = 2.5;
      g.shadowColor = theme.neon; g.shadowBlur = 10;
      shapePath(g); g.stroke();
      g.shadowBlur = 0;
      // 螺絲
      for (const [sx, sy] of [[18,80],[W-18,80],[18,H-38],[W-18,H-38]]) {
        const sg = g.createRadialGradient(sx-1.5, sy-1.5, 0.5, sx, sy, 5);
        sg.addColorStop(0, "#fff"); sg.addColorStop(1, "#4a5568");
        g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 4.5, 0, Math.PI*2); g.fill();
        g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(sx-3, sy); g.lineTo(sx+3, sy); g.stroke();
      }
      // 左右跑馬燈 LED 燈條（追逐波，聽牌粉紅脈衝）
      const feverLights = mode === "fever" || mode === "rush";
      const reachLights = !!(spin && spin.reach);
      for (let i = 0; i < 22; i++) {
        const y = 96 + i * ((H - 150) / 21);
        for (const x of [9, W - 9]) {
          const hue = feverLights ? (now / 4 + i * 24) % 360 : null;
          const chase = 0.5 + 0.5 * Math.sin(now / (feverLights ? 60 : reachLights ? 110 : 260) - i * 0.85);
          g.beginPath(); g.arc(x, y, 3.2 + chase * 1.6, 0, Math.PI * 2);
          g.fillStyle = feverLights ? `hsl(${hue} 100% 62%)` : reachLights ? "#ff2ea6" : theme.neon;
          g.globalAlpha = 0.35 + chase * 0.65;
          g.shadowColor = g.fillStyle; g.shadowBlur = 5 + chase * 13 + lightFlash * 10;
          g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
        }
      }
      // 盤面玻璃區
      g.strokeStyle = theme.neon; g.lineWidth = 3;
      g.shadowColor = theme.neon; g.shadowBlur = mode === "fever" ? 24 : 10;
      shapePath(g); g.stroke();
      g.shadowBlur = 0;
      // 右軌道與左通道（鏡像）
      // 金屬發射軌道：右直軌 + 頂部圓弧 + 頂部橫向通道（雙管 + 高光）
      for (const [off, col, lw] of [[-9,"#8b98ab",5],[9,"#8b98ab",5],[-9,"rgba(255,255,255,.9)",1.6],[9,"rgba(255,255,255,.55)",1.6]]) {
        g.strokeStyle = col; g.lineWidth = lw;
        g.beginPath();
        g.moveTo(RAIL.x + off, H - 40);
        g.lineTo(RAIL.x + off, RAIL.topY);
        g.arc(RAIL.cx, RAIL.cy, RAIL.r + off, 0, -Math.PI / 2, true);
        g.lineTo(58, RAIL.cy - RAIL.r - off);
        g.stroke();
      }
      // 通道末端擋板
      g.strokeStyle = "#8b98ab"; g.lineWidth = 5;
      g.beginPath(); g.moveTo(58, RAIL.cy - RAIL.r - 12); g.lineTo(58, RAIL.cy - RAIL.r + 12); g.stroke();
      g.strokeStyle = "rgba(220,235,245,.75)"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(46, 330); g.lineTo(46, ATTACKER.y); g.stroke();
      const plate = g.createLinearGradient(0, 38, 0, 72);
      plate.addColorStop(0, "#2a3550"); plate.addColorStop(0.5, "#0d1424"); plate.addColorStop(1, "#1c2740");
      g.fillStyle = plate;
      g.beginPath(); g.roundRect(W/2 - 128, 38, 256, 34, 17); g.fill();
      g.strokeStyle = theme.accent; g.lineWidth = 2; g.stroke();
      g.font = "bold 20px sans-serif"; g.textAlign = "center";
      g.lineWidth = 4; g.strokeStyle = "#000000"; g.strokeText(t("boardTitle"), W / 2, 62);
      g.fillStyle = "#ffd75e"; g.fillText(t("boardTitle"), W / 2, 62);
      { // 異形框體頂飾（原創：自家角色主題）— Three 可用時只用 3D topper，
        // 2D emoji 僅作無 WebGL 後備，避免雙重疊在標題牌（y38-72）上遮字；
        // 後備版縮小 0.62 並上移到 y≈18，整體下緣 ≤30，不碰標題牌。
        const tp = (me && me.topper) || "trex";
        if (tp !== "none" && !three) {
          const bob2 = Math.sin(now / 420) * 1.5, hot = expLevel() >= 2 && (!me || me.yakumono !== false);
          g.save(); g.translate(W / 2, 18 + bob2); g.scale(0.62, 0.62);
          g.shadowColor = hot ? "#ffd700" : theme.neon; g.shadowBlur = hot ? 24 : 10;
          g.font = (hot ? 40 : 34) + "px sans-serif"; g.textAlign = "center";
          g.fillText({ trex: "🦖", dragon: "🐉", cat: "🐱", robot: "🤖", bubble: "🫧" }[tp] || "🦖", 0, 12);
          g.shadowBlur = 0;
          g.fillStyle = theme.accent;
          if (tp === "dragon") for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 16, -14); g.lineTo(d * 30, -30); g.lineTo(d * 10, -26); g.closePath(); g.fill(); }
          if (tp === "cat") for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 10, -16); g.lineTo(d * 20, -32); g.lineTo(d * 26, -14); g.closePath(); g.fill(); }
          if (tp === "robot") { g.strokeStyle = theme.accent; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, -36); g.stroke(); g.beginPath(); g.arc(0, -40, 5 + Math.sin(now / 200) * 1.5, 0, Math.PI * 2); g.fill(); }
          if (tp === "bubble") for (let i = 0; i < 5; i++) { g.globalAlpha = 0.75; g.beginPath(); g.arc(-24 + i * 12, -22 - Math.sin(i / 4 * Math.PI) * 8, 6, 0, Math.PI * 2); g.fill(); }
          g.restore(); g.globalAlpha = 1;
        }
      }
      g.font = "bold 14px sans-serif"; g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.85)";
      g.strokeText(t("feverFull"), 82, 104); g.strokeText(t("normalShot"), W - 82, 104);
      g.fillStyle = mode !== "normal" ? theme.accent : "rgba(255,255,255,.55)";
      g.fillText(t("feverFull"), 82, 104);
      g.fillStyle = mode === "normal" ? theme.accent : "rgba(255,255,255,.55)";
      g.fillText(t("normalShot"), W - 82, 104);

      // 液晶演出畫面
      const lcdGrad = g.createLinearGradient(LCD.x, LCD.y, LCD.x, LCD.y + LCD.h);
      lcdGrad.addColorStop(0, "#2b4acb"); lcdGrad.addColorStop(0.55, "#16256e"); lcdGrad.addColorStop(1, "#0b1030");
      g.fillStyle = lcdGrad;
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.fill();
      g.save();
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.clip();
      // 液晶場景：光暈、星點、底部波浪
      const glow = g.createRadialGradient(W/2, LCD.y + 48, 8, W/2, LCD.y + 48, 130);
      glow.addColorStop(0, "rgba(255,240,180,.55)"); glow.addColorStop(1, "rgba(255,240,180,0)");
      g.fillStyle = glow; g.fillRect(LCD.x, LCD.y, LCD.w, LCD.h);
      g.fillStyle = "rgba(255,255,255,.8)";
      for (let i = 0; i < 26; i++) {
        const sx = LCD.x + ((i * 67) % LCD.w), sy = LCD.y + ((i * 41) % 150);
        g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(now / 600 + i));
        g.beginPath(); g.arc(sx, sy, 1.6, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      // LCD 放射光束（角色背後，模式變色）
      g.save();
      g.translate(W / 2, LCD.y + 62);
      g.rotate(now * (mode === "fever" || mode === "rush" ? 0.0006 : 0.00016));
      for (let i = 0; i < 12; i++) {
        g.rotate(Math.PI / 6);
        g.fillStyle = (mode === "fever" || mode === "rush")
          ? `hsla(${(now / 12 + i * 30) % 360} 100% 66% / .16)`
          : (spin && spin.reach) ? "rgba(255,46,166,.15)" : "rgba(120,200,255,.10)";
        g.beginPath(); g.moveTo(0, 0); g.lineTo(190, -17); g.lineTo(190, 17); g.closePath(); g.fill();
      }
      g.restore();
      g.fillStyle = "rgba(64,196,255,.35)";
      g.beginPath(); g.moveTo(LCD.x, LCD.y + LCD.h);
      for (let x = 0; x <= LCD.w; x += 8)
        g.lineTo(LCD.x + x, LCD.y + LCD.h - 22 + Math.sin(x / 26 + now / 420) * 7);
      g.lineTo(LCD.x + LCD.w, LCD.y + LCD.h); g.closePath(); g.fill();
      drawLcdFx(now);
      g.restore();
      // 液晶金屬邊框
      const lcdFrame = g.createLinearGradient(LCD.x, LCD.y, LCD.x + LCD.w, LCD.y + LCD.h);
      lcdFrame.addColorStop(0, "#eef3f8"); lcdFrame.addColorStop(0.5, theme.neon2); lcdFrame.addColorStop(1, "#7d8aa0");
      g.strokeStyle = lcdFrame; g.lineWidth = 5;
      g.beginPath(); g.roundRect(LCD.x, LCD.y, LCD.w, LCD.h, 16); g.stroke();
      // 中央役物（金色分流器）
      const orn = g.createRadialGradient(W/2 - 5, 112, 2, W/2, 118, 17);
      orn.addColorStop(0, "#fff8d6"); orn.addColorStop(0.55, "#ffd700"); orn.addColorStop(1, "#b8860b");
      g.fillStyle = orn;
      g.shadowColor = "#ffd700"; g.shadowBlur = 4;
      g.beginPath(); g.arc(W/2, 118, 9.5, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = "#7b4d00"; g.font = "bold 10px sans-serif";
      g.fillText("★", W/2, 122);
      drawCharacter(now);
      drawReels(now, theme);
      g.fillStyle = "#ffe74c";
      g.font = "bold " + (lcdMsg.length > 24 ? 12.5 : lcdMsg.length > 17 ? 14 : 16) + "px sans-serif";
      g.fillText(lcdMsg, W / 2, LCD.y + 214);
      // 保留玉燈
      for (let i = 0; i < 4; i++) {
        g.beginPath(); g.arc(W / 2 - 45 + i * 30, LCD.y + LCD.h + 20, 9, 0, Math.PI * 2);
        const hc = i < holds.length ? (HOLD_COLORS[dispHoldColor(holds[i].holdColor)] || theme.accent) : null;
        g.fillStyle = hc || "rgba(255,255,255,.18)";
        g.shadowColor = hc || theme.accent; g.shadowBlur = hc ? (["gold","red"].includes(dispHoldColor(holds[i].holdColor)) ? 20 : 12) : 0;
        g.fill(); g.shadowBlur = 0;
      }
      g.fillStyle = "rgba(255,255,255,.65)"; g.font = "11px sans-serif";
      g.fillText(t("hold"), W / 2 + 78, LCD.y + LCD.h + 24);

      // 釘子：徑向漸層 + 投影的立體金屬釘（sprite 快取）
      if (!draw._pinSprite || draw._pinColor !== theme.pin) {
        const c = document.createElement("canvas"); c.width = c.height = 16;
        const cg = c.getContext("2d");
        cg.fillStyle = "rgba(0,0,0,.35)";
        cg.beginPath(); cg.ellipse(9, 10, 4.4, 3.4, 0, 0, Math.PI * 2); cg.fill();
        const pg = cg.createRadialGradient(6, 6, 0.5, 8, 8, 5);
        pg.addColorStop(0, "#ffffff"); pg.addColorStop(0.45, theme.pin); pg.addColorStop(1, "#3d4756");
        cg.fillStyle = pg;
        cg.beginPath(); cg.arc(8, 8, 4.2, 0, Math.PI * 2); cg.fill();
        cg.strokeStyle = "rgba(255,255,255,.85)"; cg.lineWidth = 1.1;
        cg.beginPath(); cg.arc(8, 8, 4.2, 0, Math.PI * 2); cg.stroke();
        cg.fillStyle = "rgba(255,255,255,.95)";
        cg.beginPath(); cg.arc(6.4, 6.2, 1.3, 0, Math.PI * 2); cg.fill();
        draw._pinSprite = c; draw._pinColor = theme.pin;
      }
      for (const pin of pins) g.drawImage(draw._pinSprite, pin.x - 8, pin.y - 8);
      // ワープ入口 + ステージ舞台（液晶下方斜面）
      if (warpGate) {
        g.strokeStyle = theme.accent; g.lineWidth = 3;
        g.shadowColor = theme.accent; g.shadowBlur = 12;
        g.beginPath(); g.arc(warpGate.x, warpGate.y, 15, 0, Math.PI * 2); g.stroke();
        g.shadowBlur = 0;
        g.fillStyle = theme.accent; g.font = "bold 10px sans-serif";
        g.fillText(t("warp"), warpGate.x, warpGate.y + 30);
      }
      g.strokeStyle = "rgba(220,235,245,.55)"; g.lineWidth = 4;
      g.beginPath(); g.moveTo(W / 2 - 92, 398); g.quadraticCurveTo(W / 2, 414, W / 2 + 92, 398); g.stroke();
      // 風車
      for (const wm of windmills) {
        g.save(); g.translate(wm.x, wm.y); g.rotate(wm.a);
        g.fillStyle = theme.neon2;
        for (let i = 0; i < 4; i++) {
          g.rotate(Math.PI / 2);
          g.beginPath(); g.ellipse(13, 0, 13, 6, 0, 0, Math.PI * 2); g.fill();
        }
        g.restore();
        g.beginPath(); g.arc(wm.x, wm.y, 5, 0, Math.PI * 2);
        g.fillStyle = "#fff"; g.fill();
      }
      // 火花
      for (const s of sparks) {
        g.globalAlpha = s.life; g.fillStyle = theme.accent;
        g.beginPath(); g.arc(s.x, s.y, 6 * s.life + 2, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;

      // 啟動口（ヘソ）
      const hesoGrad = g.createLinearGradient(0, HESO.y, 0, HESO.y + 24);
      hesoGrad.addColorStop(0, "#ffe082"); hesoGrad.addColorStop(0.5, theme.neon2); hesoGrad.addColorStop(1, "#8e24aa");
      g.fillStyle = hesoGrad; g.strokeStyle = theme.accent; g.lineWidth = 2;
      g.shadowColor = theme.neon2; g.shadowBlur = 12;
      g.beginPath(); g.roundRect(HESO.x - HESO.w / 2, HESO.y, HESO.w, 24, 8); g.fill(); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = "rgba(0,0,0,.55)";
      g.beginPath(); g.ellipse(HESO.x, HESO.y + 9, 11, 5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.font = "bold 12px sans-serif";
      g.fillText(t("heso"), HESO.x, HESO.y + 40);
      // 鬱金香（チューリップ）
      const tulipOpen = (mode === "rush" || mode === "jitan") || Math.sin(now / 1400) > diff().tulipThr;
      for (const tu of tulips) {
        const w = (mode === "rush" || mode === "jitan") ? diff().tulipW[1] + 10
                : tulipOpen ? diff().tulipW[1] : diff().tulipW[0];
        g.strokeStyle = theme.accent; g.lineWidth = 4;
        g.beginPath();
        g.moveTo(tu.x - w / 2, tu.y - 12); g.lineTo(tu.x - 12, tu.y + 14);
        g.lineTo(tu.x + 12, tu.y + 14); g.lineTo(tu.x + w / 2, tu.y - 12);
        g.stroke();
        g.fillStyle = "rgba(255,255,255,.7)"; g.font = "11px sans-serif";
        g.fillText(tu.x < W / 2 ? t("denchu") : "🌷+2", tu.x, tu.y + 34);
      }
      // 一般入賞口
      for (const p of generalPockets) {
        const pg2 = g.createLinearGradient(0, p.y, 0, p.y + 24);
        pg2.addColorStop(0, "rgba(70,90,120,.9)"); pg2.addColorStop(1, "rgba(8,12,24,.95)");
        g.fillStyle = pg2; g.strokeStyle = theme.neon; g.lineWidth = 2;
        g.beginPath(); g.roundRect(p.x - p.w * diff().pocketScale / 2, p.y, p.w * diff().pocketScale, 24, 8); g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.font = "bold 12px sans-serif";
        g.fillText("+" + p.pay, p.x, p.y + 16);
      }
      // 大入賞口（アタッカー）
      const atkOpen = mode === "fever";
      g.fillStyle = atkOpen ? theme.accent : "rgba(0,0,0,.55)";
      g.strokeStyle = atkOpen ? "#fff" : "rgba(255,255,255,.35)"; g.lineWidth = 3;
      g.shadowColor = theme.accent; g.shadowBlur = atkOpen ? 22 : 0;
      g.beginPath(); g.roundRect(ATTACKER.x - ATTACKER.w / 2, ATTACKER.y, ATTACKER.w, 30, 10);
      g.fill(); g.stroke(); g.shadowBlur = 0;
      g.fillStyle = atkOpen ? "#7b1fa2" : "rgba(255,255,255,.6)";
      g.font = "bold 14px sans-serif";
      g.font = "bold " + (LANG === "en" ? 12 : 14) + "px sans-serif";
      g.fillText(atkOpen ? t("attacker") + " +8" : t("attacker"), ATTACKER.x, ATTACKER.y + 20);
      g.fillStyle = "rgba(255,255,255,.5)"; g.font = "11px sans-serif";
      g.fillText(t("out"), 360, H - 12);

      // 洞口閃光圈
      for (const f of pocketFlashes) {
        g.globalAlpha = f.life;
        g.strokeStyle = theme.accent; g.lineWidth = 3;
        g.shadowColor = theme.accent; g.shadowBlur = 16;
        g.beginPath(); g.arc(f.x, f.y, 12 + (1 - f.life) * 30, 0, Math.PI * 2); g.stroke();
        g.shadowBlur = 0;
      }
      g.globalAlpha = 1;
      // Fever 大入賞口指引箭頭
      if (mode === "fever") {
        const bob = Math.sin(now / 180) * 6;
        g.fillStyle = theme.accent; g.font = "bold 26px sans-serif";
        g.shadowColor = theme.accent; g.shadowBlur = 14;
        g.fillText("▼", ATTACKER.x, ATTACKER.y - 26 + bob);
        g.fillText("▼", ATTACKER.x - 44, ATTACKER.y - 26 - bob);
        g.fillText("▼", ATTACKER.x + 44, ATTACKER.y - 26 - bob);
        g.shadowBlur = 0;
      }
      if (wingMode) { // 真羽根：羽根開合 + 中央 V 入賞口
        const open = 0.5 + 0.5 * Math.sin(now / 620);
        for (const dir of [-1, 1]) {
          g.save(); g.translate(W / 2 + dir * 30, 492); g.rotate(dir * (0.25 + open * 0.55));
          const wg = g.createLinearGradient(0, 0, dir * 62, 0);
          wg.addColorStop(0, theme.neon2); wg.addColorStop(1, theme.accent);
          g.fillStyle = wg; g.shadowColor = theme.neon2; g.shadowBlur = 12;
          g.beginPath(); g.ellipse(dir * 32, 0, 34, 10, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        }
        g.shadowBlur = 0;
        g.fillStyle = "#ffd700"; g.strokeStyle = "#fff"; g.lineWidth = 2.5;
        g.shadowColor = "#ffd700"; g.shadowBlur = 16;
        g.beginPath(); g.moveTo(W / 2 - 26, 548); g.lineTo(W / 2, 584); g.lineTo(W / 2 + 26, 548);
        g.lineTo(W / 2 + 14, 548); g.lineTo(W / 2, 570); g.lineTo(W / 2 - 14, 548); g.closePath(); g.fill(); g.stroke();
        g.shadowBlur = 0; g.fillStyle = "#7b1fa2"; g.font = "bold 15px sans-serif";
        g.fillText("V", W / 2, 566);
      }
      // 全屏先読み演出（泡泡群/星群/流星雨橫越盤面）
      for (const f of fxParts) {
        g.save(); g.translate(f.x, f.y);
        if (f.kind === "bubbles") {
          g.strokeStyle = "rgba(160,230,255,.9)"; g.lineWidth = 2;
          g.shadowColor = "#4fc3f7"; g.shadowBlur = 10;
          g.beginPath(); g.arc(0, 0, f.r, 0, Math.PI * 2); g.stroke();
          g.fillStyle = "rgba(255,255,255,.85)";
          g.beginPath(); g.arc(-f.r * 0.35, -f.r * 0.35, f.r * 0.22, 0, Math.PI * 2); g.fill();
        } else if (f.kind === "stars") {
          g.fillStyle = "#ffe74c"; g.shadowColor = "#ffd700"; g.shadowBlur = 14;
          g.beginPath();
          for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? f.r * 0.45 : f.r;
            g[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr); }
          g.closePath(); g.fill();
        } else {
          const mg = g.createLinearGradient(-f.r * 5, 0, 0, 0);
          mg.addColorStop(0, "rgba(255,255,255,0)"); mg.addColorStop(1, "#fff");
          g.strokeStyle = mg; g.lineWidth = 3.5; g.shadowColor = "#ffb74d"; g.shadowBlur = 12;
          g.beginPath(); g.moveTo(-f.r * 5, f.r * 1.6); g.lineTo(0, 0); g.stroke();
          g.fillStyle = "#fff"; g.beginPath(); g.arc(0, 0, 3.4, 0, Math.PI * 2); g.fill();
        }
        g.restore();
      }
      // 鋼珠：鉻金屬徑向漸層 + 高光 + 投影
      if (skillOn.magnet > 0) { // 磁力軌跡：球→啟動口的吸力線 + 擴散環
        g.save();
        g.strokeStyle = "rgba(125,249,255,.55)"; g.lineWidth = 1.6;
        for (const b of balls) if (!b.rail && b.y > 300) {
          g.setLineDash([5, 7]); g.lineDashOffset = -now / 28;
          g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(HESO.x, HESO.y); g.stroke();
        }
        g.setLineDash([]);
        for (let i = 0; i < 3; i++) {
          const rr = ((now / 9 + i * 62) % 186);
          g.globalAlpha = Math.max(0, 0.5 - rr / 380);
          g.strokeStyle = "#7df9ff"; g.lineWidth = 2.4;
          g.beginPath(); g.arc(HESO.x, HESO.y, 16 + rr, 0, Math.PI * 2); g.stroke();
        }
        g.restore(); g.globalAlpha = 1;
      }
      if (skillOn.slow > 0) { // 減速全屏藍調 + 邊緣暗角
        g.fillStyle = "rgba(40,110,255,.13)"; g.fillRect(0, 0, W, H);
        const vg = g.createRadialGradient(W/2, H/2, H * 0.32, W/2, H/2, H * 0.72);
        vg.addColorStop(0, "rgba(10,40,120,0)"); vg.addColorStop(1, "rgba(10,40,120,.42)");
        g.fillStyle = vg; g.fillRect(0, 0, W, H);
      }
      for (const b of balls) {
        const burning = isBurning();
        b.trail.forEach((tp, i) => {
          const f = i / b.trail.length;
          g.globalAlpha = f * (burning || b.gold ? 0.75 : 0.35);
          g.fillStyle = b.gold ? "#ffd700" : burning ? ["#ff5722", "#ff9800", "#ffc107"][i % 3] : theme.neon;
          g.beginPath(); g.arc(tp.x, tp.y, BALL_R * (burning ? 0.35 + f * 0.75 : 0.7), 0, Math.PI * 2); g.fill();
        });
        if (burning || b.gold) { g.globalAlpha = 0.55; g.fillStyle = b.gold ? "#ffd700" : "#ff7043";
          g.shadowColor = g.fillStyle; g.shadowBlur = 18;
          g.beginPath(); g.arc(b.x, b.y, BALL_R + 2.5, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0; }
        g.globalAlpha = 1;
        g.fillStyle = "rgba(0,0,0,.35)";
        g.beginPath(); g.ellipse(b.x + 2, b.y + 3, BALL_R * 0.9, BALL_R * 0.7, 0, 0, Math.PI * 2); g.fill();
        const bg = g.createRadialGradient(b.x - 2.4, b.y - 2.6, 0.6, b.x, b.y, BALL_R);
        bg.addColorStop(0, "#ffffff"); bg.addColorStop(0.35, b.gold ? "#ffe082" : theme.ball);
        bg.addColorStop(0.75, b.gold ? "#ffb300" : "#9fb2c8"); bg.addColorStop(1, b.gold ? "#8a5a00" : "#46536a");
        g.fillStyle = bg;
        g.shadowColor = "rgba(255,255,255,.75)"; g.shadowBlur = 6;
        g.beginPath(); g.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = "rgba(10,16,32,.85)"; g.lineWidth = 1.4;
        g.beginPath(); g.arc(b.x, b.y, BALL_R - 0.6, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "rgba(255,255,255,.95)";
        g.beginPath(); g.arc(b.x - 2.2, b.y - 2.6, 1.7, 0, Math.PI * 2); g.fill();
      }
      // 闖關攻擊特效：光線 / 火焰 / 飛彈（盤面下方 → 魔王）
      for (const f of bossFx) {
        if (f.t < 0) continue;
        const k = Math.min(1, f.t / f.dur), e = 1 - (1 - k) * (1 - k);
        const cx = f.x + (f.tx - f.x) * e, cy = f.y + (f.ty - f.y) * e - Math.sin(k * Math.PI) * 46;
        g.save();
        if (f.kind === "beam") { // 光線：起點到命中點的發光直線 + 光球
          const grad = g.createLinearGradient(f.x, f.y, cx, cy);
          grad.addColorStop(0, "rgba(0,229,255,0)"); grad.addColorStop(1, "rgba(160,255,240,.95)");
          g.strokeStyle = grad; g.lineWidth = f.weak ? 9 : 6; g.lineCap = "round";
          g.shadowColor = "#00e5ff"; g.shadowBlur = 18;
          g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(cx, cy); g.stroke();
          g.fillStyle = "#ffffff"; g.beginPath(); g.arc(cx, cy, f.weak ? 11 : 8, 0, Math.PI * 2); g.fill();
        } else if (f.kind === "flame") { // 火焰：拖尾火球
          for (let i = 5; i >= 0; i--) {
            const kk = Math.max(0, k - i * 0.045), ee = 1 - (1 - kk) * (1 - kk);
            const px = f.x + (f.tx - f.x) * ee, py = f.y + (f.ty - f.y) * ee - Math.sin(kk * Math.PI) * 46;
            g.globalAlpha = 0.32 + (5 - i) * 0.13;
            g.fillStyle = ["#ff5722", "#ff9800", "#ffc107", "#fff176"][Math.min(3, i >> 1)];
            g.shadowColor = "#ff6d00"; g.shadowBlur = 16;
            g.beginPath(); g.arc(px, py, (f.weak ? 17 : 13) - i * 1.8, 0, Math.PI * 2); g.fill();
          }
          g.globalAlpha = 1;
        } else { // 飛彈：彈體 + 尾焰 + 煙跡
          const ang = Math.atan2(f.ty - f.y, f.tx - f.x);
          g.translate(cx, cy); g.rotate(ang);
          g.shadowColor = "#ffd700"; g.shadowBlur = 14;
          g.fillStyle = "#eceff1"; g.beginPath(); g.ellipse(0, 0, 17, 6.5, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#e53935"; g.beginPath(); g.moveTo(17, 0); g.lineTo(7, -6.5); g.lineTo(7, 6.5); g.closePath(); g.fill();
          g.fillStyle = "#ff9800"; g.beginPath(); g.moveTo(-16, 0); g.lineTo(-30 - Math.random() * 10, -4.5); g.lineTo(-30 - Math.random() * 10, 4.5); g.closePath(); g.fill();
          g.fillStyle = "#90a4ae"; g.fillRect(-12, -11, 7, 6); g.fillRect(-12, 5, 7, 6);
        }
        g.restore();
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
      // 浮動得分文字（傷害數字加深色描邊保可讀）
      g.textAlign = "center";
      for (const f of floaters) {
        if (f.bossDmg && three) continue; // 魔王扣血（含弱點大數字）改畫前置 overlay，不被立繪/GLB 遮住
        g.font = f.big ? "900 30px sans-serif" : "bold 19px sans-serif";
        g.globalAlpha = Math.max(0, Math.min(1, f.life));
        g.lineWidth = 5; g.strokeStyle = "rgba(20,8,0,.9)";
        g.strokeText(f.text, f.x, f.y);
        g.fillStyle = f.big ? "#ff5252" : "#ffe74c";
        g.shadowColor = "#ff9100"; g.shadowBlur = 10;
        g.fillText(f.text, f.x, f.y);
        g.shadowBlur = 0;
      }
      g.globalAlpha = 1;
      // 彩帶粒子
      for (const c of confetti) {
        g.save(); g.translate(c.x, c.y); g.rotate(c.rot);
        g.globalAlpha = Math.min(1, c.life);
        g.fillStyle = c.color;
        g.fillRect(-4, -2, 8, 4);
        g.restore();
      }
      g.globalAlpha = 1;
      // 玻璃斜向反光
      const glass = g.createLinearGradient(0, 0, W, H);
      glass.addColorStop(0, "rgba(255,255,255,.04)");
      glass.addColorStop(0.28, "rgba(255,255,255,.01)");
      glass.addColorStop(0.45, "rgba(255,255,255,0)");
      glass.addColorStop(0.72, "rgba(255,255,255,.02)");
      glass.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = glass;
      g.beginPath();
      g.moveTo(60, 76); g.lineTo(230, 76); g.lineTo(90, H - 34); g.lineTo(14, H - 34);
      g.closePath(); g.fill();
      // FEVER 巨大發光字（縮放彈跳）
      if (feverTextT > 0) {
        const ft = 2.6 - feverTextT; // 不可命名 t：會遮蔽翻譯函數 t()，中獎當幀就丟 TypeError 凍結畫面
        const scale = ft < 0.35 ? 0.4 + (ft / 0.35) * 0.75 : 1.15 - Math.min(0.15, (ft - 0.35) * 0.3);
        g.save();
        g.translate(W / 2, 330); g.scale(scale, scale);
        g.globalAlpha = Math.min(1, feverTextT);
        g.font = "bold 40px sans-serif"; g.textAlign = "center";
        g.fillStyle = "#ffd700";
        g.shadowColor = "#ff4081"; g.shadowBlur = 30;
        g.fillText("★ FEVER! ★", 0, 0);
        g.font = "bold 24px sans-serif"; g.fillStyle = "#fff";
        g.fillText(t("feverMode"), 0, 38);
        g.restore();
        g.globalAlpha = 1;
      }
      g.restore();
    }

    /* ---------- 輸入：雙滾輪（左=發射速度、右=力道）+ 全自動發射 ----------
       鋼珠由右側軌道發射；速度 0=暫停，通常力道約 42% 瞄準啟動口，
       Fever/RUSH/時短把力道轉滿走左通道進大入賞口/電鬱金香。 */
    function setPower(p) {
      power = Math.max(0, Math.min(1, p));
      $("pk-power-knob").style.transform = `rotate(${-120 + power * 240}deg)`;
      $("pk-power-value").textContent =
        `${Math.round(power * 100)}%${power > 0.8 ? " " + t("full") : power < 0.55 ? " " + t("normal") : ""}`;
    }
    function setSpeed(v) {
      fireRate = Math.max(0, Math.min(4, v));
      $("pk-speed-knob").style.transform = `rotate(${-120 + fireRate / 4 * 240}deg)`;
      $("pk-speed-value").textContent = fireRate <= 0.01 ? t("paused") : t("perSec", fireRate.toFixed(1));
    }
    setPower(power); setSpeed(fireRate);
    const onKeyDown = (e) => {
      if (!$("pk-auth").hidden || !$("pk-rank").hidden) return;
      if (e.code === "ArrowLeft") { setPower(power - 0.05); e.preventDefault(); }
      if (e.code === "ArrowRight") { setPower(power + 0.05); e.preventDefault(); }
      if (e.code === "ArrowUp") { setSpeed(fireRate + 0.2); e.preventDefault(); }
      if (e.code === "ArrowDown") { setSpeed(fireRate - 0.2); e.preventDefault(); }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setSpeed(fireRate > 0.01 ? 0 : 1.6); // 空白鍵暫停/恢復自動發射
      }
    };
    window.addEventListener("keydown", onKeyDown);
    // 滑鼠滾輪：在機台上滾動調整力道（往上滾=轉緊=力道大）
    const onWheel = (e) => {
      if (!$("pk-auth").hidden || !$("pk-rank").hidden) return;
      e.preventDefault();
      setPower(power + (e.deltaY < 0 ? 0.035 : -0.035));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    $("pk-machine").addEventListener("wheel", onWheel, { passive: false });
    // 雙滾輪：各自拖曳旋轉 + 滾輪微調（觸控拖曳同 pointer 事件）
    function bindDial(id, get, set, range, wheelStep) {
      const el = $(id);
      let drag = null;
      el.addEventListener("pointerdown", (e) => {
        const r = el.getBoundingClientRect();
        drag = { cx: r.left + r.width / 2, cy: r.top + r.height / 2,
          last: Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) };
        el.setPointerCapture && e.pointerId !== undefined && el.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
        let d = a - drag.last;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        drag.last = a;
        set(get() + d / (240 * Math.PI / 180) * range); // 順時針轉大，240° 對應全範圍
      });
      const endDrag = () => { drag = null; };
      el.addEventListener("pointerup", endDrag);
      el.addEventListener("pointercancel", endDrag);
      el.addEventListener("wheel", (e) => {
        e.preventDefault(); e.stopPropagation();
        set(get() + (e.deltaY < 0 ? wheelStep : -wheelStep));
      }, { passive: false });
    }
    bindDial("pk-speed-knob", () => fireRate, setSpeed, 4, 0.2);
    bindDial("pk-power-knob", () => power, setPower, 1, 0.035);

    /* ---------- Three.js 3D 渲染層 ----------
       物理與遊戲邏輯不變（2D 座標），渲染改用 WebGL：
       盤面/LCD 以原 2D 繪圖作為貼圖，釘子、鋼珠、軌道、LED、
       中央役物改為真正的 3D 物件（金屬材質 + 環境光 + 陰影）。
       CDN 載入失敗時自動退回 2D Canvas。 */
    /* ---------- CC0 GLB 中央角色 ----------
       models.js 內嵌五隻 Hunyuan3D 生成 GLB（gzip+base64 合計約 1.77MB）：
       暴龍/火龍/招財貓/機器人/泡泡，取代程序化模型。程序化模型先顯示，
       GLB 載入成功才換上；任一步失敗（無 DecompressionStream、CDN 失敗、
       解析錯誤）保留程序化 fallback。白模無紋理，頂點色已烘焙底色，
       再套程序貼圖/材質；無內建動畫，整體動作（俯衝/搖擺/招手搖晃/
       懸浮）依期待等級分級，既有特效（聲波環/噴火/金幣雨/雷射眼/
       彩虹光暈）保留。 */
    function setGlbAnim(ud, state) {
      const acts = ud.glbActions;
      if (!acts) return;
      const next = acts[ud.glbAnimMap[state]] || acts[ud.glbAnimMap.idle];
      if (!next) return;
      next.timeScale = (ud.glbSpeed && ud.glbSpeed[state]) || 1;
      if (ud.glbCurrent === next) return; // 同動作（如暴龍 Attack）只改速度不重播
      next.reset().setEffectiveWeight(1).fadeIn(0.25).play();
      if (ud.glbCurrent) ud.glbCurrent.fadeOut(0.25);
      ud.glbCurrent = next;
    }
    /* ---------- 2D 動漫風背景 ----------
       bgs.js 內嵌四主題動漫背景 webp（合計約 507KB），選 2D 時才懶載入。
       canvas 面板內 cover 繪製+視差漂移（無 WebGL 也有效），Three 就緒時
       另建盤面後方大平面填滿機台外圍邊距，兩者同圖銜接。 */
    const bgImgs = {}; // theme -> Image（canvas 面板用）
    let bgsData = null, bgPlaneDone = false;
    async function ensureBgs() {
      if (!bgsData) {
        try { ({ BGS: bgsData } = await import("./bgs.js")); }
        catch (e) { console.warn("2D 背景載入失敗，維持經典", e); return; }
        for (const [theme, url] of Object.entries(bgsData)) {
          const img = new Image(); img.src = url; bgImgs[theme] = img;
        }
      }
      if (!three || bgPlaneDone) return; // Three 就緒後再呼叫會補建平面
      bgPlaneDone = true;
      const THREE = three.THREE;
      const textures = {};
      for (const [theme, url] of Object.entries(bgsData)) {
        const tex = new THREE.TextureLoader().load(url);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        textures[theme] = tex;
      }
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(6.9, 10.35),
        new THREE.MeshBasicMaterial({ map: textures.cyber, toneMapped: false, color: 0xb8c4d4 })
      );
      plane.position.z = -1.05; // 盤面後方，填滿機台外圍
      plane.visible = false;
      three.scene.add(plane);
      three.bgPlane = plane;
      three.bgTextures = textures;
    }
    /* ---------- 2D 動漫風 sprite ----------
       sprites.js 內嵌五隻去背透明 webp（合計約 286KB），選 2D 時才懶載入。
       sprite 平面掛在角色群組內（同位置/同裁切），隱藏 GLB/程序化身體、
       保留特效；整體動作（俯衝/搖擺/招手搖晃/懸浮）沿用 glbHolder 分級邏輯。 */
    const spriteImgs = {}; // 無 WebGL fallback 用
    let spritesData = null, spritePlanesDone = false;
    async function ensureSprites() {
      if (!spritesData) {
        try { ({ SPRITES: spritesData } = await import("./sprites.js")); }
        catch (e) { console.warn("2D sprite 載入失敗，維持 3D", e); return; }
        for (const [kind, url] of Object.entries(spritesData)) {
          const img = new Image(); img.src = url; spriteImgs[kind] = img;
        }
      }
      const SPRITES = spritesData;
      if (!three || spritePlanesDone) return; // 無 WebGL：drawCharacter 直接畫圖；Three 就緒後再呼叫會補建平面
      spritePlanesDone = true;
        const THREE = three.THREE;
        const CONF2D = { // h/底部 y 對齊 GLB 角色尺寸（本地座標）
          trex: { h: 2.1, y: -0.72 }, dragon: { h: 2.0, y: -0.85 },
          cat: { h: 1.9, y: -0.85 }, robot: { h: 2.05, y: -0.85 },
          bubble: { h: 1.55, y: -0.62 },
        };
        for (const [kind, url] of Object.entries(SPRITES)) {
          const grp = three.characters3d[kind];
          if (!grp || grp.userData.spriteHolder) continue;
          const ud = grp.userData, fx = ud.fx || {};
          // 特效保留清單（同 GLB 換裝邏輯）：2D 時只隱藏身體、不隱藏特效
          const keep = new Set();
          const keepFx = (o) => { if (o) keep.add(o); };
          if (kind === "trex") { (fx.rings || []).forEach(keepFx); keepFx(fx.dust && fx.dust.points); }
          if (kind === "dragon") { keepFx(fx.fire && fx.fire.points); keepFx(fx.fireCore && fx.fireCore.points); }
          if (kind === "cat") { keepFx(fx.coins && fx.coins.points); keepFx(fx.sparkle && fx.sparkle.points); }
          if (kind === "robot") { (fx.beams || []).forEach(keepFx); keepFx(fx.sparks && fx.sparks.points); }
          if (kind === "bubble") { (fx.halo || []).forEach(keepFx); keepFx(fx.split && fx.split.points); keepFx(fx.sparkles); }
          ud._fxKeep = new Set(grp.children.filter((child) => {
            let hit = keep.has(child);
            if (!hit) child.traverse((o) => { if (keep.has(o)) hit = true; });
            return hit;
          }));
          const tex = new THREE.TextureLoader().load(url, (tx) => {
            const aspect = tx.image.width / tx.image.height;
            const conf = CONF2D[kind] || CONF2D.trex;
            let h = conf.h, w = h * aspect;
            if (w > 3.2) { w = 3.2; h = w / aspect; }
            mesh.geometry.dispose();
            mesh.geometry = new THREE.PlaneGeometry(w, h);
            mesh.position.y = conf.y + h / 2;
          });
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          let clipPlane = null;
          grp.traverse((o) => { if (!clipPlane && o.material && o.material.clippingPlanes)
            clipPlane = o.material.clippingPlanes[0]; });
          const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true,
            depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
          if (clipPlane) mat.clippingPlanes = [clipPlane]; // 不遮滾輪數字（同 3D 角色）
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2), mat);
          mesh.position.set(0, 0.15, 0.18);
          mesh.renderOrder = 9; // 特效（10）畫在 sprite 之上
          const holder = new THREE.Group();
          holder.add(mesh);
          holder.visible = !!(me && me.charStyle === "2d");
          grp.add(holder);
          ud.spriteHolder = holder;
        }
    }
    /* ---------- 11-20 關魔王立繪 sprite ----------
       bosses.js 內嵌 10 隻去背透明 webp（約 976KB），進 11+ 關才懶載入。
       立繪平面掛獨立 bossHolder 取代角色 holder 顯示，視差搖擺 +
       triggerCharAttack 攻擊曲線在 renderThree 套用（GLB/立繪共用）。
       11-20 關另有 GLB（ensureBossGlb）：3D 風格顯示 GLB、2D 風格顯示立繪。 */
    const bossImgs = {}; // 無 WebGL fallback 用
    let bossSpritesData = null, bossPlanesDone = false;
    const bossPlanes = {};
    let bossHolder = null;
    async function ensureBossSprites() {
      if (!bossSpritesData) {
        try { ({ BOSS_SPRITES: bossSpritesData } = await import("./bosses.js")); }
        catch (e) { console.warn("魔王立繪載入失敗，維持後備角色", e); return; }
        for (const [kind, url] of Object.entries(bossSpritesData)) {
          const img = new Image(); img.src = url; bossImgs[kind] = img;
        }
      }
      if (!three || bossPlanesDone) return; // 無 WebGL：drawCharacter 直接畫圖；Three 就緒後再呼叫補建平面
      bossPlanesDone = true;
      const THREE = three.THREE;
      // 重用既有 bossHolder：11-20 關 GLB 可能先載入並掛上 holder，
      // 若在此新建覆蓋，GLB holder 會被孤立、魔王整隻消失（競態）
      if (!bossHolder) { bossHolder = new THREE.Group(); bossHolder.visible = false; three.scene.add(bossHolder); }
      let clipPlane = null;
      const anyGrp = three.characters3d.trex;
      if (anyGrp) anyGrp.traverse((o) => { if (!clipPlane && o.material && o.material.clippingPlanes)
        clipPlane = o.material.clippingPlanes[0]; });
      for (const [kind, url] of Object.entries(bossSpritesData)) {
        const tex = new THREE.TextureLoader().load(url, (tx) => {
          const aspect = tx.image.width / tx.image.height;
          let h = 2.15, w = h * aspect;
          if (w > 3.4) { w = 3.4; h = w / aspect; }
          mesh.geometry.dispose();
          mesh.geometry = new THREE.PlaneGeometry(w, h);
          mesh.position.y = -0.88 + h / 2; // 底部對齊角色舞台
        });
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true,
          depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
        if (clipPlane) mat.clippingPlanes = [clipPlane]; // 不遮滾輪數字（同角色）
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.15), mat);
        mesh.position.set(0, 0.2, 0.18);
        mesh.renderOrder = 9;
        mesh.visible = false;
        bossHolder.add(mesh);
        bossPlanes[kind] = mesh;
      }
    }
    /* ---------- 11-20 關魔王 GLB（owl/whale/mushroom/qilin/octopus/snowman/turtle/fox/spider/phoenix）----------
       models2.js 內嵌 Hunyuan 白模（減面/量化/頂點色），進 11-20 關且
       3D 風格時懶載入；holder 掛 bossHolder，攻擊曲線/搖擺與立繪共用。
       載入失敗或 2D 風格時維持立繪平面。 */
    const BOSS_GLB = { // rotY/h/w/y：同 loadGlbCharacters 正規化約定（模型面朝 +Z）
      owl:   { rotY: 0.15, h: 2.15, w: 3.0, y: -0.88, z: -0.05,
               mat: { roughness: 0.62, metalness: 0.02, clearcoat: 0.25, envMapIntensity: 0.45 } },
      whale: { rotY: -0.93, h: 1.6, w: 3.4, y: 0.12, centerY: true, z: -0.05, // 頭朝左前、尾朝右後
               mat: { roughness: 0.38, metalness: 0.55, clearcoat: 0.3, envMapIntensity: 0.7 } },
      mushroom: { rotY: 0.12, h: 2.15, w: 3.2, y: -0.88, z: -0.05, // 菇傘+盾劍寬幅
               mat: { roughness: 0.45, metalness: 0.35, clearcoat: 0.25, envMapIntensity: 0.55 } },
      qilin: { rotY: -0.85, h: 1.95, w: 3.4, y: -0.88, z: -0.05, // 長身側面 3/4、頭朝左前
               mat: { roughness: 0.42, metalness: 0.08, clearcoat: 0.5, envMapIntensity: 0.6 } },
      octopus: { rotY: 0.10, h: 1.85, w: 3.4, y: -0.88, z: -0.05, // 觸手寬幅、濕亮表皮
               mat: { roughness: 0.32, metalness: 0.02, clearcoat: 0.65, envMapIntensity: 0.65 } },
      snowman: { rotY: 0.12, h: 2.15, w: 3.0, y: -0.88, z: -0.05, // 草笠+紅圍巾+斜持武士刀
               mat: { roughness: 0.55, metalness: 0.05, clearcoat: 0.3, envMapIntensity: 0.55 } },
      turtle: { rotY: -0.65, h: 1.75, w: 3.4, y: -0.88, z: -0.05, // 長身側面 3/4、熔岩裂紋+發光爪
               mat: { roughness: 0.5, metalness: 0.05, clearcoat: 0.2, envMapIntensity: 0.7 } },
      fox:   { rotY: 0.15, h: 2.15, w: 3.4, y: -0.88, z: -0.05, // 九尾扇面正對鏡頭、星塵尾光
               mat: { roughness: 0.5, metalness: 0.02, clearcoat: 0.4, envMapIntensity: 0.6 } },
      spider: { rotY: 0.18, h: 1.7, w: 3.4, y: -0.88, z: -0.05, // 八足寬幅低伏、紅眼正對鏡頭
               mat: { roughness: 0.38, metalness: 0.55, clearcoat: 0.35, envMapIntensity: 0.65 } },
      phoenix: { rotY: 0.22, h: 2.2, w: 3.2, y: -0.88, z: -0.05, // 側面剪影薄身、微轉露立體感
               mat: { roughness: 0.42, metalness: 0.08, clearcoat: 0.55, envMapIntensity: 0.65 } },
    };
    const MODEL_ASSET_BASE = "https://snackgames-assets.iampf510.workers.dev/models/v1";
    // 站內 fallback 模型包拆兩檔（單檔 5.15MB 推送 413）：中央角色 models.js、魔王 models2.js，
    // 只載入用到的那包；動態 import 路徑須為字面值，勿改成變數拼接。
    const embeddedModelsPromises = {}; // "models" | "models2" -> Promise<GLB_MODELS>
    function embeddedModels(kind) {
      const pack = BOSS_GLB[kind] ? "models2" : "models";
      embeddedModelsPromises[pack] ||= (pack === "models2"
        ? import("./models2.js")
        : import("./models.js")).then((module) => module.GLB_MODELS);
      return embeddedModelsPromises[pack];
    }
    async function fetchGlbBuffer(kind) {
      try {
        const response = await fetch(`${MODEL_ASSET_BASE}/${kind}.glb`, { mode: "cors" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const buffer = await response.arrayBuffer();
        const magic = new TextDecoder().decode(buffer.slice(0, 4));
        if (magic !== "glTF") throw new Error("not a GLB");
        return buffer;
      } catch (cloudflareError) {
        // Cloudflare 暫時不可用時，退回站內模型包（models.js/models2.js），遊戲不中斷。
        console.warn(`Cloudflare GLB ${kind} 載入失敗，改用站內模型包`, cloudflareError);
        if (typeof DecompressionStream === "undefined") throw cloudflareError;
        const models = await embeddedModels(kind);
        if (!models[kind]) throw new Error("no model " + kind);
        const bin = atob(models[kind]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new Response(new Blob([bytes]).stream()
          .pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      }
    }
    const bossGlbHolders = {}; // kind -> holder（掛在 bossHolder 下）
    const bossGlbState = {};   // kind -> "loading" | "done" | "fail"
    async function ensureBossGlb(kind) {
      if (!three || !BOSS_GLB[kind] || bossGlbState[kind]) return;
      bossGlbState[kind] = "loading";
      const THREE = three.THREE, conf = BOSS_GLB[kind];
      try {
        const [buf, { GLTFLoader }] = await Promise.all([
          fetchGlbBuffer(kind),
          import("https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"),
        ]);
        const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, "", res, rej));
        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        if (!(size.y > 0)) throw new Error("empty GLB bounds");
        const effW = size.x * Math.abs(Math.cos(conf.rotY)) + size.z * Math.abs(Math.sin(conf.rotY));
        const sc = Math.min(conf.h / size.y, conf.w / Math.max(effW, 0.001));
        const inner = new THREE.Group();
        inner.scale.setScalar(sc);
        inner.position.set(-center.x * sc,
          conf.centerY ? conf.y - center.y * sc : conf.y - box.min.y * sc,
          -center.z * sc + (conf.z || 0));
        inner.add(model);
        let clipPlane = null;
        const anyGrp = three.characters3d.trex;
        if (anyGrp) anyGrp.traverse((o) => { if (!clipPlane && o.material && o.material.clippingPlanes)
          clipPlane = o.material.clippingPlanes[0]; });
        model.traverse((o) => {
          o.renderOrder = 10;
          if (!o.isMesh) return;
          o.castShadow = true;
          const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, ...conf.mat });
          if (clipPlane) skin.clippingPlanes = [clipPlane]; // 不遮滾輪數字
          o.material = skin;
        });
        const holder = new THREE.Group();
        holder.rotation.y = conf.rotY;
        holder.userData.baseRotY = conf.rotY;
        holder.visible = false;
        holder.add(inner);
        if (!bossHolder) { bossHolder = new THREE.Group(); bossHolder.visible = false; three.scene.add(bossHolder); }
        bossHolder.add(holder);
        bossGlbHolders[kind] = holder;
        bossGlbState[kind] = "done";
      } catch (e) {
        bossGlbState[kind] = "fail"; // 維持立繪平面
        console.warn(`魔王 GLB ${kind} 載入失敗，維持立繪`, e);
      }
    }
    const glbCharacterState = {}; // kind -> "loading" | "done" | "fail"
    async function loadGlbCharacters(THREE, characters3d, onlyKind = (me && me.character) || "trex") {
      const CONF = {
        // rotY：模型皆面朝 +Z；暴龍長身轉側面 3/4 視角（頭朝右前、尾朝左後）
        // h/w：正規化後在角色群組本地座標的目標高/寬上限；y：底部（龍為中心）對齊位置
        // Hunyuan 白模：頭朝 +Z、長尾 -Z、無內建動畫（anim 空，咆哮用整體俯衝搖頭）
        trex:   { rotY: 0.62, h: 2.1, w: 3.3, y: -0.72, z: -0.05,
                  anim: {}, speed: {} },
        dragon: { rotY: 0.12, h: 2.0, w: 3.3, y: -0.85, z: -0.05,
                  anim: {}, speed: {} },
        cat:    { rotY: 0, h: 1.9, w: 2.6, y: -0.85, z: -0.05,
                  anim: {}, speed: {} },
        robot:  { rotY: 0, h: 2.05, w: 2.7, y: -0.85, z: -0.05,
                  anim: {}, speed: {} },
        bubble: { rotY: 0, h: 1.55, w: 2.6, y: 0.15, centerY: true, z: -0.05,
                  anim: {}, speed: {} },
      };
      if (!CONF[onlyKind] || glbCharacterState[onlyKind] === "loading" ||
          glbCharacterState[onlyKind] === "done") return;
      glbCharacterState[onlyKind] = "loading";
      let GLTFLoader;
      try {
        // examples/jsm 內含裸 specifier "three"，jsdelivr 直連會失敗；
        // 沿用本檔 RoomEnvironment/後製的 esm.sh 路徑（同為 r160）。
        ({ GLTFLoader } = await import(
          "https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"));
      } catch (e) {
        glbCharacterState[onlyKind] = "fail";
        console.warn("GLB 角色載入失敗，保留程序化模型", e);
        return;
      }
      // 暴龍白模無紋理：程序鱗皮 canvas（斑駁+鱗片弧線）作 map/bump，頂點色已烘焙底色
      const trexSkinTex = (() => {
        const N = 512, c = document.createElement("canvas"); c.width = c.height = N;
        const x = c.getContext("2d"); let seed = 987654;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        x.fillStyle = "#b9bfa4"; x.fillRect(0, 0, N, N);
        for (let i = 0; i < 220; i++) {
          const bx = rnd() * N, by = rnd() * N, br = 20 + rnd() * 90;
          const g = x.createRadialGradient(bx, by, 0, bx, by, br);
          const tone = ["90,96,64", "140,138,104", "70,74,50", "170,164,128"][Math.floor(rnd() * 4)];
          g.addColorStop(0, `rgba(${tone},${0.12 + rnd() * 0.22})`); g.addColorStop(1, `rgba(${tone},0)`);
          x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
        }
        for (let ry = -8; ry < N + 16; ry += 13) for (let cx = -8; cx < N + 16; cx += 15) {
          x.beginPath(); x.arc(cx + (ry % 26 ? 7 : 0), ry, 8.5, 0.1 * Math.PI, 0.9 * Math.PI);
          x.strokeStyle = `rgba(40,42,26,${0.18 + rnd() * 0.2})`; x.lineWidth = 1.6; x.stroke();
          x.beginPath(); x.arc(cx + (ry % 26 ? 7 : 0), ry - 1.5, 8.5, 0.15 * Math.PI, 0.85 * Math.PI);
          x.strokeStyle = "rgba(255,250,225,.16)"; x.lineWidth = 1; x.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      })();
      // 中性程序貼圖（細噪點+鱗弧，近白底不改頂點色色相）：火龍/招財貓/機器人共用
      const neutralTex = (() => {
        const N = 512, c = document.createElement("canvas"); c.width = c.height = N;
        const x = c.getContext("2d"); let seed = 13579;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        x.fillStyle = "#e8e6e0"; x.fillRect(0, 0, N, N);
        for (let i = 0; i < 260; i++) {
          const bx = rnd() * N, by = rnd() * N, br = 14 + rnd() * 70;
          const g = x.createRadialGradient(bx, by, 0, bx, by, br);
          const tone = ["190,186,176", "225,222,214", "168,164,154", "240,238,232"][Math.floor(rnd() * 4)];
          g.addColorStop(0, `rgba(${tone},${0.10 + rnd() * 0.18})`); g.addColorStop(1, `rgba(${tone},0)`);
          x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
        }
        for (let ry = -8; ry < N + 16; ry += 13) for (let cx = -8; cx < N + 16; cx += 15) {
          x.beginPath(); x.arc(cx + (ry % 26 ? 7 : 0), ry, 8.5, 0.1 * Math.PI, 0.9 * Math.PI);
          x.strokeStyle = `rgba(90,88,80,${0.10 + rnd() * 0.14})`; x.lineWidth = 1.4; x.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      })();
      const loader = new GLTFLoader();
      await Promise.all([[onlyKind, CONF[onlyKind]]].map(async ([kind, conf]) => {
        const grp = characters3d[kind];
        if (!grp) { glbCharacterState[kind] = "fail"; return; }
        const ud = grp.userData, fx = ud.fx || {};
        let swapped = false;
        try {
          const buf = await fetchGlbBuffer(kind);
          const gltf = await new Promise((res, rej) => loader.parse(buf, "", res, rej));
          const model = gltf.scene;
          // 內建動畫：以尾綴比對（Armature|TRex_Idle、CharacterArmature|Dance、Idle…）
          const mixer = new THREE.AnimationMixer(model);
          const actions = {};
          for (const suffix of Object.values(conf.anim)) {
            const clip = gltf.animations.find((a) =>
              a.name === suffix || a.name.endsWith("_" + suffix) || a.name.endsWith("|" + suffix));
            if (clip) actions[suffix] = mixer.clipAction(clip);
          }
          ud.glbMixer = mixer; ud.glbActions = actions;
          ud.glbAnimMap = conf.anim; ud.glbSpeed = conf.speed; ud.glbCurrent = null;
          const idleAction = actions[conf.anim.idle];
          if (idleAction) { idleAction.reset().setEffectiveWeight(1).play();
            ud.glbCurrent = idleAction; }
          mixer.update(0); // idle 以權重 1 套首幀再量測（fadeIn 首幀是混合姿勢，尺寸不準）
          // Box3 正規化：等比縮放到目標高/寬內，水平置中、底部（龍為中心）對齊
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          if (!(size.y > 0)) throw new Error("empty GLB bounds");
          const effW = size.x * Math.abs(Math.cos(conf.rotY))
                     + size.z * Math.abs(Math.sin(conf.rotY));
          const s = Math.min(conf.h / size.y, conf.w / Math.max(effW, 0.001));
          const inner = new THREE.Group();
          inner.scale.setScalar(s);
          inner.position.set(-center.x * s,
            conf.centerY ? conf.y - center.y * s : conf.y - box.min.y * s,
            -center.z * s + (conf.z || 0));
          inner.add(model);
          const holder = new THREE.Group();
          holder.rotation.y = conf.rotY;
          holder.add(inner);
          // 材質調整：白模換程序材質（頂點色底色 x 程序貼圖 + bump），依角色分級
          let clipPlane = null;
          grp.traverse((o) => { if (!clipPlane && o.material && o.material.clippingPlanes)
            clipPlane = o.material.clippingPlanes[0]; });
          const MATS = {
            trex:   { map: trexSkinTex, bumpMap: trexSkinTex, bumpScale: 0.6,
                      roughness: 0.58, metalness: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.5,
                      envMapIntensity: 0.45 },
            dragon: { map: neutralTex, bumpMap: neutralTex, bumpScale: 0.5,
                      roughness: 0.55, metalness: 0.02, clearcoat: 0.3, clearcoatRoughness: 0.5,
                      envMapIntensity: 0.45 },
            cat:    { map: neutralTex, bumpMap: neutralTex, bumpScale: 0.15,
                      roughness: 0.30, metalness: 0.0, clearcoat: 0.75, clearcoatRoughness: 0.25,
                      envMapIntensity: 0.4 },
            robot:  { map: neutralTex, bumpMap: neutralTex, bumpScale: 0.2,
                      roughness: 0.38, metalness: 0.65, clearcoat: 0.2, clearcoatRoughness: 0.4,
                      envMapIntensity: 0.7 },
            bubble: { roughness: 0.08, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.1,
                      envMapIntensity: 1.2, transparent: true, opacity: 0.55,
                      iridescence: 0.9, iridescenceIOR: 1.3, depthWrite: false },
          };
          model.traverse((o) => {
            o.renderOrder = 10;
            if (o.isMesh) o.castShadow = kind !== "bubble";
            if (!o.isMesh) return;
            const skin = new THREE.MeshPhysicalMaterial({
              vertexColors: true, depthWrite: kind !== "bubble", ...(MATS[kind] || MATS.dragon) });
            if (clipPlane) skin.clippingPlanes = [clipPlane];
            o.material = skin;
          });
          // 保留既有特效物件，其餘程序化身體隱藏（動畫段仍驅動隱藏部件，無害；
          // jaw/eyeMat 等介面引用不變，整體搖擺/役物邏輯照舊作用在 grp 上）
          const keep = new Set();
          const keepFx = (o) => { if (o) keep.add(o); };
          if (kind === "trex") { (fx.rings || []).forEach(keepFx); keepFx(fx.dust && fx.dust.points); }
          if (kind === "dragon") {
            keepFx(fx.fire && fx.fire.points); keepFx(fx.fireCore && fx.fireCore.points);
            if (ud.smoke) { grp.attach(ud.smoke.points); keepFx(ud.smoke.points);
              ud.smoke.points.position.set(0, 0.78, 0.55); }
          }
          if (kind === "cat") { keepFx(fx.coins && fx.coins.points);
            keepFx(fx.sparkle && fx.sparkle.points); } // 鈴鐺/小判/綠領已雕在模型上，不再疊程序配件
          if (kind === "robot") { (fx.beams || []).forEach((b) => { grp.attach(b); keepFx(b); });
            keepFx(fx.sparks && fx.sparks.points); }
          if (kind === "bubble") { (fx.halo || []).forEach(keepFx);
            keepFx(fx.split && fx.split.points); keepFx(fx.sparkles); } // 衛星泡已在模型上
          if (ud.spriteHolder) keepFx(ud.spriteHolder); // 2D sprite 不被換裝隱藏
          for (const child of [...grp.children]) if (!keep.has(child)) child.visible = false;
          holder.visible = !(me && me.charStyle === "2d");
          grp.add(holder);
          ud.glbHolder = holder;
          glbCharacterState[kind] = "done";
          swapped = true;
          // 特效位置對齊 GLB 頭部/身體
          if (kind === "trex") for (const ring of fx.rings || []) {
            ring.position.x = 0.95; ring.position.y = 0.42; ring.userData.baseZ = 0.72; }
          if (kind === "dragon") fx.fireOff = { x: 0, y: 0.72, z: -0.35 }; // 噴火對齊龍口
          if (kind === "robot") (fx.beams || []).forEach((b, i) =>
            b.position.set(i === 0 ? -0.18 : 0.18, 0.74, 0.30)); // 雷射眼對齊 GLB 眼位
        } catch (e) {
          glbCharacterState[kind] = "fail";
          console.warn(`GLB 角色 ${kind} 載入失敗，保留程序化模型`, e);
          if (!swapped) { // 還原程序化身體（雷射眼維持關閉，待動畫段分級開啟）
            ud.glbMixer = null; ud.glbActions = null; ud.glbCurrent = null;
            for (const child of grp.children) child.visible = true;
            (fx.beams || []).forEach((b) => { b.visible = false; });
          }
        }
      }));
    }
    async function initThree() {
      try {
        const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
        const machine = $("pk-machine");
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.toneMapping = THREE.ACESFilmicToneMapping; // 電影感色調，避免高光死白
        renderer.toneMappingExposure = 0.82;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.localClippingEnabled = true; // 角色裁切平面（不擋滾輪數字）
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.cssText = "width:100%;height:auto;display:block;border-radius:18px;touch-action:none;cursor:pointer";
        canvas.parentElement.insertBefore(renderer.domElement, canvas);
        canvas.style.display = "none";
        let lastRenderW = 0;
        const resize = () => { // 寬度沒實質變化就不重設畫布，避免手機網址列/捲軸觸發反覆縮放
          const w = Math.round(canvas.parentElement.clientWidth || machine.clientWidth || 480);
          if (Math.abs(w - lastRenderW) < 2) return;
          lastRenderW = w;
          renderer.setSize(w, w * H / W, false);
        };
        resize();
        window.addEventListener("resize", resize);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x070a18);
        const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 100);
        camera.position.set(0, 0.15, 11.4);
        camera.lookAt(0, 0, 0);

        scene.add(new THREE.AmbientLight(0xffffff, 0.55));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(3.5, 5, 6);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        scene.add(key);
        const rim = new THREE.PointLight(0x00e5ff, 6, 30);
        rim.position.set(-4, 2, 4);
        scene.add(rim);
        const rim2 = new THREE.PointLight(0xff2ea6, 5, 30);
        rim2.position.set(4, -2, 4);
        scene.add(rim2);

        /* ---------- 背景聲光場景（機台後方） ----------
           放射光束平面（旋轉）+ 霓虹光暈 Sprite + 漂浮星塵 Points +
           兩道舞台燈光束掃動；顏色/速度隨主題與模式在 renderThree 更新。
           全部透明平面/粒子，手機效能友善。 */
        const bgFx = (() => {
          const mkCanvas = (w, h, drawFn) => {
            const c = document.createElement("canvas"); c.width = w; c.height = h;
            drawFn(c.getContext("2d"), w, h);
            const tex = new THREE.CanvasTexture(c);
            tex.colorSpace = THREE.SRGBColorSpace;
            return tex;
          };
          // 放射光束貼圖（扇形條紋，中心亮邊緣淡）
          const rayTex = mkCanvas(512, 512, (x) => {
            x.translate(256, 256);
            for (let i = 0; i < 24; i++) {
              x.rotate(Math.PI / 12);
              const gr = x.createLinearGradient(0, 0, 256, 0);
              gr.addColorStop(0, "rgba(255,255,255,.85)");
              gr.addColorStop(0.55, "rgba(255,255,255,.28)");
              gr.addColorStop(1, "rgba(255,255,255,0)");
              x.fillStyle = gr;
              x.beginPath(); x.moveTo(0, 0); x.lineTo(256, -15); x.lineTo(256, 15); x.closePath(); x.fill();
            }
          });
          const rays = new THREE.Mesh(
            new THREE.PlaneGeometry(13, 13),
            new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: 0.34,
              blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
          );
          rays.position.set(0, 0.7, -1.6);
          scene.add(rays);
          const rays2 = rays.clone();
          rays2.material = rays.material.clone();
          rays2.material.opacity = 0.2;
          rays2.scale.setScalar(0.72);
          rays2.position.z = -1.3;
          scene.add(rays2);
          // 霓虹光暈
          const glowTex = mkCanvas(256, 256, (x) => {
            const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
            gr.addColorStop(0, "rgba(255,255,255,.9)");
            gr.addColorStop(0.35, "rgba(255,255,255,.38)");
            gr.addColorStop(1, "rgba(255,255,255,0)");
            x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
          });
          const glows = [];
          for (let i = 0; i < 3; i++) {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true,
              opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
            sp.scale.setScalar(5.2 + i * 1.7);
            sp.position.z = -1.9 - i * 0.25;
            scene.add(sp);
            glows.push(sp);
          }
          // 漂浮星塵粒子
          const P = 340;
          const pPos = new Float32Array(P * 3);
          const pSeed = new Float32Array(P);
          for (let i = 0; i < P; i++) {
            pPos[i * 3] = (Math.random() - 0.5) * 7.4;
            pPos[i * 3 + 1] = (Math.random() - 0.5) * 9.4;
            pPos[i * 3 + 2] = -1.15 + Math.random() * 0.9;
            pSeed[i] = Math.random() * 100;
          }
          const pGeo = new THREE.BufferGeometry();
          pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
          const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
            map: glowTex, color: 0xbfe6ff, size: 0.085, transparent: true, opacity: 0.85,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
          scene.add(particles);
          // 舞台燈光束（透明圓錐，頂部兩側掃動）+ 對應 SpotLight
          const beams = [];
          for (const side of [-1, 1]) {
            const beam = new THREE.Mesh(
              new THREE.ConeGeometry(1.35, 8.6, 24, 1, true),
              new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.10,
                blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
            );
            beam.position.set(side * 2.9, 3.4, -0.7);
            scene.add(beam);
            const spot = new THREE.SpotLight(side < 0 ? 0x00e5ff : 0xff2ea6, 26, 22, 0.42, 0.7, 1.4);
            spot.position.set(side * 2.9, 5.2, 2.6);
            scene.add(spot, spot.target);
            beams.push({ beam, spot, side });
          }
          return { rays, rays2, glows, particles, pPos, pSeed, beams };
        })();


        /* ---------- 3D 場景背景（盤面後方 z<0，面板挖空透出） ----------
           依主題程序化環境：賽博霓虹城市/昭和櫻花/宇宙行星/海洋珊瑚。
           每主題幾何 <50、粒子 <800，手機可跑；Fever 加速律動。 */
        const bg3d = (() => {
          const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...o });
          const glowMat = (color, i = 0.9) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i, roughness: 0.4 });
          const addMat = (color, op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
          const rnd = (a, b) => a + Math.random() * (b - a);
          function makePoints(n, color, size, op = 0.9) {
            const pos = new Float32Array(n * 3), seed = new Float32Array(n);
            for (let i = 0; i < n; i++) {
              pos[i * 3] = rnd(-3.6, 3.6); pos[i * 3 + 1] = rnd(-4.6, 4.6);
              pos[i * 3 + 2] = rnd(-4.4, -1.9); seed[i] = Math.random() * 100;
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
            const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size,
              transparent: true, opacity: op, depthWrite: false, toneMapped: false }));
            return { pts, pos, seed };
          }
          function drift(P, now, dt, dir, speed) { // dir 1 上升 / -1 下落，邊界回捲
            for (let i = 0; i < P.seed.length; i++) {
              let y = P.pos[i * 3 + 1] + dir * dt * speed * (0.5 + (P.seed[i] % 1));
              if (y > 4.7) y = -4.7; else if (y < -4.7) y = 4.7;
              P.pos[i * 3 + 1] = y;
              P.pos[i * 3] += Math.sin(now / 1100 + P.seed[i]) * 0.0009;
            }
            P.pts.geometry.attributes.position.needsUpdate = true;
          }
          const themes = {};
          { // 賽博霓虹城市：大樓群（窗格貼圖）+ 霓虹光柱 + 火花粒子
            const grp = new THREE.Group();
            const c = document.createElement("canvas"); c.width = 64; c.height = 128;
            const x = c.getContext("2d"); x.fillStyle = "#0a0f2a"; x.fillRect(0, 0, 64, 128);
            for (let r = 0; r < 16; r++) for (let col = 0; col < 6; col++)
              if (Math.random() < 0.42) { x.fillStyle = ["#00f5ff", "#ff2ea6", "#ffe74c", "#bfe6ff"][(Math.random() * 4) | 0];
                x.globalAlpha = rnd(0.35, 1); x.fillRect(4 + col * 10, 4 + r * 8, 6, 4); }
            const winTex = new THREE.CanvasTexture(c); winTex.colorSpace = THREE.SRGBColorSpace;
            const bMat = new THREE.MeshStandardMaterial({ map: winTex, emissive: 0xffffff,
              emissiveMap: winTex, emissiveIntensity: 0.85, roughness: 0.9 });
            const boxGeo = new THREE.BoxGeometry(1, 1, 1);
            for (let i = 0; i < 22; i++) {
              const side = i % 2 ? 1 : -1;
              const m = new THREE.Mesh(boxGeo, bMat);
              const hgt = rnd(2.2, 6.4);
              m.scale.set(rnd(0.55, 1.05), hgt, rnd(0.55, 1));
              m.position.set(side * rnd(1.7, 3.5), -4.4 + hgt / 2, rnd(-4.6, -2.6));
              grp.add(m);
            }
            const pillars = [];
            for (let i = 0; i < 6; i++) {
              const side = i % 2 ? 1 : -1;
              const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 9, 8),
                addMat(i % 3 ? 0x00f5ff : 0xff2ea6, 0.55));
              m.position.set(side * rnd(2.3, 3.3), 0, rnd(-3.4, -2.2));
              grp.add(m); pillars.push(m);
            }
            const P = makePoints(320, 0x9be7ff, 0.055); grp.add(P.pts);
            themes.cyber = { grp, pulse: [bMat], anim(now, dt, fever) {
              drift(P, now, dt, 1, fever ? 1.5 : 0.55);
              pillars.forEach((m, i) => { m.material.opacity = 0.35 + 0.3 * Math.abs(Math.sin(now / (fever ? 260 : 900) + i * 1.3)); });
            } };
          }
          { // 昭和櫻花：櫻樹+燈籠+鳥居+花瓣
            const grp = new THREE.Group();
            const trunkMat = std(0x4a2c18), pinkMat = std(0xf7a8c4, { flatShading: true, emissive: 0x90395c, emissiveIntensity: 0.35 });
            const pink2 = std(0xfbc2d9, { flatShading: true, emissive: 0xa04a6c, emissiveIntensity: 0.3 });
            const trunkGeo = new THREE.CylinderGeometry(0.09, 0.16, 2.6, 7);
            const canopyGeo = new THREE.IcosahedronGeometry(0.85, 1);
            for (let i = 0; i < 6; i++) {
              const side = i % 2 ? 1 : -1, tx = side * rnd(2.2, 3.4), tz = rnd(-4.2, -2.5), ty = rnd(-3.6, 0.6);
              const trunk = new THREE.Mesh(trunkGeo, trunkMat);
              trunk.position.set(tx, ty, tz); trunk.rotation.z = -side * 0.14; grp.add(trunk);
              for (let j = 0; j < 2; j++) {
                const cp = new THREE.Mesh(canopyGeo, j ? pink2 : pinkMat);
                cp.position.set(tx - side * j * 0.55, ty + 1.7 + j * 0.5, tz);
                cp.scale.set(1.25, 0.8, 1); grp.add(cp);
              }
            }
            const gateMat = std(0xb03024, { emissive: 0x5c130c, emissiveIntensity: 0.5 });
            for (const d of [-1, 1]) {
              const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.6, 8), gateMat);
              post.position.set(d * 1.65, 2.2, -4.5); grp.add(post);
            }
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.3, 0.3), gateMat);
            lintel.position.set(0, 4.55, -4.5); grp.add(lintel);
            const lampMat = glowMat(0xffb347, 1.3), poleMat = std(0x3a3f4a);
            const lampGeo = new THREE.SphereGeometry(0.17, 12, 10);
            const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6);
            for (let i = 0; i < 8; i++) {
              const side = i % 2 ? 1 : -1, lx = side * rnd(2.5, 3.3), ly = -3.4 + (i >> 1) * 2.1, lz = rnd(-3.2, -2.3);
              const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.set(lx, ly, lz); grp.add(pole);
              const lamp = new THREE.Mesh(lampGeo, lampMat); lamp.position.set(lx, ly + 1.3, lz); grp.add(lamp);
            }
            const P = makePoints(380, 0xffc7dd, 0.085, 0.95); grp.add(P.pts);
            themes.showa = { grp, pulse: [lampMat], anim(now, dt, fever) {
              drift(P, now, dt, -1, fever ? 1.7 : 0.62);
            } };
          }
          { // 宇宙星空：行星+光環+星雲+星塵
            const grp = new THREE.Group();
            const c = document.createElement("canvas"); c.width = 128; c.height = 64;
            const x = c.getContext("2d");
            ["#8b7bff", "#5a4bd8", "#b8aaff", "#3ee6c4", "#6a5ae0"].forEach((col, i) => {
              x.fillStyle = col; x.fillRect(0, i * 13, 128, 13); });
            const bandTex = new THREE.CanvasTexture(c); bandTex.colorSpace = THREE.SRGBColorSpace;
            const planet = new THREE.Mesh(new THREE.SphereGeometry(1.05, 28, 20),
              std(0xffffff, { map: bandTex, emissive: 0x4433aa, emissiveIntensity: 0.45, roughness: 0.6 }));
            planet.position.set(-2.5, 3.1, -4.1); grp.add(planet);
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.13, 8, 48),
              std(0xcfd8ff, { emissive: 0x5566bb, emissiveIntensity: 0.6, flatShading: true }));
            ring.position.copy(planet.position); ring.rotation.x = Math.PI / 2.35; ring.scale.z = 0.35; grp.add(ring);
            const moon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14),
              std(0xdfe6f2, { emissive: 0x66708a, emissiveIntensity: 0.5, roughness: 0.9 }));
            moon.position.set(2.8, 3.6, -3.8); grp.add(moon);
            const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14),
              std(0xff9a7a, { emissive: 0x8a3a22, emissiveIntensity: 0.55 }));
            p2.position.set(3.0, -3.2, -4.3); grp.add(p2);
            const p3 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12),
              std(0x3ee6c4, { emissive: 0x14665a, emissiveIntensity: 0.6 }));
            p3.position.set(-3.1, -2.6, -3.6); grp.add(p3);
            const nebC = document.createElement("canvas"); nebC.width = nebC.height = 128;
            const nx = nebC.getContext("2d");
            const ngr = nx.createRadialGradient(64, 64, 0, 64, 64, 64);
            ngr.addColorStop(0, "rgba(255,255,255,.85)"); ngr.addColorStop(1, "rgba(255,255,255,0)");
            nx.fillStyle = ngr; nx.fillRect(0, 0, 128, 128);
            const nebTex = new THREE.CanvasTexture(nebC);
            [[-2.2, 0.6, 0x8b7bff], [2.4, -0.8, 0x3ee6c4], [0.4, 3.8, 0xff2ea6], [-1.2, -3.8, 0x4a6bff]]
              .forEach(([px, py, col]) => {
                const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex, color: col,
                  transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
                sp.scale.setScalar(4.6); sp.position.set(px, py, -4.7); grp.add(sp);
              });
            const P = makePoints(700, 0xeaf2ff, 0.05); grp.add(P.pts);
            themes.cosmic = { grp, pulse: [], anim(now, dt, fever) {
              planet.rotation.y += dt * (fever ? 0.5 : 0.16);
              ring.rotation.z += dt * (fever ? 0.35 : 0.1);
              moon.position.y = 3.6 + Math.sin(now / 2400) * 0.18;
              p2.position.y = -3.2 + Math.cos(now / 2900) * 0.2;
              drift(P, now, dt, 1, fever ? 0.7 : 0.22);
            } };
          }
          { // 海洋珊瑚（自訂主題）：珊瑚礁+海草+氣泡+光柱+魚群
            const grp = new THREE.Group();
            const coralCols = [0xff7a59, 0xff5a8a, 0xb46bff, 0xffb347];
            const coralMats = coralCols.map((col) => std(col, { flatShading: true, emissive: col, emissiveIntensity: 0.28 }));
            const coneGeo = new THREE.ConeGeometry(0.3, 1, 7);
            const rockGeo = new THREE.IcosahedronGeometry(0.42, 0);
            for (let i = 0; i < 22; i++) {
              const side = i % 2 ? 1 : -1;
              const m = new THREE.Mesh(i % 3 ? coneGeo : rockGeo, coralMats[i % 4]);
              const sc = rnd(0.7, 1.9);
              m.scale.set(sc, sc * rnd(1, 2.1), sc);
              m.position.set(side * rnd(1.9, 3.5), -4.5 + sc * 0.55 + (i % 5) * 0.34, rnd(-4.3, -2.5));
              m.rotation.z = -side * rnd(0.05, 0.3);
              grp.add(m);
            }
            const weedMat = std(0x1f9d6b, { emissive: 0x0b5c3a, emissiveIntensity: 0.5, flatShading: true });
            const weeds = [];
            for (let i = 0; i < 8; i++) {
              const side = i % 2 ? 1 : -1;
              const m = new THREE.Mesh(new THREE.ConeGeometry(0.11, 2.6, 6), weedMat);
              m.position.set(side * rnd(2.4, 3.4), -3.4, rnd(-3.6, -2.4));
              grp.add(m); weeds.push(m);
            }
            for (let i = 0; i < 3; i++) {
              const ray = new THREE.Mesh(new THREE.ConeGeometry(0.85, 9.5, 16, 1, true), addMat(0x7fe6ff, 0.07));
              ray.position.set(-2 + i * 2, 0.6, -3.9); ray.rotation.z = 0.16; grp.add(ray);
            }
            const fishMat = glowMat(0xffd166, 0.7);
            const fishes = [];
            for (let i = 0; i < 8; i++) {
              const m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), fishMat);
              m.rotation.z = -Math.PI / 2;
              m.position.set(rnd(-3.4, 3.4), rnd(-2.4, 3.4), rnd(-3.8, -2.6));
              grp.add(m); fishes.push(m);
            }
            const P = makePoints(360, 0xcdf4ff, 0.075, 0.85); grp.add(P.pts);
            themes.custom = { grp, pulse: [fishMat], anim(now, dt, fever) {
              drift(P, now, dt, 1, fever ? 1.9 : 0.8);
              weeds.forEach((m, i) => { m.rotation.z = Math.sin(now / (fever ? 480 : 1100) + i * 1.2) * 0.16; });
              fishes.forEach((m, i) => {
                m.position.x += dt * (fever ? 1.5 : 0.55) * (i % 2 ? 1 : -1);
                m.rotation.z = (i % 2 ? -1 : 1) * Math.PI / 2 + Math.sin(now / 300 + i * 2) * 0.18;
                if (m.position.x > 3.9) m.position.x = -3.9;
                if (m.position.x < -3.9) m.position.x = 3.9;
              });
            } };
          }
          for (const th of Object.values(themes)) { th.grp.visible = false; scene.add(th.grp); }
          let last = 0;
          return { update(now, fever, theme, tint) {
            const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000)); last = now;
            for (const [k, th] of Object.entries(themes)) {
              const on = k === theme;
              th.grp.visible = on;
              if (!on) continue;
              th.grp.rotation.y = Math.sin(now / 9000) * 0.055;
              const pulse = fever ? 1 + Math.sin(now / 240) * 0.022 : 1;
              th.grp.scale.setScalar(pulse);
              for (const m of th.pulse) {
                if (m.userData.origEmissive === undefined) m.userData.origEmissive = m.emissive.getHex();
                m.emissive.set(tint || m.userData.origEmissive); // 3D 場景發光件染魔王色，離開恢復
                m.emissiveIntensity = (fever ? 1.7 : 0.95) + Math.sin(now / (fever ? 200 : 800)) * 0.3;
              }
              th.anim(now, dt, fever);
            }
          } };
        })();

        // 盤面貼圖（原 2D 繪圖）
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        // 盤面貼圖用 Basic：不受燈光/IBL 洗白，標題與 LCD 維持原色（代價：不再接角色陰影）
        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(W * 0.01, H * 0.01),
          new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true })
        );
        scene.add(board);
        // 魔王扣血數字前置平面：renderOrder 25 > 立繪 9 / GLB 與角色特效 10-11，
        // depthTest 關閉確保不被魔王深度遮擋；仍在鋼珠（30）之後，球從數字前滾過。
        const dmgTex = new THREE.CanvasTexture(dmgCanvas);
        dmgTex.colorSpace = THREE.SRGBColorSpace;
        dmgTex.anisotropy = 4;
        const dmgPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(W * 0.01, H * 0.01),
          new THREE.MeshBasicMaterial({ map: dmgTex, toneMapped: false, transparent: true,
            depthTest: false, depthWrite: false })
        );
        dmgPlane.position.z = 0.65;
        dmgPlane.renderOrder = 25;
        scene.add(dmgPlane);
        // 機台立體外框
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa7ba, roughness: 0.28, metalness: 0.92 });
        const mkBar = (w, h, x, y) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.34), frameMat);
          m.position.set(x, y, 0.1); m.castShadow = true; scene.add(m); return m;
        };
        mkBar(W * 0.01 + 0.24, 0.18, 0, H * 0.005 + 0.02);
        mkBar(W * 0.01 + 0.24, 0.18, 0, -H * 0.005 - 0.02);
        mkBar(0.18, H * 0.01 + 0.24, -W * 0.005 - 0.02, 0);
        mkBar(0.18, H * 0.01 + 0.24, W * 0.005 + 0.02, 0);
        // 盤面外形 3D 描邊（依設定即時重建）+ 框體頂飾（原創簡化造型）
        const shapeLine = new THREE.LineLoop(new THREE.BufferGeometry(),
          new THREE.LineBasicMaterial({ color: 0xffe74c }));
        shapeLine.position.z = 0.22; scene.add(shapeLine);
        const topperGroup = new THREE.Group(); scene.add(topperGroup);
        const topperMeshes = {};
        {
          const gold = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.3, metalness: 0.8, emissive: 0x664d00 });
          const mk = (geo, mat) => new THREE.Mesh(geo, mat || gold);
          const trex = new THREE.Group();
          const head = mk(new THREE.ConeGeometry(0.34, 0.72, 6)); head.rotation.z = -Math.PI / 2.4; trex.add(head);
          for (let i = 0; i < 5; i++) { const tooth = mk(new THREE.ConeGeometry(0.05, 0.16, 4)); tooth.position.set(0.18 + i * 0.09, -0.16, 0); tooth.rotation.x = Math.PI; trex.add(tooth); }
          const dragon = new THREE.Group();
          for (const d of [-1, 1]) { const horn = mk(new THREE.ConeGeometry(0.11, 0.62, 6)); horn.position.x = d * 0.34; horn.rotation.z = -d * 0.5; dragon.add(horn); }
          const cat = new THREE.Group();
          for (const d of [-1, 1]) { const ear = mk(new THREE.ConeGeometry(0.2, 0.44, 4), new THREE.MeshStandardMaterial({ color: 0xffb6c1, roughness: 0.6 })); ear.position.x = d * 0.3; cat.add(ear); }
          const robot = new THREE.Group();
          const rod = mk(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8)); rod.position.y = 0.2; robot.add(rod);
          const tipBall = mk(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00b8d4, emissiveIntensity: 0.9 })); tipBall.position.y = 0.62; robot.add(tipBall);
          robot.scale.setScalar(0.72); // 天線較高，單獨縮小避免尖端被畫面上緣裁掉
          const bubble = new THREE.Group();
          for (let i = 0; i < 5; i++) { const b = mk(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xb3e5fc, transparent: true, opacity: 0.55, roughness: 0.1 }));
            b.position.set(-0.48 + i * 0.24, Math.sin(i / 4 * Math.PI) * 0.18, 0); bubble.add(b); }
          Object.assign(topperMeshes, { trex, dragon, cat, robot, bubble });
          for (const grp of Object.values(topperMeshes)) { grp.visible = false; topperGroup.add(grp); }
          // 頂飾騎在機台上框（中心 y≈8px、縮放 0.5）：最大件（暴龍錐體）下緣
          // ≈8+36*0.5+浮動4=30px，標題牌 y38 起，完整不遮字；機器人天線尖
          // 上緣 ≈8-76*0.5=-30px，仍在相機可視範圍（約 -32px）內。
          const [, topY3] = to3D(W / 2, 8);
          topperGroup.position.set(0, topY3, 0.3);
          topperGroup.scale.setScalar(0.5);
        }
        // 不放玻璃罩：透明面在角色前方（z=0.42 > 角色 0.36）會霧化身體下半部

        // 3D 釘子（InstancedMesh）
        const pinGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.16, 10);
        pinGeo.rotateX(Math.PI / 2);
        const pinMat = new THREE.MeshStandardMaterial({ color: 0xd7e6f5, roughness: 0.22, metalness: 0.95 });
        const pinMesh = new THREE.InstancedMesh(pinGeo, pinMat, 340); // 容量預留三種盤面，切換時改 count
        const dummy = new THREE.Object3D();
        pinMesh.count = Math.min(pins.length, 340);
        pins.slice(0, pinMesh.count).forEach((pin, i) => {
          const [x, y] = to3D(pin.x, pin.y);
          dummy.position.set(x, y, 0.1);
          dummy.updateMatrix();
          pinMesh.setMatrixAt(i, dummy.matrix);
        });
        pinMesh.castShadow = true;
        scene.add(pinMesh);

        // 金屬發射軌道（TubeGeometry 沿實際路徑）
        const railPts = [];
        for (let sDist = 0; sDist <= RAIL_VERT + RAIL_ARC + 300; sDist += 18) {
          const p = railPos(sDist);
          const [x, y] = to3D(p.x, p.y);
          railPts.push(new THREE.Vector3(x, y, 0.16));
        }
        const railCurve = new THREE.CatmullRomCurve3(railPts);
        const railMesh = new THREE.Mesh(
          new THREE.TubeGeometry(railCurve, 90, 0.045, 10),
          new THREE.MeshStandardMaterial({ color: 0xc9d6e4, roughness: 0.18, metalness: 0.96 })
        );
        railMesh.castShadow = true;
        scene.add(railMesh);

        // 中央金色役物
        const ornMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.105, 28, 20),
          new THREE.MeshStandardMaterial({ color: 0xd8a820, roughness: 0.3, metalness: 0.9, emissive: 0x332200, emissiveIntensity: 0.5 })
        );
        { const [x, y] = to3D(W / 2, 118); ornMesh.position.set(x, y, 0.2); }
        ornMesh.castShadow = true;
        scene.add(ornMesh);

        // 風車
        const wmMeshes = [0, 1, 2, 3].map((wi) => { const wm = windmills[wi] || { x: -100, y: -100 };
          const grp = new THREE.Group();
          const bladeMat = new THREE.MeshStandardMaterial({ color: 0xff2ea6, roughness: 0.35, metalness: 0.4, emissive: 0x55002e });
          for (let i = 0; i < 4; i++) {
            const blade = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), bladeMat);
            blade.scale.set(1.25, 0.55, 0.35);
            const holder = new THREE.Group();
            blade.position.x = 0.15;
            holder.add(blade);
            holder.rotation.z = i * Math.PI / 2;
            grp.add(holder);
          }
          const [x, y] = to3D(wm.x, wm.y);
          grp.position.set(x, y, 0.16);
          grp.visible = !!windmills[wi];
          scene.add(grp);
          return grp;
        });

        // LED 燈條
        const ledGeo = new THREE.SphereGeometry(0.038, 10, 8);
        const ledMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x00e5ff, emissiveIntensity: 1.0 });
        const ledMesh = new THREE.InstancedMesh(ledGeo, ledMat, 44);
        let li = 0;
        for (let i = 0; i < 22; i++) {
          const y = 96 + i * ((H - 150) / 21);
          for (const x of [9, W - 9]) {
            const [px, py] = to3D(x, y);
            dummy.position.set(px, py, 0.3);
            dummy.updateMatrix();
            ledMesh.setMatrixAt(li++, dummy.matrix);
          }
        }
        scene.add(ledMesh);

        // 鋼珠池（鉻金屬球）
        const ballGeo = new THREE.SphereGeometry(BALL_R * 0.01, 24, 18);
        const ballMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.08, metalness: 1 });
        const ballPool = [];
        for (let i = 0; i < 48; i++) {
          const m = new THREE.Mesh(ballGeo, ballMat.clone()); // 各自材質：金珠/燃燒染色
          m.material.depthTest = false; // 球永遠畫在液晶/角色（renderOrder 10）之前，像從螢幕前滾過
          m.renderOrder = 30;
          m.castShadow = true;
          m.visible = false;
          scene.add(m);
          ballPool.push(m);
        }
        /* ---------- 3D 寫實中間角色 ----------
           基本幾何體組裝的頭/上半身：拉長頭骨、可開合下顎、上下尖牙、
           眉骨與眼睛、鼻孔、頸部，皮膚用 Canvas 程序鱗片紋理（map+bump）。
           五種角色共用骨架，換配色/角/耳/天線/材質區分。 */
        /* 皮膚程序紋理（512px）：斑駁底色 + 大小不一鱗片 + 皺褶暗線，
           同步產生 bump（鱗片/皺褶高度）與 roughness（濕潤區較光滑）三張圖。 */
        function skinTextures(base, dark, light, stripe) {
          const N = 1024;
          const mk = () => { const c = document.createElement("canvas"); c.width = c.height = N; return [c, c.getContext("2d")]; };
          const [cMap, x] = mk(), [cBump, xb] = mk(), [cRough, xr] = mk();
          let seed = 1234567;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          x.fillStyle = base; x.fillRect(0, 0, N, N); // 不透明底，杜絕 alpha 半透明
          const grad = x.createLinearGradient(0, 0, 0, N);
          grad.addColorStop(0, light); grad.addColorStop(0.5, base); grad.addColorStop(1, dark);
          x.fillStyle = grad; x.fillRect(0, 0, N, N);
          xb.fillStyle = "#808080"; xb.fillRect(0, 0, N, N);
          xr.fillStyle = "#a8a8a8"; xr.fillRect(0, 0, N, N); // 基礎 roughness ~0.66
          // 大面積斑駁（深橄欖/褐色雲斑）
          for (let i = 0; i < 170; i++) {
            const bx = rnd() * N, by = rnd() * N, br = 40 + rnd() * 190;
            const g = x.createRadialGradient(bx, by, 0, bx, by, br);
            const tone = ["38,34,18","112,96,58","74,86,62","52,46,30"][Math.floor(rnd()*4)];
            g.addColorStop(0, `rgba(${tone},${0.10 + rnd() * 0.20})`);
            g.addColorStop(1, `rgba(${tone},0)`);
            x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
          }
          // 濕潤高光區：roughness 圖上較暗（更光滑）+ 顏色圖微亮
          for (let i = 0; i < 46; i++) {
            const bx = rnd() * N, by = rnd() * N, br = 18 + rnd() * 60;
            const g = xr.createRadialGradient(bx, by, 0, bx, by, br);
            g.addColorStop(0, "rgba(70,70,70,.55)"); g.addColorStop(1, "rgba(70,70,70,0)");
            xr.fillStyle = g; xr.beginPath(); xr.arc(bx, by, br, 0, 7); xr.fill();
            x.fillStyle = "rgba(255,248,225,.05)";
            x.beginPath(); x.arc(bx, by, br * 0.7, 0, 7); x.fill();
          }
          // 鱗片：列高與鱗寬隨機變化，邊緣暗線 + 上緣受光
          let y = -10;
          while (y < N + 20) {
            const rowH = (13 + (y / N) * 17) * (0.8 + rnd() * 0.5);
            let cx = -20 - rnd() * 20;
            while (cx < N + 20) {
              const w = (15 + (y / N) * 22) * (0.75 + rnd() * 0.6), r = w * (0.62 + rnd() * 0.25);
              const tone = rnd();
              x.beginPath(); x.arc(cx, y, r, 0.08 * Math.PI, 0.92 * Math.PI);
              x.fillStyle = tone < 0.5 ? `rgba(0,0,0,${0.05 + rnd() * 0.15})`
                                       : `rgba(255,244,210,${0.03 + rnd() * 0.09})`;
              x.fill();
              x.strokeStyle = "rgba(12,10,5,.5)"; x.lineWidth = 1.8; x.stroke();
              x.beginPath(); x.arc(cx - r * 0.25, y + r * 0.28, r * 0.45, 0.25 * Math.PI, 0.75 * Math.PI);
              x.strokeStyle = "rgba(255,252,235,.10)"; x.lineWidth = 1.6; x.stroke();
              xb.beginPath(); xb.arc(cx, y, r, 0.08 * Math.PI, 0.92 * Math.PI);
              xb.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.3})`; xb.fill();
              xb.strokeStyle = "rgba(0,0,0,.85)"; xb.lineWidth = 2.4; xb.stroke();
              cx += w;
            }
            y += rowH;
          }
          // 皺褶暗線（不規則曲線，顏色+bump 同步）
          for (let i = 0; i < 42; i++) {
            const sx = rnd() * N, sy = rnd() * N, len = 40 + rnd() * 130, ang = rnd() * Math.PI;
            for (const [ctx, style, lw] of [[x, "rgba(10,8,4,.38)", 2.2], [xb, "rgba(0,0,0,.8)", 3]]) {
              ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 26,
                                   sy + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 26,
                                   sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
              ctx.stroke();
            }
          }
          // 細噪點
          for (let i = 0; i < 5200; i++) {
            x.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,.20)" : "rgba(255,246,220,.12)";
            x.fillRect(rnd() * N, rnd() * N, 1.7, 1.7);
          }
          // 毛孔：細密凹點（bump 高度圖為主，顏色圖微暗）
          for (let i = 0; i < 9000; i++) {
            const px = rnd() * N, py = rnd() * N, pr = 0.8 + rnd() * 2.2;
            xb.fillStyle = "rgba(0,0,0,.55)";
            xb.beginPath(); xb.arc(px, py, pr, 0, 7); xb.fill();
            x.fillStyle = "rgba(0,0,0,.16)";
            x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
          }
          // 疤痕：暗色不規則細線（淺色會在吻部形成白線）
          for (let i = 0; i < 6; i++) {
            const sx = rnd() * N, sy = rnd() * N, len = 60 + rnd() * 160, ang = rnd() * Math.PI;
            for (const [ctx, style, lw] of [[x, "rgba(62,50,32,.5)", 2.2], [xb, "rgba(0,0,0,.7)", 3.4]]) {
              ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.5 + (rnd() - 0.5) * 34,
                                   sy + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 34,
                                   sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
              ctx.stroke();
            }
          }
          if (stripe) { // 貓的虎斑
            x.fillStyle = "rgba(90,45,10,.4)";
            for (let i = 0; i < 7; i++) x.fillRect(i * 160 + 28, 0, 40, N);
          }
          const toTex = (c, srgb) => {
            const t = new THREE.CanvasTexture(c);
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(2, 2);
            t.anisotropy = 4;
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            return t;
          };
          // 高度圖 Sobel 轉 normalMap（比 bump 立體感強得多）
          const cNorm = document.createElement("canvas"); cNorm.width = cNorm.height = N;
          const xn = cNorm.getContext("2d");
          const hData = xb.getImageData(0, 0, N, N).data;
          const nImg = xn.createImageData(N, N);
          const hAt = (hx, hy) => hData[(((hy + N) % N) * N + ((hx + N) % N)) * 4] / 255;
          const strength = 2.2;
          for (let hy = 0; hy < N; hy++) for (let hx = 0; hx < N; hx++) {
            const dx = (hAt(hx + 1, hy - 1) + 2 * hAt(hx + 1, hy) + hAt(hx + 1, hy + 1))
                     - (hAt(hx - 1, hy - 1) + 2 * hAt(hx - 1, hy) + hAt(hx - 1, hy + 1));
            const dy = (hAt(hx - 1, hy + 1) + 2 * hAt(hx, hy + 1) + hAt(hx + 1, hy + 1))
                     - (hAt(hx - 1, hy - 1) + 2 * hAt(hx, hy - 1) + hAt(hx + 1, hy - 1));
            let nx = -dx * strength, ny = dy * strength, nz = 1;
            const inv = 1 / Math.hypot(nx, ny, nz);
            const o = (hy * N + hx) * 4;
            nImg.data[o] = (nx * inv * 0.5 + 0.5) * 255;
            nImg.data[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
            nImg.data[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
            nImg.data[o + 3] = 255;
          }
          xn.putImageData(nImg, 0, 0);
          return { map: toTex(cMap, true), normalMap: toTex(cNorm),
                   bumpMap: toTex(cBump), roughnessMap: toTex(cRough) };
        }
        // 琥珀虹膜紋理（放射紋 + 外圈暗環）
        function irisTexture(hex) {
          const c = document.createElement("canvas"); c.width = c.height = 128;
          const x = c.getContext("2d");
          const col = "#" + hex.toString(16).padStart(6, "0");
          const g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
          g.addColorStop(0, "#1a0e02"); g.addColorStop(0.34, col);
          g.addColorStop(0.78, col); g.addColorStop(0.96, "#140a02"); g.addColorStop(1, "#000");
          x.fillStyle = g; x.fillRect(0, 0, 128, 128);
          let seed = 98765;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          for (let i = 0; i < 240; i++) { // 虹膜放射纖維
            const a = rnd() * Math.PI * 2, r0 = 20 + rnd() * 8, r1 = 44 + rnd() * 16;
            x.strokeStyle = rnd() < 0.5 ? "rgba(0,0,0,.4)" : "rgba(255,230,170,.35)";
            x.lineWidth = 1;
            x.beginPath();
            x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
            x.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1);
            x.stroke();
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        }
        // 牙齒象牙紋理：微黃漸層 + 裂紋 + 牙根暗色
        function toothTexture() {
          const c = document.createElement("canvas"); c.width = 128; c.height = 256;
          const x = c.getContext("2d");
          const g = x.createLinearGradient(0, 0, 0, 256);
          g.addColorStop(0, "#d9c69c"); g.addColorStop(0.55, "#c9b586"); g.addColorStop(1, "#8f7448");
          x.fillStyle = g; x.fillRect(0, 0, 128, 256);
          let seed = 13579;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          for (let i = 0; i < 26; i++) { // 裂紋
            x.strokeStyle = `rgba(110,88,50,${0.25 + rnd() * 0.3})`; x.lineWidth = 1;
            const sx = rnd() * 128, sy = rnd() * 200;
            x.beginPath(); x.moveTo(sx, sy);
            x.lineTo(sx + (rnd() - 0.5) * 22, sy + 26 + rnd() * 60); x.stroke();
          }
          for (let i = 0; i < 300; i++) {
            x.fillStyle = rnd() < 0.5 ? "rgba(120,96,55,.18)" : "rgba(255,250,235,.16)";
            x.fillRect(rnd() * 128, rnd() * 256, 2, 2);
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        }
        // 招財貓白毛紋理：細毛噪點 + 淡奶油斑塊（無鱗片）
        function furTextures() {
          const N = 512, c = document.createElement("canvas"); c.width = c.height = N;
          const x = c.getContext("2d");
          let seed = 424242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          x.fillStyle = "#e7dbc2"; x.fillRect(0, 0, N, N);
          for (let i = 0; i < 60; i++) { // 奶油色柔斑
            const bx = rnd()*N, by = rnd()*N, br = 30+rnd()*110;
            const g = x.createRadialGradient(bx,by,0,bx,by,br);
            g.addColorStop(0, `rgba(205,182,140,${0.20+rnd()*0.22})`); g.addColorStop(1, "rgba(205,182,140,0)");
            x.fillStyle = g; x.beginPath(); x.arc(bx,by,br,0,7); x.fill();
          }
          for (let i = 0; i < 26000; i++) { // 細毛絲
            const hx = rnd()*N, hy = rnd()*N, a = Math.PI/2 + (rnd()-0.5)*0.9, len = 4+rnd()*9;
            x.strokeStyle = rnd()<0.5 ? "rgba(150,128,96,.38)" : "rgba(238,230,212,.45)";
            x.lineWidth = 0.8; x.beginPath(); x.moveTo(hx,hy);
            x.lineTo(hx+Math.cos(a)*len, hy+Math.sin(a)*len); x.stroke();
          }
          const t = new THREE.CanvasTexture(c);
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2,2);
          t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
          return { map: t, bumpMap: t, bumpScale: 0.06 };
        }
        // 機器人拉絲金屬紋理：水平細紋 + 面板接縫 + 鉚釘點
        function brushedMetalTexture() {
          const N = 512, c = document.createElement("canvas"); c.width = c.height = N;
          const x = c.getContext("2d");
          let seed = 777001; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          const g = x.createLinearGradient(0,0,N,N);
          g.addColorStop(0,"#e6eef6"); g.addColorStop(0.5,"#c3d2e0"); g.addColorStop(1,"#a8bccd");
          x.fillStyle = g; x.fillRect(0,0,N,N);
          for (let i = 0; i < 5200; i++) { // 拉絲
            const y = rnd()*N;
            x.strokeStyle = rnd()<0.5 ? "rgba(255,255,255,.13)" : "rgba(40,55,70,.13)";
            x.lineWidth = 0.7; x.beginPath(); x.moveTo(rnd()*N*0.4, y);
            x.lineTo(N*0.6+rnd()*N*0.4, y+(rnd()-0.5)*2); x.stroke();
          }
          x.strokeStyle = "rgba(45,60,75,.55)"; x.lineWidth = 3; // 面板接縫
          x.strokeRect(26,26,N-52,N-52); x.beginPath();
          x.moveTo(0,N*0.72); x.lineTo(N,N*0.72); x.stroke();
          for (const [rx,ry] of [[44,44],[N-44,44],[44,N-44],[N-44,N-44]]) { // 鉚釘
            const rg = x.createRadialGradient(rx-3,ry-3,1,rx,ry,11);
            rg.addColorStop(0,"#eef4fa"); rg.addColorStop(0.6,"#8fa5ba"); rg.addColorStop(1,"#4c5e70");
            x.fillStyle = rg; x.beginPath(); x.arc(rx,ry,10,0,7); x.fill();
          }
          const t = new THREE.CanvasTexture(c);
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
          return t;
        }
        /* ---------- 三主角專屬建模（原創設計，僅參考比例/配色/姿態） ----------
           暴龍：頭約佔全身 1/3、粗頸與軀幹一體 lathe、寬短吻、眉脊下小琥珀眼。
           火龍：橘身 + 奶油大肚皮 + 藍綠大翼膜、長頸小頭、後彎雙角（自有角形）、尾焰。
           招財貓：圓大臉約佔全身半、紅耳內、大眼微笑（無額斑/無眨眼吐舌）、
           綠領金鈴、舉右手露粉肉球、小判寫「福」。
           連續形體為主：lathe 軀幹、變徑 tube 頸/臂/尾/角，減少球體堆疊感。
           動畫介面與舊骨架相同：head/jaw/eyeMat/eyelids/nostrilWings/neckFolds/
           fx（rings+dust / wings+fire / coins+sparkle+bell+koban）/paw/smoke。 */
        function buildHeroCharacter(kind) {
          const grp = new THREE.Group();
          const fx = {};
          grp.userData.fx = fx;
          let seed = kind === "trex" ? 13579 : kind === "dragon" ? 24680 : 97531;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          const M = (color, o = {}) => new THREE.MeshPhysicalMaterial({
            color, roughness: 0.5, metalness: 0, transparent: false, opacity: 1,
            depthWrite: true, ...o });
          const add = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z); m.scale.set(sx, sy, sz);
            m.castShadow = true; parent.add(m); return m;
          };
          // 有機噪聲位移（低振幅，保持平滑融合不碎面）
          const sculpt = (geo, amp) => {
            const pos = geo.attributes.position, v = new THREE.Vector3();
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i);
              const n = Math.sin(v.x * 11 + v.y * 7) * 0.55
                      + Math.sin(v.y * 13 - v.z * 9) * 0.3
                      + Math.sin((v.x + v.z) * 17) * 0.15;
              const len = Math.max(v.length(), 0.001);
              v.addScaledVector(v.clone().divideScalar(len), n * amp);
              pos.setXYZ(i, v.x, v.y, v.z);
            }
            geo.computeVertexNormals(); return geo;
          };
          const ell = (parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, amp = 0) => {
            const g = new THREE.SphereGeometry(r, 48, 32);
            return add(parent, amp ? sculpt(g, amp) : g, mat, x, y, z, sx, sy, sz);
          };
          // lathe 連續軀幹：profile = [[半徑, y], ...] 由下而上
          const lathe = (parent, profile, mat, x = 0, y = 0, z = 0, sx = 1, sz = 1, amp = 0) => {
            const pts = profile.map(([r, py]) => new THREE.Vector2(Math.max(r, 0.001), py));
            const g = new THREE.LatheGeometry(pts, 56);
            return add(parent, amp ? sculpt(g, amp) : g, mat, x, y, z, sx, 1, sz);
          };
          // 變徑管：沿曲線逐環收細（頸/手臂/尾巴/角/鬍鬚），兩端球封口融合
          const tube = (parent, pts, r0, r1, mat, seg = 36) => {
            const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
            const frames = curve.computeFrenetFrames(seg, false);
            const radial = 20, posArr = [], idx = [];
            for (let i = 0; i <= seg; i++) {
              const t = i / seg, c = curve.getPointAt(t);
              const r = r0 + (r1 - r0) * t;
              const N = frames.normals[Math.min(i, seg)], B = frames.binormals[Math.min(i, seg)];
              for (let j = 0; j <= radial; j++) {
                const a = j / radial * Math.PI * 2;
                posArr.push(c.x + (Math.cos(a) * N.x + Math.sin(a) * B.x) * r,
                            c.y + (Math.cos(a) * N.y + Math.sin(a) * B.y) * r,
                            c.z + (Math.cos(a) * N.z + Math.sin(a) * B.z) * r);
              }
            }
            for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
              const a = i * (radial + 1) + j, b = a + radial + 1;
              idx.push(a, a + 1, b, b, a + 1, b + 1);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
            g.setIndex(idx); g.computeVertexNormals();
            const m = add(parent, g, mat);
            const p0 = pts[0], p1 = pts[pts.length - 1];
            ell(parent, r0 * 0.98, mat, p0[0], p0[1], p0[2]);
            if (r1 > 0.012) ell(parent, r1 * 0.98, mat, p1[0], p1[1], p1[2]);
            return m;
          };
          const makePoints = (parent, n, color, size, opacity = 0.85) => {
            const pos = new Float32Array(n * 3), sd = new Float32Array(n);
            for (let i = 0; i < n; i++) { sd[i] = rnd(); pos[i * 3 + 1] = -99; }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
            const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size,
              transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
            points.castShadow = false; points.frustumCulled = false; parent.add(points);
            return { points, pos, seed: sd, n };
          };
          let glowTex = null;
          const glowSprite = (parent, x, y, z, scale, color = 0xffffff, opacity = 0.8) => {
            if (!glowTex) {
              const c = document.createElement("canvas"); c.width = c.height = 64;
              const gx = c.getContext("2d");
              const g = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
              g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.55)");
              g.addColorStop(1, "rgba(255,255,255,0)");
              gx.fillStyle = g; gx.fillRect(0, 0, 64, 64);
              glowTex = new THREE.CanvasTexture(c);
            }
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color,
              transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
            sp.position.set(x, y, z); sp.scale.setScalar(scale); parent.add(sp); return sp;
          };
          const eyelids = [], nostrilWings = [], neckFolds = [];
          // 眼睛：白眼球（暴龍無）+ 虹膜 + 瞳孔 + 雙高光 + 上眼皮殼（眨眼）
          const makeEye = (parent, side, x, y, z, r, irisHex, lidMat, o = {}) => {
            const g = new THREE.Group(); g.position.set(x, y, z);
            g.rotation.y = side * (o.yaw ?? 0.22); parent.add(g);
            if (o.socket) ell(g, r * 1.45, M(0x1c1a10, { roughness: 0.95 }), 0, 0, -r * 0.35, 1, 0.9, 0.6);
            if (o.white !== false)
              ell(g, r, M(0xffffff, { roughness: 0.12, clearcoat: 1 }), 0, 0, 0, 0.92, 1.08, 0.72);
            const irisMat = new THREE.MeshPhysicalMaterial({ map: irisTexture(irisHex),
              roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4,
              emissive: irisHex, emissiveIntensity: 0.10, transparent: false, depthWrite: true });
            add(g, new THREE.CircleGeometry(r * (o.irisScale ?? 0.66), 32), irisMat, 0, 0, r * 0.60, 1, 1.12, 1);
            ell(g, r * 0.30, M(0x0a0605, { roughness: 0.15, clearcoat: 1 }),
              0, 0, r * 0.80, o.slit ? 0.42 : 0.85, 1.25, 0.35); // 瞳孔（暴龍直立裂瞳）
            const hl = ell(g, r * 0.20, new THREE.MeshBasicMaterial({ color: 0xffffff }),
              -r * 0.22, r * 0.34, r * 0.88, 1, 1, 0.4);
            hl.castShadow = false;
            const hl2 = ell(g, r * 0.10, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
              r * 0.26, -r * 0.30, r * 0.88, 1, 1, 0.4);
            hl2.castShadow = false;
            const lid = add(g, new THREE.SphereGeometry(r * 1.14, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.40),
              lidMat, 0, r * 0.16, r * 0.10, 0.98, 1, 0.85);
            lid.rotation.x = o.lidBase ?? 0.30;
            lid.userData.baseRotX = lid.rotation.x;
            eyelids.push(lid);
            if (o.lash) { // 上睫毛弧線
              const pts = [];
              for (let i = 0; i <= 8; i++) {
                const a = Math.PI * (0.08 + i / 8 * 0.84);
                pts.push([Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.10, r * 0.62]);
              }
              tube(g, pts, r * 0.10, r * 0.10, M(0x2a1c12, { roughness: 0.6 }), 24);
            }
            return irisMat;
          };
          // 牙齒弧列：大小不一、微內傾，down=上排朝下
          const teethArc = (parent, n, y, zFront, rx, rz, baseLen, mat, down, o = {}) => {
            for (let i = 0; i < n; i++) {
              const a = (i / (n - 1) - 0.5) * 2 * (o.spread ?? 1.12) + (rnd() - 0.5) * 0.05;
              const prof = (o.frontBig ? 1.15 - Math.abs(a) * 0.35
                : 0.62 + Math.sin(Math.min(Math.abs(a) / 1.12, 1) * Math.PI * 0.72) * 0.62);
              const len = baseLen * prof * (0.85 + rnd() * 0.35);
              const tooth = add(parent, new THREE.ConeGeometry(baseLen * 0.30 * (0.9 + rnd() * 0.3), len, 10),
                mat, Math.sin(a) * rx, y + (down ? -len / 2 : len / 2),
                zFront - (1 - Math.cos(a)) * rz);
              tooth.rotation.set(down ? Math.PI - 0.08 : 0.08, 0, Math.sin(a) * (down ? 0.22 : -0.16));
            }
          };
          const mouthMats = () => ({
            mouth: M(0x3d0a10, { roughness: 0.35, clearcoat: 0.8, emissive: 0x140103, emissiveIntensity: 0.5 }),
            gum: M(0x5c1420, { roughness: 0.4, clearcoat: 0.7 }),
            tongue: M(0x8e2a3a, { roughness: 0.25, clearcoat: 1 }),
          });
          let head, jaw, eyeMat;

          if (kind === "trex") {
            /* ===== 暴龍：灰綠橄欖濕亮皮膚、大頭粗頸一體、寬短吻 ===== */
            const skinMat = new THREE.MeshPhysicalMaterial({
              ...skinTextures("#83825e", "#4c4e36", "#b0ac84"),
              normalScale: new THREE.Vector2(0.85, 0.85), bumpScale: 0.22,
              roughness: 0.78, envMapIntensity: 0.5, emissive: 0x22241a, emissiveIntensity: 0.45,
              clearcoat: 0.45, clearcoatRoughness: 0.42, // 提亮補光、防髒濁
              transparent: false, opacity: 1, depthWrite: true });
            const throatMat = new THREE.MeshPhysicalMaterial({
              ...skinTextures("#7c7a5c", "#4a4c38", "#a8a480"),
              roughness: 0.88, clearcoat: 0.35, clearcoatRoughness: 0.5,
              transparent: false, opacity: 1, depthWrite: true });
            const toothMat = M(0xf0e6cc, { map: toothTexture(), roughness: 0.5, clearcoat: 0.25 });
            const { mouth, gum, tongue } = mouthMats();
            // 軀幹+粗頸一體 lathe：肩寬 → 頸極粗 → 頭基融合（無部件接縫）
            lathe(grp, [[0.02, -1.62], [0.62, -1.58], [0.80, -1.34], [0.78, -1.05],
                        [0.68, -0.72], [0.57, -0.42], [0.50, -0.16], [0.46, 0.06], [0.40, 0.26], [0.02, 0.38]],
              skinMat, 0, 0, -0.30, 1.06, 0.86, 0.010);
            // 喉部淺橄欖面（貼合頸前）
            ell(grp, 0.42, throatMat, 0, -0.52, -0.02, 0.78, 1.45, 0.55, 0.006);
            // 頸部皺褶環（粗頸皮膚折，咆哮繃緊）
            for (let i = 0; i < 4; i++) {
              const fold = add(grp, new THREE.TorusGeometry(0.50 - i * 0.035, 0.030, 10, 40),
                throatMat, 0, -0.18 - i * 0.20, -0.16 - i * 0.02, 1.02, 1, 0.84);
              fold.rotation.x = Math.PI / 2 - 0.30;
              fold.userData.baseScale = fold.scale.clone();
              neckFolds.push(fold);
            }
            head = new THREE.Group(); head.position.set(0, 0.34, 0.02); grp.add(head);
            // 頭骨：大而深，後腦寬、吻部寬短（兩段連續收窄，非長吻）
            ell(head, 0.52, skinMat, 0, 0.10, -0.14, 0.94, 0.92, 1.18, 0.010);
            ell(head, 0.42, skinMat, 0, 0.02, 0.34, 0.80, 0.74, 1.22, 0.009); // 吻部拉長收窄
            ell(head, 0.30, skinMat, 0, -0.03, 0.68, 0.78, 0.66, 1.05, 0.008); // 吻端前移
            ell(head, 0.30, skinMat, 0, 0.34, 0.02, 0.92, 0.55, 1.45, 0.008); // 頭頂/鼻樑隆起
            for (const side of [-1, 1]) {
              ell(head, 0.30, skinMat, side * 0.36, -0.16, -0.02, 0.62, 1.0, 1.25, 0.009); // 咬肌
              const brow = ell(head, 0.20, skinMat, side * 0.31, 0.34, 0.24, 1.15, 0.52, 1.35, 0.007); // 眉脊棚
              brow.rotation.set(0.18, side * 0.28, -side * 0.32);
              for (let kb = 0; kb < 3; kb++) // 眉脊角質瘤（低調，非招牌斑紋）
                ell(head, 0.042 - kb * 0.007, throatMat,
                  side * (0.24 + kb * 0.085), 0.435 - kb * 0.02, 0.36 - kb * 0.13, 1, 0.72, 1);
            }
            // 小而銳利的琥珀眼，藏在眉脊下
            for (const side of [-1, 1])
              eyeMat = makeEye(head, side, side * 0.335, 0.20, 0.34, 0.068, 0xd98a16, skinMat,
                { white: false, socket: true, slit: true, irisScale: 0.92, yaw: 0.42, lidBase: 0.42 });
            // 鼻孔：吻端上方深陷裂縫 + 鼻翼（呼吸張合）
            const noseMat = M(0x141008, { roughness: 0.95 });
            for (const side of [-1, 1]) {
              const nostril = ell(head, 0.050, noseMat, side * 0.13, 0.16, 0.78, 0.75, 0.5, 1.7);
              nostril.rotation.y = side * 0.35;
              const wing = ell(head, 0.082, skinMat, side * 0.155, 0.205, 0.72, 0.85, 0.52, 1.5, 0.005);
              wing.userData.baseScale = wing.scale.clone();
              nostrilWings.push(wing);
            }
            // 口腔 + 上牙齦 + 粗大象牙齒（大小不一）
            ell(head, 0.34, mouth, 0, -0.20, 0.28, 0.82, 0.62, 1.35);
            ell(head, 0.32, gum, 0, -0.245, 0.40, 0.88, 0.32, 1.28);
            teethArc(head, 18, -0.27, 0.88, 0.28, 0.46, 0.13, toothMat, true); // 牙縮短整齊
            // 深厚下顎（樞紐耳下）
            jaw = new THREE.Group(); jaw.position.set(0, -0.30, -0.22); head.add(jaw);
            ell(jaw, 0.36, skinMat, 0, -0.10, 0.38, 0.84, 0.58, 1.55, 0.009);
            ell(jaw, 0.24, throatMat, 0, -0.22, 0.48, 0.82, 0.5, 1.45, 0.006); // 下顎底淺色
            for (const side of [-1, 1])
              ell(jaw, 0.20, skinMat, side * 0.28, -0.04, 0.06, 0.6, 0.95, 1.15, 0.008); // 顎角肌肉
            ell(jaw, 0.30, gum, 0, 0.015, 0.44, 0.82, 0.28, 1.35);
            ell(jaw, 0.22, tongue, 0, 0.045, 0.44, 0.72, 0.24, 1.55); // 舌
            teethArc(jaw, 14, 0.05, 0.92, 0.25, 0.42, 0.105, toothMat, false);
            // 極小前臂：變徑管 + 雙爪（胸前兩側，經典布局裁切線上方）
            fx.arms = [];
            const clawMat = M(0xd8c69a, { roughness: 0.45, clearcoat: 0.3 });
            for (const side of [-1, 1]) {
              const armG = new THREE.Group(); armG.position.set(side * 0.50, -0.52, 0.10); grp.add(armG);
              tube(armG, [[0, 0, 0], [side * 0.07, -0.16, 0.07], [side * 0.10, -0.28, 0.18]],
                0.075, 0.045, skinMat, 20);
              for (let cl = 0; cl < 2; cl++) {
                const claw = add(armG, new THREE.ConeGeometry(0.026, 0.13, 8), clawMat,
                  side * (0.085 + cl * 0.05), -0.34, 0.26);
                claw.rotation.set(2.0, 0, side * (cl ? -0.35 : 0.35));
              }
              fx.arms.push({ g: armG, side });
            }
            // 長尾由肩後捲向左側（單一變徑管，波浪動畫整體擺）
            const tailMesh = tube(grp, [[-0.35, -1.05, -0.55], [-0.85, -0.92, -0.45],
              [-1.12, -0.55, -0.30], [-1.08, -0.12, -0.22]], 0.20, 0.045, skinMat, 40);
            fx.tail = [{ m: tailMesh, x: 0, i: 3 }];
            // 咆哮聲波環 x3 + 塵土
            fx.rings = [];
            for (let i = 0; i < 3; i++) {
              const ring = add(grp, new THREE.TorusGeometry(0.36, 0.022, 8, 44),
                new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false }),
                0, 0.06, 1.18);
              ring.castShadow = false; fx.rings.push(ring);
            }
            fx.dust = makePoints(grp, 60, 0xd8c49a, 0.045, 0.5);

          } else if (kind === "dragon") {
            /* ===== 火龍：橘身、奶油大肚、藍綠翼膜、長頸小頭、尾焰（原創角形） ===== */
            const skinMat = M(0xe8701f, { roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.4,
              sheen: 0.4, sheenColor: 0xffb060, envMapIntensity: 0.35 });
            const skinDark = M(0xc2521a, { roughness: 0.5, clearcoat: 0.35 });
            const creamMat = M(0xe3c891, { roughness: 0.72, clearcoat: 0.08, envMapIntensity: 0.12 }); // 肚皮降曝
            const creamLine = M(0xe3c184, { roughness: 0.6 });
            const hornMat = M(0xf3e3bc, { roughness: 0.38, clearcoat: 0.55 });
            const toothMat = M(0xfff6e0, { roughness: 0.35, clearcoat: 0.5 });
            const { mouth, gum, tongue } = mouthMats();
            // 翼膜：藍綠漸層（頂點色）雙面
            const wingMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45,
              clearcoat: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.97,
              emissive: 0x06303f, emissiveIntensity: 0.35, depthWrite: true });
            // 軀幹 lathe（梨形）+ 奶油大肚皮佔正面大半
            lathe(grp, [[0.02, -1.58], [0.52, -1.52], [0.64, -1.24], [0.60, -0.92],
                        [0.48, -0.60], [0.36, -0.34], [0.28, -0.12], [0.02, 0.02]],
              skinMat, 0, 0, -0.18, 0.98, 0.82);
            ell(grp, 0.52, creamMat, 0, -0.88, 0.10, 0.86, 1.22, 0.62); // 大肚皮
            for (let i = 0; i < 5; i++) { // 肚皮分節弧線
              const y = -0.44 - i * 0.21, w = 0.30 + Math.sin(i / 4 * Math.PI) * 0.10;
              const zc = [0.335, 0.40, 0.425, 0.40, 0.35][i]; // 貼合肚面曲率
              tube(grp, [[-w, y, zc - 0.09], [0, y - 0.035, zc], [w, y, zc - 0.09]],
                0.014, 0.014, creamLine, 20);
            }
            // 長頸變徑管（微 S 曲線）+ 奶油喉面
            tube(grp, [[0, -0.42, -0.08], [0, -0.12, 0.0], [0, 0.14, 0.07], [0, 0.38, 0.13]],
              0.37, 0.27, skinMat, 36); // 脖縮短加粗
            tube(grp, [[0, -0.40, 0.12], [0, -0.10, 0.22], [0, 0.16, 0.28], [0, 0.36, 0.30]],
              0.24, 0.17, creamMat, 32);
            for (let i = 0; i < 3; i++) { // 喉面分節（頸褶介面）
              const fold = add(grp, new THREE.TorusGeometry(0.205 - i * 0.022, 0.013, 8, 32),
                creamLine, 0, 0.02 + i * 0.17, 0.10 + i * 0.045, 1, 1, 0.8);
              fold.rotation.x = Math.PI / 2 - 0.22;
              fold.userData.baseScale = fold.scale.clone();
              neckFolds.push(fold);
            }
            // 大翼：扇形藍綠翼膜 + 橘指骨，樞紐在肩後（扇動動畫）
            fx.wings = [];
            for (const side of [-1, 1]) {
              const wg = new THREE.Group(); wg.position.set(side * 0.34, -0.28, -0.42); grp.add(wg);
              const ws = new THREE.Shape();
              ws.moveTo(0, 0.05);
              ws.quadraticCurveTo(side * 0.42, 0.72, side * 1.06, 0.98); // 翼尖高揚
              ws.quadraticCurveTo(side * 0.88, 0.52, side * 1.00, 0.18); // 外緣扇貝
              ws.quadraticCurveTo(side * 0.72, 0.22, side * 0.76, -0.14);
              ws.quadraticCurveTo(side * 0.48, -0.02, side * 0.46, -0.34);
              ws.quadraticCurveTo(side * 0.20, -0.20, 0, -0.34);
              ws.closePath();
              const wgeo = new THREE.ShapeGeometry(ws, 14);
              { // 漸層：根部深藍綠 → 翼尖亮青
                const p = wgeo.attributes.position, cols = [];
                const cA = new THREE.Color(0x14607f), cB = new THREE.Color(0x35b6c9), tmp = new THREE.Color();
                for (let i = 0; i < p.count; i++) {
                  const t = Math.min(1, Math.hypot(p.getX(i), p.getY(i)) / 1.35);
                  tmp.copy(cA).lerp(cB, t);
                  cols.push(tmp.r, tmp.g, tmp.b);
                }
                wgeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
              }
              const membrane = add(wg, wgeo, wingMat, 0, 0, 0);
              membrane.castShadow = false;
              // 指骨：由肩放射至翼尖/扇貝點
              for (const [tx, ty] of [[1.06, 0.98], [1.00, 0.18], [0.76, -0.14], [0.46, -0.34]])
                tube(wg, [[0, 0.02, 0.015], [side * tx * 0.55, ty * 0.62 + 0.06, 0.015],
                          [side * tx, ty, 0.015]], 0.030, 0.011, skinDark, 20);
              const wclaw = add(wg, new THREE.ConeGeometry(0.032, 0.15, 8), hornMat, side * 0.06, 0.14, 0.03);
              wclaw.rotation.z = -side * 0.55;
              fx.wings.push({ g: wg, side });
            }
            // 小頭（相對長頸/大翼明顯小）
            head = new THREE.Group(); head.position.set(0, 0.52, 0.16); grp.add(head);
            ell(head, 0.30, skinMat, 0, 0.06, -0.04, 0.92, 0.98, 1.05);
            ell(head, 0.205, skinMat, 0, -0.04, 0.22, 0.88, 0.72, 1.28); // 吻部（自有圓鈍形）
            ell(head, 0.16, creamMat, 0, -0.13, 0.24, 0.80, 0.55, 1.15); // 奶油下吻
            for (const side of [-1, 1]) {
              ell(head, 0.15, skinMat, side * 0.19, -0.06, 0.02, 0.6, 0.95, 1.1); // 頰
              const brow = ell(head, 0.115, skinDark, side * 0.165, 0.235, 0.16, 1.15, 0.42, 1.1);
              brow.rotation.set(0.15, side * 0.25, -side * 0.28);
              // 後彎雙角（原創：羚羊式後掃再上翹，非直角）
              tube(head, [[side * 0.15, 0.30, -0.10], [side * 0.24, 0.41, -0.32],
                          [side * 0.27, 0.47, -0.54], [side * 0.24, 0.57, -0.68]],
                0.055, 0.008, hornMat, 28);
              // 耳鰭：藍綠小扇（與翼膜呼應）
              const finShape = new THREE.Shape();
              finShape.moveTo(0, 0);
              finShape.quadraticCurveTo(side * 0.20, 0.10, side * 0.30, -0.04);
              finShape.quadraticCurveTo(side * 0.18, -0.08, side * 0.22, -0.22);
              finShape.quadraticCurveTo(side * 0.08, -0.16, 0, -0.18);
              finShape.closePath();
              const fin = add(head, new THREE.ShapeGeometry(finShape, 8),
                M(0x1f8aa8, { roughness: 0.45, clearcoat: 0.5, side: THREE.DoubleSide,
                  transparent: true, opacity: 0.95 }), side * 0.24, 0.10, -0.12);
              fin.rotation.y = side * 0.45; fin.castShadow = false;
            }
            // 藍色大眼有神
            for (const side of [-1, 1])
              eyeMat = makeEye(head, side, side * 0.165, 0.115, 0.205, 0.088, 0x1a7fd4, skinMat,
                { lash: true, yaw: 0.30, lidBase: 0.24 });
            const noseMat = M(0x571f08, { roughness: 0.8 });
            for (const side of [-1, 1]) {
              const nostril = ell(head, 0.026, noseMat, side * 0.065, 0.055, 0.465, 0.8, 0.55, 1.2);
              nostril.rotation.y = side * 0.3;
              const wing = ell(head, 0.042, skinMat, side * 0.078, 0.085, 0.435, 0.85, 0.5, 1.3);
              wing.userData.baseScale = wing.scale.clone();
              nostrilWings.push(wing);
            }
            ell(head, 0.19, mouth, 0, -0.14, 0.16, 0.82, 0.6, 1.3);
            ell(head, 0.175, gum, 0, -0.165, 0.24, 0.86, 0.3, 1.25);
            teethArc(head, 12, -0.175, 0.47, 0.155, 0.26, 0.095, toothMat, true, { frontBig: true });
            jaw = new THREE.Group(); jaw.position.set(0, -0.20, -0.12); head.add(jaw);
            ell(jaw, 0.20, skinMat, 0, -0.06, 0.22, 0.82, 0.52, 1.45);
            ell(jaw, 0.15, creamMat, 0, -0.12, 0.28, 0.8, 0.45, 1.35);
            ell(jaw, 0.16, gum, 0, 0.01, 0.26, 0.82, 0.26, 1.3);
            ell(jaw, 0.12, tongue, 0, 0.035, 0.27, 0.72, 0.22, 1.5);
            teethArc(jaw, 10, 0.035, 0.50, 0.14, 0.24, 0.075, toothMat, false);
            // 鼻煙（介面沿用）
            const smokeN = 42, smokePos = new Float32Array(smokeN * 3), smokeSeed = new Float32Array(smokeN);
            for (let i = 0; i < smokeN; i++) smokeSeed[i] = rnd();
            const smokeGeo = new THREE.BufferGeometry();
            smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
            const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
              color: 0xcfc4b8, size: 0.05, transparent: true, opacity: 0.4, depthWrite: false }));
            smoke.position.set(0, 0.10, 0.52);
            head.add(smoke);
            grp.userData.smoke = { points: smoke, pos: smokePos, seed: smokeSeed };
            // 手臂：橘臂 + 三奶油爪（張爪姿態）
            fx.arms = [];
            for (const side of [-1, 1]) {
              const armG = new THREE.Group(); armG.position.set(side * 0.44, -0.48, 0.02); grp.add(armG);
              tube(armG, [[0, 0, 0], [side * 0.20, -0.18, 0.08], [side * 0.30, -0.34, 0.20]],
                0.105, 0.070, skinMat, 24);
              ell(armG, 0.105, skinMat, side * 0.32, -0.38, 0.24, 1, 0.82, 1.15);
              for (let cl = 0; cl < 3; cl++) {
                const claw = add(armG, new THREE.ConeGeometry(0.028, 0.16, 8), hornMat,
                  side * (0.25 + cl * 0.075), -0.46, 0.36);
                claw.rotation.set(1.95, 0, side * (0.42 - cl * 0.42));
              }
              fx.arms.push({ g: armG, side });
            }
            // 大腿 + 腳掌三爪（下緣露出）
            for (const side of [-1, 1]) {
              ell(grp, 0.30, skinMat, side * 0.46, -1.18, -0.02, 0.85, 1.15, 1.05);
              ell(grp, 0.19, skinMat, side * 0.48, -1.44, 0.22, 1.05, 0.55, 1.35);
              for (let cl = 0; cl < 3; cl++) {
                const claw = add(grp, new THREE.ConeGeometry(0.032, 0.15, 8), hornMat,
                  side * 0.48 + (cl - 1) * 0.11, -1.46, 0.46);
                claw.rotation.x = 1.65;
              }
            }
            // 尾巴捲向右側上揚 + 末端火焰（三層淚滴 + 光暈）
            const tailMesh = tube(grp, [[0.30, -1.30, -0.35], [0.85, -1.22, -0.20],
              [1.08, -0.88, -0.05], [1.02, -0.52, 0.05]], 0.17, 0.055, skinMat, 40);
            tube(grp, [[0.34, -1.34, -0.22], [0.86, -1.26, -0.08], [1.06, -0.94, 0.04]],
              0.10, 0.035, creamMat, 32); // 尾下奶油面
            const flame = new THREE.Group(); flame.position.set(1.02, -0.46, 0.06); grp.add(flame);
            const flameProfile = [[0.001, -0.10], [0.10, -0.04], [0.145, 0.08], [0.11, 0.24], [0.045, 0.40], [0.001, 0.52]];
            lathe(flame, flameProfile, M(0xf06414, { emissive: 0xd94e00, emissiveIntensity: 1.5,
              roughness: 0.4, transparent: true, opacity: 0.92 }), 0, 0, 0);
            lathe(flame, flameProfile, M(0xffa028, { emissive: 0xff8a00, emissiveIntensity: 1.9,
              roughness: 0.4, transparent: true, opacity: 0.95 }), 0, 0.02, 0.01, 0.68, 0.68);
            lathe(flame, flameProfile, M(0xffe98a, { emissive: 0xffd94d, emissiveIntensity: 2.2,
              roughness: 0.4, transparent: true, opacity: 0.97 }), 0, 0.04, 0.02, 0.38, 0.38);
            glowSprite(flame, 0, 0.16, 0.05, 0.85, 0xffa028, 0.55);
            fx.tail = [{ m: tailMesh, x: 0, i: 3 }, { m: flame, x: 1.02, i: 6 }];
            fx.fire = makePoints(grp, 90, 0xffa028, 0.085, 0.9); // 噴火粒子
            fx.fireCore = makePoints(grp, 40, 0xffe98a, 0.05, 0.95);

          } else {
            /* ===== 招財貓：白身圓大臉、紅耳內、綠領金鈴、舉右手、小判「福」 ===== */
            const skinMat = M(0xe6d7bd, { roughness: 0.58, clearcoat: 0.22, clearcoatRoughness: 0.45,
              sheen: 0.25, sheenColor: 0xd8c4a0, envMapIntensity: 0.10 }); // 米白陶瓷：降亮度/反射防爆白
            const creamMat = M(0xe2cda6, { roughness: 0.62, clearcoat: 0.18 });
            const pinkMat = M(0xf28ba8, { roughness: 0.45, clearcoat: 0.6 });
            const deepPink = M(0xe56a8c, { roughness: 0.45, clearcoat: 0.6 });
            const redMat = M(0xc81e2e, { roughness: 0.42, clearcoat: 0.6 }); // 耳內紅
            const greenMat = M(0x1e7a46, { roughness: 0.45, clearcoat: 0.55 }); // 綠領
            const goldMat = M(0xf2c230, { roughness: 0.2, metalness: 1, envMapIntensity: 1.15, clearcoat: 0.4 });
            // 小圓身 lathe（頭佔全身約半，身體短圓）
            lathe(grp, [[0.02, -1.42], [0.48, -1.38], [0.60, -1.14], [0.56, -0.86],
                        [0.46, -0.62], [0.36, -0.42], [0.02, -0.30]],
              skinMat, 0, 0, -0.14, 1.0, 0.84);
            ell(grp, 0.42, creamMat, 0, -0.92, 0.12, 0.82, 1.1, 0.6); // 奶油肚
            head = new THREE.Group(); head.position.set(0, 0.28, 0.04); grp.add(head);
            // 臉部輪廓陰影環 + 身下投影（防爆白糊成一團）
            const faceRim = add(head, new THREE.TorusGeometry(0.585, 0.022, 8, 48),
              M(0xb89a72, { roughness: 0.7 }), 0, 0.04, 0.10, 1.06, 0.92, 1);
            faceRim.castShadow = false;
            ell(grp, 0.52, M(0x8a744e, { roughness: 0.9 }), 0, -1.30, -0.02, 1.05, 0.42, 0.7); // 身下陰影
            // 圓大臉 + 雙頰 + 奶油口鼻（無額頭斑）
            ell(head, 0.56, skinMat, 0, 0.04, -0.04, 1.10, 0.94, 0.90);
            for (const side of [-1, 1])
              ell(head, 0.30, skinMat, side * 0.38, -0.20, 0.16, 0.95, 0.85, 0.85); // 圓頰
            ell(head, 0.30, creamMat, 0, -0.24, 0.34, 1.05, 0.72, 0.78); // 口鼻區
            // 三角耳 + 紅耳內（雙層）
            for (const side of [-1, 1]) {
              const ear = add(head, new THREE.ConeGeometry(0.235, 0.46, 24), skinMat,
                side * 0.40, 0.56, -0.08, 1, 1, 0.48);
              ear.rotation.z = -side * 0.16;
              ell(head, 0.055, skinMat, side * 0.465, 0.78, -0.08, 1, 1, 0.5); // 圓耳尖
              const inner = add(head, new THREE.ConeGeometry(0.145, 0.30, 20), redMat,
                side * 0.40, 0.52, 0.015, 1, 1, 0.34);
              inner.rotation.z = -side * 0.16;
              const inner2 = add(head, new THREE.ConeGeometry(0.085, 0.19, 16), deepPink,
                side * 0.40, 0.48, 0.045, 1, 1, 0.3);
              inner2.rotation.z = -side * 0.16;
            }
            // 開心大眼（雙眼睜大微笑，非眨眼吐舌招牌表情）
            for (const side of [-1, 1])
              eyeMat = makeEye(head, side, side * 0.255, 0.10, 0.42, 0.115, 0x241204, skinMat,
                { lash: true, irisScale: 0.78, yaw: 0.18, lidBase: 0.16 });
            // 粉鼻 + ω 微笑嘴 + 小舌（下顎群組，待機微開）
            ell(head, 0.055, deepPink, 0, -0.13, 0.60, 1.35, 0.75, 0.65);
            const smileMat = M(0x4a1e26, { roughness: 0.5 });
            for (const side of [-1, 1]) {
              const pts = [];
              for (let i = 0; i <= 8; i++) {
                const a = Math.PI * (1.08 + i / 8 * 0.84);
                pts.push([side * 0.085 + Math.cos(a) * 0.085, -0.205 + Math.sin(a) * 0.062, 0.585]);
              }
              tube(head, pts, 0.017, 0.017, smileMat, 20);
            }
            jaw = new THREE.Group(); jaw.position.set(0, -0.34, 0.10); head.add(jaw);
            ell(jaw, 0.20, creamMat, 0, -0.05, 0.24, 1.05, 0.62, 0.95); // 下巴
            ell(jaw, 0.085, M(0x8e2a3a, { roughness: 0.3, clearcoat: 0.8 }), 0, 0.035, 0.36, 1.0, 0.5, 0.8);
            ell(jaw, 0.060, pinkMat, 0, 0.045, 0.40, 1.0, 0.42, 0.9); // 小舌尖
            // 腮紅 + 鬍鬚
            for (const side of [-1, 1]) {
              const blush = ell(head, 0.095, M(0xffa8bc, { roughness: 0.6, transparent: true, opacity: 0.85 }),
                side * 0.44, -0.14, 0.36, 1, 0.62, 0.38);
              blush.castShadow = false;
              for (let i = 0; i < 3; i++)
                tube(head, [[side * 0.30, -0.16 - i * 0.055, 0.48],
                            [side * 0.58, -0.12 - i * 0.085, 0.42],
                            [side * 0.80, -0.10 - i * 0.11, 0.34]],
                  0.007, 0.0025, M(0x5a4a34, { roughness: 0.7 }), 16);
            }
            // 綠領 + 金鈴（鈴鐺擺動介面 fx.bell）
            const collar = add(grp, new THREE.TorusGeometry(0.395, 0.062, 14, 40), greenMat,
              0, -0.40, -0.02, 1, 1, 0.88);
            collar.rotation.x = Math.PI / 2 - 0.28;
            for (let i = 0; i < 12; i++) { // 領上金點
              const a = i / 12 * Math.PI * 2;
              ell(grp, 0.024, goldMat, Math.cos(a) * 0.40,
                -0.40 + Math.sin(a) * 0.105, -0.02 + Math.sin(a) * 0.335);
            }
            fx.bell = new THREE.Group(); fx.bell.position.set(0, -0.48, 0.30); grp.add(fx.bell);
            ell(fx.bell, 0.115, goldMat, 0, -0.11, 0.02, 1, 0.94, 1);
            const slit = add(fx.bell, new THREE.TorusGeometry(0.105, 0.013, 8, 28),
              M(0x6a4a08, { roughness: 0.6 }), 0, -0.145, 0.02);
            slit.rotation.x = Math.PI / 2.35;
            ell(fx.bell, 0.030, M(0x5a3c06, { roughness: 0.6 }), 0, -0.185, 0.105, 1, 1, 0.5); // 鈴孔
            ell(fx.bell, 0.034, redMat, 0, 0.005, 0.02); // 鈴上紅結
            // 舉右手：變徑管手臂 + 掌 + 粉紅大肉球/小肉球（揮動介面 paw）
            const paw = new THREE.Group(); paw.position.set(0.50, -0.52, 0.10); grp.add(paw);
            ell(paw, 0.20, skinMat, 0, 0.02, 0, 1, 1.1, 0.9); // 肩部連接球
            tube(paw, [[0, 0, 0], [0.10, 0.34, 0.04], [0.16, 0.66, 0.08]], 0.19, 0.16, skinMat, 24);
            ell(paw, 0.175, skinMat, 0.18, 0.82, 0.10, 0.95, 1.14, 0.72); // 手掌
            ell(paw, 0.092, pinkMat, 0.18, 0.79, 0.215, 0.92, 1.08, 0.45); // 大肉球
            for (let toe = -1; toe <= 1; toe++)
              ell(paw, 0.042, pinkMat, 0.18 + toe * 0.092, 0.97, 0.20, 1, 1.18, 0.5); // 小肉球
            grp.userData.paw = paw;
            // 左手抱黃金小判（寫「福」，非千萬字樣）
            tube(grp, [[-0.44, -0.56, 0.08], [-0.58, -0.74, 0.22], [-0.52, -0.88, 0.34]],
              0.13, 0.11, skinMat, 24);
            const kobanG = new THREE.Group();
            kobanG.position.set(-0.38, -0.80, 0.36);
            kobanG.rotation.set(-0.10, 0.18, 0.10);
            grp.add(kobanG);
            const kobanBody = add(kobanG, new THREE.CylinderGeometry(0.30, 0.30, 0.055, 36),
              goldMat, 0, 0, 0, 0.74, 1, 1);
            kobanBody.rotation.x = Math.PI / 2;
            { // 小判正面：金面 + 「福」字貼圖
              const c = document.createElement("canvas"); c.width = c.height = 256;
              const x = c.getContext("2d");
              const g = x.createRadialGradient(108, 96, 10, 128, 128, 150);
              g.addColorStop(0, "#ffe98a"); g.addColorStop(0.6, "#f2c230"); g.addColorStop(1, "#c99618");
              x.fillStyle = g; x.fillRect(0, 0, 256, 256);
              x.strokeStyle = "rgba(122,84,8,.85)"; x.lineWidth = 7;
              x.beginPath(); x.ellipse(128, 128, 82, 114, 0, 0, 7); x.stroke();
              x.fillStyle = "#6a4a08";
              x.font = "bold 118px 'Noto Serif TC','PMingLiU',serif";
              x.textAlign = "center"; x.textBaseline = "middle";
              x.fillText("福", 128, 134);
              const tex = new THREE.CanvasTexture(c);
              tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
              const face = add(kobanG, new THREE.CircleGeometry(0.295, 36),
                new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25,
                  metalness: 0.55, envMapIntensity: 0.9, depthWrite: true }), 0, 0, 0.032, 0.74, 1, 1);
              face.castShadow = false;
            }
            ell(grp, 0.125, skinMat, -0.55, -0.70, 0.42, 0.9, 1.1, 0.75); // 左掌壓幣邊
            fx.koban = kobanG;
            fx.koban.userData.baseY = -0.80;
            // 腳掌 + 趾線、捲尾（白身奶油尾尖）
            for (const side of [-1, 1]) {
              ell(grp, 0.175, skinMat, side * 0.40, -1.28, 0.16, 1.05, 0.62, 1.3);
              for (let toe = -1; toe <= 1; toe++) {
                const line = add(grp, new THREE.BoxGeometry(0.013, 0.065, 0.01),
                  M(0x9a8a72, { roughness: 0.7 }), side * 0.40 + toe * 0.075, -1.23, 0.36);
                line.castShadow = false;
              }
            }
            const tailMesh = tube(grp, [[0.48, -1.24, -0.28], [0.78, -1.08, -0.20],
              [0.88, -0.74, -0.12], [0.80, -0.44, -0.06]], 0.105, 0.075, skinMat, 36);
            ell(grp, 0.082, creamMat, 0.80, -0.42, -0.06); // 尾尖
            fx.tail = [{ m: tailMesh, x: 0, i: 3 }];
            fx.coins = makePoints(grp, 70, 0xffd94d, 0.075, 0.95); // 金幣雨
            fx.sparkle = makePoints(grp, 36, 0xfff2b0, 0.045, 0.9);
          }

          grp.userData = { ...grp.userData, head, jaw, eyeMat, kind, eyelids, nostrilWings,
            neckFolds, baseScale: 0.67 }; // 五隻尺度統一（機器人/泡泡 0.89*0.75≈0.67）
          const [px, py] = to3D(W / 2, LCD.y + 50);
          grp.position.set(px, py, 0.36);
          grp.userData.baseRotY = { trex: -0.20, dragon: -0.05, cat: -0.10 }[kind]; // 正面多一點：雙臂/雙翼對稱可見
          grp.rotation.y = grp.userData.baseRotY;
          grp.scale.setScalar(grp.userData.baseScale);
          grp.visible = false;
          const [, clipY] = to3D(W / 2, LCD.y + LCD.h - 110); // 裁切：不遮滾輪數字
          const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -clipY);
          grp.traverse((o) => {
            o.renderOrder = 10;
            if (o.material) {
              o.material.depthWrite = !(o.material.transparent && o.material.opacity < 0.5);
              o.material.clippingPlanes = [clipPlane];
            }
          });
          scene.add(grp);
          return grp;
        }
        function buildCharacter(kind) {
          if (kind === "trex" || kind === "dragon" || kind === "cat") return buildHeroCharacter(kind);
          const conf = {
            trex:   { skin: ["#5c5a36", "#2e2c1a", "#82804f"], belly: 0x55543c, eye: 0xc97e16,
                      snout: 1.48, headW: 0.94, teeth: 1.2, extras: "bumps", scale: 1.0 },
            dragon: { skin: ["#8e2f1e", "#4a1408", "#c05a30"], belly: 0xd8a860, eye: 0xff8a1a,
                      snout: 1.34, headW: 0.96, teeth: 1.12, extras: "horns", scale: 1.05 },
            cat:    { skin: ["#f4ede0", "#d8cbb2", "#fffaf0"], belly: 0xe2cda6, eye: 0xd88a16,
                      snout: 0.42, headW: 1.16, teeth: 0.35, extras: "ears", fur: true, scale: 1 },
            robot:  { skin: null, belly: 0x66788c, eye: 0x22d8ff,
                      snout: 0.30, headW: 1.05, teeth: 0.6, extras: "antenna", metal: true, scale: 0.89 },
            bubble: { skin: null, belly: 0xbfeaff, eye: 0x123a55,
                      snout: 0.3, headW: 1.15, teeth: 0, extras: "bubbles", glassy: true, scale: 0.89 },
          }[kind];
          const grp = new THREE.Group();
          let skinMat;
          if (conf.metal) {
            skinMat = new THREE.MeshPhysicalMaterial({ map: brushedMetalTexture(), color: 0xffffff,
              roughness: 0.30, metalness: 0.8, envMapIntensity: 1.0,
              emissive: 0x33465a, emissiveIntensity: 0.5, // 提亮金屬防太暗
              clearcoat: 0.35, clearcoatRoughness: 0.3,
              transparent: false, opacity: 1, depthWrite: true });
          } else if (conf.glassy) {
            skinMat = new THREE.MeshPhysicalMaterial({ color: 0x5ea8d4, roughness: 0.12, metalness: 0,
              transparent: true, opacity: 0.36, depthWrite: false, clearcoat: 0.35, // 加深身體色防融背景 // 深一階藍+微升不透明：亮背景下輪廓可辨、不死白
              iridescence: 0.55, iridescenceIOR: 1.32, iridescenceThicknessRange: [100, 900], // 薄膜干涉渦紋（微距照）
              envMapIntensity: 0.55, specularIntensity: 0.45 });
          } else {
            // 濕潤皮膚：clearcoat 薄層 + roughness 貼圖控制濕區
            skinMat = new THREE.MeshPhysicalMaterial({
              ...(conf.fur ? furTextures() : skinTextures(conf.skin[0], conf.skin[1], conf.skin[2], conf.stripe)),
              normalScale: new THREE.Vector2(0.9, 0.9), bumpScale: 0.25,
              color: conf.fur ? 0xe6d8bc : 0xffffff,
              roughness: 0.95, metalness: 0, envMapIntensity: conf.fur ? 0.08 : 0.2,
              transparent: false, opacity: 1, depthWrite: true,
              clearcoat: conf.fur ? 0.04 : 0.25, clearcoatRoughness: 0.46,
            });
          }
          const bellyMat = new THREE.MeshPhysicalMaterial({
            ...(kind === "trex" ? skinTextures("#6e6c4c", "#3c3a26", "#8f8c64") : {}),
            color: kind === "trex" ? 0xa8a58c : conf.belly, roughness: 0.85,
            metalness: conf.metal ? 0.8 : 0, clearcoat: conf.metal ? 0 : 0.18, clearcoatRoughness: 0.55,
            transparent: !!conf.glassy, opacity: conf.glassy ? 0.35 : 1, depthWrite: !conf.glassy,
            envMapIntensity: conf.metal ? 0.7 : 0.18 });
          const mouthMat = new THREE.MeshPhysicalMaterial({ color: 0x38070d, roughness: 0.38,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 0.8, clearcoatRoughness: 0.25, emissive: 0x120103, emissiveIntensity: 0.5 });
          const gumMat = new THREE.MeshPhysicalMaterial({ color: 0x4a0e16, roughness: 0.42,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 0.7, clearcoatRoughness: 0.3 });
          const tongueMat = new THREE.MeshPhysicalMaterial({ color: 0x57121e, roughness: 0.28,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 1, clearcoatRoughness: 0.18 });
          const toothMat = new THREE.MeshPhysicalMaterial({
            color: conf.metal ? 0xd7e6f5 : 0xc9b586,
            map: conf.metal ? null : toothTexture(),
            roughness: 0.65, metalness: conf.metal ? 0.9 : 0, envMapIntensity: 0.1,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 0.1, clearcoatRoughness: 0.5 });
          const add = (parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z); m.scale.set(sx, sy, sz);
            m.castShadow = true;
            parent.add(m);
            return m;
          };
          // 程序 sculpt：頂點噪聲位移打破完美球面（頭骨/頸部等有機形體）
          const sculpt = (geo, amp, freq, phase) => {
            const pos = geo.attributes.position, v = new THREE.Vector3();
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i);
              const n = Math.sin(v.x * freq + phase) * Math.sin(v.y * freq * 1.31 + phase * 2)
                      + 0.6 * Math.sin(v.z * freq * 1.73 + v.x * freq * 0.7)
                      + 0.35 * Math.sin((v.x + v.y + v.z) * freq * 2.9 + phase);
              v.addScaledVector(v.clone().normalize(), n * amp);
              pos.setXYZ(i, v.x, v.y, v.z);
            }
            geo.computeVertexNormals();
            return geo;
          };
          const organic = !conf.metal && !conf.glassy;
          const S = (r, rough = 0) => {
            const g = new THREE.SphereGeometry(r, 40, 28);
            return organic && rough ? sculpt(g, rough, 9 / Math.max(r, 0.1), r * 37) : g;
          };
          let seed = 24680;
          const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
          // 專屬動作特效容器（動畫段以 fxLvl 分級驅動；粒子一律 Points + drawRange 上限控效能）
          const fx = {};
          grp.userData.fx = fx;
          const tube = (parent, pts, radius, mat) => { // 鬍鬚/折線圖等曲線管
            const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
            const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 6), mat);
            m.castShadow = false; parent.add(m); return m;
          };
          const makePoints = (parent, n, color, size, opacity = 0.85) => {
            const pos = new Float32Array(n * 3), sd = new Float32Array(n);
            for (let i = 0; i < n; i++) { sd[i] = rnd(); pos[i * 3 + 1] = -99; }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
            const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size,
              transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
            points.castShadow = false; points.frustumCulled = false; parent.add(points);
            return { points, pos, seed: sd, n };
          };
          let glowTex = null;
          const glowSprite = (parent, x, y, z, scale, color = 0xffffff, opacity = 0.8) => {
            if (!glowTex) { // 放射漸層高光貼圖（共用一張）
              const c = document.createElement("canvas"); c.width = c.height = 64;
              const gx = c.getContext("2d");
              const g = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
              g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.55)");
              g.addColorStop(1, "rgba(255,255,255,0)");
              gx.fillStyle = g; gx.fillRect(0, 0, 64, 64);
              glowTex = new THREE.CanvasTexture(c);
            }
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color,
              transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
            sp.position.set(x, y, z); sp.scale.setScalar(scale); parent.add(sp); return sp;
          };

          // 頸部斜接：頭往前探、頸往後下斜，肩部寬闊藏入液晶下緣，只露頭頸肩
          const neckGeo = new THREE.CylinderGeometry(0.34, 0.62, 1.5, 28, 6);
          if (organic) sculpt(neckGeo, 0.016, 7, 3.1);
          const neck = add(grp, neckGeo, skinMat, 0, -0.72, -0.42);
          neck.rotation.x = 0.52;
          add(grp, S(0.42, 0.014), skinMat, 0, -0.34, -0.36, kind === "trex" ? 1.20 : 1.08, 0.92, 0.98); // 頸根肌肉
          add(grp, S(0.36), bellyMat, 0, -0.95, -0.16, 0.78, 1.30, 0.56); // 喉部深橄欖灰，下移藏入液晶下緣
          add(grp, S(0.55, 0.02), skinMat, 0, -1.46, -0.55, kind === "trex" ? 1.60 : 1.45, 0.85, 1.0); // 肩部（藏入下緣）
          // 頸部皮膚皺褶環（多道，咆哮時縮放繃緊）
          const neckFolds = [];
          for (let i = 0; i < 5; i++) {
            const fold = add(grp, new THREE.TorusGeometry(0.375 + i * 0.038, 0.030 - i * 0.002, 10, 30), skinMat,
              0, -0.44 - i * 0.20, -0.24 - i * 0.085, 1, 1, 0.84);
            fold.rotation.x = Math.PI / 2 - 0.52;
            fold.userData.baseScale = fold.scale.clone();
            neckFolds.push(fold);
          }
          // 頭顱：加大頭骨、顳部稜線、顴骨與咬肌
          const head = new THREE.Group();
          head.position.set(0, 0.16, 0.10); // 頭往前探
          if (kind === "trex") head.scale.setScalar(0.92); // 頭骨相對頸肩縮小約 8%
          grp.add(head);
          add(head, S(0.52, 0.016), skinMat, 0, 0.12, -0.24, conf.headW, 0.96, 1.32);
          add(head, S(0.44, 0.015), skinMat, 0, 0.08, -0.52, 1.12 * conf.headW, 0.98, 0.92); // 頭骨後部加寬
          add(head, S(0.34, 0.012), skinMat, 0, 0.36, -0.34, 0.78 * conf.headW, 0.62, 1.08); // 頭頂骨嵴
          for (const side of [-1, 1]) {
            add(head, S(0.34, 0.013), skinMat, side * 0.38 * conf.headW, -0.12, -0.08, 0.70, 1.05, 1.22); // 咬肌隆起
            const cheek = add(head, S(0.20, 0.010), skinMat, side * 0.40 * conf.headW, 0.06, 0.10, 0.55, 0.7, 1.5); // 顴骨
            cheek.rotation.y = side * 0.35;
            const temple = add(head, S(0.18, 0.010), skinMat, side * 0.34 * conf.headW, 0.34, -0.18, 0.6, 0.75, 1.6); // 顳稜
            temple.rotation.y = side * 0.2;
          }
          // 上吻部：兩段收窄（吻基寬、吻端窄長）+ 鼻樑骨
          const snoutZ = 0.34 * conf.snout;
          add(head, S(0.35, 0.013), skinMat, 0, 0.03, snoutZ, 0.74 * conf.headW, 0.74, 1.38 * conf.snout);
          add(head, S(0.25, 0.011), skinMat, 0, -0.01, snoutZ + 0.38 * conf.snout, 0.58 * conf.headW, 0.64, 1.32 * conf.snout);
          const noseSkinMat = skinMat.clone(); // 鼻樑同皮膚但幾乎無 clearcoat，避免稜線高光白線
          if ("clearcoat" in noseSkinMat) { noseSkinMat.clearcoat = 0.04; noseSkinMat.clearcoatRoughness = 0.7; }
          noseSkinMat.transparent = conf.glassy; noseSkinMat.depthWrite = true;
          add(head, S(0.20, 0.010), noseSkinMat, 0, 0.26, snoutZ + 0.18, 0.48, 0.56, 2.05 * conf.snout); // 鼻樑隆起
          add(head, S(0.13, 0.008), noseSkinMat, 0, 0.30, snoutZ + 0.52 * conf.snout, 0.62, 0.5, 1.1); // 鼻端隆起
          // 鼻孔：深陷暗色裂縫
          const noseMat = new THREE.MeshStandardMaterial({ color: 0x0d0a06, roughness: 0.95, transparent: false, depthWrite: true });
          const nostrilWings = [];
          for (const side of [-1, 1]) {
            const nostril = add(head, S(0.052), noseMat, side * 0.085, 0.16, snoutZ + 0.58 * conf.snout, 0.72, 0.5, 1.8);
            nostril.rotation.y = side * 0.3;
            const wing = add(head, S(0.080, 0.006), skinMat, side * 0.105, 0.215, snoutZ + 0.52 * conf.snout, 0.82, 0.52, 1.55); // 鼻翼
            wing.userData.baseScale = wing.scale.clone();
            nostrilWings.push(wing);
            const wingSide = add(head, S(0.062, 0.005), skinMat, side * 0.135, 0.13, snoutZ + 0.54 * conf.snout, 0.55, 0.62, 1.4);
            wingSide.userData.baseScale = wingSide.scale.clone();
            nostrilWings.push(wingSide);
          }
          if (kind === "cat") add(head, S(0.062),
              new THREE.MeshPhysicalMaterial({ color: 0xd84a68, roughness: 0.35, clearcoat: 0.7, transparent: false, depthWrite: true }),
              0, 0.10, snoutZ + 0.30, 1.3, 0.72, 0.7); // 粉紅鼻子加深對比
          // 眉脊 + 深陷眼窩 + 琥珀虹膜眼球 + 眼皮褶
          const eyeMat = new THREE.MeshPhysicalMaterial({ map: irisTexture(conf.eye), roughness: 0.05,
            transparent: false, opacity: 1, depthWrite: true,
            clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5,
            emissive: conf.eye, emissiveIntensity: conf.metal ? 0.85 : 0.10 }); // 機器人眼待機克制，Fever 由動畫段分級加強
          const socketMat = new THREE.MeshStandardMaterial({ color: 0x171208, roughness: 0.95, transparent: false, depthWrite: true });
          const eyelids = [];
          for (const side of [-1, 1]) {
            const brow = add(head, S(0.21, 0.010), skinMat, side * 0.32 * conf.headW, 0.38, 0.14, 1.08, 0.58, 1.55);
            brow.rotation.set(0.15, side * 0.25, -side * 0.38);
            add(head, S(0.115), socketMat, side * 0.33 * conf.headW, 0.235, 0.27, 1, 0.92, 0.62); // 眼窩凹陷
            const eyeball = add(head, S(0.082), eyeMat, side * 0.335 * conf.headW, 0.24, 0.315);
            if (kind === "robot") eyeball.scale.setScalar(1.05); // 機器人眼球不再放大洗臉（面屏前另有發光眼盤）
            if (kind === "cat") eyeball.scale.setScalar(1.18);
            eyeball.rotation.y = side * 0.55; // 虹膜朝外前方
            add(head, S(0.036), noseMat, side * 0.368 * conf.headW, 0.24, 0.378, 0.5, 1.3, 0.35); // 瞳孔
            const hl = add(head, S(0.018), new THREE.MeshBasicMaterial({ color: 0xffffff }),
              side * 0.355 * conf.headW, 0.285, 0.385);
            hl.castShadow = false;
            if (organic) for (let bi = 0; bi < 3; bi++) // 眉上角質突起
              add(head, new THREE.ConeGeometry(0.030, 0.085, 7), skinMat,
                side * (0.27 + bi * 0.07) * conf.headW, 0.50 - bi * 0.02, 0.20 - bi * 0.11);
            // 上眼皮：半球殼覆蓋眼球上緣（眨眼動畫用）
            const lid = add(head, new THREE.SphereGeometry(0.098, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
              skinMat, side * 0.335 * conf.headW, 0.252, 0.312, 1, 0.9, 1);
            lid.rotation.set(0.55, 0, -side * 0.18);
            lid.userData.baseRotX = 0.55;
            eyelids.push(lid);
            const lidFold = add(head, new THREE.TorusGeometry(0.095, 0.016, 8, 24, Math.PI * 0.9),
              skinMat, side * 0.335 * conf.headW, 0.27, 0.33);
            lidFold.rotation.set(0.35, side * 0.4, side > 0 ? 0.15 : Math.PI - 0.15);
          }
          // 口腔深處（暗紅喉嚨）+ 上牙齦
          add(head, S(0.31), mouthMat, 0, -0.12, snoutZ - 0.10, 0.80, 0.66, 1.45 * conf.snout);
          add(head, S(0.30), gumMat, 0, -0.155, snoutZ + 0.10, 0.86 * conf.headW, 0.34, 1.35 * conf.snout);
          // 上排尖牙：象牙色、大小不一、微向後彎
          const toothGeo = new THREE.ConeGeometry(0.060, 0.19, 9); // 牙根再加粗
          toothGeo.translate(0, 0.095, 0); // 樞紐在牙根、牙尖朝 +Y，旋轉決定朝向
          const nTeeth = conf.teeth ? (kind === "trex" || kind === "dragon" ? 16 : 10) : 0;
          if (nTeeth) {
            const upper = new THREE.InstancedMesh(toothGeo, toothMat, nTeeth);
            for (let i = 0; i < nTeeth; i++) {
              const a = (i / (nTeeth - 1) - 0.5) * Math.PI * 1.18 + (rnd() - 0.5) * 0.11; // 間距不均
              const prof = 0.38 + Math.exp(-((Math.abs(a) - 0.78) ** 2) / 0.16) * 1.05; // 前牙小→中段犬齒最大→後牙小
              const len = prof * conf.teeth * 0.62 * (0.82 + rnd() * 0.4);
              dummy.position.set(Math.sin(a) * 0.265 * conf.headW, -0.17,
                snoutZ + 0.10 + Math.cos(a) * 0.42 * conf.snout);
              dummy.rotation.set(Math.PI - 0.10 - rnd() * 0.14, 0, Math.sin(a) * 0.30); // 微向內傾
              dummy.scale.set(1.15 + rnd() * 0.55, len, 1.15 + rnd() * 0.55);
              dummy.updateMatrix();
              upper.setMatrixAt(i, dummy.matrix);
            }
            upper.castShadow = true;
            head.add(upper);
          }
          // 下顎群組（樞紐在耳下，開合咆哮）
          const jaw = new THREE.Group();
          jaw.position.set(0, -0.24, -0.26);
          head.add(jaw);
          add(jaw, S(0.31), skinMat, 0, -0.06, 0.34 * conf.snout + 0.14, 0.76 * conf.headW, 0.40, 1.62 * conf.snout);
          add(jaw, S(0.17), bellyMat, 0, -0.15, 0.38 * conf.snout + 0.18, 0.82, 0.48, 1.35 * conf.snout); // 下顎淺色
          for (const side of [-1, 1])
            add(jaw, S(0.17), skinMat, side * 0.27 * conf.headW, -0.02, 0.02, 0.62, 0.85, 1.1); // 下顎角肌肉
          add(jaw, S(0.28), gumMat, 0, 0.005, 0.34 * conf.snout + 0.16, 0.80 * conf.headW, 0.30, 1.30 * conf.snout);
          // 舌頭（濕潤暗紅 + 中央溝）
          add(jaw, S(0.20), tongueMat, 0, 0.03, 0.32 * conf.snout + 0.16, 0.70, 0.26, 1.5 * conf.snout);
          add(jaw, S(0.16), mouthMat, 0, 0.075, 0.34 * conf.snout + 0.18, 0.16, 0.10, 1.35 * conf.snout);
          if (nTeeth) {
            const lowerN = kind === "trex" || kind === "dragon" ? 14 : 9;
            const lower = new THREE.InstancedMesh(toothGeo, toothMat, lowerN);
            for (let i = 0; i < lowerN; i++) {
              const a = (i / (lowerN - 1) - 0.5) * Math.PI * 1.12 + (rnd() - 0.5) * 0.11;
              const len = (0.34 + Math.exp(-((Math.abs(a) - 0.72) ** 2) / 0.18) * 0.95) * conf.teeth * 0.6 * (0.82 + rnd() * 0.4);
              dummy.position.set(Math.sin(a) * 0.235 * conf.headW, 0.03,
                0.34 * conf.snout + 0.16 + Math.cos(a) * 0.38 * conf.snout);
              dummy.rotation.set(-0.08 - rnd() * 0.12, 0, Math.sin(a) * 0.16); // 微向內傾
              dummy.scale.set(0.95 + rnd() * 0.5, len, 0.95 + rnd() * 0.5);
              dummy.updateMatrix();
              lower.setMatrixAt(i, dummy.matrix);
            }
            lower.castShadow = true;
            jaw.add(lower);
          }
          // 角色特徵配件
          if (conf.extras === "bumps") { // 暴龍頭頂骨突 + 頸後鱗棘
            for (let i = 0; i < 5; i++)
              add(head, new THREE.ConeGeometry(0.055, 0.13, 8), skinMat,
                (i % 2 ? 0.09 : -0.09), 0.52 - i * 0.035, 0.10 - i * 0.17);
            for (let i = 0; i < 4; i++) {
              const spike = add(grp, new THREE.ConeGeometry(0.07, 0.2, 8), skinMat, 0, -0.30 - i * 0.26, -0.58 - i * 0.06);
              spike.rotation.x = -0.5;
            }
            // --- 暴龍增部件（化石照）：眉脊棚架/鼻樑骨板/深下顎/小手臂雙爪/分段尾巴/背棘列 ---
            const boneMat = new THREE.MeshPhysicalMaterial({ color: 0x8a7a52, roughness: 0.72,
              clearcoat: 0.12, transparent: false, depthWrite: true });
            for (const side of [-1, 1]) {
              const shelf = add(head, S(0.20, 0.012), skinMat, side * 0.34, 0.44, 0.16, 1.25, 0.42, 1.7); // 眉脊突出棚
              shelf.rotation.set(0.22, side * 0.3, -side * 0.30);
              for (let kb = 0; kb < 4; kb++) // 眉脊角質瘤列
                add(head, S(0.045 - kb * 0.006, 0.006), boneMat,
                  side * (0.22 + kb * 0.09), 0.53 - kb * 0.025, 0.34 - kb * 0.14, 1, 0.75, 1);
              const jawPlate = add(jaw, S(0.22, 0.010), skinMat, side * 0.26, -0.13, 0.55, 0.5, 0.85, 1.9); // 下顎深厚側板
              jawPlate.rotation.y = side * 0.12;
              add(head, S(0.13, 0.008), skinMat, side * 0.30, -0.30, 0.28, 0.55, 1.15, 1.5); // 喉側垂肉
            }
            for (let sc = 0; sc < 7; sc++) { // 鼻樑骨板列（吻部深、骨嵴明顯）
              const plate = add(head, new THREE.ConeGeometry(0.045, 0.11, 6), boneMat,
                0, 0.44 - sc * 0.012, 0.30 + sc * 0.115, 0.55, 1, 1.5);
              plate.rotation.x = -0.35;
            }
            fx.arms = [];
            for (const side of [-1, 1]) { // 退化小手臂：上臂+前臂+雙爪（化石二指）
              const armG = new THREE.Group(); armG.position.set(side * 0.52, -0.62, 0.02); grp.add(armG);
              const upper = add(armG, new THREE.CylinderGeometry(0.075, 0.055, 0.34, 12), skinMat, side * 0.05, -0.14, 0.05);
              upper.rotation.z = side * 0.35; upper.rotation.x = -0.4;
              const fore = add(armG, new THREE.CylinderGeometry(0.048, 0.038, 0.26, 10), skinMat, side * 0.13, -0.34, 0.16);
              fore.rotation.x = -0.9; fore.rotation.z = side * 0.2;
              for (let cl = 0; cl < 2; cl++) {
                const claw = add(armG, new THREE.ConeGeometry(0.028, 0.13, 8), boneMat,
                  side * (0.11 + cl * 0.055), -0.42, 0.30);
                claw.rotation.x = 1.9; claw.rotation.z = side * (cl ? -0.35 : 0.35);
              }
              fx.arms.push({ g: armG, side });
            }
            fx.tail = []; // 分段尾巴：由肩後捲向左側上揚，逐段漸細（化石長尾分段）
            for (let i = 0; i < 8; i++) {
              const t = i / 7, r = 0.20 * (1 - t * 0.72);
              const seg = add(grp, S(r, 0.010), skinMat,
                -0.45 - Math.sin(t * 1.9) * 0.72, -0.88 + t * t * 0.85, -0.55 + Math.cos(t * 1.9) * 0.18,
                1, 0.88, 1.25);
              const fin = add(grp, new THREE.ConeGeometry(r * 0.42, r * 1.15, 7), boneMat,
                seg.position.x, seg.position.y + r * 0.95, seg.position.z - 0.03);
              fin.rotation.x = -0.45;
              fx.tail.push({ m: seg, fin, x: seg.position.x, fx2: fin.position.x, i });
            }
            { // 背棘列 instanced（頸後→肩）
              const spines = new THREE.InstancedMesh(new THREE.ConeGeometry(0.055, 0.20, 7), boneMat, 9);
              for (let i = 0; i < 9; i++) {
                dummy.position.set(0, -0.18 - i * 0.13, -0.52 - i * 0.035);
                dummy.rotation.set(-0.55, 0, 0);
                dummy.scale.setScalar(1.15 - i * 0.07); dummy.updateMatrix();
                spines.setMatrixAt(i, dummy.matrix);
              }
              spines.castShadow = true; grp.add(spines);
            }
            // 咆哮聲波環 x3 + 塵土粒子（分級強度在動畫段）
            fx.rings = [];
            for (let i = 0; i < 3; i++) {
              const ring = add(grp, new THREE.TorusGeometry(0.34, 0.022, 8, 40),
                new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false }),
                0, 0.02, 1.18);
              ring.castShadow = false; fx.rings.push(ring);
            }
            fx.dust = makePoints(grp, 60, 0xd8c49a, 0.045, 0.5);
          } else if (conf.extras === "horns") { // 火龍：彎曲雙角（分段）+ 鰭膜 + 頰棘 + 喉板 + 鼻煙
            const hornMat = new THREE.MeshPhysicalMaterial({ color: 0x3a2a1c, roughness: 0.42,
              clearcoat: 0.5, clearcoatRoughness: 0.35, transparent: false, depthWrite: true });
            const hornTipMat = new THREE.MeshPhysicalMaterial({ color: 0xe8d9b8, roughness: 0.38,
              clearcoat: 0.6, transparent: false, depthWrite: true });
            const finMat = new THREE.MeshPhysicalMaterial({ color: 0xe06a28, roughness: 0.5,
              transparent: true, opacity: 0.82, depthWrite: true, side: THREE.DoubleSide,
              emissive: 0x571f04, emissiveIntensity: 0.55, clearcoat: 0.4 });
            for (const side of [-1, 1]) {
              // 彎角：三段圓錐沿弧線後彎，基部深褐、尖端象牙色，帶環紋
              let hx = side * 0.28, hy = 0.54, hz = -0.30, ang = -0.55;
              for (let seg = 0; seg < 3; seg++) {
                const len = 0.30 - seg * 0.055;
                const part = add(head, new THREE.ConeGeometry(0.085 - seg * 0.024, len, 12),
                  seg === 2 ? hornTipMat : hornMat, hx, hy, hz);
                part.rotation.set(ang, 0, -side * (0.34 + seg * 0.10));
                const ring = add(head, new THREE.TorusGeometry(0.082 - seg * 0.024, 0.012, 8, 18),
                  hornTipMat, hx, hy - len * 0.32, hz + len * 0.18);
                ring.rotation.set(Math.PI / 2 + ang, 0, -side * 0.3);
                hx += side * 0.075; hy += Math.cos(ang) * len * 0.82; hz -= Math.sin(-ang) * len * 0.95;
                ang -= 0.34;
              }
              // 鰭膜：扇形 ShapeGeometry + 鰭骨
              const finShape = new THREE.Shape();
              finShape.moveTo(0, 0);
              finShape.quadraticCurveTo(0.34, 0.30, 0.52, 0.10);
              finShape.quadraticCurveTo(0.40, -0.02, 0.50, -0.20);
              finShape.quadraticCurveTo(0.30, -0.22, 0.34, -0.42);
              finShape.quadraticCurveTo(0.14, -0.34, 0, -0.30);
              finShape.closePath();
              const fin = add(head, new THREE.ShapeGeometry(finShape, 10), finMat,
                side * 0.44, 0.22, -0.34);
              fin.scale.x = side; fin.rotation.y = side * 0.5;
              for (let fb = 0; fb < 3; fb++) {
                const bone = add(head, new THREE.CylinderGeometry(0.014, 0.008, 0.52, 6), hornMat,
                  side * (0.62 + fb * 0.02), 0.16 - fb * 0.17, -0.40);
                bone.rotation.z = side * (1.25 - fb * 0.42); bone.rotation.y = side * 0.5;
              }
              // 頰棘三根
              for (let cs = 0; cs < 3; cs++) {
                const spike = add(head, new THREE.ConeGeometry(0.035, 0.20 - cs * 0.035, 8), hornTipMat,
                  side * 0.50, 0.02 - cs * 0.15, -0.24 - cs * 0.05);
                spike.rotation.z = side * 1.85; spike.rotation.x = -0.25;
              }
            }
            // 鼻樑小角 + 喉部板甲環
            const noseHorn = add(head, new THREE.ConeGeometry(0.045, 0.20, 9), hornTipMat, 0, 0.42, snoutZ + 0.42);
            noseHorn.rotation.x = -0.5;
            for (let tp = 0; tp < 4; tp++) {
              const plate = add(grp, new THREE.TorusGeometry(0.30 + tp * 0.035, 0.045, 10, 26), bellyMat,
                0, -0.52 - tp * 0.21, -0.10 - tp * 0.075, 1, 1, 0.8);
              plate.rotation.x = Math.PI / 2 - 0.52;
            }
            // 鼻孔煙粒子
            const smokeN = 42, smokePos = new Float32Array(smokeN * 3), smokeSeed = new Float32Array(smokeN);
            for (let i = 0; i < smokeN; i++) smokeSeed[i] = Math.random();
            const smokeGeo = new THREE.BufferGeometry();
            smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
            const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
              color: 0xcfc4b8, size: 0.055, transparent: true, opacity: 0.4, depthWrite: false }));
            smoke.position.set(0, 0.34, snoutZ + 0.72);
            head.add(smoke);
            grp.userData.smoke = { points: smoke, pos: smokePos, seed: smokeSeed };
            // --- 火龍增部件（龍雕像照）：分叉角/長鬍鬚/背鰭棘/鱗片列/雙翼膜/下巴鬚/前爪 ---
            for (const side of [-1, 1]) { // 鹿角式分叉：主角上再長二支叉
              const tine1 = add(head, new THREE.ConeGeometry(0.038, 0.30, 9), hornTipMat, side * 0.47, 0.92, -0.52);
              tine1.rotation.set(-0.25, 0, -side * 0.85);
              const tine2 = add(head, new THREE.ConeGeometry(0.030, 0.22, 9), hornTipMat, side * 0.40, 1.02, -0.62);
              tine2.rotation.set(-0.7, 0, -side * 0.25);
            }
            const whiskerMat = new THREE.MeshPhysicalMaterial({ color: 0xf3ead2, roughness: 0.45,
              clearcoat: 0.4, transparent: false, depthWrite: true });
            fx.whiskers = [];
            for (const side of [-1, 1]) { // 長鬍鬚 tube：波浪外掃（雕像白鬚）
              const wg = new THREE.Group();
              wg.position.set(side * 0.16, 0.06, snoutZ + 0.52); head.add(wg);
              tube(wg, [[0, 0, 0], [side * 0.34, 0.14, 0.20], [side * 0.62, -0.04, 0.08],
                        [side * 0.88, 0.16, -0.22], [side * 1.02, 0.30, -0.48]], 0.024, whiskerMat);
              tube(wg, [[0, -0.07, 0], [side * 0.28, -0.16, 0.14], [side * 0.55, -0.08, -0.10],
                        [side * 0.76, 0.02, -0.34]], 0.015, whiskerMat);
              fx.whiskers.push({ g: wg, side });
            }
            for (let bs = 0; bs < 5; bs++) { // 下巴鬚
              const beard = add(jaw, new THREE.ConeGeometry(0.026, 0.30 - Math.abs(bs - 2) * 0.045, 7),
                whiskerMat, (bs - 2) * 0.07, -0.30, 0.72);
              beard.rotation.x = Math.PI - 0.35; beard.rotation.z = (bs - 2) * 0.16;
            }
            const spineMat = new THREE.MeshPhysicalMaterial({ color: 0xf07a1e, roughness: 0.45,
              emissive: 0x6a2800, emissiveIntensity: 0.6, clearcoat: 0.4, transparent: false, depthWrite: true });
            for (let i = 0; i < 9; i++) { // 背鰭棘（雕像橙色背鰭）頭後→頸→肩
              const sp = add(i < 3 ? head : grp, new THREE.ConeGeometry(0.075, 0.30 - i * 0.016, 8), spineMat,
                0, i < 3 ? 0.62 - i * 0.10 : -0.28 - (i - 3) * 0.17, i < 3 ? -0.42 - i * 0.14 : -0.60 - (i - 3) * 0.03,
                0.42, 1, 1.35);
              sp.rotation.x = -0.55;
            }
            { // 鱗片列 instanced：頸肩弧面魚鱗片（雕像青鱗→火龍橙鱗）
              const scaleGeo = new THREE.SphereGeometry(0.075, 10, 8);
              const scales = new THREE.InstancedMesh(scaleGeo,
                new THREE.MeshPhysicalMaterial({ color: 0xd86a30, roughness: 0.38,
                  emissive: 0x4a1600, emissiveIntensity: 0.5, clearcoat: 0.6, transparent: false, depthWrite: true }), 48);
              let si = 0;
              for (let row = 0; row < 6; row++) for (let colI = 0; colI < 8; colI++) {
                const a = (colI / 7 - 0.5) * 2.1 + (row % 2) * 0.14, rr = 0.40 + row * 0.045;
                dummy.position.set(Math.sin(a) * rr, -0.34 - row * 0.155, -0.30 + Math.cos(a) * rr * 0.82);
                dummy.rotation.set(0.5, a, 0); dummy.scale.set(1, 1.25, 0.32); dummy.updateMatrix();
                scales.setMatrixAt(si++, dummy.matrix);
              }
              scales.castShadow = true; grp.add(scales);
            }
            fx.wings = [];
            for (const side of [-1, 1]) { // 翼膜雙翼：扇形膜 + 指骨 + 翼爪，可扇動
              const wg = new THREE.Group(); wg.position.set(side * 0.42, -0.30, -0.48); grp.add(wg);
              const ws = new THREE.Shape();
              ws.moveTo(0, 0);
              ws.quadraticCurveTo(side * 0.55, 0.52, side * 1.02, 0.62);
              ws.quadraticCurveTo(side * 0.82, 0.28, side * 0.95, 0.02);
              ws.quadraticCurveTo(side * 0.66, 0.06, side * 0.70, -0.26);
              ws.quadraticCurveTo(side * 0.42, -0.12, side * 0.38, -0.38);
              ws.quadraticCurveTo(side * 0.16, -0.24, 0, -0.30);
              ws.closePath();
              const membrane = add(wg, new THREE.ShapeGeometry(ws, 12), finMat, 0, 0, 0);
              membrane.castShadow = false;
              for (let fb = 0; fb < 4; fb++) { // 翼指骨
                const bone = add(wg, new THREE.CylinderGeometry(0.020, 0.009, 0.95 - fb * 0.13, 6), hornMat,
                  side * (0.42 - fb * 0.045), 0.30 - fb * 0.17, 0.012);
                bone.rotation.z = side * (1.12 - fb * 0.38);
              }
              const wclaw = add(wg, new THREE.ConeGeometry(0.035, 0.16, 8), hornTipMat, side * 0.10, 0.16, 0.03);
              wclaw.rotation.z = -side * 0.7;
              fx.wings.push({ g: wg, side });
            }
            for (const side of [-1, 1]) { // 前爪臂（張爪）
              const armG = new THREE.Group(); armG.position.set(side * 0.55, -0.66, -0.05); grp.add(armG);
              const upper = add(armG, new THREE.CylinderGeometry(0.10, 0.075, 0.42, 12), skinMat, side * 0.08, -0.16, 0.06);
              upper.rotation.z = side * 0.4; upper.rotation.x = -0.35;
              add(armG, S(0.11, 0.008), skinMat, side * 0.20, -0.38, 0.18, 1, 0.8, 1.15);
              for (let cl = 0; cl < 3; cl++) {
                const claw = add(armG, new THREE.ConeGeometry(0.030, 0.17, 8), hornTipMat,
                  side * (0.14 + cl * 0.07), -0.44, 0.30);
                claw.rotation.x = 1.85; claw.rotation.z = side * (0.4 - cl * 0.4);
              }
              (fx.arms = fx.arms || []).push({ g: armG, side });
            }
            fx.fire = makePoints(grp, 90, 0xffa028, 0.085, 0.9); // 噴火粒子（上限 90）
            fx.fireCore = makePoints(grp, 40, 0xffe98a, 0.05, 0.95);
          } else if (conf.extras === "ears") { // 招財貓：白貓粉耳+紅項圈金鈴+招財手+小判+腮紅
            const pinkMat = new THREE.MeshPhysicalMaterial({ color: 0xee8aa5, roughness: 0.55,
              clearcoat: 0.35, transparent: false, depthWrite: true });
            const redMat = new THREE.MeshPhysicalMaterial({ color: 0xc81e2e, roughness: 0.42,
              clearcoat: 0.6, clearcoatRoughness: 0.3, transparent: false, depthWrite: true });
            const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xf2c230, roughness: 0.22,
              metalness: 1, envMapIntensity: 1.1, clearcoat: 0.4, transparent: false, depthWrite: true });
            const patchMat = new THREE.MeshPhysicalMaterial({ color: 0xc96f24, roughness: 0.8,
              transparent: false, depthWrite: true }); // 橘斑（三花）
            for (const side of [-1, 1]) {
              const ear = add(head, new THREE.ConeGeometry(0.19, 0.40, 20), skinMat,
                side * 0.36, 0.62, -0.14, 1, 1, 0.52);
              ear.rotation.z = -side * 0.20;
              const inner = add(head, new THREE.ConeGeometry(0.105, 0.24, 16), pinkMat,
                side * 0.36, 0.58, -0.045, 1, 1, 0.36);
              inner.rotation.z = -side * 0.20;
              if (side > 0) add(head, S(0.20), patchMat, side * 0.34, 0.52, -0.10, 1, 0.72, 0.8); // 右耳橘斑
              // 腮紅
              const blush = add(head, S(0.085), pinkMat, side * 0.40, -0.06, 0.30, 1, 0.62, 0.4);
              blush.castShadow = false;
              for (let i = 0; i < 4; i++) {
                const whisker = add(head, new THREE.CylinderGeometry(0.0045, 0.0016, 0.62, 4),
                  new THREE.MeshBasicMaterial({ color: 0x7a6a52 }),
                  side * 0.44, -0.02 - i * 0.05, 0.34);
                whisker.rotation.z = Math.PI / 2 + side * (0.14 - i * 0.15);
                whisker.castShadow = false;
              }
            }
            // 額頭橘斑 + 粉鼻放大
            add(head, S(0.17), patchMat, -0.16, 0.50, 0.06, 1.1, 0.6, 0.9);
            // 紅項圈 + 金鈴鐺
            const collar = add(grp, new THREE.TorusGeometry(0.40, 0.055, 12, 36), redMat, 0, -0.46, -0.20, 1, 1, 0.9);
            collar.rotation.x = Math.PI / 2 - 0.42;
            const bell = add(grp, S(0.105), goldMat, 0, -0.66, 0.16, 1, 0.92, 1);
            const bellSlit = add(grp, new THREE.TorusGeometry(0.10, 0.012, 8, 24),
              new THREE.MeshStandardMaterial({ color: 0x6a4a08, roughness: 0.6 }), 0, -0.70, 0.16);
            bellSlit.rotation.x = Math.PI / 2.4;
            add(grp, S(0.028), redMat, 0, -0.55, 0.17); // 鈴上紅結
            // 招財手（右手舉起揮動）：手臂群組 + 肉球
            const paw = new THREE.Group(); paw.position.set(0.52, -0.42, 0.05); grp.add(paw);
            const arm = add(paw, new THREE.CylinderGeometry(0.115, 0.145, 0.62, 18), skinMat, 0.06, 0.30, 0);
            arm.rotation.z = -0.18;
            add(paw, S(0.165), skinMat, 0.12, 0.66, 0.02, 0.92, 1.12, 0.72); // 手掌
            add(paw, S(0.085), pinkMat, 0.12, 0.64, 0.13, 0.9, 1.05, 0.45); // 大肉球
            for (let toe = -1; toe <= 1; toe++)
              add(paw, S(0.038), pinkMat, 0.12 + toe * 0.085, 0.80, 0.12, 1, 1.15, 0.5); // 小肉球
            grp.userData.paw = paw;
            // 左手抱小判金幣
            const koban = add(grp, new THREE.CylinderGeometry(0.165, 0.165, 0.045, 28), goldMat, -0.60, -0.94, 0.16, 0.82, 1, 1.25); // 小判縮小下移外移，不擋口鼻
            koban.rotation.x = Math.PI / 2 - 0.35; koban.rotation.z = 0.2;
            add(grp, S(0.125), skinMat, -0.56, -0.76, 0.14, 0.9, 1.1, 0.8); // 左手掌壓幣
            // --- 招財貓增部件（陶瓷照）：釉面/紅耳內/額印/項圈紋/鈴鐺細節/小判刻字/臂斑/尾巴/腳掌 ---
            skinMat.clearcoat = 0.85; skinMat.clearcoatRoughness = 0.18; skinMat.roughness = 0.34; // 白陶瓷釉面
            const deepRed = new THREE.MeshPhysicalMaterial({ color: 0xb81a30, roughness: 0.4,
              clearcoat: 0.7, transparent: false, depthWrite: true });
            for (const side of [-1, 1]) { // 耳內深紅層（照：紅耳內）
              const inner2 = add(head, new THREE.ConeGeometry(0.072, 0.17, 14), deepRed,
                side * 0.36, 0.57, -0.015, 1, 1, 0.34);
              inner2.rotation.z = -side * 0.20;
              for (let bd = 0; bd < 3; bd++) // 眉上鬚點
                add(head, S(0.011), new THREE.MeshBasicMaterial({ color: 0x4a3a28 }),
                  side * (0.20 + bd * 0.07), 0.46, 0.34 - bd * 0.02);
            }
            add(head, S(0.075), goldMat, 0, 0.58, 0.22, 1.15, 0.8, 0.5); // 額頭金印
            add(head, S(0.042), deepRed, 0, 0.58, 0.27, 1, 0.85, 0.45);
            { // 項圈金紋點列 instanced
              const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 8, 8), goldMat, 16);
              for (let i = 0; i < 16; i++) {
                const a = i / 16 * Math.PI * 2;
                dummy.position.set(Math.cos(a) * 0.415, -0.46 + Math.sin(a) * 0.10, -0.20 + Math.sin(a) * 0.36);
                dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
                dots.setMatrixAt(i, dummy.matrix);
              }
              grp.add(dots);
            }
            fx.bell = new THREE.Group(); fx.bell.position.set(0, -0.56, 0.17); grp.add(fx.bell);
            add(fx.bell, S(0.052), goldMat, 0, -0.06, 0.02); // 鈴鐺下掛小金珠（與原鈴疊成雙層）
            for (let hd = 0; hd < 3; hd++) // 鈴身小孔
              add(grp, S(0.013), new THREE.MeshBasicMaterial({ color: 0x5a3c06 }),
                (hd - 1) * 0.045, -0.63, 0.255);
            // 小判刻字：凸緣 + 三道刻痕（模擬「千萬兩」筆畫）
            const kobanRim = add(grp, new THREE.TorusGeometry(0.145, 0.016, 8, 28),
              new THREE.MeshPhysicalMaterial({ color: 0xc99618, roughness: 0.3, metalness: 1,
                transparent: false, depthWrite: true }), -0.60, -0.94, 0.20, 0.82, 1.22, 1);
            kobanRim.rotation.x = -0.35; kobanRim.rotation.z = 0.2;
            const inkMat = new THREE.MeshBasicMaterial({ color: 0x6a4a08 });
            [[0, 0.07, 0.10, 0.02], [0, 0.0, 0.02, 0.11], [-0.04, -0.07, 0.08, 0.02], [0.045, -0.07, 0.02, 0.07]]
              .forEach(([ox, oy, w2, h2]) => {
                const stroke = add(grp, new THREE.BoxGeometry(w2, h2, 0.012), inkMat,
                  -0.60 + ox, -0.94 + oy, 0.225);
                stroke.rotation.x = -0.35; stroke.rotation.z = 0.2; stroke.castShadow = false;
              });
            fx.koban = kobanRim;
            // 招財臂黑金斑（照：舉臂橢圓斑）+ 趾線
            const armPatch = add(grp.userData.paw, S(0.085), new THREE.MeshPhysicalMaterial({
              color: 0x2a2118, roughness: 0.4, clearcoat: 0.7, transparent: false, depthWrite: true }),
              0.10, 0.34, 0.13, 0.85, 1.5, 0.4);
            armPatch.rotation.z = -0.18;
            add(grp.userData.paw, new THREE.TorusGeometry(0.088, 0.013, 8, 24), goldMat,
              0.10, 0.34, 0.145, 0.85, 1.5, 1).rotation.z = -0.18;
            for (let toe = -1; toe <= 1; toe++) { // 舉手趾線
              const line = add(grp.userData.paw, new THREE.BoxGeometry(0.012, 0.07, 0.01), inkMat,
                0.12 + toe * 0.07, 0.80, 0.145);
              line.castShadow = false;
            }
            // 紅圍兜 + 金邊（胸前）
            const bib = add(grp, S(0.34), redMat, 0, -0.88, 0.02, 0.95, 1.05, 0.42);
            bib.rotation.x = 0.25;
            add(grp, new THREE.TorusGeometry(0.30, 0.018, 8, 32, Math.PI), goldMat, 0, -0.72, 0.13)
              .rotation.z = Math.PI;
            fx.tail = []; // 捲尾：右側上捲 + 橘環紋
            for (let i = 0; i < 6; i++) {
              const t = i / 5;
              const seg = add(grp, S(0.105 - t * 0.03), i % 2 ? patchMat : skinMat,
                0.66 + Math.sin(t * 2.4) * 0.20, -1.02 + t * 0.62, -0.18 + Math.cos(t * 2.4) * 0.10);
              fx.tail.push({ m: seg, x: seg.position.x, i });
            }
            for (const side of [-1, 1]) { // 腳掌 + 趾線（下緣露出）
              add(grp, S(0.16), skinMat, side * 0.42, -1.08, 0.10, 1.05, 0.62, 1.25);
              for (let toe = -1; toe <= 1; toe++)
                add(grp, new THREE.BoxGeometry(0.014, 0.06, 0.01), inkMat,
                  side * 0.42 + toe * 0.07, -1.04, 0.27).castShadow = false;
            }
            fx.coins = makePoints(grp, 70, 0xffd94d, 0.075, 0.95); // 金幣雨（上限 70）
            fx.sparkle = makePoints(grp, 36, 0xfff2b0, 0.045, 0.9);
          } else if (conf.extras === "antenna") { // 機器人：深色玻璃面屏+大發光眼+耳盤+揚聲器+鉚釘
            const darkMetal = new THREE.MeshPhysicalMaterial({ color: 0x4a5e72, roughness: 0.32,
              metalness: 0.85, envMapIntensity: 1.0, transparent: false, depthWrite: true });
            const accentMat = new THREE.MeshPhysicalMaterial({ color: 0xff8a3a, roughness: 0.35,
              metalness: 0.4, clearcoat: 0.6, emissive: 0x903c00, emissiveIntensity: 0.35,
              transparent: false, depthWrite: true });
            // 面屏：深色玻璃罩住眼部區域（眼睛在其前方發光）
            const screen = add(head, S(0.42), new THREE.MeshPhysicalMaterial({
              color: 0x04101c, roughness: 0.08, metalness: 0.2, clearcoat: 1,
              clearcoatRoughness: 0.06, envMapIntensity: 1.2, transparent: false, depthWrite: true }),
              0, 0.20, 0.16, 1.02, 0.78, 0.72);
            screen.castShadow = false;
            // 面屏邊框
            const frame = add(head, new THREE.TorusGeometry(0.40, 0.028, 10, 40), accentMat, 0, 0.20, 0.34, 1.05, 0.80, 1);
            frame.castShadow = false;
            // 面屏前發光眼盤（辨識度主角；待機 0.85 不洗臉，fxLvl 分級加強見動畫段）
            fx.glowEyes = [];
            for (const side of [-1, 1]) {
              const glowEye = add(head, S(0.088),
                new THREE.MeshStandardMaterial({ color: 0x7fd8f2, emissive: 0x22d8ff, emissiveIntensity: 0.85 }),
                side * 0.235, 0.28, 0.46, 1, 1, 0.45); // 正常圓眼、間距拉開
              fx.glowEyes.push(glowEye);
              glowEye.castShadow = false;
              const pupilDot = add(head, S(0.038),
                new THREE.MeshBasicMaterial({ color: 0x06303f }), side * 0.235, 0.28, 0.51, 1, 1, 0.4);
              pupilDot.castShadow = false;
            }
            // 頭後青色輪廓光環 + 肩部光條（勾邊）
            const halo = add(head, new THREE.TorusGeometry(0.62, 0.022, 8, 48),
              new THREE.MeshBasicMaterial({ color: 0x35d6f5, transparent: true, opacity: 0.45, depthWrite: false }),
              0, 0.16, -0.42);
            halo.castShadow = false;
            for (const side of [-1, 1]) {
              const strip = add(grp, new THREE.TorusGeometry(0.30, 0.020, 8, 32, Math.PI * 0.8),
                new THREE.MeshBasicMaterial({ color: 0x35d6f5, transparent: true, opacity: 0.5, depthWrite: false }),
                side * 0.52, -0.92, -0.30);
              strip.rotation.set(0.4, side * 0.5, side > 0 ? -0.4 : Math.PI + 0.4);
              strip.castShadow = false;
            }
            // 天線：底座+桿+紅燈（閃爍沿用 tip 邏輯）
            add(head, new THREE.CylinderGeometry(0.09, 0.12, 0.09, 18), darkMetal, 0, 0.60, -0.14);
            add(head, new THREE.CylinderGeometry(0.018, 0.018, 0.40, 8), darkMetal, 0, 0.82, -0.14);
            const tip = add(head, S(0.070),
              new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xff2244, emissiveIntensity: 0.8 }),
              0, 1.06, -0.14);
            grp.userData.tip = tip;
            for (const side of [-1, 1]) {
              // 耳盤：三層同心圓 + 中心燈
              const disc = add(head, new THREE.CylinderGeometry(0.17, 0.17, 0.07, 26), darkMetal,
                side * 0.57, 0.14, -0.12);
              disc.rotation.z = Math.PI / 2;
              const disc2 = add(head, new THREE.CylinderGeometry(0.115, 0.115, 0.10, 26), skinMat,
                side * 0.58, 0.14, -0.12);
              disc2.rotation.z = Math.PI / 2;
              const earLight = add(head, S(0.045),
                new THREE.MeshStandardMaterial({ color: 0x22d8ff, emissive: 0x18b8e8, emissiveIntensity: 0.7 }),
                side * 0.64, 0.14, -0.12);
              earLight.castShadow = false;
              // 臉頰鉚釘
              for (let rv = 0; rv < 2; rv++)
                add(head, S(0.026), darkMetal, side * (0.44 - rv * 0.02), -0.18 - rv * 0.14, 0.30 - rv * 0.05);
            }
            // 嘴部揚聲器格柵（下顎前方橫條）
            for (let gr = 0; gr < 4; gr++) {
              const bar = add(jaw, new THREE.CylinderGeometry(0.016, 0.016, 0.34 - gr * 0.035, 8),
                darkMetal, 0, -0.10 - gr * 0.055, 0.52 - gr * 0.02);
              bar.rotation.z = Math.PI / 2;
            }
            // 胸口核心燈
            const core = add(grp, S(0.11),
              new THREE.MeshStandardMaterial({ color: 0x22d8ff, emissive: 0x18c8f0, emissiveIntensity: 0.85 }),
              0, -0.78, 0.10, 1, 1, 0.5);
            core.castShadow = false;
            const coreRing = add(grp, new THREE.TorusGeometry(0.13, 0.025, 10, 30), accentMat, 0, -0.78, 0.12);
            coreRing.castShadow = false;
            // --- 機器人增部件（鐵皮照）：方頭/圓頂點紋/紅眼圈/方嘴色塊/胸前儀表盤按鈕/手臂手指/紅腳 ---
            const redTin = new THREE.MeshPhysicalMaterial({ color: 0xc8242e, roughness: 0.34,
              metalness: 0.55, clearcoat: 0.5, transparent: false, depthWrite: true });
            const blueTin = new THREE.MeshPhysicalMaterial({ color: 0x1e6fc8, roughness: 0.34,
              metalness: 0.55, clearcoat: 0.5, transparent: false, depthWrite: true });
            const yellowTin = new THREE.MeshPhysicalMaterial({ color: 0xf2c230, roughness: 0.36,
              metalness: 0.5, clearcoat: 0.5, transparent: false, depthWrite: true });
            head.scale.setScalar(0.88); // 頭身比：整顆頭（含面屏/天線/耳盤）縮 12%，配下方加寬胸板與手臂
            add(head, new THREE.BoxGeometry(0.94, 0.84, 0.80), skinMat, 0, 0.14, -0.20); // 方頭殼
            add(head, new THREE.BoxGeometry(0.98, 0.07, 0.84), redTin, 0, -0.26, -0.20); // 頭下紅邊
            const dome = add(head, new THREE.SphereGeometry(0.35, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
              skinMat, 0, 0.54, -0.16, 1, 0.72, 1); // 圓頂
            add(head, new THREE.TorusGeometry(0.345, 0.045, 10, 32), redTin, 0, 0.545, -0.16)
              .rotation.x = Math.PI / 2; // 頂下紅帶
            { // 圓頂藍點紋 instanced（照：紅藍點帶）
              const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.020, 8, 8), blueTin, 24);
              for (let i = 0; i < 24; i++) {
                const a = i / 24 * Math.PI * 2;
                dummy.position.set(Math.cos(a) * 0.335, 0.60, -0.16 + Math.sin(a) * 0.335);
                dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
                dots.setMatrixAt(i, dummy.matrix);
              }
              head.add(dots);
            }
            for (const side of [-1, 1]) {
              add(head, new THREE.TorusGeometry(0.115, 0.024, 10, 28), redTin, side * 0.235, 0.28, 0.47); // 紅眼圈
              const bolt = add(head, new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), darkMetal,
                side * 0.72, 0.14, -0.12); // 側邊螺栓天線（照）
              bolt.rotation.z = Math.PI / 2;
              add(head, S(0.055), yellowTin, side * 0.82, 0.14, -0.12);
            }
            // 方嘴格：紅框 + 彩色塊牙（照：矩形嘴色塊）
            add(jaw, new THREE.BoxGeometry(0.46, 0.15, 0.05), redTin, 0, -0.16, 0.50);
            [blueTin, yellowTin, redTin, yellowTin, blueTin].forEach((m, i) =>
              add(jaw, new THREE.BoxGeometry(0.065, 0.09, 0.03), m, -0.16 + i * 0.08, -0.16, 0.535));
            // 胸前儀表盤面板
            add(grp, new THREE.BoxGeometry(1.02, 0.72, 0.10), blueTin, 0, -0.80, -0.04); // 胸板加寬加大（復古鐵皮機器人比例）
            add(grp, new THREE.BoxGeometry(0.94, 0.65, 0.04), skinMat, 0, -0.80, 0.02);
            const dial = add(grp, new THREE.CylinderGeometry(0.115, 0.115, 0.04, 26),
              new THREE.MeshPhysicalMaterial({ color: 0xf6efdc, roughness: 0.3, clearcoat: 0.6,
                transparent: false, depthWrite: true }), -0.23, -0.60, 0.06);
            dial.rotation.x = Math.PI / 2;
            add(grp, new THREE.TorusGeometry(0.115, 0.018, 8, 28), redTin, -0.23, -0.60, 0.075);
            for (let tk = 0; tk < 9; tk++) { // 儀表刻度
              const a = Math.PI * 0.75 - tk * Math.PI * 1.5 / 8;
              add(grp, new THREE.BoxGeometry(0.010, 0.028, 0.01), inkTickMat(),
                -0.23 + Math.cos(a) * 0.088, -0.60 + Math.sin(a) * 0.088, 0.085).castShadow = false;
            }
            function inkTickMat() { return new THREE.MeshBasicMaterial({ color: 0x333a44 }); }
            fx.needle = new THREE.Group(); fx.needle.position.set(-0.23, -0.60, 0.09); grp.add(fx.needle);
            add(fx.needle, new THREE.BoxGeometry(0.014, 0.095, 0.012), redTin, 0, 0.038, 0);
            add(fx.needle, S(0.020), darkMetal, 0, 0, 0.01);
            // 黃色鋸齒波形圖（照：胸前 graph）+ 紅框
            add(grp, new THREE.BoxGeometry(0.34, 0.20, 0.03), redTin, 0.20, -0.60, 0.045);
            tube(grp, [[0.06, -0.64, 0.07], [0.12, -0.55, 0.07], [0.17, -0.63, 0.07],
                       [0.22, -0.53, 0.07], [0.27, -0.62, 0.07], [0.33, -0.56, 0.07]], 0.011, yellowTin);
            fx.chestLights = []; // 按鈕燈 3x3（閃爍變色）
            const btnCols = [0xff3355, 0xffc230, 0x35d65a, 0x22d8ff, 0xff7a1e, 0xb46bff, 0x35d65a, 0xff3355, 0x22d8ff];
            btnCols.forEach((col, i) => {
              const btn = add(grp, new THREE.CylinderGeometry(0.042, 0.042, 0.045, 16),
                new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7 }),
                -0.24 + (i % 3) * 0.24, -0.835 - Math.floor(i / 3) * 0.105, 0.055);
              btn.rotation.x = Math.PI / 2; btn.castShadow = false;
              fx.chestLights.push(btn);
            });
            for (const side of [-1, 1]) // 喇叭紅圓盤
              add(grp, new THREE.TorusGeometry(0.055, 0.016, 8, 22), redTin, side * 0.33, -0.94, 0.05);
            grp.userData.core = core; // 胸燈介面（動畫段閃爍變色）
            fx.arms = [];
            for (const side of [-1, 1]) { // 手臂：肩關節圓盤+紅上臂+肘盤+三指手
              const armG = new THREE.Group(); armG.position.set(side * 0.68, -0.60, -0.06); grp.add(armG);
              const shoulder = add(armG, new THREE.CylinderGeometry(0.18, 0.18, 0.10, 24), skinMat, 0, 0, 0);
              shoulder.rotation.z = Math.PI / 2;
              const hub = add(armG, new THREE.CylinderGeometry(0.065, 0.065, 0.13, 18), yellowTin, side * 0.02, 0, 0);
              hub.rotation.z = Math.PI / 2;
              const upper = add(armG, new THREE.CylinderGeometry(0.115, 0.10, 0.44, 14), redTin, side * 0.13, -0.20, 0.04);
              upper.rotation.z = side * 0.45;
              const elbow = add(armG, new THREE.CylinderGeometry(0.12, 0.12, 0.09, 20), darkMetal, side * 0.24, -0.40, 0.08);
              elbow.rotation.z = Math.PI / 2;
              const fore = add(armG, new THREE.CylinderGeometry(0.095, 0.085, 0.38, 14), skinMat, side * 0.30, -0.24, 0.16);
              fore.rotation.z = side * -0.25; fore.rotation.x = -0.5;
              add(armG, new THREE.BoxGeometry(0.19, 0.16, 0.07), darkMetal, side * 0.34, -0.06, 0.26); // 手掌
              for (let fg = 0; fg < 3; fg++) { // 三指（分節）
                const finger = add(armG, new THREE.CylinderGeometry(0.027, 0.022, 0.17, 8), skinMat,
                  side * 0.34 + (fg - 1) * 0.05, 0.06, 0.27);
                finger.rotation.z = (fg - 1) * -0.35;
                add(armG, S(0.024), redTin, side * 0.34 + (fg - 1) * 0.075, 0.14, 0.27);
              }
              fx.arms.push({ g: armG, side });
            }
            for (const side of [-1, 1]) { // 紅腳（下緣露出，照）
              add(grp, new THREE.BoxGeometry(0.30, 0.13, 0.48), redTin, side * 0.34, -1.16, 0.02);
              add(grp, new THREE.BoxGeometry(0.30, 0.05, 0.48), blueTin, side * 0.34, -1.07, 0.02);
            }
            { // 面板鉚釘列 instanced
              const rivets = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 8, 8), darkMetal, 20);
              for (let i = 0; i < 20; i++) {
                const edge = i < 10;
                dummy.position.set(edge ? -0.38 + i * 0.084 : (i % 2 ? 0.38 : -0.38),
                  edge ? -0.48 : -0.52 - Math.floor((i - 10) / 2) * 0.11, 0.05);
                dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
                rivets.setMatrixAt(i, dummy.matrix);
              }
              grp.add(rivets);
            }
            // 雷射眼光束 x2（外暈+芯，分級顯示）
            fx.beams = [];
            for (const side of [-1, 1]) {
              const bg2 = new THREE.Group(); bg2.position.set(side * 0.235, 0.28, 0.52); head.add(bg2);
              const outer = add(bg2, new THREE.CylinderGeometry(0.034, 0.052, 1.15, 12, 1, true),
                new THREE.MeshBasicMaterial({ color: 0x22d8ff, transparent: true, opacity: 0.14,
                  depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0, 0, 0.575);
              outer.rotation.x = Math.PI / 2; outer.castShadow = false;
              const innerB = add(bg2, new THREE.CylinderGeometry(0.013, 0.020, 1.15, 10, 1, true),
                new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.55,
                  depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0, 0, 0.575);
              innerB.rotation.x = Math.PI / 2; innerB.castShadow = false;
              bg2.visible = false;
              fx.beams.push(bg2);
            }
            fx.sparks = makePoints(grp, 40, 0x9feaff, 0.04, 0.9);
          } else if (conf.extras === "bubbles") { // 泡泡精靈：虹彩大泡+內部星星+小泡環繞
            const orbit = new THREE.Group(); grp.add(orbit);
            grp.userData.orbit = orbit;
            // 主泡泡罩住頭部
            const mainBubble = add(grp, S(0.78), skinMat, 0, 0.18, 0.02);
            mainBubble.castShadow = false;
            // 隱藏通用骨架的暗色口腔/鼻孔/眼窩/眼球：透出泡泡會變嘴下深色變形區塊
            grp.traverse((o) => {
              if ([mouthMat, gumMat, tongueMat, noseMat, socketMat, eyeMat].includes(o.material)) o.visible = false;
            });
            // 輪廓 rim 環：深藍細環勾出泡泡邊界，亮 LCD 背景下不消失
            const rimRing = add(grp, new THREE.TorusGeometry(0.775, 0.022, 8, 64),
              new THREE.MeshBasicMaterial({ color: 0x1a5a8a, transparent: true, opacity: 0.9, depthWrite: false }),
              0, 0.18, 0.06);
            rimRing.castShadow = false;
            // 虹彩反光弧（彩色細環，模擬薄膜干涉色帶）
            const rainbow = [0xff6b9d, 0xffb84d, 0xfff06b, 0x6bff9d, 0x6bd8ff, 0xb46bff];
            rainbow.forEach((col, i) => {
              const arc = add(grp, new THREE.TorusGeometry(0.72 - i * 0.035, 0.008, 8, 48, Math.PI * 0.85),
                new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, depthWrite: false }),
                0, 0.18, 0.10 + i * 0.012);
              arc.rotation.z = Math.PI * 0.55; arc.castShadow = false;
            });
            // 高光點
            const sparkle = add(grp, S(0.045), new THREE.MeshBasicMaterial({
              color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false }), -0.34, 0.58, 0.62, 1, 1.6, 0.4);
            sparkle.rotation.z = 0.6; sparkle.castShadow = false;
            // 內部金色星星（八面體拉長）+ 小精靈光球
            const starMat = new THREE.MeshPhysicalMaterial({ color: 0xffd94d, roughness: 0.2,
              metalness: 0.6, emissive: 0xdd9d10, emissiveIntensity: 0.65, transparent: false, depthWrite: true });
            // 黃色菱形星：縮小並移到右下側邊，不再壓下巴/嘴角
            const star = add(grp, new THREE.OctahedronGeometry(0.17), starMat, 0.58, -0.52, 0.30, 0.5, 1.35, 0.5);
            star.castShadow = false;
            grp.userData.star = star;
            const fairy = add(grp, S(0.09), new THREE.MeshBasicMaterial({
              color: 0xffe98a, transparent: true, opacity: 0.85, depthWrite: false }), -0.55, -0.48, 0.32);
            fairy.castShadow = false;
            grp.userData.fairy = fairy;
            // 清楚的臉：大眼+高光+腮紅+微笑嘴，貼在泡泡前表面
            const faceEyeMat = new THREE.MeshPhysicalMaterial({ color: 0x14324a, roughness: 0.12,
              clearcoat: 1, transparent: false, depthWrite: true });
            for (const side of [-1, 1]) {
              const fe = add(grp, S(0.085), faceEyeMat, side * 0.24, 0.34, 0.74, 0.82, 1.25, 0.45);
              fe.castShadow = false;
              const fh = add(grp, S(0.028), new THREE.MeshBasicMaterial({ color: 0xffffff }),
                side * 0.24 - 0.025, 0.40, 0.79);
              fh.castShadow = false;
              const fb = add(grp, S(0.095), new THREE.MeshBasicMaterial({
                color: 0xff9db4, transparent: true, opacity: 0.75, depthWrite: false }),
                side * 0.42, 0.12, 0.66, 1, 0.62, 0.35);
              fb.castShadow = false;
            }
            const smile = add(grp, new THREE.TorusGeometry(0.11, 0.020, 8, 24, Math.PI * 0.85),
              new THREE.MeshBasicMaterial({ color: 0x8a3a4a }), 0, 0.14, 0.78);
            smile.rotation.z = Math.PI * 1.07; smile.castShadow = false;
            // 環繞小泡泡（軌道群組旋轉漂浮）
            for (let i = 0; i < 6; i++) { // 環繞小泡減量降雜訊
              const r = 0.06 + Math.random() * 0.12;
              const a = (i / 6) * Math.PI * 2;
              const b = add(orbit, S(r), skinMat,
                Math.cos(a) * (0.85 + Math.random() * 0.25),
                0.15 + Math.sin(a * 2) * 0.45 + (Math.random() - 0.5) * 0.3,
                Math.sin(a) * 0.55);
              b.castShadow = false;
              const hl2 = add(b, S(r * 0.32), new THREE.MeshBasicMaterial({
                color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }),
                -r * 0.4, r * 0.45, r * 0.8);
              hl2.castShadow = false;
            }
            // --- 泡泡增部件（微距照）：衛星泡簇/表面微泡/渦紋弧/高光 sprite/睫毛眉毛/內泡 ---
            fx.satellites = new THREE.Group(); grp.add(fx.satellites);
            const clusterAt = [[-0.72, -0.52, 0.30], [0.78, -0.44, 0.22], [-0.55, 0.72, 0.18], [0.62, 0.66, 0.30]];
            fx.satList = [];
            clusterAt.forEach(([cx, cy, cz], ci) => { // 四簇衛星小泡（減量）
              for (let i = 0; i < 3; i++) {
                const r = 0.05 + rnd() * 0.10;
                const b = add(fx.satellites, S(r), skinMat,
                  cx + (rnd() - 0.5) * 0.34, cy + (rnd() - 0.5) * 0.30, cz + (rnd() - 0.5) * 0.2);
                b.castShadow = false;
                const hl3 = add(b, S(r * 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff,
                  transparent: true, opacity: 0.32, depthWrite: false }), -r * 0.4, r * 0.45, r * 0.8);
                hl3.castShadow = false;
                fx.satList.push({ m: b, x: b.position.x, y: b.position.y, ph: rnd() * 6.28 });
              }
            });
            { // 表面微泡 instanced（照：頂部細泡 speckles）
              const micro = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 8),
                new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.32, depthWrite: false }), 42);
              for (let i = 0; i < 42; i++) {
                const th = rnd() * Math.PI * 2, ph = rnd() * 1.15;
                dummy.position.set(Math.sin(ph) * Math.cos(th) * 0.78, 0.18 + Math.cos(ph) * 0.78,
                  0.02 + Math.sin(ph) * Math.sin(th) * 0.78);
                dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.6 + rnd() * 1.1); dummy.updateMatrix();
                micro.setMatrixAt(i, dummy.matrix);
              }
              micro.castShadow = false; grp.add(micro);
            }
            // 渦紋弧：多色細環不同傾角（薄膜干涉藍金渦紋）
            fx.swirls = [];
            [0x4dc8ff, 0xffc94d, 0xffffff, 0x7a9dff, 0xff9dd8, 0x9dffd8].forEach((col, i) => {
              const arc = add(grp, new THREE.TorusGeometry(0.55 - i * 0.055, 0.010, 8, 56, Math.PI * 1.15),
                new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false }),
                (i % 2 ? 0.14 : -0.12), 0.30 - i * 0.045, 0.52 - i * 0.05);
              arc.rotation.set(0.35 + i * 0.14, i * 0.5, i * 1.05);
              arc.castShadow = false; fx.swirls.push(arc);
            });
            fx.highlights = [ // 高光 sprite x3（縮小降亮，避免整顆泡泡洗白；第三顆移離嘴下）
              glowSprite(grp, -0.36, 0.62, 0.66, 0.30, 0xffffff, 0.38),
              glowSprite(grp, 0.44, 0.30, 0.60, 0.18, 0xbfeaff, 0.30),
              glowSprite(grp, 0.52, 0.52, 0.55, 0.14, 0xffe9b0, 0.26),
            ];
            for (const side of [-1, 1]) { // 睫毛 + 眉毛弧
              for (let lash = 0; lash < 3; lash++) {
                const l = add(grp, new THREE.ConeGeometry(0.012, 0.075, 6),
                  new THREE.MeshBasicMaterial({ color: 0x14324a }),
                  side * (0.17 + lash * 0.07), 0.475, 0.73);
                l.rotation.z = side * (-0.5 + lash * 0.45); l.castShadow = false;
              }
              const browArc = add(grp, new THREE.TorusGeometry(0.085, 0.013, 8, 20, Math.PI * 0.8),
                new THREE.MeshBasicMaterial({ color: 0x2a5a7a }), side * 0.24, 0.50, 0.72);
              browArc.rotation.z = Math.PI * 0.1; browArc.castShadow = false;
            }
            add(grp, S(0.030), new THREE.MeshBasicMaterial({ color: 0xffb8c8 }), 0, 0.24, 0.80, 1, 0.8, 0.5)
              .castShadow = false; // 小鼻子
            const innerBubble = add(grp, S(0.26), skinMat, -0.42, -0.42, 0.22); // 內含小泡（縮小移向左下，不堵嘴下）
            innerBubble.castShadow = false;
            { // 星屑 instanced（內部閃爍點）
              const sparkles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.028),
                new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.55, depthWrite: false }), 18);
              for (let i = 0; i < 18; i++) {
                dummy.position.set((rnd() - 0.5) * 1.1, 0.18 + (rnd() - 0.5) * 1.1, 0.35 + rnd() * 0.3);
                dummy.rotation.set(rnd() * 3, rnd() * 3, 0); dummy.scale.set(0.6, 1.6, 0.6); dummy.updateMatrix();
                sparkles.setMatrixAt(i, dummy.matrix);
              }
              sparkles.castShadow = false; grp.add(sparkles); fx.sparkles = sparkles;
            }
            fx.halo = []; // 彩虹光暈環 x3（分級）
            [0xff6b9d, 0xffd94d, 0x6bd8ff].forEach((col, i) => {
              const ring = add(grp, new THREE.TorusGeometry(0.90 + i * 0.09, 0.016, 8, 56),
                new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.10, depthWrite: false }),
                0, 0.18, 0.02);
              ring.rotation.x = 0.5 + i * 0.35; ring.castShadow = false; fx.halo.push(ring);
            });
            fx.split = makePoints(grp, 50, 0xbfeaff, 0.06, 0.8); // 分裂小泡泡粒子
          }
          grp.userData = { ...grp.userData, head, jaw, eyeMat, kind, eyelids, nostrilWings, neckFolds, baseScale: conf.scale * 0.75 };
          const [px, py] = to3D(W / 2, LCD.y + 50); // 縮小上移，避開下方滾輪數字
          grp.position.set(px, py, 0.36);
          grp.userData.baseRotY = { robot: -0.12, bubble: -0.08, cat: -0.24 }[kind] ?? -0.42;
          grp.rotation.y = grp.userData.baseRotY;
          grp.scale.setScalar(conf.scale * 0.75);
          grp.visible = false;
          // 裁切平面：角色身體不得垂到滾輪窗格（LCD.y+119）以下，數字永遠完整可見
          const [, clipY] = to3D(W / 2, LCD.y + LCD.h - 110); // 滾輪窗頂，角色不遮三排數字
          const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -clipY);
          grp.traverse((o) => { // 角色最後繪製、不被透明物蓋住；材質強制寫深度
            o.renderOrder = 10;
            if (o.material) {
              // 虹彩泡泡等低不透明材質不寫深度，避免遮住內部星星/精靈
              o.material.depthWrite = !(o.material.transparent && o.material.opacity < 0.5);
              o.material.clippingPlanes = [clipPlane];
            }
          });
          scene.add(grp);
          return grp;
        }
        const characters3d = {};
        for (const kind of Object.keys(CHARACTERS)) characters3d[kind] = buildCharacter(kind);
        // 角色專屬燈：上方暖色聚光打亮頭部並在液晶上投陰影，側後冷色輪廓光勾邊
        const heroSpot = new THREE.SpotLight(0xffd9a8, 9, 14, 0.62, 0.55, 1.6);
        heroSpot.position.set(0.7, 3.4, 3.2);
        heroSpot.castShadow = true;
        heroSpot.shadow.mapSize.set(512, 512);
        heroSpot.shadow.bias = -0.0004;
        { const [hx, hy] = to3D(W / 2, LCD.y + 50); heroSpot.target.position.set(hx, hy, 0.3); }
        scene.add(heroSpot, heroSpot.target);
        const heroRim = new THREE.PointLight(0x7fd8ff, 4, 9, 1.8);
        { const [hx, hy] = to3D(W / 2, LCD.y + 40); heroRim.position.set(hx - 1.7, hy + 0.7, 0.9); }
        scene.add(heroRim);

        // 彩帶粒子
        const confGeo = new THREE.BufferGeometry();
        const confPos = new Float32Array(160 * 3);
        confGeo.setAttribute("position", new THREE.BufferAttribute(confPos, 3));
        const confPts = new THREE.Points(confGeo, new THREE.PointsMaterial({
          color: 0xffd700, size: 0.07, transparent: true, opacity: 0.95,
        }));
        scene.add(confPts);

        // 滾輪調力道也要綁在 WebGL 畫布上
        renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

        try { // RoomEnvironment IBL：材質反射更真實，強度壓低避免洗白（r160 無 scene.environmentIntensity，逐材質設定）
          const { RoomEnvironment } = await import(
            "https://esm.sh/three@0.160.0/examples/jsm/environments/RoomEnvironment.js");
          const pmrem = new THREE.PMREMGenerator(renderer);
          scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
          pmrem.dispose();
          scene.traverse((o) => {
            if (o.material && o.material.isMeshStandardMaterial &&
                o.material.envMapIntensity === 1) o.material.envMapIntensity = 0.15;
          });
        } catch (e) { /* 無 IBL 也能玩 */ }
        three = { THREE, renderer, scene, camera, tex, dmgTex, ballPool, wmMeshes, pinMesh, ledMat, rim, rim2, ornMesh, confGeo, confPos, resize, characters3d, jawOpen: 0, bgFx, bg3d, shapeLine, topperMeshes, _shape: "" };
        try {
          const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js"),
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/RenderPass.js"),
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js"),
            import("https://esm.sh/three@0.160.0/examples/jsm/postprocessing/OutputPass.js"),
          ]);
          const composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, camera));
          const bloom = new UnrealBloomPass(
            new THREE.Vector2(machine.clientWidth || 480, (machine.clientWidth || 480) * H / W),
            0.45, 0.5, 0.9);
          composer.addPass(bloom);
          composer.addPass(new OutputPass());
          three.composer = composer;
          three.bloom = bloom;
        } catch (e) { /* 無 Bloom 也能玩 */ }
        loadGlbCharacters(THREE, characters3d); // 背景換上 GLB 角色，失敗保留程序化模型
        if (me && me.charStyle === "2d") ensureSprites(); // 存檔為 2D 風格時載入 sprite
        if (boss && boss.def.sprite) ensureBossSprites(); // sprite 魔王：補建立繪平面
        if (boss && BOSS_GLB[boss.def.sprite]) ensureBossGlb(boss.def.sprite); // sprite 魔王補載 GLB
        if (me && me.bgStyle === "2d") ensureBgs(); // 存檔為 2D 背景時載入背景圖
      } catch (e) {
        three = null; // 退回 2D
      }
    }
    function ensureAtkFx(grp, kind, THREE) { // 攻擊專用平面/小泡圖層（GLB 無骨骼、2D sprite 無爪臂時補上）
      const ud = grp.userData;
      if (ud.atkFx) return ud.atkFx;
      const layer = new THREE.Group(); layer.visible = false; grp.add(layer);
      const mat = (color, op = 0.95) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, side: THREE.DoubleSide });
      const add = (parent, geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.renderOrder = 11; parent.add(mesh); return mesh; };
      const fx = { layer };
      if (kind === "cat") { // 爪子平面：手臂+粉紅肉球，肩部為軸揮擊
        const paw = new THREE.Group(); paw.position.set(0.55, -0.30, 0.55); layer.add(paw);
        add(paw, new THREE.PlaneGeometry(0.20, 0.72), mat(0xfff3d6), 0, 0.36, 0);
        add(paw, new THREE.CircleGeometry(0.20, 24), mat(0xff9ec4), 0, 0.78, 0.01);
        for (let i = -1; i <= 1; i++) add(paw, new THREE.CircleGeometry(0.075, 16), mat(0xff9ec4), i * 0.15, 0.97, 0.01);
        fx.pawPlane = paw;
      } else if (kind === "robot") { // 手臂平面：金屬臂+青色拳，肩部為軸擺動
        const arm = new THREE.Group(); arm.position.set(-0.58, -0.25, 0.50); layer.add(arm);
        add(arm, new THREE.PlaneGeometry(0.18, 0.66), mat(0xb0bec5), 0, -0.33, 0);
        add(arm, new THREE.CircleGeometry(0.16, 24), mat(0x18c8f0), 0, -0.72, 0.01);
        fx.armPlane = arm;
      } else if (kind === "bubble") { // 分裂小泡：命中時彈出、收招縮回
        fx.miniBubbles = [];
        for (let i = 0; i < 7; i++) {
          const m = add(layer, new THREE.SphereGeometry(0.09 + (i % 3) * 0.045, 18, 14),
            new THREE.MeshPhysicalMaterial({ color: 0xaee6ff, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0, depthTest: false }), 0, 0.1, 0.45);
          fx.miniBubbles.push({ m, a: i / 7 * Math.PI * 2 });
        }
      }
      ud.atkFx = fx;
      return fx;
    }
    function renderThree(now) {
      const t = three;
      const dtGlb = Math.min(0.05, Math.max(0, (now - (t._glbNow ?? now)) / 1000));
      t._glbNow = now;
      // 相機固定不擺動：先前 sway 讓整個盤面持續漂移、看起來像放大縮小抖動；
      // 只保留 Fever 等事件的小幅震動（上限封頂，避免突然跳動）
      const sh = Math.min(shake, 6) * 0.006;
      t.camera.position.x = sh > 0 ? (Math.random() - 0.5) * sh : 0;
      t.camera.position.y = 0.15 + (sh > 0 ? (Math.random() - 0.5) * sh : 0);
      t.camera.lookAt(0, 0, 0);
      const fever = mode === "fever" || mode === "rush";
      // 背景聲光：通常冷藍紫（主題色）、聽牌粉紅脈衝、Fever 彩虹爆發+光束加速
      {
        const theme = themeOf(); // 闖關套魔王色盤（光束/光暈/星塵/場景底色）
        const reach = !!(spin && spin.reach);
        const bg = t.bgFx;
        const spinSpeed = fever ? 0.00042 : reach ? 0.0002 : 0.000065;
        bg.rays.rotation.z = now * spinSpeed;
        bg.rays2.rotation.z = -now * spinSpeed * 1.45;
        const pulse = reach ? 0.5 + 0.5 * Math.sin(now / 130) : 0;
        if (fever) {
          bg.rays.material.color.setHSL((now / 2600) % 1, 1, 0.62);
          bg.rays2.material.color.setHSL((now / 2600 + 0.5) % 1, 1, 0.62);
        } else if (reach) {
          bg.rays.material.color.set("#ff2ea6");
          bg.rays2.material.color.set("#ffe74c");
        } else {
          bg.rays.material.color.set(theme.neon);
          bg.rays2.material.color.set(theme.neon2);
        }
        bg.rays.material.opacity = (fever ? 0.52 : reach ? 0.4 + pulse * 0.22 : 0.3) + lightFlash * 0.3;
        bg.rays2.material.opacity = (fever ? 0.36 : reach ? 0.3 + pulse * 0.16 : 0.18) + lightFlash * 0.2;
        bg.glows.forEach((sp, i) => {
          sp.position.x = Math.sin(now / (2700 + i * 850) + i * 2.2) * 2.1;
          sp.position.y = 0.6 + Math.cos(now / (3200 + i * 650) + i * 1.7) * 2.7;
          if (fever) sp.material.color.setHSL((now / 2400 + i / 3) % 1, 1, 0.6);
          else if (reach) sp.material.color.set(i % 2 ? "#ffe74c" : "#ff2ea6");
          else sp.material.color.set([theme.neon, theme.neon2, theme.accent][i]);
          sp.material.opacity = (fever ? 0.62 : reach ? 0.5 + pulse * 0.2 : 0.42) + lightFlash * 0.25;
        });
        // 星塵上漂 + 閃爍色
        const pos = bg.particles.geometry.attributes.position;
        const rise = fever ? 0.0035 : 0.0016;
        for (let i = 0; i < bg.pSeed.length; i++) {
          let y = bg.pPos[i * 3 + 1] + rise * (0.5 + (bg.pSeed[i] % 1));
          if (y > 4.9) y = -4.9;
          bg.pPos[i * 3 + 1] = y;
          bg.pPos[i * 3] += Math.sin(now / 900 + bg.pSeed[i]) * 0.00045;
        }
        pos.needsUpdate = true;
        if (fever) bg.particles.material.color.setHSL((now / 2000) % 1, 1, 0.72);
        else if (reach) bg.particles.material.color.set("#ffb3e2");
        else bg.particles.material.color.set(theme.pin);
        bg.particles.material.opacity = 0.7 + lightFlash * 0.3;
        // 舞台燈掃動（Fever 加速大掃、聽牌聚焦中央）
        bg.beams.forEach(({ beam, spot, side }) => {
          const sweep = fever ? Math.sin(now / 420 + side) * 0.62
            : reach ? Math.sin(now / 700 + side * 2) * 0.16
            : Math.sin(now / 1700 + side * 1.4) * 0.34;
          beam.rotation.z = side * 0.34 + sweep;
          beam.rotation.x = Math.sin(now / 1300 + side) * 0.1;
          const col = fever ? null : reach ? "#ff2ea6" : side < 0 ? theme.neon : theme.neon2;
          if (fever) {
            beam.material.color.setHSL((now / 2200 + (side > 0 ? 0.5 : 0)) % 1, 1, 0.62);
            spot.color.copy(beam.material.color);
          } else {
            beam.material.color.set(col);
            spot.color.set(col);
          }
          beam.material.opacity = (fever ? 0.17 : reach ? 0.13 + pulse * 0.07 : 0.09) + lightFlash * 0.1;
          spot.intensity = (fever ? 42 : reach ? 34 + pulse * 22 : 22) + lightFlash * 46;
          spot.target.position.set(Math.sin(sweep) * -4.4 + side * 0.4, -2.2, 0.2);
        });
        t.scene.background.set(fever ? "#160a2e" : reach ? "#1c0718" : theme.bg[0]);
        // 背景風格：2D 平面視差漂移 / 3D 場景依主題顯示+律動 / 經典皆隱藏
        const bgStyle = me ? me.bgStyle : "classic";
        if (t.bgPlane) {
          t.bgPlane.visible = bgStyle === "2d";
          if (t.bgPlane.visible) {
            const texBg = t.bgTextures[me.theme] || t.bgTextures.cyber;
            if (t.bgPlane.material.map !== texBg) { t.bgPlane.material.map = texBg; t.bgPlane.material.needsUpdate = true; }
            const drift = fever ? 2.6 : 1;
            t.bgPlane.position.x = Math.sin(now / (5200 / drift)) * 0.17;
            t.bgPlane.position.y = Math.cos(now / (6800 / drift)) * 0.23;
            if (boss && !fever) t.bgPlane.material.color.set(boss.def.tint).lerp(new t.THREE.Color("#ffffff"), 0.55); // 2D 背景染魔王色
            else t.bgPlane.material.color.setHSL(fever ? (now / 2600) % 1 : 0.6, fever ? 0.55 : 0.12, fever ? 0.72 : 0.78);
          }
        }
        if (t.bg3d) t.bg3d.update(now, fever, bgStyle === "3d" ? me.theme : null, boss ? boss.def.tint : null);
      }
      t.ledMat.emissive.setHSL(fever ? (now / 900) % 1 : 0.52, 1, 0.55);
      if (!fever && spin && spin.reach) t.ledMat.emissive.set("#ff2ea6");
      t.ledMat.emissiveIntensity = (fever ? 1.6 : 0.85 + Math.sin(now / 700) * 0.15) + lightFlash * 0.7;
      t.rim.color.setHSL(fever ? (now / 700) % 1 : 0.52, 1, 0.6);
      t.rim2.color.setHSL(fever ? (now / 700 + 0.5) % 1 : 0.9, 1, 0.6);
      t.ornMesh.rotation.y = now / 480;
      // 3D 中間角色：切換顯示 + 咆哮動畫（下顎開合/前傾震動）
      {
        const kind = (me && me.character) || "trex";
        const ch = CHARACTERS[kind] || CHARACTERS.trex;
        const excited = (spin && spin.reach) || fever;
        const roaring = ch.roars && (excited || (now % 2400) / 2400 < 0.32);
        const is2d = !!(me && me.charStyle === "2d");
        for (const [k, grp] of Object.entries(t.characters3d)) grp.visible = k === kind;
        const grp = t.characters3d[kind] || t.characters3d.trex;
        { // 風格切換即時生效：2D 顯示 sprite 平面、隱藏 GLB/程序化身體（特效保留）
          const udS = grp.userData;
          if (udS.spriteHolder) udS.spriteHolder.visible = is2d;
          if (udS.glbHolder) udS.glbHolder.visible = !is2d;
          else if (udS.spriteHolder) // GLB 未載入/失敗：程序化身體在 2D 時隱藏
            for (const child of grp.children) {
              if (child === udS.spriteHolder || (udS._fxKeep && udS._fxKeep.has(child))) continue;
              child.visible = !is2d;
            }
        }
        { // 11-20 關魔王：取代角色 holder（視差搖擺+攻擊曲線共用）；
          // 11-20 關 3D 風格顯示 GLB、2D 風格（或 GLB 未載入/失敗）顯示立繪平面
          const bossKey = boss && boss.def.sprite ? boss.def.sprite : null;
          if (bossKey && !is2d && BOSS_GLB[bossKey]) ensureBossGlb(bossKey);
          const bossGlb = bossKey && !is2d ? bossGlbHolders[bossKey] : null;
          const bossPlane = bossKey && !bossGlb ? bossPlanes[bossKey] : null;
          if (bossHolder) bossHolder.visible = !!(bossPlane || bossGlb);
          for (const [k2, h2] of Object.entries(bossGlbHolders)) h2.visible = h2 === bossGlb;
          if (bossGlb) { // GLB 待機律動（攻擊曲線在 bossHolder 層共用）：依魔王性格分速度/幅度
            const IDLE = { owl: [1100, 800, 700], whale: [900, 1250, 1000], mushroom: [1400, 1100, 900],
                           qilin: [950, 700, 550], octopus: [1200, 900, 800], snowman: [1500, 1200, 1000],
                           turtle: [1700, 1400, 1200], fox: [1000, 800, 650],
                           spider: [800, 650, 500], phoenix: [1150, 900, 750] }[bossKey] || [1100, 800, 700];
            bossGlb.rotation.y = bossGlb.userData.baseRotY + Math.sin(now / 1600) * 0.10;
            bossGlb.rotation.z = Math.sin(now / IDLE[0]) * (bossKey === "whale" ? 0.05 : 0.03);
            bossGlb.rotation.x = Math.sin(now / IDLE[1]) * (bossKey === "whale" ? 0.04 : 0.03);
            bossGlb.position.y = Math.sin(now / IDLE[2]) * 0.04;
          }
          if (bossPlane || bossGlb) {
            for (const g2 of Object.values(t.characters3d)) g2.visible = false;
            for (const pl of Object.values(bossPlanes)) pl.visible = pl === bossPlane;
            const [, by] = to3D(W / 2, LCD.y + 50);
            const atkB = charAtkPose(now); // triggerCharAttack 同一曲線（蓄力後縮→前衝→收招）
            const L = atkB ? atkB.lunge * (0.7 + atkB.power * 0.3) : 0;
            bossHolder.position.set(
              Math.sin(now / 1700) * 0.09 + (atkB ? atkB.strike * 0.10 : 0), // 視差左右漂移
              by + Math.sin(now / 420) * 0.045 + (atkB ? atkB.wind * 0.05 - atkB.strike * 0.07 : 0),
              0.42 + L * 0.38);
            bossHolder.rotation.y = Math.sin(now / 1500) * 0.13 + (atkB ? -atkB.wind * 0.18 + atkB.strike * 0.22 : 0);
            bossHolder.rotation.z = Math.sin(now / 1900) * 0.035 + (atkB ? -atkB.wind * 0.08 + atkB.strike * 0.11 : 0);
            const yLvlB = (!me || me.yakumono !== false) ? expLevel() : 0;
            const sq = atkB ? atkB.squash : 0;
            const sc = (1 + yLvlB * 0.05) * (1 + Math.sin(now / 620) * 0.015);
            bossHolder.scale.set(sc * (1 + sq), sc * (1 - sq), 1);
          }
        }
        const atk = charAtkPose(now);
        const atkOn = atk && atk.kind === kind ? atk : null;
        const atkBoost = atkOn ? atkOn.strike * atkOn.power : 0; // 命中階段特效增幅
        const jawTarget = (roaring || atkBoost > 0.35) ? 0.72 + Math.sin(now / 85) * 0.26
          : 0.06 + Math.sin(now / 620) * 0.035;
        t.jawOpen += (jawTarget - t.jawOpen) * 0.35;
        grp.userData.jaw.rotation.x = t.jawOpen;
        const [, baseY] = to3D(W / 2, LCD.y + 50);
        const dancing3d = me && me.lcdFx === "dance" && lcdIntensity() >= 1;
        grp.position.y = baseY + Math.sin(now / 380) * 0.035
          + (dancing3d ? Math.abs(Math.sin(now / 190)) * 0.055 * lcdIntensity() * 0.6 : 0);
        grp.rotation.z = dancing3d ? Math.sin(now / 190) * 0.13 * lcdIntensity() * 0.6 : 0;
        grp.rotation.y = is2d ? Math.sin(now / 1500) * 0.07
          : (grp.userData.baseRotY ?? -0.42) + Math.sin(now / 1500) * 0.16;
        grp.rotation.x = roaring ? 0.22 + Math.sin(now / 70) * 0.05 : Math.sin(now / 900) * 0.03;
        // 咆哮時頭往鏡頭前衝
        const yLvl = (!me || me.yakumono !== false) ? expLevel() : 0;
        grp.position.z = 0.36 + (roaring ? 0.20 + Math.sin(now / 85) * 0.05 : 0) + yLvl * 0.07;
        const baseScale = grp.userData.baseScale || 1;
        if (dancing3d) grp.position.x = Math.sin(now / 190) * 0.075 * lcdIntensity() * 0.55;
        else if (roaring) {
          grp.position.x = (Math.random() - 0.5) * 0.022;
          const pulse = baseScale * (1 + Math.sin(now / 60) * 0.025);
          grp.scale.set(pulse, pulse, pulse);
        } else {
          grp.position.x = 0;
          const breathe = baseScale * (1 + yLvl * 0.06) * (kind === "bubble" ? 1 + Math.sin(now / 420) * (0.05 + yLvl * 0.04) : 1);
          grp.scale.set(breathe, breathe, breathe);
        }
        { // 眨眼（約 3.4 秒一次）+ 鼻翼呼吸張合 + 咆哮頸部繃緊 + 頭部掃視
          const ud = grp.userData;
          const blinkPhase = (now % 3400) / 3400;
          const blink = blinkPhase < 0.045 ? Math.sin(blinkPhase / 0.045 * Math.PI) : 0;
          for (const lid of ud.eyelids || []) lid.rotation.x = lid.userData.baseRotX + blink * 0.95;
          const flare = 1 + (roaring ? 0.30 + Math.sin(now / 90) * 0.10
                                     : Math.sin(now / 620) * 0.10);
          for (const w of ud.nostrilWings || []) {
            const b = w.userData.baseScale;
            w.scale.set(b.x * flare, b.y * (2 - flare) * 0.5 + b.y * 0.5, b.z);
          }
          const tense = roaring ? 1.07 + Math.sin(now / 85) * 0.02 : 1;
          for (const f of ud.neckFolds || []) {
            const b = f.userData.baseScale;
            f.scale.set(b.x * tense, b.y * tense, b.z);
          }
          if (ud.head) ud.head.rotation.y = Math.sin(now / 2100) * (roaring ? 0.06 : 0.17);
        }
        grp.userData.eyeMat.emissiveIntensity =
          (kind === "robot" ? 0.75 : 0.10) + (excited ? 0.35 + Math.sin(now / 90) * 0.12 : 0); // 待機不洗臉，聽牌/Fever 才加強
        if (grp.userData.tip)
          grp.userData.tip.material.emissiveIntensity = excited ? 1.25 : 0.75 + Math.sin(now / 300) * 0.2;
        { // 角色專屬動作特效（分級）：0 待機 / 1 期待(yLvl) / 2 聽牌 excited / 3 Fever
          const ud2 = grp.userData, fx = ud2.fx || {};
          const fxLvl = fever ? 3 : excited ? 2 : yLvl > 0 ? 1 : 0;
          const fxAmp = [0.35, 0.7, 1.15, 1.7][fxLvl]; // 強度倍率
          if (ud2.glbMixer) { // GLB 內建動畫：待機/聽牌/Fever 切換（搖擺與特效照舊）
            setGlbAnim(ud2, fxLvl >= 3 ? "fever" : fxLvl >= 2 ? "reach" : "idle");
            ud2.glbMixer.update(dtGlb);
          }
          const bodyHolder = (is2d && ud2.spriteHolder) ? ud2.spriteHolder : ud2.glbHolder;
          if (bodyHolder) { // 整體動作（分級）：俯衝/搖擺/招手搖晃/懸浮（3D 模型與 2D sprite 共用）
            const h = bodyHolder, amp = [0.02, 0.06, 0.14, 0.22][fxLvl];
            if (kind === "trex" || kind === "dragon") { // 俯衝搖頭（暴龍咆哮/火龍噴火前撲）
              h.rotation.x = Math.sin(now / (fxLvl >= 2 ? 150 : 700)) * amp;
              h.rotation.z = Math.sin(now / 210) * amp * 0.55;
              h.position.y = Math.sin(now / 620) * 0.02 * (1 + fxLvl * 0.5);
              h.position.z = (fxLvl >= 2 ? 0.16 + Math.sin(now / 130) * 0.06 : Math.sin(now / 800) * 0.02);
            } else if (kind === "cat") { // 招手搖晃：左右搖+彈跳，Fever 加快
              h.rotation.z = Math.sin(now / [520, 420, 300, 200][fxLvl]) * (0.04 + fxLvl * 0.035);
              h.rotation.x = Math.sin(now / 700) * 0.02 * (1 + fxLvl);
              h.position.y = Math.abs(Math.sin(now / [520, 420, 300, 200][fxLvl])) * 0.03 * fxLvl;
              h.position.z = fxLvl >= 2 ? 0.08 : 0;
            } else if (kind === "robot") { // 踏步搖擺：上下 bob + 左右轉
              h.position.y = Math.abs(Math.sin(now / [460, 380, 270, 180][fxLvl])) * (0.02 + fxLvl * 0.025);
              h.rotation.y = Math.sin(now / [900, 750, 550, 380][fxLvl]) * (0.08 + fxLvl * 0.06);
              h.rotation.z = Math.sin(now / [460, 380, 270, 180][fxLvl]) * 0.03 * (1 + fxLvl * 0.6);
              h.position.z = fxLvl >= 2 ? 0.08 : 0;
            } else if (kind === "bubble") { // 懸浮：上下漂+呼吸縮放
              h.position.y = Math.sin(now / [900, 760, 580, 420][fxLvl]) * (0.05 + fxLvl * 0.03);
              h.rotation.z = Math.sin(now / 1100) * 0.05 * (1 + fxLvl * 0.5);
              const bs = 1 + Math.sin(now / [620, 520, 400, 300][fxLvl]) * (0.025 + fxLvl * 0.02);
              h.scale.set(bs, 2 - bs > 0 ? 1 / bs : 1, bs);
              h.position.z = fxLvl >= 2 ? 0.10 : 0;
            }
          }
          if (atkOn && bodyHolder) { // 攻擊招式 holder 變形：蓄力後縮 → 命中前衝 → 收招（3D GLB / 2D sprite 共用）
            const h = bodyHolder, L = atkOn.lunge * (0.7 + atkOn.power * 0.3);
            if (kind === "dragon") { // 頭部前伸噴火：前衝+低頭
              h.position.z += L * 0.36; h.rotation.x += -atkOn.wind * 0.18 + atkOn.strike * 0.32;
              h.position.y += atkOn.wind * 0.06 - atkOn.strike * 0.05;
            } else if (kind === "trex") { // 前衝咆哮
              h.position.z += L * 0.44; h.rotation.x += atkOn.strike * 0.36 - atkOn.wind * 0.12;
              h.position.y += atkOn.strike * 0.05;
            } else if (kind === "cat") { // 側身揮爪
              h.rotation.z += -atkOn.wind * 0.20 + atkOn.strike * 0.28;
              h.position.x += atkOn.strike * 0.15 - atkOn.wind * 0.06; h.position.z += L * 0.14;
            } else if (kind === "robot") { // 扭身蓄力 → 回正雷射
              h.rotation.y += -atkOn.wind * 0.52 + atkOn.strike * 0.58; h.position.z += L * 0.20;
            } else if (kind === "bubble") { // 壓扁蓄力 → 彈起分裂
              h.position.y += atkOn.strike * 0.16 - atkOn.wind * 0.07; h.position.z += L * 0.16;
            }
            if (kind !== "bubble") { const sq = atkOn.squash; // 蓄力壓扁/命中拉長（bubble 已有呼吸縮放，改乘）
              h.scale.set(1 + sq, 1 - sq, 1); }
            else h.scale.multiplyScalar(1 + atkOn.strike * 0.12 - atkOn.wind * 0.08);
          }
          if (!atkOn && bodyHolder) { // 收招後復位，避免切換角色時殘留變形
            if (kind !== "bubble") bodyHolder.scale.set(1, 1, 1);
            if (kind === "cat") bodyHolder.position.x = 0;
          }
          { // 攻擊特效圖層：爪子平面/手臂平面/分裂小泡（僅出招時顯示）
            const afx = ensureAtkFx(grp, kind, t.THREE);
            afx.layer.visible = !!atkOn;
            if (atkOn) {
              if (afx.pawPlane) { // 蓄力舉爪後拉 → 命中向下揮擊（程序化 paw 存在時平面仍疊加強調）
                afx.pawPlane.rotation.z = atkOn.wind * 0.85 - atkOn.strike * 1.55;
                afx.pawPlane.position.z = 0.55 + atkOn.strike * 0.30;
                const ps = 0.7 + atkOn.strike * 0.55; afx.pawPlane.scale.set(ps, ps, 1);
              }
              if (afx.armPlane) {
                afx.armPlane.rotation.z = -atkOn.wind * 0.9 + atkOn.strike * 1.7;
                afx.armPlane.position.z = 0.50 + atkOn.strike * 0.28;
              }
              for (const b of afx.miniBubbles || []) { // 小泡彈出+彈跳，收招縮回本體
                const rr = 0.30 + atkOn.strike * 0.62;
                b.m.position.x = Math.cos(b.a) * rr;
                b.m.position.y = 0.10 + Math.sin(b.a) * rr * 0.82 + Math.abs(Math.sin(atkOn.p * 9 + b.a * 3)) * 0.16 * atkOn.strike;
                const bs = Math.max(0.01, atkOn.strike); b.m.scale.set(bs, bs, bs);
              }
            }
          }
          if (ud2.paw) // 招財手：級別越高揮越快越大；出招時改走揮擊曲線
            ud2.paw.rotation.z = atkOn ? -0.15 + atkOn.wind * 0.75 - atkOn.strike * 1.35
              : -0.15 + Math.sin(now / [340, 260, 165, 110][fxLvl]) * (0.34 + fxLvl * 0.17);
          if (ud2.orbit) { ud2.orbit.rotation.y = now / (3000 - fxLvl * 550); ud2.orbit.position.y = Math.sin(now / 700) * 0.05; }
          if (ud2.star) { ud2.star.rotation.y = now / (560 - fxLvl * 110); ud2.star.position.y = -0.52 + Math.sin(now / 600) * 0.04; }
          if (ud2.fairy) ud2.fairy.position.y = -0.48 + Math.sin(now / 480 + 2) * 0.06;
          if (ud2.smoke) {
            const { pos, seed } = ud2.smoke;
            for (let i = 0; i < seed.length; i++) {
              const life = (now / (1700 - fxLvl * 260) + seed[i]) % 1;
              const side = i % 2 ? 1 : -1;
              pos[i*3]   = side * (0.07 + life * 0.16) + Math.sin(now / 300 + i) * 0.02;
              pos[i*3+1] = life * 0.42;
              pos[i*3+2] = life * 0.34;
            }
            ud2.smoke.points.geometry.attributes.position.needsUpdate = true;
            ud2.smoke.points.material.opacity = 0.26 + fxLvl * 0.16;
          }
          // 共通部件動畫：小手臂擺動 / 分段尾巴波浪
          for (const a of fx.arms || [])
            a.g.rotation.z = a.side * Math.sin(now / (420 - fxLvl * 70) + (a.side > 0 ? 0 : 2.4)) * 0.16 * fxAmp
              + (atkOn ? a.side * (-atkOn.wind * 0.55 + atkOn.strike * 1.05) : 0); // 機器人手臂揮擊
          for (const t of fx.tail || []) {
            const sway = Math.sin(now / (560 - fxLvl * 90) - t.i * 0.75) * 0.045 * fxAmp * (0.4 + t.i / 7);
            t.m.position.x = t.x + sway;
            if (t.fin) t.fin.position.x = t.fx2 + sway;
          }
          if (fx.rings) { // 暴龍咆哮聲波環：咆哮時擴散，Fever 三環全開+震動
            fx.rings.forEach((ring, i) => {
              const life = ((now / (760 - fxLvl * 110)) + i / 3) % 1;
              const on = atkBoost > 0.2 || (roaring && fxLvl >= i); // 攻擊命中三環全開；待機只在週期咆哮出一環
              ring.visible = on;
              if (!on) return;
              const sc = 0.55 + life * (1.5 + fxLvl * 0.55);
              ring.scale.set(sc, sc * 0.82, 1);
              ring.position.z = (ring.userData.baseZ ?? 1.18) + life * 0.85;
              ring.material.opacity = Math.min(1, (1 - life) * (0.30 + fxLvl * 0.20 + atkBoost * 0.30));
              ring.material.color.setHSL(0.09 - fxLvl * 0.012, 1, 0.68);
            });
            if (roaring && fxLvl >= 2) grp.position.x += Math.sin(now / 42) * 0.011 * fxLvl; // 咆哮震動
            const d = fx.dust; // 塵土粒子（drawRange 上限隨級別）
            d.points.geometry.setDrawRange(0, [0, 18, 38, 60][fxLvl]);
            for (let i = 0; i < d.n; i++) {
              const life = (now / 900 + d.seed[i]) % 1, ang = d.seed[i] * 6.28;
              d.pos[i*3] = Math.cos(ang) * (0.25 + life * 0.95);
              d.pos[i*3+1] = -0.15 + Math.sin(ang) * 0.4 + life * 0.35;
              d.pos[i*3+2] = 0.9 + life * 0.7;
            }
            d.points.geometry.attributes.position.needsUpdate = true;
            d.points.material.opacity = roaring ? 0.16 + fxLvl * 0.13 : 0.05;
          }
          if (fx.wings) { // 火龍扇翼：待機緩扇→Fever 狂扇
            const flap = Math.sin(now / [520, 380, 230, 140][fxLvl]) * (0.14 + fxLvl * 0.15);
            for (const w of fx.wings) w.g.rotation.z = w.side * (0.10 + flap);
            for (const w of fx.whiskers || []) { // 鬍鬚飄動
              w.g.rotation.z = w.side * Math.sin(now / 640 + w.side) * 0.07 * fxAmp;
              w.g.rotation.x = Math.sin(now / 520) * 0.05 * fxAmp;
            }
            const stream = (f, spread, speed) => { // 噴火粒子錐（drawRange 上限）
              const off = fx.fireOff || { x: 0, y: 0, z: 0 }; // GLB 龍口位置偏移
              f.points.geometry.setDrawRange(0, Math.floor(f.n * Math.min(1, [0.12, 0.4, 0.75, 1][fxLvl] + atkBoost * 0.65))); // 噴火命中全開
              for (let i = 0; i < f.n; i++) {
                const life = (now / speed + f.seed[i]) % 1;
                const ang = f.seed[i] * 39.7, rr = life * spread * (0.4 + (f.seed[i] * 7) % 0.6);
                f.pos[i*3] = off.x + Math.cos(ang) * rr;
                f.pos[i*3+1] = off.y - 0.02 - life * 0.30 + Math.sin(ang) * rr * 0.8 + life * life * 0.35;
                f.pos[i*3+2] = off.z + 1.02 + life * (1.05 + fxLvl * 0.28);
              }
              f.points.geometry.attributes.position.needsUpdate = true;
              f.points.material.opacity = Math.min(1, [0.25, 0.55, 0.85, 1][fxLvl] + atkBoost * 0.5);
            };
            stream(fx.fire, 0.34, 620);
            stream(fx.fireCore, 0.16, 480);
          }
          if (fx.coins) { // 招財貓金幣雨 + 閃爍 + 鈴鐺擺動
            const c = fx.coins;
            c.points.geometry.setDrawRange(0, Math.min(c.n, [8, 26, 48, 70][fxLvl] + Math.floor(atkBoost * 42))); // 揮爪金幣爆發
            for (let i = 0; i < c.n; i++) {
              const life = (now / (1900 - fxLvl * 320) + c.seed[i]) % 1;
              c.pos[i*3] = ((c.seed[i] * 13.7) % 1 - 0.5) * 1.9 + Math.sin(now / 300 + i) * 0.04;
              c.pos[i*3+1] = 1.05 - life * 2.1;
              c.pos[i*3+2] = 0.45 + ((c.seed[i] * 7.3) % 1) * 0.5;
            }
            c.points.geometry.attributes.position.needsUpdate = true;
            c.points.material.opacity = 0.35 + fxLvl * 0.2;
            const sp = fx.sparkle;
            sp.points.geometry.setDrawRange(0, [6, 14, 24, 36][fxLvl]);
            for (let i = 0; i < sp.n; i++) {
              const ang = sp.seed[i] * 6.28 + now / (1400 - fxLvl * 240);
              sp.pos[i*3] = Math.cos(ang) * 0.78;
              sp.pos[i*3+1] = 0.1 + Math.sin(ang * 2 + i) * 0.62;
              sp.pos[i*3+2] = 0.55;
            }
            sp.points.geometry.attributes.position.needsUpdate = true;
            if (fx.bell) fx.bell.rotation.z = Math.sin(now / [340, 260, 165, 110][fxLvl]) * 0.30 * fxAmp;
            if (fx.koban) fx.koban.position.y = (fx.koban.userData.baseY ?? -0.94) + Math.sin(now / 480) * 0.018 * fxAmp;
          }
          if (fx.beams) { // 機器人雷射眼（聽牌起）+ 胸燈閃爍變色 + 儀表指針
            const beamOn = fxLvl >= 2 || atkBoost > 0.3; // 雷射眼：聽牌起常開，攻擊命中瞬間也射
            for (const b of fx.beams) {
              b.visible = beamOn;
              if (beamOn) { const bs = (fxLvl >= 3 ? 1.18 : 0.85) + atkBoost * 0.35; b.scale.set(bs, bs, 1 + Math.sin(now / 60) * 0.06); }
            }
            for (const ge of fx.glowEyes || [])
              ge.material.emissiveIntensity = [0.85, 1.0, 1.25, 1.55][fxLvl];
            (fx.chestLights || []).forEach((btn, i) => {
              const chase = (Math.floor(now / [420, 300, 170, 95][fxLvl]) + i) % 3 === 0;
              btn.material.emissiveIntensity = chase ? 1.15 : 0.25;
              if (fxLvl >= 3) btn.material.emissive.setHSL((now / 700 + i / 9) % 1, 1, 0.58);
            });
            if (ud2.core) {
              ud2.core.material.emissiveIntensity = 0.65 + fxLvl * 0.3 + Math.sin(now / 160) * 0.22 * fxAmp;
              if (fxLvl >= 2) ud2.core.material.emissive.setHSL((now / 900) % 1, 1, 0.6);
              else ud2.core.material.emissive.set(0x18c8f0);
            }
            if (fx.needle) fx.needle.rotation.z = -0.9 + fxLvl * 0.55 + Math.sin(now / 240) * 0.16 * fxAmp;
            const sk = fx.sparks;
            sk.points.geometry.setDrawRange(0, [0, 10, 24, 40][fxLvl]);
            for (let i = 0; i < sk.n; i++) {
              const life = (now / 700 + sk.seed[i]) % 1, ang = sk.seed[i] * 6.28;
              sk.pos[i*3] = Math.cos(ang) * (0.3 + life * 0.75);
              sk.pos[i*3+1] = -0.1 + Math.sin(ang) * (0.3 + life * 0.6);
              sk.pos[i*3+2] = 0.55 + life * 0.4;
            }
            sk.points.geometry.attributes.position.needsUpdate = true;
          }
          if (fx.halo) { // 泡泡彩虹光暈環 + 分裂小泡 + 衛星簇漂移 + 高光脈衝
            fx.halo.forEach((ring, i) => {
              ring.rotation.z = now / (2400 - fxLvl * 450) * (i % 2 ? -1 : 1) + i;
              ring.rotation.x = 0.5 + i * 0.35 + Math.sin(now / 800 + i) * 0.16 * fxAmp;
              const hs = 1 + Math.sin(now / 420 + i * 1.4) * 0.045 * fxAmp;
              ring.scale.set(hs, hs, 1);
              ring.material.opacity = 0.07 + fxLvl * 0.08;
              if (fxLvl >= 3) ring.material.color.setHSL((now / 1600 + i / 3) % 1, 1, 0.68);
            });
            for (const sat of fx.satList || []) { // 衛星泡簇：級別越高散得越開（分裂感）
              const spread = 1 + fxLvl * 0.13 + atkBoost * 0.38 + Math.sin(now / 500 + sat.ph) * 0.05 * fxAmp; // 分裂散開
              sat.m.position.x = sat.x * spread;
              sat.m.position.y = 0.18 + (sat.y - 0.18) * spread + Math.sin(now / 620 + sat.ph) * 0.035;
            }
            for (const arc of fx.swirls || []) arc.rotation.z += 0.0016 * fxAmp;
            (fx.highlights || []).forEach((hl, i) => {
              hl.material.opacity = (0.26 + fxLvl * 0.07) * (0.75 + 0.25 * Math.sin(now / 380 + i * 2.1));
            });
            if (fx.sparkles) fx.sparkles.rotation.y = now / (2600 - fxLvl * 480);
            const bp = fx.split;
            bp.points.geometry.setDrawRange(0, Math.min(bp.n, [6, 18, 34, 50][fxLvl] + Math.floor(atkBoost * 32)));
            for (let i = 0; i < bp.n; i++) {
              const life = (now / (2100 - fxLvl * 330) + bp.seed[i]) % 1;
              const ang = bp.seed[i] * 6.28 + life * 2.2;
              const rr = 0.35 + life * (0.75 + fxLvl * 0.14);
              bp.pos[i*3] = Math.cos(ang) * rr;
              bp.pos[i*3+1] = -0.55 + life * 1.75;
              bp.pos[i*3+2] = 0.35 + Math.sin(ang) * rr * 0.45;
            }
            bp.points.geometry.attributes.position.needsUpdate = true;
            bp.points.material.opacity = 0.35 + fxLvl * 0.16;
          }
        }
      }
      if (t._shape !== shapeOf()) { // 外形描邊重建
        t._shape = shapeOf();
        const pts = [];
        for (let i = 0; i <= 72; i++) {
          const a = i / 72 * Math.PI * 2; let x, y;
          if (t._shape === "circle") { x = W / 2 + Math.cos(a) * 226; y = 381 + Math.sin(a) * 305; }
          else if (t._shape === "spire") { const u = i / 72; x = u < 0.5 ? 14 + u * 2 * (W - 28) : W - 14 - (u - 0.5) * 2 * (W - 28); y = 58 + Math.abs(x - W / 2) * 0.73 + (u > 0.25 && u < 0.75 ? 430 : 0); }
          else if (t._shape === "chamfer") { const u = i / 72; x = 14 + (u < 0.5 ? u * 2 : 2 - u * 2) * (W - 28); y = u < 0.5 ? 76 + Math.max(0, 84 - x) + Math.max(0, x - (W - 84)) : 686 - Math.max(0, 84 - x) - Math.max(0, x - (W - 84)); }
          else { const u = i / 72; if (u < 0.5) { const th = Math.PI - u * 2 * Math.PI; x = W / 2 + Math.cos(th) * 226; y = 300 - Math.sin(th) * 226; } else { x = W - 14 - (u - 0.5) * 2 * (W - 28); y = 686; } }
          const [px, py] = to3D(x, Math.max(52, Math.min(690, y))); pts.push(new t.THREE.Vector3(px, py, 0));
        }
        t.shapeLine.geometry.dispose();
        t.shapeLine.geometry = new t.THREE.BufferGeometry().setFromPoints(pts);
      }
      for (const [k, grp] of Object.entries(t.topperMeshes)) {
        grp.visible = k === ((me && me.topper) || "trex");
        if (grp.visible) { grp.position.y = Math.sin(now / 420) * 0.04; grp.rotation.y = Math.sin(now / 900) * 0.25; }
      }
      windmills.forEach((wm, i) => { if (t.wmMeshes[i]) t.wmMeshes[i].rotation.z = -wm.a; });
      t.ballPool.forEach((m, i) => {
        const b = balls[i];
        if (!b) { m.visible = false; return; }
        const [x, y] = to3D(b.x, b.y);
        m.position.set(x, y, 0.18);
        m.rotation.x += 0.12; m.rotation.y += 0.05;
        if (b.gold) { m.material.color.set("#ffd700"); m.material.emissive.set("#8a5a00"); m.material.emissiveIntensity = 0.9; }
        else if (isBurning()) { m.material.color.set("#ffb74d"); m.material.emissive.set("#ff5722"); m.material.emissiveIntensity = 0.85 + Math.sin(now / 60 + i) * 0.3; }
        else { m.material.color.set("#f2f7fc"); m.material.emissive.set("#000000"); m.material.emissiveIntensity = 0; }
        m.visible = true;
      });
      confetti.forEach((c, i) => {
        if (i >= 160) return;
        const [x, y] = to3D(c.x, c.y);
        t.confPos[i * 3] = x; t.confPos[i * 3 + 1] = y; t.confPos[i * 3 + 2] = 0.35;
      });
      for (let i = confetti.length; i < 160; i++) t.confPos[i * 3 + 1] = -99;
      t.confGeo.attributes.position.needsUpdate = true;
      drawBossDmgOverlay(); // 扣血數字畫到前置 overlay（魔王立繪/GLB 之前）
      t.dmgTex.needsUpdate = true;
      t.tex.needsUpdate = true;
      if (t.bloom) t.bloom.strength = (fever ? 0.8 : 0.45) + lightFlash * 0.55;
      if (t.composer) t.composer.render();
      else t.renderer.render(t.scene, t.camera);
    }
    initThree();

    /* ---------- 主迴圈 ---------- */
    let raf = 0, last = performance.now();
    function loop(now) {
      raf = requestAnimationFrame(loop); // 先排下一幀：任何一幀出錯都不凍結畫面
      try { loopBody(now); } catch (e) { if (!loop._err) { loop._err = true; console.error(e); } }
    }
    function loopBody(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const effRate = mode === "fever" ? Math.max(fireRate, 1.6) : fireRate; // Fever 期間不停發射
      maybeOpenUpgrade(); // 主迴圈強制檢查：佇列不漏
      charAtkTick(now);
      const firing = effRate > 0.01 && !upgradeOpen && $("pk-auth").hidden && $("pk-rank").hidden && $("pk-signin").hidden && $("pk-gameover").hidden && $("pk-stage-modal").hidden && $("pk-mode-pick").hidden && $("pk-menu-modal").hidden && $("pk-settings-modal").hidden;
      if (firing && now - lastFire > 1000 / effRate) fire(); // 全自動，速度由左滾輪控制
      for (const k in skillCd) if (skillCd[k] > 0) skillCd[k] = Math.max(0, skillCd[k] - dt);
      for (const k in skillOn) if (skillOn[k] > 0) skillOn[k] = Math.max(0, skillOn[k] - dt);
      step(skillOn.slow > 0 ? dt * 0.35 : dt);
      bossCounterTick(dt); // 時間減速：物理+轉輪慢動作
      syncChanceBtn();
      if ((loopBody._ui = (loopBody._ui || 0) + dt) > 0.2) { loopBody._ui = 0; updateSkillUI(); checkGameOver(); }
      lightFlash = Math.max(0, lightFlash - dt * 2.6);
      const reachNow = !!(spin && spin.reach);
      if (reachNow !== loop._reach) {
        loop._reach = reachNow;
        $("pk-machine").classList.toggle("reach", reachNow);
      }
      draw(now);
      if (three) renderThree(now);
    }
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      stopBgm();
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      root.removeEventListener("pointerdown", startMusic);
      
      canvas.removeEventListener("wheel", onWheel);
      $("pk-machine").removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      saveMe();
    };
  },
};
