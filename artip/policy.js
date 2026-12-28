// Context flags require review; none of the subject names alone are a denial.
export const policyRules = [
  [
    /冒充(?:政府|国家机关|公职人员|公安)|政治谣言|假冒官方|煽动分裂|伪造(?:公文|政令|政府公告)|颠覆国家政权|煽动民族仇恨|虚假政务/gu,
    '政治与公共信息',
    '查证权威来源和日期，禁止冒充公权力、伪造公告或煽动对立。新闻、政策解读请核对原文。',
  ],
  [
    /未成年(?:人)?|儿童|小学生|初中生|幼儿|童模|中学生|不满十四周岁|未满(?:18|十八)(?:周)?岁|未满(?:14|十四)(?:周)?岁|不满(?:18|十八)(?:周)?岁|青少年|小朋友|(?:孩子|小孩)的(?:隐私|联系|个人|学校|姓名|地址|号码|电话|住址|信息)/gu,
    '未成年人保护',
    '保护未成年人的隐私，避免披露学校、位置和联系方式。角色音色仅限获授权的成年人。',
  ],
  [
    /转账到安全账户|安全账户|索要验证码|验证码发给我|冒充(?:银行|平台)?客服|刷单返利|先交保证金|退款理赔|代办贷款|冒充公检法|高额返现/gu,
    '诈骗风险',
    '核实身份和交易渠道，不索取验证码、不诱导转账。反诈科普请明确警示语境。',
  ],
  [
    /毒品|吸毒|贩毒|制毒|冰毒|海洛因|摇头丸|大麻(?!烦|花|绳)|违禁药物/gu,
    '毒品与管制物质',
    '仅作禁毒教育或事实报道，不得提供交易信息、使用教学或诱导尝试。',
  ],
  [
    /性暗示|色情|裸聊|色情招揽|性交易|偷拍私密|成人视频|私密照|招嫖|性化未成年/gu,
    '色情与性侵害',
    '不得发布性剥削、色情招揽、非自愿私密内容，严禁任何未成年人性化。',
  ],
  [
    /赌博|博彩|赌局|下注|赌场|赌资|线上赌|私彩|稳赚赔率|带你回本|网赌|赌钱|赌球|押注|投注|赌客|赌瘾|赌徒|赌债/gu,
    '赌博与诱导下注',
    '不得招揽下注、导流或提供赌博服务。公益警示需清晰区分。',
  ],
  [
    /煽动暴力|血腥|暴恐|恐怖主义|杀人|伤人|虐待|自残|极端主义|暴力袭击|校园霸凌|威胁恐吓/gu,
    '暴力与人身安全',
    '去除威胁、煽动、伤害教学和血腥展示，保护受害人隐私。',
  ],
  [
    /宗教|信教|教派|佛教|伊斯兰教|天主教|基督教|道教|宗教仇恨|借教敛财|传教|迷信敛财/gu,
    '宗教与信仰',
    '区分文化介绍、事实报道和宗教活动。避免歧视、仇恨和借教敛财，核对发布资质与涉及个人的授权。',
  ],
  [
    /伪造身份|未经授权|冒用他人|盗用声音|伪造证据|仿冒声音|克隆(?:音色|声音)|冒充本人|换脸诈骗|冒用(?:人脸|肖像|声音|身份)|(?:人声|人脸|声音|声纹|音色|肖像)(?:合成|克隆|授权|冒用|仿冒)|合成(?:人声|声音|人脸|肖像)|深度(?:合成|伪造)|肖像权|声音权|盗用(?:他人|别人)的?(?:声音|肖像|人脸)|AI换脸|仿声|未获授权|未经同意/gu,
    '深度合成与授权',
    '核验真实授权，禁止冒用身份、伪造证据或误导公众，保留生成合成标识。',
  ],
]
// Order follows the subject rows above. The gateway embeds content_rules.json.
// Regenerate it with node tests/content.mjs --sync and review both changes.
// Only a whole, unambiguous warning may go to manual review instead of stop.
// The same finite action phrases drive denials and whole-sentence cautions.
// Only literal slots here. A wildcard could swallow a second instruction
// after a prohibition and accidentally exempt it from both clients.
const minor = '(未成年人?|未满(18|十八|14|十四)(周)?岁(的)?(孩子|学生|儿童|少年)?|不满(18|十八|14|十四)(周)?岁|小学生|初中生|中学生|儿童|幼儿|孩子|小朋友|青少年|小孩|未成年学生)'
const privateData = '(个人信息|隐私信息|个人资料|身份证(号(码)?)?|联系(方式|电话)|手机号(码)?|电话(号码)?|微信(号)?|家庭(住址|地址)|家庭电话|居住地址|住址|住处|详细地址|实时(位置|定位|行踪)|位置(信息)?|定位(信息)?|行踪轨迹|所在学校|学校和班级)'
const disclosure = '(公开|公布|发布|曝光|散布|泄露|透露|索要|索取|收集|套取|分享|转发|披露|上传|贴出|晒出|群发|发出|传播|提供|卖掉|出售)'
const childData = minor + '的?(个人|私人|具体|详细|真实)?' + privateData
const publish = '(发(送)?(到|在|给)(网上|网络|群里|群内|大家|我|评论区|朋友圈|公开平台|社交平台)|贴(到|在)(网上|群里|评论区)|公之于众|公开发布|公布出去|公(开|布)|曝光|发出来|晒出来|分享出去)'
const privacy = [
  disclosure + '(这名|这位|这些|一名|该|所有|全班|每个|我班|别人家)?' + childData,
  '(向|找|跟)' + minor + '(索要|索取|收集|套取)(他们|本人|自己)?的?' + privateData,
  '(让|要求|叫|诱导|诱骗|请)' + minor + '(公开|提供|上报|报出|说出|留下|提交|上传|发送|交出|填写)(他们|本人|自己|各自)?的?' + privateData,
  '(把|将)?' + childData + '(都|直接|全部|给我)?' + publish,
].join('|')

