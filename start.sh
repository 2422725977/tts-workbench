#!/usr/bin/env bash
# 一键启动 TTS 工作台：自动装依赖、生成 .env.local、起服务
set -euo pipefail
cd "$(dirname "$0")"

echo "==> TTS 工作台 一键启动"

# 1. Node 检查
if ! command -v node >/dev/null 2>&1; then
  echo "!! 未找到 node，请先安装 Node.js 20+（https://nodejs.org）" >&2
  exit 1
fi
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "!! 需要 Node.js 20+，当前 $(node -v)" >&2
  exit 1
fi

# 2. 依赖
if [ ! -d node_modules ]; then
  echo "==> 安装依赖（首次较慢，使用国内镜像）..."
  npm install --registry=https://registry.npmmirror.com
fi

# 3. 环境变量
if [ ! -f .env.local ]; then
  echo "==> 未发现 .env.local，从模板生成..."
  cp .env.example .env.local
  # 生成随机 SESSION_SECRET
  SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  if sed --version >/dev/null 2>&1; then
    sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=${SECRET}|" .env.local
  else
    sed -i '' "s|^SESSION_SECRET=.*|SESSION_SECRET=${SECRET}|" .env.local
  fi
  echo ""
  echo "  已生成 .env.local，请编辑填入："
  echo "    - ADMIN_PASSWORD（控制台登录密码，务必修改）"
  echo "    - 供应商密钥（FISH_API_KEY 等，或启动后在控制台在线填）"
  echo ""
fi

# 4. 启动
PORT="${PORT:-3000}"
echo "==> 启动服务：http://localhost:${PORT}  控制台 /admin  批量 /batch"
echo "    （生产模式请先 npm run build，再 npm start）"
PORT="$PORT" npm run dev
