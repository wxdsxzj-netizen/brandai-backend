const express = require('express')
const { getDB, createDoc } = require('../models/db')
const { auth } = require('../middleware/auth')
const { generateVIContent } = require('../services/aiService')

const router = express.Router()

// 获取品牌的所有Logo方案
router.get('/brand/:brandId', auth, async (req, res) => {
  try {
    const db = await getDB()
    const brand = db.data.brands.find(b => b.id === req.params.brandId && b.userId === req.user.id)
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' })

    const logos = db.data.logos.filter(l => l.brandId === req.params.brandId)
    res.json({ code: 200, data: { brand, logos, status: brand.status } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

// 收藏/取消收藏Logo
router.post('/:id/favorite', auth, async (req, res) => {
  try {
    const db = await getDB()
    const idx = db.data.logos.findIndex(l => l.id === req.params.id && l.userId === req.user.id)
    if (idx === -1) return res.status(404).json({ code: 404, message: 'Logo不存在' })
    db.data.logos[idx].isFavorited = !db.data.logos[idx].isFavorited
    await db.write()
    res.json({ code: 200, data: { isFavorited: db.data.logos[idx].isFavorited } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '操作失败' })
  }
})

// 选定Logo并触发VI生成
router.post('/:id/select', auth, async (req, res) => {
  try {
    const db = await getDB()
    const logo = db.data.logos.find(l => l.id === req.params.id && l.userId === req.user.id)
    if (!logo) return res.status(404).json({ code: 404, message: 'Logo不存在' })

    // 取消同品牌其他Logo的选中状态
    db.data.logos.forEach((l, i) => {
      if (l.brandId === logo.brandId) db.data.logos[i].isSelected = false
    })
    const idx = db.data.logos.findIndex(l => l.id === req.params.id)
    db.data.logos[idx].isSelected = true

    // 更新品牌状态
    const brandIdx = db.data.brands.findIndex(b => b.id === logo.brandId)
    db.data.brands[brandIdx].selectedLogoId = logo.id
    db.data.brands[brandIdx].status = 'vi_generating'
    await db.write()

    // 异步生成VI
    generateVIAsync(logo.brandId, logo.id)

    res.json({ code: 200, message: 'Logo已选定，正在生成VI系统...', data: { logoId: logo.id } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '操作失败' })
  }
})

// 异步生成VI系统
async function generateVIAsync(brandId, logoId) {
  try {
    const db = await getDB()
    const brand = db.data.brands.find(b => b.id === brandId)
    const logo = db.data.logos.find(l => l.id === logoId)
    if (!brand || !logo) return

    let viContent
    try {
      viContent = await generateVIContent(brand, brand.analysis || {})
    } catch (e) {
      viContent = getDefaultVI(brand)
    }

    const { v4: uuidv4 } = require('uuid')
    const viDoc = {
      id: uuidv4(),
      brandId,
      logoId,
      userId: brand.userId,
      colorSystem: viContent.colorSystem,
      typographySystem: viContent.typographySystem,
      logoUsageRules: viContent.logoUsageRules,
      graphicLanguage: viContent.graphicLanguage,
      brandVoice: viContent.brandVoice,
      materials: generateMaterials(brand, logo, viContent),
      status: 'completed',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    db.data.viSystems.push(viDoc)
    const brandIdx = db.data.brands.findIndex(b => b.id === brandId)
    db.data.brands[brandIdx].viSystemId = viDoc.id
    db.data.brands[brandIdx].status = 'completed'
    db.data.brands[brandIdx].updatedAt = new Date().toISOString()
    await db.write()
  } catch (err) {
    console.error('VI生成错误:', err)
  }
}

function getDefaultVI(brand) {
  const colors = brand.analysis?.colorScheme || {}
  return {
    colorSystem: {
      primary: { hex: colors.primary || '#1a73e8', cmyk: 'C:86 M:50 Y:0 K:9', pantone: 'Pantone 2935 C', usage: '主要品牌色，用于Logo、标题、按钮' },
      secondary: { hex: colors.secondary || '#34a853', usage: '辅助色，用于图表、标签、图标' },
      accent: { hex: colors.accent || '#fbbc04', usage: '强调色，用于高亮、提示、CTA按钮' },
      neutralLight: { hex: '#F8F9FA', usage: '浅色背景' },
      neutralDark: { hex: '#1A1A2E', usage: '深色文字和背景' }
    },
    typographySystem: {
      h1: { font: '思源黑体 Heavy', size: '48px', weight: '900', usage: '主标题' },
      h2: { font: '思源黑体 Bold', size: '32px', weight: '700', usage: '副标题' },
      body: { font: '苹方 Regular', size: '16px', weight: '400', usage: '正文' },
      caption: { font: '苹方 Light', size: '12px', weight: '300', usage: '说明' }
    },
    logoUsageRules: {
      minSize: '印刷：16mm / 屏幕：48px',
      clearSpace: 'Logo四周保留1倍Logo高度的空白区域',
      forbiddenList: ['禁止拉伸变形', '禁止修改品牌色', '禁止在复杂背景上使用彩色版', '禁止添加投影或描边效果'],
      backgroundRules: '浅色背景用彩色版，深色背景用白色版，单色印刷用黑色版'
    },
    graphicLanguage: {
      pattern: '从Logo图形提炼的几何辅助图案，用于装饰性背景',
      iconStyle: '线性图标，2px描边，圆角4px，与Logo风格保持一致',
      imageStyle: '真实场景摄影，色调偏暖，避免过度修图'
    },
    brandVoice: {
      tone: '专业、简洁、有温度',
      copywritingTips: ['避免行话，用客户能理解的语言', '突出价值而非功能', '保持一致的语气']
    }
  }
}

function generateMaterials(brand, logo, vi) {
  // 生成物料SVG预览（8件套）
  const colors = vi.colorSystem || {}
  const primary = colors.primary?.hex || '#1a73e8'
  const svgContent = logo.svgContent || ''

  return [
    { type: 'business_card', name: '名片', preview: generateBusinessCardSVG(brand, primary, svgContent) },
    { type: 'letterhead', name: '信纸', preview: generateLetterheadSVG(brand, primary) },
    { type: 'badge', name: '工牌', preview: generateBadgeSVG(brand, primary, svgContent) },
    { type: 'wechat_poster', name: '朋友圈海报', preview: generatePosterSVG(brand, primary) },
    { type: 'wechat_cover', name: '公众号封面', preview: generateWechatCoverSVG(brand, primary) },
    { type: 'store_sign', name: '门店门头', preview: generateStoreSVG(brand, primary, svgContent) },
    { type: 'ppt_template', name: 'PPT首页', preview: generatePPTSVG(brand, primary) },
    { type: 'social_banner', name: '社媒Banner', preview: generateBannerSVG(brand, primary) }
  ]
}

function generateBusinessCardSVG(brand, primary, logoSvg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 200" width="340" height="200">
  <rect width="340" height="200" rx="8" fill="white" stroke="#e0e0e0" stroke-width="1"/>
  <rect width="340" height="60" rx="8 8 0 0" fill="${primary}"/>
  <text x="20" y="38" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="16" font-weight="700" fill="white">${brand.name}</text>
  <text x="20" y="54" font-family="Arial, sans-serif" font-size="9" fill="rgba(255,255,255,0.7)" letter-spacing="2">${brand.nameEn?.toUpperCase() || ''}</text>
  <text x="20" y="95" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="14" font-weight="600" fill="#333">张三</text>
  <text x="20" y="112" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="10" fill="#666">品牌总监</text>
  <line x1="20" y1="122" x2="320" y2="122" stroke="#f0f0f0" stroke-width="1"/>
  <text x="20" y="140" font-family="Arial, sans-serif" font-size="9" fill="#999">📱 138-0000-0000</text>
  <text x="20" y="155" font-family="Arial, sans-serif" font-size="9" fill="#999">✉  contact@company.com</text>
  <text x="20" y="170" font-family="Arial, sans-serif" font-size="9" fill="#999">🌐  www.company.com</text>
  <rect x="250" y="130" width="70" height="50" rx="4" fill="${primary}" opacity="0.08"/>
  <text x="285" y="160" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="900" fill="${primary}">${brand.name.charAt(0)}</text>
</svg>`
}

function generateLetterheadSVG(brand, primary) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 340" width="240" height="340">
  <rect width="240" height="340" fill="white" stroke="#e8e8e8" stroke-width="0.5"/>
  <rect x="0" y="0" width="240" height="50" fill="${primary}"/>
  <text x="20" y="28" font-size="14" font-weight="700" fill="white" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="20" y="42" font-size="8" fill="rgba(255,255,255,0.7)" font-family="Arial" letter-spacing="1">${brand.nameEn?.toUpperCase() || 'BRAND'}</text>
  <rect x="0" y="290" width="240" height="50" fill="#f5f5f5"/>
  <text x="20" y="315" font-size="8" fill="#aaa" font-family="Arial">地址：北京市朝阳区XX路XX号</text>
  <text x="20" y="328" font-size="8" fill="#aaa" font-family="Arial">电话：400-XXX-XXXX  官网：www.company.com</text>
  <line x1="20" y1="70" x2="220" y2="70" stroke="${primary}" stroke-width="1.5"/>
  <text x="20" y="100" font-size="9" fill="#ccc" font-family="Arial">正文内容区域</text>
</svg>`
}

function generateBadgeSVG(brand, primary, logoSvg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 220" width="160" height="220">
  <rect width="160" height="220" rx="8" fill="white" stroke="#e0e0e0" stroke-width="1"/>
  <rect width="160" height="70" rx="8 8 0 0" fill="${primary}"/>
  <circle cx="80" cy="95" r="30" fill="white" stroke="${primary}" stroke-width="2"/>
  <text x="80" y="103" text-anchor="middle" font-size="22" font-weight="900" fill="${primary}" font-family="Arial">${brand.name.charAt(0)}</text>
  <text x="80" y="150" text-anchor="middle" font-size="13" font-weight="700" fill="#333" font-family="'Microsoft YaHei', Arial">张三</text>
  <text x="80" y="167" text-anchor="middle" font-size="10" fill="#888" font-family="'Microsoft YaHei', Arial">品牌设计师</text>
  <line x1="30" y1="178" x2="130" y2="178" stroke="#f0f0f0" stroke-width="1"/>
  <text x="80" y="196" text-anchor="middle" font-size="9" fill="${primary}" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="80" y="210" text-anchor="middle" font-size="7" fill="#aaa" font-family="Arial" letter-spacing="1">${brand.nameEn?.toUpperCase() || 'BRAND'}</text>
</svg>`
}

function generatePosterSVG(brand, primary) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <rect width="200" height="200" fill="${primary}"/>
  <circle cx="150" cy="30" r="60" fill="white" opacity="0.06"/>
  <circle cx="20" cy="180" r="80" fill="white" opacity="0.04"/>
  <text x="20" y="60" font-size="22" font-weight="900" fill="white" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="20" y="82" font-size="10" fill="rgba(255,255,255,0.7)" font-family="Arial" letter-spacing="2">${brand.nameEn?.toUpperCase() || ''}</text>
  <text x="20" y="120" font-size="13" fill="white" font-family="'Microsoft YaHei', Arial">${brand.slogan || '品牌Slogan'}</text>
  <rect x="20" y="155" width="80" height="28" rx="14" fill="white"/>
  <text x="60" y="174" text-anchor="middle" font-size="11" fill="${primary}" font-weight="700" font-family="'Microsoft YaHei', Arial">立即了解</text>
</svg>`
}

function generateWechatCoverSVG(brand, primary) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 150" width="400" height="150">
  <rect width="400" height="150" fill="#1a1a2e"/>
  <rect x="0" y="0" width="400" height="150" fill="${primary}" opacity="0.85"/>
  <text x="30" y="60" font-size="26" font-weight="900" fill="white" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="30" y="85" font-size="13" fill="rgba(255,255,255,0.8)" font-family="'Microsoft YaHei', Arial">${brand.slogan || '专注品质，成就品牌'}</text>
  <text x="30" y="110" font-size="9" fill="rgba(255,255,255,0.5)" font-family="Arial" letter-spacing="3">${brand.nameEn?.toUpperCase() || 'BRAND'}</text>
  <circle cx="350" cy="75" r="45" fill="white" opacity="0.08"/>
  <text x="350" y="85" text-anchor="middle" font-size="32" font-weight="900" fill="white" opacity="0.3" font-family="Arial">${brand.name.charAt(0)}</text>
</svg>`
}

function generateStoreSVG(brand, primary, logoSvg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 180" width="400" height="180">
  <rect width="400" height="180" fill="#2c2c2c"/>
  <rect x="10" y="10" width="380" height="160" rx="4" fill="${primary}"/>
  <rect x="20" y="20" width="360" height="140" rx="2" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
  <text x="200" y="90" text-anchor="middle" font-size="36" font-weight="900" fill="white" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="200" y="118" text-anchor="middle" font-size="14" fill="rgba(255,255,255,0.7)" font-family="Arial" letter-spacing="6">${brand.nameEn?.toUpperCase() || 'BRAND'}</text>
  <text x="200" y="142" text-anchor="middle" font-size="10" fill="rgba(255,255,255,0.5)" font-family="'Microsoft YaHei', Arial">${brand.slogan || ''}</text>
</svg>`
}

function generatePPTSVG(brand, primary) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 225" width="400" height="225">
  <rect width="400" height="225" fill="#fafafa"/>
  <rect x="0" y="0" width="160" height="225" fill="${primary}"/>
  <circle cx="80" cy="80" r="50" fill="white" opacity="0.1"/>
  <text x="80" y="115" text-anchor="middle" font-size="36" font-weight="900" fill="white" opacity="0.6" font-family="Arial">${brand.name.charAt(0)}</text>
  <text x="80" y="170" text-anchor="middle" font-size="10" fill="white" opacity="0.8" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="200" y="90" text-anchor="middle" font-size="20" font-weight="700" fill="#333" font-family="'Microsoft YaHei', Arial">演示文档标题</text>
  <text x="200" y="118" text-anchor="middle" font-size="12" fill="#888" font-family="'Microsoft YaHei', Arial">副标题内容 · 2024年</text>
  <line x1="175" y1="130" x2="225" y2="130" stroke="${primary}" stroke-width="2"/>
  <text x="200" y="155" text-anchor="middle" font-size="9" fill="#aaa" font-family="'Microsoft YaHei', Arial">部门名称 · 汇报人姓名</text>
</svg>`
}

function generateBannerSVG(brand, primary) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" width="400" height="100">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${primary}" stop-opacity="0.7"/>
    </linearGradient>
  </defs>
  <rect width="400" height="100" fill="url(#bg)"/>
  <circle cx="380" cy="10" r="70" fill="white" opacity="0.05"/>
  <text x="30" y="45" font-size="20" font-weight="900" fill="white" font-family="'Microsoft YaHei', Arial">${brand.name}</text>
  <text x="30" y="68" font-size="11" fill="rgba(255,255,255,0.8)" font-family="'Microsoft YaHei', Arial">${brand.slogan || '专注创新，驱动成长'}</text>
  <rect x="295" y="35" width="85" height="30" rx="15" fill="white"/>
  <text x="337" y="55" text-anchor="middle" font-size="11" fill="${primary}" font-weight="700" font-family="'Microsoft YaHei', Arial">了解更多</text>
</svg>`
}

// 下载Logo（获取SVG内容）
router.get('/:id/download', auth, async (req, res) => {
  try {
    const db = await getDB()
    const logo = db.data.logos.find(l => l.id === req.params.id && l.userId === req.user.id)
    if (!logo) return res.status(404).json({ code: 404, message: 'Logo不存在' })

    // 检查用户套餐（免费用户无法下载SVG矢量）
    const user = db.data.users.find(u => u.id === req.user.id)
    if (user.plan === 'free') {
      return res.status(403).json({ code: 403, message: '免费版不支持下载矢量文件，请升级套餐' })
    }

    const { format = 'svg' } = req.query
    res.setHeader('Content-Type', 'image/svg+xml')
    res.setHeader('Content-Disposition', `attachment; filename="${logo.brandId}_logo_${logo.variant}.svg"`)
    res.send(logo.svgContent)
  } catch (err) {
    res.status(500).json({ code: 500, message: '下载失败' })
  }
})

module.exports = router
