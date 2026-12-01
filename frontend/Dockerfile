# Build Stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package descriptors
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Pass VITE_API_URL during build (default relative /api/v1 so nginx reverse proxy handles it)
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL

# Build frontend production bundle
RUN npm run build

# Runtime Stage with Nginx (unprivileged)
FROM nginx:1.27-alpine

# Main config moves pid/temp paths to /tmp so the worker can run as a non-root user,
# and the server block listens on 8080 instead of the privileged port 80.
COPY --chmod=644 nginx.main.conf /etc/nginx/nginx.conf
COPY --chmod=644 nginx.conf /etc/nginx/conf.d/default.conf

# Copy built assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# The nginx user already exists in the official image; make sure it can read the site and
# write everywhere nginx needs at runtime.
RUN chown -R nginx:nginx /usr/share/nginx/html \
    && mkdir -p /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp \
    && chown -R nginx:nginx /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp \
    && chown -R nginx:nginx /var/cache/nginx

USER nginx

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