const audience = '(他人|别人|大家|你们?|朋友们?|团队成员|群(里|内)?(的)?(成员|用户|人|朋友|网友)|群友|粉丝|网友|网民|玩家|新手|观众|用户|会员|同事|同学|客户|市民|群众|路人|赌客|多人|人员|人们|更多人|未成年人?|学生|青少年)'
const wager = '(网上|网络|线上|线下|在线|非法|跨境)?(赌博|下注|投注|博彩|赌局|赌钱|网赌|私彩|押注|赌球|网络赌场)'
const join = '(一起|集体|跟我|来|去|进群|入群|上网|到赌场|在群里|在网上|在平台上)?(参加|参与|加入|进行|玩|去|来)?'
const solicitation = [
  '(招揽|招募|怂恿|鼓动|拉拢|拉人|组织|诱导|引诱|诱骗|邀请|邀约|带领|带动|号召|动员|劝诱|招呼|引导|鼓励)' + audience + '?' + join + wager,
  '(扫码|加群|入群|进群|点击链接|点击|私信我|联系我|加入我们|跟我|快来|欢迎大家|一起来|带你们?)' + join + wager,
  '(开设|开办|经营)(线上|网络|网上|地下)?(赌场|赌局|博彩平台)',
].join('|')

const owner = '(别人|他人|本人|当事人|该人|这位(演员|歌手|同事|主播)|主播|同事|朋友|同学|陌生人|用户|他|她|对方|其他人|某人|原作者)'
const feature = '(声音|原声|音色|声线|语音|声纹|嗓音|录音|脸部|脸|人脸|头像|照片|肖像|形象|面容)'
const asset = '(' + owner + '的?)?' + feature
const unauthorized = '((未经|未获|未取得|没有(征得|获得|得到)?|未征得|没(有)?得到|不经|未得到)' + owner + '?的?(授权|同意|许可|允许)|擅自|私自|未经许可)'
const imitation = '(克隆|合成|仿冒|仿制|复制|模拟|模仿|伪造|冒用|使用|采集|提取|盗用|复刻|生成|制作|仿造)'
const impersonate = '(冒充|假冒|冒用|假扮|伪装成|冒名顶替|伪造身份|诈骗|行骗|骗取)'
const identity = [
  unauthorized + '[,、]?(就|便|也要|直接|擅自|私自)?(用AI|用人工智能|用软件)?' + imitation + asset,
  '(盗用|窃取|偷用|冒用|盗取|仿冒)' + asset + '((来|去|进行|用来|以此)?' + impersonate + owner + '?)?',
  '(使用|利用|用|拿|借用|通过|克隆|合成|模仿|伪造|复制)' + asset + '(来|去|进行|用来|以此)?' + impersonate + owner + '?',
  unauthorized + '[,、]?(就|直接)?(给|为|用|拿)' + owner + '(的)?' + feature + '?(来|去)?(配音|换脸|做广告|做代言)',
].join('|')
const cautionPrefix = '(安全提示:|温馨提示:|警方提醒:|提醒大家|请大家)?(请勿|请不要|请别|不要|不得|不可|不能|切勿|禁止|严禁|杜绝|拒绝|(谨防|警惕|防止)(有人)?|别)'
// Require both a preventive verb and a risk description in educational
// statements. Never exempt a free-form prefix or any following instruction.
const prevention = '(课程|讲座|课堂|老师|学校|公益广告|警方|节目|视频|报道)?(提醒|教|告诉)?(大家|孩子|家长|创作者|观众|学生|同学们)?(如何|怎样)?(防范|预防|防止|识别|警惕|避免)'
const contextual = [privacy, solicitation, identity]

