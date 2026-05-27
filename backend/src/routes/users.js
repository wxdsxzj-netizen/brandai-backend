const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { v4: uuidv4 } = require('uuid')
const { getDB, createDoc } = require('../models/db')
const { auth } = require('../middleware/auth')

const router = express.Router()

// 注册
router.post('/register', async (req, res) => {
  try {
    const { phone, password, nickname } = req.body
    if (!phone || !password) return res.status(400).json({ code: 400, message: '手机号和密码不能为空' })
    if (!/^1[3-9]\d{9}$/.test(phone)) return res.status(400).json({ code: 400, message: '手机号格式不正确' })
    if (password.length < 6) return res.status(400).json({ code: 400, message: '密码至少6位' })

    const db = await getDB()
    const exists = db.data.users.find(u => u.phone === phone)
    if (exists) return res.status(409).json({ code: 409, message: '该手机号已注册' })

    const hashedPassword = await bcrypt.hash(password, 10)
    const user = createDoc('users', {
      phone,
      password: hashedPassword,
      nickname: nickname || `用户${phone.slice(-4)}`,
      avatar: null,
      plan: 'free', // free | basic | monthly | yearly
      planExpiredAt: null,
      logoQuota: 3, // 免费3次
      usedLogoCount: 0,
      totalBrands: 0
    })

    db.data.users.push(user)
    await db.write()

    const token = jwt.sign({ id: user.id, phone: user.phone }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN })
    const { password: _, ...userInfo } = user
    res.json({ code: 200, message: '注册成功', data: { token, user: userInfo } })
  } catch (err) {
    console.error('注册错误:', err)
    res.status(500).json({ code: 500, message: '服务器错误' })
  }
})

// 登录
router.post('/login', async (req, res) => {
  try {
    const { phone, password } = req.body
    if (!phone || !password) return res.status(400).json({ code: 400, message: '手机号和密码不能为空' })

    const db = await getDB()
    const user = db.data.users.find(u => u.phone === phone)
    if (!user) return res.status(401).json({ code: 401, message: '手机号或密码错误' })

    const valid = await bcrypt.compare(password, user.password)
    if (!valid) return res.status(401).json({ code: 401, message: '手机号或密码错误' })

    const token = jwt.sign({ id: user.id, phone: user.phone }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN })
    const { password: _, ...userInfo } = user
    res.json({ code: 200, message: '登录成功', data: { token, user: userInfo } })
  } catch (err) {
    res.status(500).json({ code: 500, message: '服务器错误' })
  }
})

// 获取当前用户信息
router.get('/me', auth, async (req, res) => {
  try {
    const db = await getDB()
    const user = db.data.users.find(u => u.id === req.user.id)
    if (!user) return res.status(404).json({ code: 404, message: '用户不存在' })
    const { password: _, ...userInfo } = user
    res.json({ code: 200, data: userInfo })
  } catch (err) {
    res.status(500).json({ code: 500, message: '服务器错误' })
  }
})

// 更新用户信息
router.put('/me', auth, async (req, res) => {
  try {
    const { nickname, avatar } = req.body
    const db = await getDB()
    const idx = db.data.users.findIndex(u => u.id === req.user.id)
    if (idx === -1) return res.status(404).json({ code: 404, message: '用户不存在' })

    if (nickname) db.data.users[idx].nickname = nickname
    if (avatar) db.data.users[idx].avatar = avatar
    db.data.users[idx].updatedAt = new Date().toISOString()
    await db.write()

    const { password: _, ...userInfo } = db.data.users[idx]
    res.json({ code: 200, message: '更新成功', data: userInfo })
  } catch (err) {
    res.status(500).json({ code: 500, message: '服务器错误' })
  }
})

// 修改密码
router.put('/password', auth, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body
    if (!oldPassword || !newPassword) return res.status(400).json({ code: 400, message: '参数不完整' })
    if (newPassword.length < 6) return res.status(400).json({ code: 400, message: '新密码至少6位' })

    const db = await getDB()
    const idx = db.data.users.findIndex(u => u.id === req.user.id)
    const valid = await bcrypt.compare(oldPassword, db.data.users[idx].password)
    if (!valid) return res.status(401).json({ code: 401, message: '原密码错误' })

    db.data.users[idx].password = await bcrypt.hash(newPassword, 10)
    db.data.users[idx].updatedAt = new Date().toISOString()
    await db.write()
    res.json({ code: 200, message: '密码修改成功' })
  } catch (err) {
    res.status(500).json({ code: 500, message: '服务器错误' })
  }
})

// 获取工作台统计
router.get('/dashboard', auth, async (req, res) => {
  try {
    const db = await getDB()
    const userId = req.user.id
    const brands = db.data.brands.filter(b => b.userId === userId)
    const logos = db.data.logos.filter(l => l.userId === userId)
    const orders = db.data.orders.filter(o => o.userId === userId)
    const user = db.data.users.find(u => u.id === userId)
    const { password: _, ...userInfo } = user
    res.json({
      code: 200, data: {
        user: userInfo,
        stats: {
          totalBrands: brands.length,
          totalLogos: logos.length,
          totalOrders: orders.filter(o => o.status === 'paid').length,
          remainingQuota: Math.max(0, (user.logoQuota || 3) - (user.usedLogoCount || 0))
        },
        recentBrands: brands.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)
      }
    })
  } catch (err) {
    res.status(500).json({ code: 500, message: '服务器错误' })
  }
})

module.exports = router
