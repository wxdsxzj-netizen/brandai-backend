const { Low } = require('lowdb')
const { JSONFile } = require('lowdb/node')
const path = require('path')
const { v4: uuidv4 } = require('uuid')

const dbPath = path.join(__dirname, '../../data/db.json')
const adapter = new JSONFile(dbPath)

const defaultData = {
  users: [],
  brands: [],
  logos: [],
  viSystems: [],
  brochures: [],
  orders: [],
  certificates: []
}

let db
async function getDB() {
  if (!db) {
    db = new Low(adapter, defaultData)
    await db.read()
    // 确保所有集合存在
    for (const key of Object.keys(defaultData)) {
      if (!db.data[key]) db.data[key] = []
    }
    await db.write()
  }
  return db
}

// 通用CRUD辅助
const createDoc = (collection, data) => ({
  id: uuidv4(),
  ...data,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
})

module.exports = { getDB, createDoc }
