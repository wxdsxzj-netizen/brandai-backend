const { v4: uuidv4 } = require('uuid')
const path = require('path')
const fs = require('fs').promises

/**
 * 基于品牌分析结果生成SVG Logo方案
 * MVP阶段：用算法生成矢量图形组合，后期替换为Stable Diffusion
 */
async function generateLogoSVGs(brandInfo, analysisResult) {
  const { name, nameEn, style } = brandInfo
  const { colorScheme, brandKeywords } = analysisResult
  const displayName = nameEn || name

  const configs = [
    { variant: 'A', shape: 'hexagon', layout: 'horizontal' },
    { variant: 'B', shape: 'circle', layout: 'stacked' },
    { variant: 'C', shape: 'square', layout: 'horizontal' },
    { variant: 'D', shape: 'abstract', layout: 'icon-only' },
    { variant: 'E', shape: 'lettermark', layout: 'horizontal' },
    { variant: 'F', shape: 'badge', layout: 'stacked' }
  ]

  const logos = configs.map(cfg => {
    const svg = buildLogoSVG(name, displayName, colorScheme, cfg, style)
    return {
      id: uuidv4(),
      variant: cfg.variant,
      shape: cfg.shape,
      layout: cfg.layout,
      svgContent: svg,
      description: getVariantDesc(cfg, colorScheme)
    }
  })

  return logos
}

