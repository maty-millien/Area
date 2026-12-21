FROM oven/bun:1.4-slim AS server
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY app/package.json app/package.json
COPY server/package.json server/package.json
RUN bun install --frozen-lockfile --production --filter server
COPY server/tsconfig.json server/tsconfig.json
COPY server/src server/src
COPY server/drizzle server/drizzle
COPY shared shared
ENV NODE_ENV=production
EXPOSE 8080
USER bun
WORKDIR /app/server
CMD ["bun", "src/index.ts"]

FROM node:26-trixie-slim AS node-bun
COPY --from=oven/bun:1.4 /usr/local/bin/bun /usr/local/bin/bun
ENV CI=1

FROM node-bun AS app-source
WORKDIR /workspace
COPY package.json bun.lock bunfig.toml ./
COPY app/package.json app/package.json
COPY server/package.json server/package.json
RUN bun install --frozen-lockfile --filter app
COPY app/app.json app/tsconfig.json app/
COPY app/assets app/assets
COPY app/public app/public
COPY app/src app/src
COPY server/src server/src
COPY shared shared

FROM app-source AS web-build
ENV EXPO_PUBLIC_API_URL=same-origin
WORKDIR /workspace/app
RUN bun x --no-install expo export --platform web

FROM caddy:2-alpine AS web
COPY <<'EOF' /etc/caddy/Caddyfile
{$AREA_SITE_ADDRESS::80} {
	encode zstd gzip

	@api path /api /api/* /about.json /openapi /openapi/*
	handle @api {
		reverse_proxy server:8080
	}

	@hashed path /_expo/static/* /assets/*
	header @hashed Cache-Control "public, max-age=31536000, immutable"

	handle {
		root * /srv
		try_files {path} /index.html
		file_server
	}
}
EOF
COPY --from=web-build /workspace/app/dist /srv

FROM node-bun AS android-sdk
ENV ANDROID_HOME=/opt/android-sdk
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="${JAVA_HOME}/bin:${ANDROID_HOME}/cmdline-tools/latest/bin:${PATH}"
COPY --from=eclipse-temurin:17-jdk /opt/java/openjdk /opt/java/openjdk
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates ccache curl unzip \
    && rm -rf /var/lib/apt/lists/*
RUN curl --fail --silent --show-error --location \
      https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip \
      --output /tmp/android-tools.zip \
    && mkdir -p "$ANDROID_HOME/cmdline-tools" \
    && unzip -q /tmp/android-tools.zip -d "$ANDROID_HOME/cmdline-tools" \
    && mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest" \
    && rm /tmp/android-tools.zip \
    && yes | sdkmanager --licenses >/dev/null \
    && sdkmanager "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1"

FROM android-sdk AS apk-build
COPY --from=app-source /workspace /workspace
ARG ANDROID_API_URL=http://localhost:8080
ENV EXPO_PUBLIC_API_URL=${ANDROID_API_URL}
WORKDIR /workspace/app
RUN bun x --no-install expo prebuild --platform android --no-install
WORKDIR /workspace/app/android
ENV CCACHE_DIR=/root/.ccache
ENV CCACHE_MAXSIZE=2G
ENV CCACHE_COMPILERCHECK=string:ndk-27.1.12297006
ENV CMAKE_C_COMPILER_LAUNCHER=ccache
ENV CMAKE_CXX_COMPILER_LAUNCHER=ccache
RUN --mount=type=cache,id=gradle,target=/root/.gradle \
    --mount=type=cache,id=ccache,target=/root/.ccache \
    ./gradlew --no-daemon --parallel --build-cache -Pkotlin.compiler.execution.strategy=in-process \
      "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g" \
      -PreactNativeArchitectures=arm64-v8a :app:assembleRelease \
    && "$ANDROID_HOME/build-tools/37.0.0/apksigner" verify app/build/outputs/apk/release/app-release.apk \
    && ccache --show-stats

FROM busybox:1.38 AS apk
COPY --from=apk-build /workspace/app/android/app/build/outputs/apk/release/app-release.apk /area.apk
CMD ["cp", "/area.apk", "/output/area.apk"]
