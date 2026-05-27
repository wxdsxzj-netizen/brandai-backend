const express = require('express')
const { getDB, createDoc } = require('../models/db')
const { auth } = require('../middleware/auth')

const router = express.Router()

const PLANS = {
  basic: { name: '单次套餐', price: 9900, desc: '单品牌全套Logo+基础VI', logoQuota: 999, duration: null },
  monthly: { name: '月度会员', price: 19900, desc: '无限Logo、全套VI、样册、无水印商用', logoQuota: 9999, duration: 30 },
  yearly: { name: '年度会员', price: 169900, desc: '低价畅用+优先算力+高清源文件打包', logoQuota: 99999, duration: 365 }
}

// 获取套餐列表
router.get('/plans', (req, res) => {
  res.json({ code: 200, data: PLANS })
})

// 创建订单（MVP直接模拟支付成功，后期接微信/支付宝）
router.post('/create', auth, async (req, res) => {
  try {
    const { planKey, brandId } = req.body
    if (!PLANS[planKey]) return res.status(400).json({ code: 400, message: '套餐不存在' })

    const plan = PLANS[planKey]
    const db = await getDB()

    const order = createDoc('orders', {
      userId: req.user.id,
      brandId: brandId || null,
      planKey,
      planName: plan.name,
      amount: plan.price,
      status: 'pending', // pending | paid | cancelled | refunded
      payMethod: null
    })

    db.data.orders.push(order)
    await db.write()

    res.json({ code: 200, message: '订单创建成功', data: { orderId: order.id, amount: plan.price, planName: plan.name } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '创建订单失败' })
  }
})

// 模拟支付成功回调（MVP调试用，生产环境替换为真实支付回调）
router.post('/pay/:orderId', auth, async (req, res) => {
  try {
    const db = await getDB()
    const orderIdx = db.data.orders.findIndex(o => o.id === req.params.orderId && o.userId === req.user.id)
    if (orderIdx === -1) return res.status(404).json({ code: 404, message: '订单不存在' })

    const order = db.data.orders[orderIdx]
    if (order.status === 'paid') return res.status(400).json({ code: 400, message: '订单已支付' })

    // 更新订单状态
    db.data.orders[orderIdx].status = 'paid'
    db.data.orders[orderIdx].payMethod = req.body.payMethod || 'wechat'
    db.data.orders[orderIdx].paidAt = new Date().toISOString()
    db.data.orders[orderIdx].updatedAt = new Date().toISOString()

    // 更新用户套餐
    const plan = PLANS[order.planKey]
    const userIdx = db.data.users.findIndex(u => u.id === req.user.id)
    db.data.users[userIdx].plan = order.planKey
    db.data.users[userIdx].logoQuota = plan.logoQuota
    db.data.users[userIdx].usedLogoCount = 0
    if (plan.duration) {
      const expiry = new Date()
      expiry.setDate(expiry.getDate() + plan.duration)
      db.data.users[userIdx].planExpiredAt = expiry.toISOString()
    }
    db.data.users[userIdx].updatedAt = new Date().toISOString()

    // 生成版权证书
    const { v4: uuidv4 } = require('uuid')
    const cert = {
      id: uuidv4(),
      userId: req.user.id,
      orderId: order.id,
      brandId: order.brandId,
      certNo: `BRANDAI-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
      issuedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    }
    db.data.certificates.push(cert)
    await db.write()

    res.json({ code: 200, message: '支付成功，套餐已生效', data: { orderId: order.id, certNo: cert.certNo } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '支付处理失败' })
  }
})

// 获取我的订单
router.get('/mine', auth, async (req, res) => {
  try {
    const db = await getDB()
    const orders = db.data.orders
      .filter(o => o.userId === req.user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    res.json({ code: 200, data: orders })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

// 获取版权证书
router.get('/certificates', auth, async (req, res) => {
  try {
    const db = await getDB()
    const certs = db.data.certificates.filter(c => c.userId === req.user.id)
    res.json({ code: 200, data: certs })
  } catch (err) {
    res.status(500).json({ code: 500, message: '获取失败' })
  }
})

module.exports = router