function buildLogoSVG(name, nameEn, colors, cfg, style) {
  const primary = colors.primary || '#1a73e8'
  const secondary = colors.secondary || '#34a853'
  const accent = colors.accent || '#fbbc04'
  const initial = name.charAt(0)
  const initials = name.length >= 2 ? name.charAt(0) + name.charAt(1) : name.charAt(0)

  if (cfg.variant === 'A') {
    // 六边形图标 + 横排文字
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80" width="320" height="80">
  <defs>
    <linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
  </defs>
  <polygon points="40,8 68,24 68,56 40,72 12,56 12,24" fill="url(#g1)"/>
  <text x="40" y="46" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="white">${initial}</text>
  <text x="85" y="38" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="22" font-weight="700" fill="${primary}">${name}</text>
  <text x="85" y="58" font-family="Arial, sans-serif" font-size="11" font-weight="400" fill="#888" letter-spacing="3">${nameEn.toUpperCase()}</text>
</svg>`
  }

  if (cfg.variant === 'B') {
    // 圆形 + 竖排文字
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130" width="120" height="130">
  <circle cx="60" cy="50" r="44" fill="${primary}"/>
  <circle cx="60" cy="50" r="38" fill="none" stroke="white" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="60" y="58" text-anchor="middle" font-family="Arial, sans-serif" font-size="32" font-weight="700" fill="white">${initials}</text>
  <text x="60" y="108" text-anchor="middle" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="16" font-weight="700" fill="${primary}">${name}</text>
  <text x="60" y="124" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" fill="#aaa" letter-spacing="2">${nameEn.toUpperCase()}</text>
</svg>`
  }

  if (cfg.variant === 'C') {
    // 圆角方形 + 横排
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80" width="300" height="80">
  <rect x="8" y="8" width="64" height="64" rx="16" fill="${primary}"/>
  <rect x="14" y="14" width="52" height="52" rx="12" fill="none" stroke="white" stroke-width="1.5" stroke-opacity="0.4"/>
  <text x="40" y="48" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="900" fill="white">${initial}</text>
  <rect x="84" y="30" width="3" height="20" rx="1.5" fill="${accent}"/>
  <text x="96" y="36" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="20" font-weight="700" fill="#222">${name}</text>
  <text x="96" y="56" font-family="Arial, sans-serif" font-size="10" fill="#999" letter-spacing="2.5">${nameEn.toUpperCase()}</text>
</svg>`
  }

  if (cfg.variant === 'D') {
    // 抽象几何图标
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 80" width="280" height="80">
  <defs>
    <linearGradient id="g4" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect x="8" y="20" width="44" height="44" rx="22" fill="${primary}" opacity="0.15"/>
  <rect x="20" y="20" width="44" height="44" rx="22" fill="${secondary}" opacity="0.2"/>
  <rect x="14" y="28" width="44" height="28" rx="8" fill="url(#g4)"/>
  <text x="36" y="47" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="900" fill="white">${initial}</text>
  <text x="72" y="38" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="20" font-weight="700" fill="#1a1a1a">${name}</text>
  <text x="72" y="57" font-family="Arial, sans-serif" font-size="9" fill="#bbb" letter-spacing="3">${nameEn.toUpperCase()}</text>
</svg>`
  }

  if (cfg.variant === 'E') {
    // 字母标志 + 极简
    const twoLetters = (nameEn.length >= 2 ? nameEn.substring(0, 2) : nameEn + nameEn).toUpperCase()
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 80" width="260" height="80">
  <rect x="8" y="12" width="56" height="56" rx="4" fill="none" stroke="${primary}" stroke-width="2.5"/>
  <text x="36" y="51" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="900" fill="${primary}">${twoLetters}</text>
  <line x1="76" y1="20" x2="76" y2="60" stroke="#e0e0e0" stroke-width="1"/>
  <text x="88" y="36" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="18" font-weight="600" fill="#1a1a1a">${name}</text>
  <text x="88" y="55" font-family="Arial, sans-serif" font-size="10" fill="#aaa" letter-spacing="1.5">${nameEn.toUpperCase()}</text>
</svg>`
  }

  if (cfg.variant === 'F') {
    // 徽章风格 竖排
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <linearGradient id="g6" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
  </defs>
  <path d="M60,4 L110,28 L110,80 Q110,120 60,136 Q10,120 10,80 L10,28 Z" fill="url(#g6)"/>
  <path d="M60,12 L104,34 L104,80 Q104,114 60,128 Q16,114 16,80 L16,34 Z" fill="none" stroke="white" stroke-width="1" stroke-opacity="0.3"/>
  <text x="60" y="72" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="900" fill="white">${initials}</text>
  <text x="60" y="118" text-anchor="middle" font-family="'Microsoft YaHei', Arial, sans-serif" font-size="13" font-weight="700" fill="${primary}">${name}</text>
</svg>`
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80"><text x="10" y="50" font-size="20">${name}</text></svg>`
}

function getVariantDesc(cfg, colors) {
  const descs = {
    'A': '六边形渐变图标 · 专业现代感',
    'B': '圆形经典徽标 · 稳重信赖感',
    'C': '圆角方块图标 · 科技简约感',
    'D': '几何叠层图形 · 创新活力感',
    'E': '字母组合标志 · 极简国际感',
    'F': '盾形徽章风格 · 权威正式感'
  }
  return descs[cfg.variant] || '自定义风格'
}

/**
 * 保存Logo SVG到文件系统
 */
async function saveLogoFile(svgContent, filename) {
  const uploadsDir = path.join(__dirname, '../../uploads/logos')
  await fs.mkdir(uploadsDir, { recursive: true })
  const filePath = path.join(uploadsDir, filename)
  await fs.writeFile(filePath, svgContent, 'utf8')
  return `/uploads/logos/${filename}`
}

/**
 * 生成Logo的多版本（横版、竖版、方形icon、单色版）
 */
function generateLogoVariants(svgContent, colors) {
  return {
    horizontal: svgContent,
    // 单色版：替换为黑色
    monochrome: svgContent.replace(/fill="[^"]+"/g, 'fill="black"').replace(/stop-color="[^"]+"/g, 'stop-color="black"'),
    // 白色版：替换为白色
    white: svgContent.replace(/fill="[^"]+"/g, 'fill="white"').replace(/stop-color="[^"]+"/g, 'stop-color="white"'),
  }
}

module.exports = { generateLogoSVGs, saveLogoFile, generateLogoVariants }
