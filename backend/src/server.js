require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const morgan = require('morgan')
const path = require('path')

const app = express()
const PORT = process.env.PORT || 3001

// ── 中间件 ──────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))

const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:5174',
  /\.vercel\.app$/,    // 允许所有 vercel.app 子域名
].filter(Boolean)

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true)
    const allowed = allowedOrigins.some(o =>
      typeof o === 'string' ? o === origin : o.test(origin)
    )
    callback(null, allowed)
  },
  credentials: true
}))

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// 静态文件
app.use('/uploads', express.static(path.join(__dirname, '../uploads')))

// ── 路由 ─────────────────────────────────────────────────
app.use('/api/users', require('./routes/users'))
app.use('/api/brands', require('./routes/brands'))
app.use('/api/logos', require('./routes/logos'))
app.use('/api/vi', require('./routes/vi'))
app.use('/api/orders', require('./routes/orders'))

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ code: 200, message: 'BrandAI API 运行正常', time: new Date().toISOString(), version: '1.0.0-mvp', env: process.env.NODE_ENV })
})

// ── 错误处理 ──────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('未处理错误:', err)
  res.status(500).json({ code: 500, message: '服务器内部错误' })
})

app.use((req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在' })
})

// ── 启动 ─────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 BrandAI 后端启动成功`)
  console.log(`   地址: http://0.0.0.0:${PORT}`)
  console.log(`   环境: ${process.env.NODE_ENV}`)
  console.log(`   健康检查: /api/health\n`)
})

module.exports = app
