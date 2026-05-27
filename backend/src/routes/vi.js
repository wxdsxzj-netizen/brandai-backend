const express = require('express')
const { getDB } = require('../models/db')
const { auth } = require('../middleware/auth')
const { generateBrochureContent } = require('../services/aiService')

const router = express.Router()

// ==================== VI系统 ====================

// 获取VI系统
router.get('/brand/:brandId', auth, async (req, res) => {
  try {
    const db = await getDB()
    const brand = db.data.brands.find(b => b.id === req.params.brandId && b.userId === req.user.id)
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' })

    const vi = db.data.viSystems.find(v => v.brandId === req.params.brandId)
    if (!vi) {
      return res.json({ code: 200, data: null, message: brand.status === 'vi_generating' ? '正在生成中...' : 'VI系统尚未生成' })
    }
    res.json({ code: 200, data: vi })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

// 触发样册生成
router.post('/brand/:brandId/brochure', auth, async (req, res) => {
  try {
    const db = await getDB()
    const brand = db.data.brands.find(b => b.id === req.params.brandId && b.userId === req.user.id)
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' })
    if (brand.status !== 'completed') return res.status(400).json({ code: 400, message: '请先完成Logo选定和VI生成' })

    // 检查套餐
    const user = db.data.users.find(u => u.id === req.user.id)
    if (user.plan === 'free') return res.status(403).json({ code: 403, message: '样册生成需要升级套餐' })

    const existingBrochure = db.data.brochures.find(b => b.brandId === req.params.brandId)
    if (existingBrochure) return res.json({ code: 200, message: '样册已存在', data: existingBrochure })

    generateBrochureAsync(brand)
    res.json({ code: 200, message: '样册正在生成中，请稍后查看...' })
  } catch (err) {
    res.status(500).json({ code: 500, message: '操作失败' })
  }
})

async function generateBrochureAsync(brand) {
  try {
    const db = await getDB()
    const vi = db.data.viSystems.find(v => v.brandId === brand.id)

    let content
    try {
      content = await generateBrochureContent(brand, vi || {})
    } catch (e) {
      content = getDefaultBrochure(brand)
    }

    const { v4: uuidv4 } = require('uuid')
    const brochure = {
      id: uuidv4(),
      brandId: brand.id,
      userId: brand.userId,
      pages: content.pages,
      status: 'completed',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    db.data.brochures.push(brochure)
    const brandIdx = db.data.brands.findIndex(b => b.id === brand.id)
    if (brandIdx !== -1) {
      db.data.brands[brandIdx].brochureId = brochure.id
      db.data.brands[brandIdx].updatedAt = new Date().toISOString()
    }
    await db.write()
  } catch (err) {
    console.error('样册生成错误:', err)
  }
}

function getDefaultBrochure(brand) {
  return {
    pages: [
      { pageNum: 1, type: 'cover', title: brand.name, subtitle: brand.slogan || '专注创新，成就品牌', tagline: '让品牌价值被更多人看见' },
      { pageNum: 2, type: 'about', title: '关于我们', content: `${brand.name}专注于${brand.industry}领域，秉持专业、创新、务实的经营理念，致力于为客户提供卓越的产品和服务体验。自成立以来，我们始终坚守品质，赢得了广泛客户的信赖与好评。`, highlights: ['专业团队', '品质保障', '用心服务'] },
      { pageNum: 3, type: 'culture', title: '企业文化', mission: '让每个品牌都拥有世界级的视觉表达', vision: '成为行业内最受信赖的品牌服务伙伴', values: ['诚信为本', '创新驱动', '客户至上'] },
      { pageNum: 4, type: 'service', title: '核心服务', items: [{ name: '品牌策划', desc: '深度挖掘品牌价值，制定品牌战略' }, { name: '视觉设计', desc: '专业VI设计，打造统一品牌形象' }, { name: '营销推广', desc: '全渠道营销解决方案，提升品牌影响力' }] },
      { pageNum: 5, type: 'advantage', title: '核心优势', items: [{ icon: '⚡', title: '响应迅速', desc: '24小时快速响应' }, { icon: '🎯', title: '精准定位', desc: '深度行业洞察' }, { icon: '💡', title: '创新思维', desc: '持续突破创新' }, { icon: '🤝', title: '长期陪伴', desc: '全程跟踪服务' }] },
      { pageNum: 6, type: 'product', title: '产品展示', intro: '我们提供全方位的产品和服务解决方案', items: [{ name: '产品A', desc: '核心产品描述，解决用户痛点' }, { name: '产品B', desc: '升级版产品，更强大的功能体验' }] },
      { pageNum: 7, type: 'process', title: '服务流程', steps: [{ step: '01', title: '需求沟通', desc: '深度了解您的品牌需求' }, { step: '02', title: '方案定制', desc: '量身打造专属解决方案' }, { step: '03', title: '执行落地', desc: '专业团队全力执行' }, { step: '04', title: '持续优化', desc: '数据驱动，持续改进' }] },
      { pageNum: 8, type: 'cases', title: '合作案例', intro: '我们已服务众多知名企业，助力品牌腾飞', cases: [{ name: '案例A', desc: '某行业头部客户，实现品牌全面升级' }, { name: '案例B', desc: '初创企业快速建立品牌认知' }, { name: '案例C', desc: '传统企业成功数字化转型' }] },
      { pageNum: 9, type: 'team', title: '核心团队', intro: '汇聚行业精英，共同打造卓越品牌', members: [{ role: '创始人/CEO', desc: '10年+行业经验，深厚品牌战略背景' }, { role: '创意总监', desc: '国际知名设计院校背景，获多项设计大奖' }, { role: '技术负责人', desc: '15年研发经验，精通AI与设计技术' }] },
      { pageNum: 10, type: 'data', title: '数据说话', stats: [{ number: '500+', label: '服务客户' }, { number: '98%', label: '客户满意度' }, { number: '6年+', label: '行业深耕' }, { number: '24h', label: '快速响应' }] },
      { pageNum: 11, type: 'coop', title: '合作伙伴', intro: '与各行业领军企业建立深度战略合作', partners: ['合作伙伴A', '合作伙伴B', '合作伙伴C', '合作伙伴D', '合作伙伴E', '合作伙伴F'] },
      { pageNum: 12, type: 'contact', title: '联系我们', phone: '400-XXX-XXXX', email: `contact@${brand.nameEn || 'company'}.com`, address: '请填写公司详细地址', wechat: brand.name, cta: '期待与您携手共创辉煌' }
    ]
  }
}

// 获取样册
router.get('/brochure/brand/:brandId', auth, async (req, res) => {
  try {
    const db = await getDB()
    const brand = db.data.brands.find(b => b.id === req.params.brandId && b.userId === req.user.id)
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' })

    const brochure = db.data.brochures.find(b => b.brandId === req.params.brandId)
    res.json({ code: 200, data: brochure || null })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

module.exports = router
