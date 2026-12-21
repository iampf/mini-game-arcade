// 遊戲註冊表：新增遊戲只要在這裡加一筆，再放一個
// static/games/<id>/game.js（和可選的 style.css），其他都不用改。
//
// 每個遊戲模組 default export 一個物件：
//   { mount(root, ctx) { ...; return cleanupFn; } }
// ctx 提供：ctx.audio（共用音效）、ctx.storage（以遊戲 id 為命名空間的 localStorage）

export const GAMES = [
  {
    id: "bubble",
    title: "捏泡泡紙",
    emoji: "🫧",
    desc: "點按或拖曳連捏，四種材質音色不同",
    tag: "舒壓",
    load: () => import("/games/bubble/game.js"),
  },
  {
    id: "popit",
    title: "矽膠推泡泡",
    emoji: "🌈",
    desc: "Pop It 推入推出，彩虹一整片",
    tag: "舒壓",
    load: () => import("/games/popit/game.js"),
  },
  {
    id: "keyboard",
    title: "機械鍵盤",
    emoji: "⌨️",
    desc: "點按或敲實體鍵盤，青軸感音效",
    tag: "舒壓",
    load: () => import("/games/keyboard/game.js"),
  },
  {
    id: "switches",
    title: "開關板",
    emoji: "🎛️",
    desc: "把煩惱、加班、星期一全部關掉",
    tag: "舒壓",
    load: () => import("/games/switches/game.js"),
  },
  {
    id: "reaction",
    title: "反應速度",
    emoji: "⚡",
    desc: "變綠就點，看你多快，挑戰最佳紀錄",
    tag: "挑戰",
    load: () => import("/games/reaction/game.js"),
  },
  {
    id: "whack",
    title: "打地鼠",
    emoji: "🐹",
    desc: "30 秒打冒頭的地鼠，速度越來越快",
    tag: "挑戰",
    load: () => import("/games/whack/game.js"),
  },
  {
    id: "clickspeed",
    title: "點擊速度",
    emoji: "👆",
    desc: "10 秒狂點，看你的 CPS 有多高",
    tag: "挑戰",
    load: () => import("/games/clickspeed/game.js"),
  },
  {
    id: "memory",
    title: "記憶翻牌",
    emoji: "🃏",
    desc: "找出 8 對相同圖案，步數越少越好",
    tag: "動腦",
    load: () => import("/games/memory/game.js"),
  },
  {
    id: "wheel",
    title: "幸運轉盤",
    emoji: "🎡",
    desc: "不知道吃什麼，就交給轉盤決定",
    tag: "運氣",
    load: () => import("/games/wheel/game.js"),
  },
  {
    id: "pachinko",
    title: "柏青哥",
    emoji: "🎰",
    desc: "蓄力發射鋼珠，進大獎口觸發轉輪與 Fever，附排行榜",
    tag: "運氣",
    load: () => import("/games/pachinko/game.js"),
  },
];
