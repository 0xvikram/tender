import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { app } from './app.ts'

// Local dev only: log each request. The Vercel entry serves `app` without this.
const dev = new Hono()
dev.use('*', logger())
dev.route('/', app)

const port = Number(process.env.PORT ?? 8787)
serve({ fetch: dev.fetch, port }, () => console.log(`tender api on http://localhost:${port}/api/health`))
