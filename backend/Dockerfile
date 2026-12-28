# Multi-stage production build for SuperAdmin Backend
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package manifests and tsconfig
COPY package*.json tsconfig.json ./

# Install all dependencies (including devDependencies required for compilation)
RUN npm ci

# Copy source code
COPY src/ ./src/

# Compile TypeScript to dist/
RUN npm run build

# Production Runner
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

# Copy package manifests
COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev

# Copy compiled JavaScript output from builder
COPY --from=builder /app/dist ./dist

# Expose backend port (standard 5000 for ECS task and ALB target group)
EXPOSE 5000

# Start server
CMD ["node", "dist/server.js"]
