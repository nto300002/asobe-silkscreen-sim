/**
 * Client Orders, Ink Types (Water-based vs Oil-based/Plastisol),
 * Fabric Thickness, and Recommended Drying Machine Mapping.
 *
 * Drying rules matching the real workshop:
 * - Water-based ink (水性インク) -> Hand Dryer / Heat Gun ("hairdryer")
 * - Oil-based ink (油性インク) + Thin/Standard fabric -> Blue Conveyor Dryer ("conveyor")
 * - Oil-based ink (油性インク) + Thick/Bulky fabric -> Black Stand Flash Dryer ("flash")
 */

export const INK_PALETTE = [
  { id: "navy", name: "ミッドナイトネイビー", hex: "#1d3557" },
  { id: "crimson", name: "クリムゾンレッド", hex: "#c1121f" },
  { id: "amber", name: "サンセットオレンジ", hex: "#e76f51" },
  { id: "forest", name: "フォレストグリーン", hex: "#2a9d8f" },
  { id: "charcoal", name: "ジェットブラック", hex: "#14161a" },
];

export const DRYER_TYPES = [
  {
    id: "hairdryer",
    name: "ドライヤー",
    desc: "水性インクの乾燥に使用。風と熱で水分を飛ばして定着させます。",
  },
  {
    id: "conveyor",
    name: "コンベアドライヤー（青・ベルト式）",
    desc: "油性インク × 薄手〜標準生地に使用。ベルトコンベアでトンネル内を均一加熱します。",
  },
  {
    id: "flash",
    name: "スタンド式フラッシュ乾燥機（黒）",
    desc: "油性インク × 厚手・かさばる生地に使用。上部ヘッドからじっくり熱定着します。",
  },
];

