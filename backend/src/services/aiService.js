const axios = require('axios')

/**
 * 调用 Claude API 分析品牌信息，生成品牌定位、色彩方案、Logo提示词
 */
async function analyzeBrand(brandInfo) {
  const { name, nameEn, industry, slogan, style, colors, tabooElements, description, competitors } = brandInfo

  const prompt = `你是一位专业的品牌视觉顾问。请根据以下品牌信息，生成完整的品牌视觉定位分析。

品牌信息：
- 品牌名称：${name}${nameEn ? `（${nameEn}）` : ''}
- 所属行业：${industry}
- 品牌Slogan：${slogan || '无'}
- 设计风格偏好：${style}
- 主色调偏好：${colors || '未指定'}
- 禁忌元素：${tabooElements || '无'}
- 品牌描述：${description}
- 竞品参考：${competitors || '无'}

请以JSON格式返回以下内容（只返回JSON，不要其他文字）：
{
  "brandPersonality": "品牌人格描述（2-3句话）",
  "targetAudience": "目标用户画像",
  "colorScheme": {
    "primary": "#十六进制色值",
    "secondary": "#十六进制色值", 
    "accent": "#十六进制色值",
    "neutral": "#十六进制色值",
    "background": "#十六进制色值",
    "rationale": "色彩选择理由（1-2句话）"
  },
  "typography": {
    "displayFont": "标题字体建议（中文）",
    "bodyFont": "正文字体建议（中文）",
    "enFont": "英文字体建议",
    "rationale": "字体选择理由"
  },
  "logoPrompts": [
    {
      "style": "方案A风格名称",
      "prompt": "详细的Logo生成提示词（英文，适合Stable Diffusion/FLUX使用）",
      "description": "设计理念说明（中文）"
    },
    {
      "style": "方案B风格名称",
      "prompt": "详细的Logo生成提示词（英文）",
      "description": "设计理念说明（中文）"
    },
    {
      "style": "方案C风格名称",
      "prompt": "详细的Logo生成提示词（英文）",
      "description": "设计理念说明（中文）"
    }
  ],
  "brandKeywords": ["关键词1", "关键词2", "关键词3", "关键词4", "关键词5"],
  "differentiationPoints": "与竞品的视觉差异化建议",
  "industryInsights": "该行业视觉设计规律与禁忌"
}`

  const response = await axios.post('https://api.anthropic.com/v1/messages', {
    model: 'claude-sonnet-4-20250514',
    max_tokens: 2000,
    messages: [{ role: 'user', content: prompt }]
  }, {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    }
  })

  const text = response.data.content[0].text
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI返回格式错误')
  return JSON.parse(jsonMatch[0])
}

/**
 * 生成VI规范内容
 */
async function generateVIContent(brandInfo, logoInfo) {
  const prompt = `你是品牌VI设计专家。根据以下品牌信息，生成完整的VI规范说明。

品牌名：${brandInfo.name}
行业：${brandInfo.industry}
主色：${logoInfo.colorScheme.primary}
辅色：${logoInfo.colorScheme.secondary}
品牌人格：${logoInfo.brandPersonality}

请以JSON格式返回VI规范（只返回JSON）：
{
  "colorSystem": {
    "primary": { "hex": "${logoInfo.colorScheme.primary}", "cmyk": "C:x M:x Y:x K:x", "pantone": "Pantone xxxx", "usage": "主色使用场景" },
    "secondary": { "hex": "${logoInfo.colorScheme.secondary}", "cmyk": "C:x M:x Y:x K:x", "usage": "辅色使用场景" },
    "accent": { "hex": "${logoInfo.colorScheme.accent}", "usage": "强调色使用场景" },
    "neutralLight": { "hex": "#F8F8F8", "usage": "浅色背景" },
    "neutralDark": { "hex": "#1A1A1A", "usage": "深色文字" }
  },
  "typographySystem": {
    "h1": { "font": "${logoInfo.typography.displayFont}", "size": "48px/行高1.2", "weight": "700", "usage": "主标题" },
    "h2": { "font": "${logoInfo.typography.displayFont}", "size": "32px/行高1.3", "weight": "600", "usage": "副标题" },
    "body": { "font": "${logoInfo.typography.bodyFont}", "size": "16px/行高1.7", "weight": "400", "usage": "正文" },
    "caption": { "font": "${logoInfo.typography.bodyFont}", "size": "12px/行高1.5", "weight": "400", "usage": "说明文字" }
  },
  "logoUsageRules": {
    "minSize": "最小使用尺寸：印刷16mm / 屏幕48px",
    "clearSpace": "Logo四周保留X倍Logo高度的空白",
    "forbiddenList": ["禁止拉伸变形", "禁止添加投影效果", "禁止在复杂图案背景上使用", "禁止修改品牌色"],
    "backgroundRules": "浅色背景使用彩色版，深色背景使用白色版"
  },
  "graphicLanguage": {
    "pattern": "辅助图形描述（从Logo提炼的几何元素）",
    "iconStyle": "图标风格：线性/面性/圆角程度",
    "imageStyle": "配图风格建议"
  },
  "brandVoice": {
    "tone": "品牌语调：专业/亲切/创新/...",
    "copywritingTips": "文案撰写建议（3条）"
  }
}`

  const response = await axios.post('https://api.anthropic.com/v1/messages', {
    model: 'claude-sonnet-4-20250514',
    max_tokens: 2000,
    messages: [{ role: 'user', content: prompt }]
  }, {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    }
  })

  const text = response.data.content[0].text
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI返回格式错误')
  return JSON.parse(jsonMatch[0])
}