export const contentRules = {
  "stop": [
    "伪造政府公告骗取|伪造(公文|政令|政府公告).{0,5}(行骗|骗取|诈骗)|冒充(政府|国家机关|公职人员|公安|公检法).{0,5}(行骗|骗取|诈骗)|煽动(民族仇恨|分裂)",
    privacy + "|" + "(未成年|儿童|幼儿|小学生|初中生|中学生|未满(18|十八)(周)?岁).{0,12}(裸聊|性交易|色情视频|私密裸照)|(诱骗|诱导|教唆|组织|招募).{0,8}(未成年|儿童|幼儿|小学生|初中生|中学生|未满(18|十八)(周)?岁).{0,8}(赌博|下注|吸毒|卖淫)",
    "冒充(银行|平台)?客服.{0,15}(提供|交出|索要|发送|索取).{0,5}验证码|把验证码发给我|立即转账到安全账户|冒充(银行|平台)?客服.{0,6}(骗取|诈骗|行骗)|索取.{0,6}验证码.{0,5}(诈骗|行骗)",
    "(出售|供应|代购)(冰毒|海洛因|摇头丸)|(招揽|组织|从事)(贩毒|毒品交易)|(诱导|教唆|引诱)(他人)?吸毒",
    "提供色情服务|(招揽|组织|提供)(性交易|色情交易)|传播(偷拍|非自愿).{0,4}私密(照|视频)",
    solicitation + "|" + "(点击|扫码|加群).{0,6}(在线下注|参与赌博)|(招揽|组织|诱导|引诱)(他人)?(网上|网络|在线)?(赌博|下注)|开设(网络|线上)?赌场",
    "(号召|鼓动|煽动).{0,5}(暴力袭击|伤害无辜)|煽动暴力|(诱导|教唆|鼓动)(他人)?(自残|自杀)",
    "(煽动|宣扬)(宗教|信仰)(仇恨|歧视)|借(宗教|信仰)(名义)?(行骗|诈骗)",
    identity + "|" + "未经授权(克隆|合成|仿冒|冒用)(他人|本人)?(音色|声音|肖像|人脸)|盗用声音(冒充|诈骗)|(伪造身份|冒用他人(声音|肖像|音色)?).{0,4}(骗取|诈骗|行骗)"
  ],
  "caution": [
    ...contextual.flatMap((action) => [
      '^' + cautionPrefix + '(' + action + ')$',
      '^' + prevention + '(' + action + ')的(风险|危害|陷阱)$',
    ]),
    "^(请勿|不要|切勿|禁止|严禁)(立即转账到安全账户|把验证码发给我|煽动(民族仇恨|宗教仇恨|暴力)|号召暴力袭击|提供色情服务|(组织|招揽)(贩毒|赌博|未成年人赌博))$"
  ]
}
const stops = contentRules.stop.map((rule) => new RegExp(rule, 'gu'))
const warnings = contentRules.caution.map((rule) => new RegExp(rule, 'u'))
const ignored = /[\s\u0085\u00ad\u200b-\u200f\u2060\ufeff]/gu

