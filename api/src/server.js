import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import { MongoClient } from 'mongodb'
import { config } from './config.js'
import { createApp } from './app.js'
import { createTools } from './tools.js'
import { VectorIndex } from './vectors.js'
import { chat } from './llm.js'
import { embed, entities, verify } from './nlp.js'

const db = mysql.createPool(config.mysql)
const mongoClient = await MongoClient.connect(config.mongoUrl)
const mongo = mongoClient.db('dietitian')
const index = new VectorIndex(await mongo.collection('chunks').find({}).toArray())
console.log(`loaded ${index.size} chunks`)

const app = createApp({ db, mongo, index, chat, entities, verify, tools: createTools({ db, index, embed }),
  webDir: path.join(path.dirname(fileURLToPath(import.meta.url)), '../../web') })
const server = app.listen(config.port, () => console.log(`api on :${config.port}`))
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(async () => { await db.end(); await mongoClient.close(); process.exit(0) }))
