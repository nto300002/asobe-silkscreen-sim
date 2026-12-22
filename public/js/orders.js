/**
 * Client Orders, Ink Types (Water-based vs Oil-based/Plastisol),
 * Fabric Thickness, and Recommended Drying Machine Mapping.
 *
 * Drying rules matching the real workshop:
 * - Water-based ink (水性インク) -> Hand Dryer / Heat Gun ("hairdryer")
 * - Oil-based ink (油性インク) + Thin/Standard fabric -> Blue Conveyor Dryer ("conveyor")
 * - Oil-based ink (油性インク) + Thick/Bulky fabric -> Black Stand Flash Dryer ("flash")
 */

import {
  DRYER_TYPES,
  OIL_THICKNESS_OPTIONS,
  isHandheldDryer,
  getAvailableDryers,
  getRecommendedOilThickness,
  getActiveCuringStep,
  hasNextCuringStepInPass,
  getRecommendedDryerIds,
  getRecommendedDryerId,
  getRecommendedDryerReason,
  evaluateCuringResult,
} from "./curingRules.js";

export {
  DRYER_TYPES,
  OIL_THICKNESS_OPTIONS,
  isHandheldDryer,
  getAvailableDryers,
  getRecommendedOilThickness,
  getActiveCuringStep,
  hasNextCuringStepInPass,
  getRecommendedDryerIds,
  getRecommendedDryerId,
  getRecommendedDryerReason,
  evaluateCuringResult,
};

export const INK_PALETTE = [
  { id: "navy", name: "ミッドナイトネイビー", hex: "#1d3557" },
  { id: "crimson", name: "クリムゾンレッド", hex: "#c1121f" },
  { id: "amber", name: "サンセットオレンジ", hex: "#e76f51" },
  { id: "forest", name: "フォレストグリーン", hex: "#2a9d8f" },
  { id: "charcoal", name: "ジェットブラック", hex: "#14161a" },
  { id: "white", name: "ピュアホワイト", hex: "#f8fafc" },
];

/**
 * 🔒 PROTECTED BY SPEC-DSL (specs/title-entry.spec.json) & tests/title-entry.test.mjs
 * DO NOT DELETE any of the 4 orders (order-coffee, order-band, order-bakery, order-poster).
 */