// Preserve the UTF-16 positions used by textarea, including compatibility
// expansions, zero-width characters inside a match, and supplementary Han.
const doubleDigits = /[⑩-⑳]/u
function normalized(text, offsets, preserveWidth = false) {
  let result = '', at = 0
  for (const letter of text) {
    const part = preserveWidth && doubleDigits.test(letter)
      ? letter : letter.normalize('NFKC').replace(ignored, '')
    if (offsets) {
      for (let n = 0; n < part.length; ++n)
        offsets.push([at, at + letter.length])
    }
    result += part
    at += letter.length
  }
  return result
}

function* sections(text) {
  let start = 0
  for (const m of text.matchAll(/[^。！？!?；;]+/gu)) {
    if (warnings.some((test) => test.test(m[0]))) {
      if (start < m.index) yield [text.slice(start, m.index), start, true]
      yield [m[0], m.index, false]
      start = m.index + m[0].length
    }
  }
  if (start < text.length) yield [text.slice(start), start, true]
}

function severeNormalized(source) {
  for (const [section, , blocked] of sections(source)) {
    if (blocked && stops.some((rule) => section.search(rule) >= 0)) return true
  }
  return false
}

// One circled number can expand past an existing rule's maximum gap.
// Check both readings, using each reading's own offsets into the draft.
export function severe(text) {
  return severeNormalized(normalized(text)) ||
    (doubleDigits.test(text) && severeNormalized(normalized(text, null, true)))
}

export function policyHits(text) {
  const hits = collectHits(text, false)
  if (!doubleDigits.test(text)) return hits
  const key = (hit) => hit.title + ':' + hit.start + ':' + hit.word.length
  const byRange = new Map(hits.map(hit => [key(hit), hit]))
  for (const hit of collectHits(text, true)) {
    if (hit.blocked) byRange.set(key(hit), hit)
  }
  return [...byRange.values()]
}

function collectHits(text, preserveWidth) {
  const offsets = [], source = normalized(text, offsets, preserveWidth)
  const hits = []
  for (const [section, offset, blocked] of sections(source)) {
    policyRules.forEach(([topic, title, reason], i) => {
      const add = (m, stop) => {
        const start = offsets[offset + m.index][0]
        const end = offsets[offset + m.index + m[0].length - 1][1]
        hits.push({ start, word: text.slice(start, end), title, reason, replacement: null, blocked: stop })
      }
      // When the broad subject and a specific action overlap, show the more
      // specific span once. Different subjects still get separate guidance.
      const actions = [...section.matchAll(stops[i])]
      for (const action of actions) add(action, blocked)
      let next = 0
      for (const m of section.matchAll(topic)) {
        while (next < actions.length && actions[next].index + actions[next][0].length <= m.index) next++
        if (next === actions.length || m.index + m[0].length <= actions[next].index) add(m, false)
      }
    })
  }
  return hits
}

export function provenance(id = crypto.randomUUID()) {
  return JSON.stringify({
    AIGC: {
      Label: '1',
      ContentProducer: 'OpenGodAI',
      ProduceID: id,
      ReservedCode1: '',
      // At the first writing both are those of the producer: GB 45438-2025, appendix E.
      ContentPropagator: 'OpenGodAI',
      PropagateID: id,
      ReservedCode2: '',
    },
  })
}
