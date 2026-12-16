#!/usr/bin/env node
import fs from "node:fs"
import { chromium } from "playwright-core"

const exe = chromium.executablePath()
console.log("executablePath:", exe)
console.log("exists:", fs.existsSync(exe))
try {
  const { readdirSync } = fs
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || `${process.env.HOME}/.cache/ms-playwright`
  console.log("cache:", root, readdirSync(root))
} catch (e) {
  console.log("cache read failed:", e.message)
}