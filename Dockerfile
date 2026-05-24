FROM node:20-alpine AS build

RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY patches patches
COPY server/package.json server/package.json

RUN pnpm install --frozen-lockfile --filter server...

COPY . .
RUN pnpm --filter server build

FROM node:20-alpine AS runtime

RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY patches patches
COPY server/package.json server/package.json
RUN pnpm install --frozen-lockfile --prod --filter server...

COPY --from=build /app/server/dist ./dist

EXPOSE 9091
CMD ["node", "dist/index.js"]