export const ORDERS = [
  {
    id: "order-coffee",
    title: "自家焙煎カフェのオリジナルトート",
    clientName: "喫茶くすのき・店主",
    clientAvatar: "☕",
    designId: "coffee",
    garmentType: "tote",
    garmentLabel: "厚手キャンバストート（12oz）",
    thickness: "thick",
    thicknessLabel: "厚手（12ozキャンバス）",
    inkType: "oil",
    inkTypeLabel: "油性インク",
    recommendedDryer: "flash",
    garmentColor: "#f3ece0",
    inkId: "navy",
    inkColor: "#1d3557",
    inkName: "ミッドナイトネイビー",
    quantity: 30,
    interactiveBatch: 2,
    budget: 36000,
    materialCost: 13500,
    idealQuote: 32000,
    vectorTarget: { threshold: 132, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting:
      "こんにちは！来月の3周年ノベルティ用に、厚手キャンバストートを30枚お願いしたいです。発色重視で油性インクのネイビー1色刷りを希望しています！",
    dialogueChoices: [
      {
        text: "3周年おめでとうございます！12ozの厚手キャンバスに油性ネイビーはくっきり映えます。スタンド式乾燥機でしっかり熱定着まで仕上げますね。",
        clientReply: "ありがとうございます！専門的で安心してお任せできそうです。お見積もりお願いします！",
        bonus: 20,
      },
      {
        text: "承知しました。厚手トート30枚、油性ネイビー1色ですね。すぐ見積もりを出します。",
        clientReply: "手早い対応ありがとうございます！金額を教えてください。",
        bonus: 12,
      },
      {
        text: "うーん、30枚は少し少ないので割高になりますよ。",
        clientReply: "そうですか…予算内で収まればいいのですが。",
        bonus: 4,
      },
    ],
  },
  {
    id: "order-band",
    title: "インディーズバンドのツアーTシャツ",
    clientName: "NEON ECHO (Vo. リョウ)",
    clientAvatar: "🎸",
    designId: "band",
    garmentType: "tshirt",
    garmentLabel: "標準Tシャツ（5.6oz）",
    thickness: "standard",
    thicknessLabel: "標準（5.6oz綿T）",
    inkType: "oil",
    inkTypeLabel: "油性インク",
    recommendedDryer: "conveyor",
    garmentColor: "#e8e8e6",
    inkId: "crimson",
    inkColor: "#c1121f",
    inkName: "クリムゾンレッド",
    quantity: 50,
    interactiveBatch: 2,
    budget: 62000,
    materialCost: 26000,
    idealQuote: 56000,
    vectorTarget: { threshold: 126, smooth: 2 },
    exposureTargetSec: 6.5,
    greeting:
      "お疲れっす！秋のライブツアー物販で5.6ozのTシャツを50枚作りたいんすよ。ライトグレーに油性の赤インクで稲妻＆レコードロゴをバチッと刷りたいっす！",
    dialogueChoices: [
      {
        text: "最高にロックですね！回転台でトンボを合わせてバチッと刷り、コンベアドライヤーで50枚ムラなく焼き付けます！",
        clientReply: "おおっ、プロの仕事って感じっすね！テンション上がってきました！",
        bonus: 20,
      },
      {
        text: "50枚の油性1色刷り了解です。ライブに間に合うよう手配します。",
        clientReply: "助かります！じゃあ見積もり見せてもらえますか？",
        bonus: 12,
      },
      {
        text: "細い線が多いので、少しくらい潰れても大丈夫ですか？",
        clientReply: "えっ、できれば綺麗に出してほしいんすけど…",
        bonus: 3,
      },
    ],
  },
  {
    id: "order-bakery",
    title: "町角ベーカリーのスタッフエプロン",
    clientName: "麦の香りベーカリー・店長",
    clientAvatar: "🥐",
    designId: "bakery",
    garmentType: "apron",
    garmentLabel: "薄手コットンエプロン",
    thickness: "thin",
    thicknessLabel: "薄手（コットン）",
    inkType: "water",
    inkTypeLabel: "水性インク",
    recommendedDryer: "hairdryer",
    garmentColor: "#efe7d8",
    inkId: "forest",
    inkColor: "#2a9d8f",
    inkName: "フォレストグリーン",
    quantity: 20,
    interactiveBatch: 2,
    budget: 34000,
    materialCost: 14000,
    idealQuote: 30000,
    vectorTarget: { threshold: 138, smooth: 3 },
    exposureTargetSec: 5.5,
    greeting:
      "こんにちは。スタッフ用の薄手コットンエプロンを20枚お願いできますか？生地に馴染む柔らかい風合いにしたいので、水性インクのフォレストグリーン希望です。",
    dialogueChoices: [
      {
        text: "柔らかい風合いなら水性インクがぴったりですね！曲尺で胸元位置をきっちり揃えて、ドライヤーで丁寧に乾燥させます。",
        clientReply: "風合いまで考えてくださって嬉しいです！ぜひお見積もりをお願いします。",
        bonus: 20,
      },
      {
        text: "20枚ですね。水性フォレストグリーン1色で計算してみます。",
        clientReply: "よろしくお願いします！",
        bonus: 12,
      },
      {
        text: "エプロンはズレやすいので少し雑になるかもしれません。",
        clientReply: "あら、できるだけ真っ直ぐお願いしたいです…",
        bonus: 2,
      },
    ],
  },
  {
    id: "order-poster",
    title: "夏のアートイベント限定Tシャツ（水性）",
    clientName: "海辺ギャラリー・キュレーター",
    clientAvatar: "🎨",
    designId: "poster",
    garmentType: "tshirt",
    garmentLabel: "ナチュラル綿Tシャツ（薄手）",
    thickness: "thin",
    thicknessLabel: "薄手（4.5oz）",
    inkType: "water",
    inkTypeLabel: "水性インク",
    recommendedDryer: "hairdryer",
    garmentColor: "#faf6ee",
    inkId: "amber",
    inkColor: "#e76f51",
    inkName: "サンセットオレンジ",
    quantity: 40,
    interactiveBatch: 2,
    budget: 44000,
    materialCost: 15000,
    idealQuote: 38000,
    vectorTarget: { threshold: 128, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting:
      "展示会で販売する限定Tシャツを40枚制作したいです。通気性を損なわない水性インクのサンセットオレンジで、エッジの立った美しい版画表現を目指しています。",
    dialogueChoices: [
      {
        text: "薄手ボディに水性サンセットオレンジが映えますね。トンボとプラテン中心線で精密に位置合わせします！",
        clientReply: "まさに求めていた職人さんです！お見積もりをお願いします。",
        bonus: 20,
      },
      {
        text: "40枚の水性刷りですね。製版代と印刷代で見積もります。",
        clientReply: "ありがとうございます。確認しますね。",
        bonus: 12,
      },
      {
        text: "水性は簡単なので適当に安く済ませましょうか？",
        clientReply: "いえ、販売用なので品質重視でお願いしたいです…",
        bonus: 3,
      },
    ],
  },
];

export function evaluateQuote(order, plateFee, unitPrice, dialogueBonus) {
  const totalQuote = plateFee + unitPrice * order.quantity;
  const profit = totalQuote - order.materialCost;

  if (totalQuote > order.budget * 1.15) {
    return {
      accepted: false,
      totalQuote,
      profit: 0,
      quoteScore: 30,
      message: `「うーん、¥${totalQuote.toLocaleString()} はご予算（¥${order.budget.toLocaleString()}前後）を少しオーバーしていますね…もう少し調整していただけますか？」`,
    };
  }

  const diffRatio = Math.abs(totalQuote - order.idealQuote) / order.idealQuote;
  let priceScore = Math.round(80 - diffRatio * 140);
  if (profit < 4000) priceScore -= 15;
  priceScore = Math.max(35, Math.min(80, priceScore));

  const quoteScore = Math.max(0, Math.min(100, priceScore + dialogueBonus));

  let feedback;
  if (totalQuote <= order.idealQuote * 1.06 && totalQuote >= order.idealQuote * 0.88) {
    feedback = `「¥${totalQuote.toLocaleString()} ですね！とても納得感のあるお見積もりです。ぜひこの内容で制作をお願いします！」`;
  } else if (totalQuote < order.idealQuote * 0.88) {
    feedback = `「わあ、¥${totalQuote.toLocaleString()} はすごく良心的ですね！ぜひお願いします！（※利益が少し薄めです）」`;
  } else {
    feedback = `「¥${totalQuote.toLocaleString()} ですね、少し高めですがクオリティに期待してお願いすることにします！」`;
  }

  return {
    accepted: true,
    totalQuote,
    profit,
    quoteScore,
    message: feedback,
  };
}
