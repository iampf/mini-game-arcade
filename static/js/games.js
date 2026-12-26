// 遊戲註冊表：新增遊戲只要在這裡加一筆，再放一個
// static/games/<id>/game.js（和可選的 style.css），其他都不用改。
//
// 每個遊戲模組 default export 一個物件：
//   { mount(root, ctx) { ...; return cleanupFn; } }
// ctx 提供：ctx.audio（共用音效）、ctx.storage（以遊戲 id 為命名空間的 localStorage）
// title/desc/tag 為繁中預設；titles/descs/tags 提供 ja/en，缺漏時退回繁中。
import { lang } from "/js/i18n.js";

export function gameText(game, field) {
  const plural = { title: "titles", desc: "descs", tag: "tags" }[field];
  return (game[plural] && game[plural][lang]) || game[field];
}

export const GAMES = [
  {
    id: "bubble",
    title: "捏泡泡紙",
    emoji: "🫧",
    desc: "點按或拖曳連捏，四種材質音色不同",
    tag: "舒壓",
    titles: { ja: "プチプチ", en: "Bubble Wrap" },
    descs: { ja: "タップやドラッグで連続プチプチ、素材で音が変わる", en: "Tap or drag to pop; four materials, four sounds" },
    tags: { ja: "癒し", en: "Relax" },
    load: () => import("/games/bubble/game.js"),
  },
  {
    id: "popit",
    title: "矽膠推泡泡",
    emoji: "🌈",
    desc: "Pop It 推入推出，彩虹一整片",
    tag: "舒壓",
    titles: { ja: "プッシュポップ", en: "Pop It" },
    descs: { ja: "押して戻して、虹色一面", en: "Push in, push out — a whole rainbow sheet" },
    tags: { ja: "癒し", en: "Relax" },
    load: () => import("/games/popit/game.js"),
  },
  {
    id: "keyboard",
    title: "機械鍵盤",
    emoji: "⌨️",
    desc: "點按或敲實體鍵盤，青軸感音效",
    tag: "舒壓",
    titles: { ja: "メカニカルキーボード", en: "Mechanical Keyboard" },
    descs: { ja: "タップでも実キーボードでも、青軸の打鍵音", en: "Click or type on your real keyboard, clicky-switch sound" },
    tags: { ja: "癒し", en: "Relax" },
    load: () => import("/games/keyboard/game.js"),
  },
  {
    id: "switches",
    title: "開關板",
    emoji: "🎛️",
    desc: "把煩惱、加班、星期一全部關掉",
    tag: "舒壓",
    titles: { ja: "スイッチ盤", en: "Switch Board" },
    descs: { ja: "悩みも残業も月曜日も全部オフ", en: "Switch off worries, overtime and Mondays" },
    tags: { ja: "癒し", en: "Relax" },
    load: () => import("/games/switches/game.js"),
  },
  {
    id: "reaction",
    title: "反應速度",
    emoji: "⚡",
    desc: "變綠就點，看你多快，挑戰最佳紀錄",
    tag: "挑戰",
    titles: { ja: "反応速度", en: "Reaction Time" },
    descs: { ja: "緑になったらクリック、ベスト記録に挑戦", en: "Click when it turns green; chase your best time" },
    tags: { ja: "チャレンジ", en: "Challenge" },
    load: () => import("/games/reaction/game.js"),
  },
  {
    id: "whack",
    title: "打地鼠",
    emoji: "🐹",
    desc: "30 秒打冒頭的地鼠，速度越來越快",
    tag: "挑戰",
    titles: { ja: "モグラたたき", en: "Whack-a-Mole" },
    descs: { ja: "30秒で顔を出すモグラを叩こう", en: "30 seconds of mole-whacking, faster and faster" },
    tags: { ja: "チャレンジ", en: "Challenge" },
    load: () => import("/games/whack/game.js"),
  },
  {
    id: "clickspeed",
    title: "點擊速度",
    emoji: "👆",
    desc: "10 秒狂點，看你的 CPS 有多高",
    tag: "挑戰",
    titles: { ja: "クリック速度", en: "Click Speed" },
    descs: { ja: "10秒連打、CPSはどれくらい？", en: "Mash for 10 seconds — how high is your CPS?" },
    tags: { ja: "チャレンジ", en: "Challenge" },
    load: () => import("/games/clickspeed/game.js"),
  },
  {
    id: "memory",
    title: "記憶翻牌",
    emoji: "🃏",
    desc: "找出 8 對相同圖案，步數越少越好",
    tag: "動腦",
    titles: { ja: "神経衰弱", en: "Memory Match" },
    descs: { ja: "8ペアを探そう、手数は少ないほど良い", en: "Find 8 matching pairs in as few moves as you can" },
    tags: { ja: "頭脳", en: "Brain" },
    load: () => import("/games/memory/game.js"),
  },
  {
    id: "wheel",
    title: "幸運轉盤",
    emoji: "🎡",
    desc: "不知道吃什麼，就交給轉盤決定",
    tag: "運氣",
    titles: { ja: "ラッキールーレット", en: "Lucky Wheel" },
    descs: { ja: "何を食べるか迷ったらルーレット任せ", en: "Can't decide what to eat? Let the wheel choose" },
    tags: { ja: "運", en: "Luck" },
    load: () => import("/games/wheel/game.js"),
  },
  {
    id: "pachinko",
    title: "柏青哥",
    emoji: "🎰",
    desc: "闖關 20 關挑戰 3D 魔王、無限排行榜，蓄力發射鋼珠觸發 Fever",
    tag: "運氣",
    titles: { ja: "パチンコ", en: "Pachinko" },
    descs: { ja: "20ステージのボス戦と無限ランキング、フィーバー付きパチンコ", en: "20 boss stages, endless leaderboard, Fever Pachinko" },
    tags: { ja: "運", en: "Luck" },
    load: () => import("/games/pachinko/game.js"),
  },
];
