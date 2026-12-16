import { PrismaPg } from '@prisma/adapter-pg'
import { config } from './config.js'
import { PrismaClient } from './generated/prisma/client.js'

// Prisma 7 łączy się z bazą przez adapter sterownika (tu pg), a nie przez własny silnik.
const adapter = new PrismaPg({ connectionString: config.databaseUrl })

const prisma = new PrismaClient({ adapter })

export default prisma