export const ORDERS = [
  {
    id: "order-coffee",
    title: "自家焙煎カフェのオリジナルトート",
    clientName: "喫茶くすのき・店主",
    clientAvatar: "☕",
    designId: "coffee",
    garmentType: "tote",
    garmentLabel: "厚手キャンバストート（12oz）",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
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
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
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
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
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
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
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
  {
    id: "order-street",
    title: "ストリートブランドの黒Tシャツ（白インク2度刷り）",
    clientName: "NIGHT OWL STUDIO・ディレクター",
    clientAvatar: "🦉",
    designId: "street",
    garmentType: "tshirt",
    garmentLabel: "ヘビーウェイト黒Tシャツ（6.2oz）",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
    thickness: "thick",
    thicknessLabel: "厚手（6.2ozブラックT）",
    inkType: "oil",
    inkTypeLabel: "油性インク（白・2度刷り）",
    recommendedDryer: "flash",
    garmentColor: "#14161a",
    inkId: "white",
    inkColor: "#f8fafc",
    inkName: "ピュアホワイト",
    requiredCoatPasses: 2,
    quantity: 35,
    interactiveBatch: 2,
    budget: 54000,
    materialCost: 22000,
    idealQuote: 48000,
    vectorTarget: { threshold: 130, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting:
      "こんにちは！新作ドロップ用に6.2ozの黒ボディTシャツを35枚お願いしたいです。黒地に白インクなので透けないように、インク〜乾燥を2回重ねる「2度刷り」でパキッと真っ白に仕上げてください！",
    dialogueChoices: [
      {
        text: "黒ボディに白インクは1回だとグレーっぽく沈むので、下地刷り→フラッシュ乾燥→2回目の重ね刷り＆本乾燥の2度刷りで真っ白に仕上げます！",
        clientReply: "さすがプロ！その2度刷りのこだわりを待っていました。お見積もりお願いします！",
        bonus: 20,
      },
      {
        text: "承知しました！黒T35枚、油性白インクの2度刷りでお見積もりを作成します。",
        clientReply: "ありがとうございます。発色に期待しています！",
        bonus: 12,
      },
      {
        text: "白インクは1回刷りでもまあまあ見えるので時短しましょうか？",
        clientReply: "いや、黒地に1回刷りだと透けてしまうので必ず2度刷りでお願いします…",
        bonus: 2,
      },
    ],
    absorption: "high_coarse",
    inkEffect: "oil_standard",
    durability: "normal",
    materialCategory: "special",
    curingPlan: [
      { pass: 1, stepIndex: 0, role: "flash", recommended: ["flash"], label: "1回目 仮乾燥（フラッシュ）" },
      { pass: 2, stepIndex: 0, role: "final", recommended: ["conveyor", "flash"], label: "2回目 本乾燥" },
    ],
  },
  {
    id: "order-dryfit",
    title: "ランニングクラブのドライTシャツ（ポリエステル）",
    clientName: "TOKYO RUNNERS・代表",
    clientAvatar: "🏃",
    designId: "dryfit",
    garmentType: "tshirt",
    garmentLabel: "ドライポリT（非吸収・スムース）",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
    thickness: "thin",
    thicknessLabel: "薄手（ポリエステル100%・非吸収）",
    absorption: "non_absorbent",
    inkEffect: "oil_standard",
    durability: "normal",
    materialCategory: "poly_work",
    inkType: "oil",
    inkTypeLabel: "油性インク（薄塗り）",
    recommendedDryer: "heatgun",
    curingPlan: [
      { pass: 1, stepIndex: 0, role: "final", recommended: ["heatgun"], label: "薄塗りスポット定着（ヒートガン）" },
    ],
    garmentColor: "#e2e8f0",
    inkId: "charcoal",
    inkColor: "#14161a",
    inkName: "ジェットブラック",
    requiredCoatPasses: 1,
    quantity: 40,
    interactiveBatch: 2,
    budget: 46000,
    materialCost: 18000,
    idealQuote: 40000,
    vectorTarget: { threshold: 132, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting:
      "マラソン大会用にポリエステル100%のドライTシャツを40枚お願いします！目が詰まった非吸収素材なので、厚塗りして剥がれないよう薄塗りでさっぱり仕上げてください。",
    dialogueChoices: [
      {
        text: "ポリエステルは非吸収素材なので、薄塗り設定にしてヒートガンで焦がさないよう素早くスポット定着させますね！",
        clientReply: "素材の特性まで完璧ですね！安心してお任せできます。お見積もりお願いします！",
        bonus: 20,
      },
      {
        text: "ドライT40枚の黒1色ですね。薄塗りで進めます、お見積もりをお出しします。",
        clientReply: "よろしくお願いします！",
        bonus: 12,
      },
      {
        text: "ポリ素材でもたっぷり厚塗りしておけば安心ですよ。",
        clientReply: "えっ、ポリエステルに厚塗りすると洗濯で剥がれませんか…？",
        bonus: 2,
      },
    ],
  },
  {
    id: "order-hoodie",
    title: "スケートブランドの裏起毛パーカー（2度刷り）",
    clientName: "CONCRETE WAVE・オーナー",
    clientAvatar: "🛹",
    designId: "hoodie",
    garmentType: "tshirt",
    garmentLabel: "10oz裏起毛スウェット（超粗繊維）",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thick",
    thicknessLabel: "厚手（10oz裏起毛・高吸収）",
    absorption: "high_coarse",
    inkEffect: "rubber",
    durability: "normal",
    materialCategory: "special",
    inkType: "oil",
    inkTypeLabel: "油性ラバー（白・2度刷り）",
    recommendedDryer: "flash",
    curingPlan: [
      { pass: 1, stepIndex: 0, role: "flash", recommended: ["flash"], label: "1回目 仮乾燥（フラッシュ）" },
      { pass: 2, stepIndex: 0, role: "final", recommended: ["conveyor", "flash"], label: "2回目 本乾燥（低速コンベア／フラッシュ）" },
    ],
    garmentColor: "#1e293b",
    inkId: "white",
    inkColor: "#f8fafc",
    inkName: "ピュアホワイト",
    requiredCoatPasses: 2,
    quantity: 25,
    interactiveBatch: 2,
    budget: 68000,
    materialCost: 32000,
    idealQuote: 60000,
    vectorTarget: { threshold: 130, smooth: 2 },
    exposureTargetSec: 6.2,
    greeting:
      "秋冬コレクション用に10ozの裏起毛スウェットパーカーを25枚作りたいです！繊維が粗くインクが沈みやすいので、ラバー白を厚塗りで2回刷り＋仮乾燥でバチッと仕上げてください！",
    dialogueChoices: [
      {
        text: "裏起毛の粗繊維は1層目が沈むので、厚塗り2度刷り（1回目フラッシュ仮乾燥→2回目じっくり本乾燥）で表面をフラットに発色させます！",
        clientReply: "まさに求めていた仕上がりです！ぜひお見積もりをお願いします！",
        bonus: 20,
      },
      {
        text: "裏起毛25枚の白2度刷りですね。すぐにお見積もりを計算します。",
        clientReply: "ありがとうございます、確認します！",
        bonus: 12,
      },
      {
        text: "スウェットでも1回薄塗りで十分だと思いますよ。",
        clientReply: "いや、粗い生地に薄塗りだと繊維に沈んで真っ白にならないんです…",
        bonus: 2,
      },
    ],
  },
  {
    id: "order-workwear",
    title: "整備工場のスタッフワークジャケット（プレス仕上げ）",
    clientName: "港北オートワークス・工場長",
    clientAvatar: "🔧",
    designId: "workwear",
    garmentType: "tshirt",
    garmentLabel: "T/Cツイル作業着（高洗濯堅牢度）",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
    thickness: "standard",
    thicknessLabel: "標準（T/Cツイル作業着・高耐久）",
    absorption: "standard",
    inkEffect: "oil_standard",
    durability: "high_workwear",
    materialCategory: "poly_work",
    inkType: "oil",
    inkTypeLabel: "油性インク（高耐久プレス）",
    recommendedDryer: "flash",
    curingPlan: [
      { pass: 1, stepIndex: 0, role: "flash", recommended: ["flash"], label: "① 仮乾燥（フラッシュで表面定着）" },
      { pass: 1, stepIndex: 1, role: "press", recommended: ["heatpress"], label: "② ヒートプレス本仕上げ（熱＋圧力で高耐久定着）" },
    ],
    garmentColor: "#1f2937",
    inkId: "amber",
    inkColor: "#e76f51",
    inkName: "サンセットオレンジ",
    requiredCoatPasses: 1,
    quantity: 30,
    interactiveBatch: 2,
    budget: 58000,
    materialCost: 25000,
    idealQuote: 52000,
    vectorTarget: { threshold: 132, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting:
      "整備スタッフ用の作業着を30着お願いします！毎日ハードに洗濯するので、仮乾燥のあとにヒートプレス機で熱圧着して、洗濯落ちしない強固な仕上がりにしてください！",
    dialogueChoices: [
      {
        text: "承知しました！フラッシュでしっかり仮乾燥させてから、ヒートプレス機で熱と圧力をかけて表面平滑＆最高クラスの洗濯堅牢度に仕上げます！",
        clientReply: "プロの仕事ですね！現場で毎日着るので助かります。お見積もりをお願いします！",
        bonus: 20,
      },
      {
        text: "作業着30着、オレンジ1色の高耐久仕上げですね。お見積もりを出します。",
        clientReply: "よろしくお願いします！",
        bonus: 12,
      },
      {
        text: "仮乾燥を飛ばしていきなりヒートプレスで時短しましょうか？",
        clientReply: "えっ、生乾きのままプレスしたら剥離紙にインクがくっついて潰れませんか…？",
        bonus: 2,
      },
    ],
  },
  {
    id: "order-puff",
    title: "ポップアップ限定・立体発泡ロゴT（特殊インク）",
    clientName: "PUFF LAB・クリエイティブ担当",
    clientAvatar: "🫧",
    designId: "puff",
    garmentType: "tshirt",
    garmentLabel: "6.0oz綿T（特殊：発泡インク）",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
    thickness: "thick",
    thicknessLabel: "厚手（6.0oz綿T・発泡厚盛）",
    absorption: "standard",
    inkEffect: "puff_thick",
    durability: "normal",
    materialCategory: "special",
    inkType: "oil",
    inkTypeLabel: "油性発泡インク（立体厚盛）",
    recommendedDryer: "conveyor",
    curingPlan: [
      { pass: 1, stepIndex: 0, role: "final", recommended: ["conveyor"], label: "コンベア低速165℃・立体発泡本乾燥" },
    ],
    garmentColor: "#faf6ee",
    inkId: "amber",
    inkColor: "#e76f51",
    inkName: "サンセットオレンジ",
    requiredCoatPasses: 1,
    quantity: 35,
    interactiveBatch: 2,
    budget: 52000,
    materialCost: 21000,
    idealQuote: 46000,
    vectorTarget: { threshold: 130, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting:
      "ポップアップストア限定で、熱でぷっくり膨らむ「発泡インク」を使った立体ロゴTを35枚お願いしたいです！厚塗りしてコンベア乾燥機の低速165℃で芯までじっくり膨らませてください！",
    dialogueChoices: [
      {
        text: "発泡インクは厚塗り設定にして、コンベア乾燥機の低速・高熱165℃モードで芯まで均一に加熱し、ぷっくり立体的に仕上げます！",
        clientReply: "最高です！立体感が命なので安心してお任せします。お見積もりお願いします！",
        bonus: 20,
      },
      {
        text: "発泡インク35枚ですね。厚塗り＆コンベア乾燥で見積もりを作成します。",
        clientReply: "ありがとうございます！",
        bonus: 12,
      },
      {
        text: "コンベアの標準速度でサッと通せばすぐ終わりますよ。",
        clientReply: "速度が速すぎると中が生乾きでしっかり膨らまないのでは…？",
        bonus: 2,
      },
    ],
  },
  {
    id: "order-sakura",
    title: "春限定・ボタニカルカフェのサクラ色トート（特色調合）",
    clientName: "花茶房・ソメイ",
    clientAvatar: "🌸",
    garmentType: "tote",
    garmentLabel: "生成りキャンバストート（10oz）",
    packingMethod: "pack",
    designId: "sakura",
    materialCategory: "cotton",
    thickness: "standard",
    thicknessLabel: "中厚（10ozキャンバス・特色調合）",
    inkType: "water",
    inkTypeLabel: "水性インク（特色調合）",
    recommendedDryer: "hairdryer",
    curingPlan: [
      { pass: 1, stepIndex: 0, role: "final", recommended: ["hairdryer"], label: "ドライヤー本乾燥（水性特色）" },
    ],
    garmentColor: "#faf6ef",
    inkId: "custom_sakura",
    inkColor: "#dd868e",
    inkName: "サクラピンク（赤＋白 調合）",
    requiresInkMix: true,
    requiredCoatPasses: 1,
    quantity: 30,
    interactiveBatch: 2,
    budget: 39000,
    materialCost: 14000,
    idealQuote: 34500,
    vectorTarget: { threshold: 135, smooth: 1 },
    exposureTargetSec: 5.5,
    greeting:
      "春の新メニュー記念で、手元の既製色にはない優しい「サクラピンク」の水性インクでキャンバストートを30枚刷ってほしいです！赤と白を混ぜて特色を調合していただけますか？",
    dialogueChoices: [
      {
        text: "クリムゾンレッドとピュアホワイトを丁寧に調合して、優しいサクラピンクに仕上げます！",
        clientReply: "わあ、楽しみです！ぜひお願いします！",
        bonus: 20,
      },
    ],
  },
];

export function orderRequiresInkMix(order) {
  if (!order) return false;
  if (order.requiresInkMix) return true;
  const target = String(order.inkColor || "").trim().toLowerCase();
  if (!target) return false;
  return !INK_PALETTE.some((p) => p.hex.toLowerCase() === target);
}

export function computeQuoteAssessmentProfile(order, totalQuote) {
  const baseTotal = Math.max(1, Number(order?.idealQuote || order?.budget || 30000));
  const priceRatio = totalQuote / baseTotal;
  const overRatio = Math.max(0, priceRatio - 1.0);
  const strictness = Number((1 + overRatio * 1.15).toFixed(2));
  const targetScore = Math.max(70, Math.min(96, Math.round(74 + overRatio * 55)));

  let tierLabel = "標準相場（標準査定）";
  let tierColor = "#86efac";
  if (priceRatio <= 0.92) {
    tierLabel = "良心的価格（査定ゆるめ）";
    tierColor = "#7dd3fc";
  } else if (priceRatio <= 1.06) {
    tierLabel = "標準相場（標準査定）";
    tierColor = "#86efac";
  } else if (priceRatio <= 1.22) {
    tierLabel = "強気見積もり（査定やや厳格）";
    tierColor = "#fde047";
  } else {
    tierLabel = "高単価プレミアム（査定・超厳格！）";
    tierColor = "#fca5a5";
  }

  return { baseTotal, priceRatio, strictness, targetScore, tierLabel, tierColor };
}

export function evaluateQuote(order, plateFee, unitPrice, dialogueBonus = 16) {
  const totalQuote = plateFee + unitPrice * order.quantity;
  const profit = totalQuote - order.materialCost;
  const profile = computeQuoteAssessmentProfile(order, totalQuote);
  const budget = Number(order?.budget ?? order?.maxBudget ?? order?.idealQuote ?? 30000);

  if (totalQuote > budget * 1.45) {
    return {
      accepted: false,
      totalQuote,
      profit: 0,
      quoteScore: 30,
      ...profile,
      message: `「さすがに ¥${totalQuote.toLocaleString()} はご予算（¥${budget.toLocaleString()}前後）を大きく超えており難しいです…もう少し調整いただけますか？」`,
    };
  }

  const diffRatio = Math.abs(totalQuote - order.idealQuote) / order.idealQuote;
  let priceScore = Math.round(82 - diffRatio * 95);
  if (profit < 4000) priceScore -= 15;
  priceScore = Math.max(45, Math.min(84, priceScore));

  const quoteScore = Math.max(0, Math.min(100, priceScore + dialogueBonus));

  let feedback;
  if (totalQuote <= order.idealQuote * 1.06 && totalQuote >= order.idealQuote * 0.88) {
    feedback = `「¥${totalQuote.toLocaleString()} ですね！相場通りの納得できるお見積もりです。ぜひ制作をお願いします！」`;
  } else if (totalQuote < order.idealQuote * 0.88) {
    feedback = `「わあ、¥${totalQuote.toLocaleString()} はとても良心的ですね！ぜひお願いします！」`;
  } else {
    feedback = `「¥${totalQuote.toLocaleString()} ですね、少し高めですが仕上がりのクオリティ（期待スコア ${profile.targetScore}点以上）に期待してお願いすることにします！」`;
  }

  return {
    accepted: true,
    totalQuote,
    profit,
    quoteScore,
    ...profile,
    message: feedback,
  };
}
