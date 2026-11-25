# Build Stage
FROM golang:1.26-alpine AS builder

WORKDIR /app

# Never download a toolchain during the image build: the base image already provides the
# required Go version, and an implicit download made builds fail on restricted networks.
ENV GOTOOLCHAIN=local

# Install build dependencies
RUN apk add --no-cache git tzdata

# Copy go mod files and download dependencies
COPY go.mod go.sum ./
RUN go mod download

# Copy source code
COPY . .

# Build statically linked binary
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o server ./cmd/server

# Final Lightweight Runtime Stage
FROM alpine:3.20

WORKDIR /app

# Install ca-certificates, tzdata (Asia/Jakarta) and su-exec so the entrypoint can drop root.
RUN apk add --no-cache ca-certificates tzdata su-exec \
    && addgroup -S fidelia \
    && adduser -S -G fidelia -h /app fidelia

# Create upload directories and the entrypoint
RUN mkdir -p /app/uploads/attendances \
    && chown -R fidelia:fidelia /app

COPY --from=builder /app/server /app/server
COPY --from=builder /app/migrations /app/migrations
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 8080

# The entrypoint starts as root only long enough to fix the ownership of the uploads volume
# (which Docker creates as root) and then drops to the unprivileged `fidelia` user.
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
