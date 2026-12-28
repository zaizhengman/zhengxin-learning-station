FROM node:26-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production
ENV ZX_HOST=0.0.0.0
ENV ZX_PORT=8788

COPY package.json server.mjs README.md LICENSE NOTICE.md ./
COPY lib ./lib
COPY public ./public
COPY scripts ./scripts

# course/（约 164MB 课件）和 data/（SQLite 数据）通过 volume 挂载，
# 不打进镜像；首次部署前把课件放进 course/。
VOLUME ["/app/course", "/app/data"]
EXPOSE 8788

CMD ["node", "server.mjs"]
