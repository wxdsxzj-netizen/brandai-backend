const express = require('express')
const { getDB, createDoc } = require('../models/db')
const { auth } = require('../middleware/auth')
const { analyzeBrand } = require('../services/aiService')
const { generateLogoSVGs, saveLogoFile } = require('../services/logoService')

const router = express.Router()

// 创建品牌项目
router.post('/', auth, async (req, res) => {
  try {
    const { name, nameEn, industry, slogan, style, colors, tabooElements, description, competitors } = req.body
    if (!name || !industry || !style || !description) {
      return res.status(400).json({ code: 400, message: '品牌名称、行业、风格、描述为必填项' })
    }

    const db = await getDB()
    const user = db.data.users.find(u => u.id === req.user.id)

    // 免费用户配额检查
    if (user.plan === 'free' && (user.usedLogoCount || 0) >= (user.logoQuota || 3)) {
      return res.status(403).json({ code: 403, message: '免费次数已用完，请升级套餐继续使用' })
    }

    // 创建品牌记录
    const brand = createDoc('brands', {
      userId: req.user.id,
      name, nameEn: nameEn || '', industry, slogan: slogan || '',
      style, colors: colors || '', tabooElements: tabooElements || '',
      description, competitors: competitors || '',
      status: 'analyzing', // analyzing | logo_selecting | vi_generating | completed
      analysis: null,
      selectedLogoId: null,
      viSystemId: null,
      brochureId: null
    })

    db.data.brands.push(brand)
    // 扣除配额
    const uIdx = db.data.users.findIndex(u => u.id === req.user.id)
    db.data.users[uIdx].usedLogoCount = (db.data.users[uIdx].usedLogoCount || 0) + 1
    await db.write()

    // 异步执行AI分析（不阻塞响应）
    analyzeBrandAsync(brand.id, { name, nameEn, industry, slogan, style, colors, tabooElements, description, competitors })

    res.json({ code: 200, message: '品牌项目已创建，AI正在分析中...', data: { brandId: brand.id } })
  } catch (err) {
    console.error('创建品牌错误:', err)
    res.status(500).json({ code: 500, message: '创建失败，请重试' })
  }
})

// 后台异步：品牌分析 + Logo生成
async function analyzeBrandAsync(brandId, brandInfo) {
  try {
    const db = await getDB()
    const idx = db.data.brands.findIndex(b => b.id === brandId)
    if (idx === -1) return

    // Step 1: AI分析
    let analysis
    try {
      analysis = await analyzeBrand(brandInfo)
    } catch (e) {
      // API失败时用默认方案
      analysis = getFallbackAnalysis(brandInfo)
    }
    db.data.brands[idx].analysis = analysis
    db.data.brands[idx].status = 'logo_generating'
    await db.write()

    // Step 2: 生成Logo SVG方案
    const logos = await generateLogoSVGs(brandInfo, analysis)
    for (const logo of logos) {
      const filename = `logo_${brandId}_${logo.variant}.svg`
      const filePath = await saveLogoFile(logo.svgContent, filename)
      const logoDoc = createDoc('logos', {
        brandId,
        userId: brandInfo.userId || db.data.brands[idx].userId,
        variant: logo.variant,
        shape: logo.shape,
        layout: logo.layout,
        description: logo.description,
        svgContent: logo.svgContent,
        filePath,
        isSelected: false,
        isFavorited: false
      })
      db.data.logos.push(logoDoc)
    }

    db.data.brands[idx].status = 'logo_selecting'
    db.data.brands[idx].updatedAt = new Date().toISOString()
    await db.write()
  } catch (err) {
    console.error('异步品牌分析错误:', err)
    const db = await getDB()
    const idx = db.data.brands.findIndex(b => b.id === brandId)
    if (idx !== -1) {
      db.data.brands[idx].status = 'error'
      await db.write()
    }
  }
}

function getFallbackAnalysis(brandInfo) {
  return {
    brandPersonality: `${brandInfo.name}是一个专注于${brandInfo.industry}领域的专业品牌，致力于为客户提供优质的产品和服务。`,
    targetAudience: '25-45岁的商业用户',
    colorScheme: {
      primary: '#1a73e8', secondary: '#34a853', accent: '#fbbc04',
      neutral: '#f8f9fa', background: '#ffffff',
      rationale: '蓝色传递专业与信赖，绿色代表成长与活力'
    },
    typography: {
      displayFont: '思源黑体', bodyFont: '苹方', enFont: 'Inter', rationale: '现代清晰，适合科技感品牌'
    },
    logoPrompts: [
      { style: '现代简约', prompt: `minimal logo for ${brandInfo.name}, ${brandInfo.industry} company, professional, clean`, description: '极简现代风格' },
      { style: '科技感', prompt: `tech logo ${brandInfo.name}, geometric, blue gradient, modern`, description: '科技感几何风格' },
      { style: '商务稳重', prompt: `corporate logo ${brandInfo.name}, trustworthy, professional`, description: '商务稳重风格' }
    ],
    brandKeywords: ['专业', '可信赖', '创新', '高效', '卓越'],
    differentiationPoints: '注重细节，以用户体验为核心差异化',
    industryInsights: `${brandInfo.industry}行业普遍使用专业色彩体系，建议保持视觉统一性`
  }
}

// 获取品牌列表
router.get('/', auth, async (req, res) => {
  try {
    const db = await getDB()
    const brands = db.data.brands
      .filter(b => b.userId === req.user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    res.json({ code: 200, data: brands })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

// 获取单个品牌详情
router.get('/:id', auth, async (req, res) => {
  try {
    const db = await getDB()
    const brand = db.data.brands.find(b => b.id === req.params.id && b.userId === req.user.id)
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' })

    const logos = db.data.logos.filter(l => l.brandId === req.params.id)
    const viSystem = db.data.viSystems.find(v => v.brandId === req.params.id)
    const brochure = db.data.brochures.find(b => b.brandId === req.params.id)

    res.json({ code: 200, data: { ...brand, logos, viSystem, brochure } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

// 删除品牌
router.delete('/:id', auth, async (req, res) => {
  try {
    const db = await getDB()
    const idx = db.data.brands.findIndex(b => b.id === req.params.id && b.userId === req.user.id)
    if (idx === -1) return res.status(404).json({ code: 404, message: '品牌不存在' })
    db.data.brands.splice(idx, 1)
    // 清理关联数据
    db.data.logos = db.data.logos.filter(l => l.brandId !== req.params.id)
    db.data.viSystems = db.data.viSystems.filter(v => v.brandId !== req.params.id)
    db.data.brochures = db.data.brochures.filter(b => b.brandId !== req.params.id)
    await db.write()
    res.json({ code: 200, message: '删除成功' })
  } catch (err) {
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

module.exports = router