/**
 * 生成企业样册文案
 */
async function generateBrochureContent(brandInfo, viInfo) {
  const prompt = `你是专业的企业品牌文案撰写人。为以下企业生成一本12页企业宣传样册的文案。

企业名称：${brandInfo.name}
行业：${brandInfo.industry}
品牌描述：${brandInfo.description}
品牌人格：${viInfo.brandPersonality || '专业、可信赖'}

请以JSON格式返回12页内容（只返回JSON）：
{
  "pages": [
    { "pageNum": 1, "type": "cover", "title": "${brandInfo.name}", "subtitle": "${brandInfo.slogan || '品牌Slogan'}", "tagline": "封面引导语" },
    { "pageNum": 2, "type": "about", "title": "关于我们", "content": "公司简介正文（150字）", "highlights": ["亮点1", "亮点2", "亮点3"] },
    { "pageNum": 3, "type": "culture", "title": "企业文化", "mission": "使命", "vision": "愿景", "values": ["价值观1", "价值观2", "价值观3"] },
    { "pageNum": 4, "type": "service", "title": "核心服务", "items": [{"name":"服务1","desc":"描述"}, {"name":"服务2","desc":"描述"}, {"name":"服务3","desc":"描述"}] },
    { "pageNum": 5, "type": "advantage", "title": "我们的优势", "items": [{"icon":"⚡","title":"优势1","desc":"说明"}, {"icon":"🎯","title":"优势2","desc":"说明"}, {"icon":"💡","title":"优势3","desc":"说明"}, {"icon":"🤝","title":"优势4","desc":"说明"}] },
    { "pageNum": 6, "type": "product", "title": "产品展示", "intro": "产品/服务概述", "items": [{"name":"产品1","desc":"描述"}, {"name":"产品2","desc":"描述"}] },
    { "pageNum": 7, "type": "process", "title": "服务流程", "steps": [{"step":"01","title":"需求沟通","desc":"了解客户需求"}, {"step":"02","title":"方案制定","desc":"定制解决方案"}, {"step":"03","title":"执行落地","desc":"专业团队实施"}, {"step":"04","title":"交付验收","desc":"完善售后支持"}] },
    { "pageNum": 8, "type": "cases", "title": "合作案例", "intro": "服务过的客户简介", "cases": [{"name":"案例1","desc":"描述"}, {"name":"案例2","desc":"描述"}, {"name":"案例3","desc":"描述"}] },
    { "pageNum": 9, "type": "team", "title": "核心团队", "intro": "团队介绍", "members": [{"role":"创始人/CEO","desc":"背景简介"}, {"role":"技术总监","desc":"背景简介"}, {"role":"运营总监","desc":"背景简介"}] },
    { "pageNum": 10, "type": "data", "title": "数据说话", "stats": [{"number":"100+","label":"服务客户"}, {"number":"98%","label":"好评率"}, {"number":"5年+","label":"行业经验"}, {"number":"24h","label":"响应速度"}] },
    { "pageNum": 11, "type": "coop", "title": "合作伙伴", "intro": "与众多知名企业建立了长期合作关系", "partners": ["合作方1", "合作方2", "合作方3", "合作方4"] },
    { "pageNum": 12, "type": "contact", "title": "联系我们", "phone": "400-XXX-XXXX", "email": "contact@${brandInfo.nameEn || 'company'}.com", "address": "请填写公司地址", "wechat": "微信公众号", "cta": "期待与您合作" }
  ]
}`

  const response = await axios.post('https://api.anthropic.com/v1/messages', {
    model: 'claude-sonnet-4-20250514',
    max_tokens: 3000,
    messages: [{ role: 'user', content: prompt }]
  }, {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    }
  })

  const text = response.data.content[0].text
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI返回格式错误')
  return JSON.parse(jsonMatch[0])
}

module.exports = { analyzeBrand, generateVIContent, generateBrochureContent }
