#
#	Application build image
#
FROM node:26.15.1-alpine3.25 AS app-build

COPY . /home/node/build
RUN cd /home/node/build && \
	npm --verbose install ${NPM_ARGS} && \
	npm run build

#
#	Production image
#
FROM node:26.15.1-alpine3.25 AS prod

#
# Arguments
#	@see https://github.com/just-containers/s6-overlay/releases
#	@see https://github.com/tianon/gosu/releases
#
ARG BUILD_DATE
ARG CONTAINER_GROUP='node'
ARG CONTAINER_USER='node'
ARG S6_OVERLAY_VERSION='3.2.3.2'
ARG TARGETPLATFORM
ARG VCS_REF
ARG VCS_SRC
ARG VERSION

#
#	Environment variables
#
ENV APP_VERSION="${VERSION}" \
	CONTAINER_GROUP="${CONTAINER_GROUP:-abc}" \
	CONTAINER_USER="${CONTAINER_USER:-abc}" \
	DOCKER_CONTAINER=true \
	HOME="/root" \
	PS1="\[\e]0;\u@\h: \w\a\]\[\033[01;32m\]\u@\h\[\033[00m\]:\[\033[01;34m\]\w\[\033[00m\]\$ " \
	TCE_FILE="/config/acme.json" \
	TCE_OUTPUT_DIR="/data" \
	TERM="xterm" \
	VISUAL="nano"

#
#	Labels
#	@see https://github.com/opencontainers/image-spec/blob/master/annotations.md
#	@see https://semver.org/
#
LABEL maintainer="Martin Dagarin" \
	org.opencontainers.image.authors="Martin Dagarin" \
	org.opencontainers.image.created=${BUILD_DATE} \
	org.opencontainers.image.description="Traefik certificate extractor" \
	org.opencontainers.image.documentation="" \
	org.opencontainers.image.revision=${VCS_REF} \
	org.opencontainers.image.source=${VCS_SRC} \
	org.opencontainers.image.title="Traefik certificate extractor" \
	org.opencontainers.image.url=""\
	org.opencontainers.image.vendor="Martin Dagarin" \
	org.opencontainers.image.version=${VERSION}

# Install dependencies
RUN apk add --no-cache --virtual .build-dependencies \
			curl \
			tar \
			unzip \
      xz && \
		apk add --no-cache \
			bash \
			ca-certificates \
			coreutils \
			musl \
			openssl \
			shadow \
			sudo \
			tzdata

#
#	s6-overlay setup
# @see https://github.com/just-containers/s6-overlay
#
RUN case ${TARGETPLATFORM} in \
			"linux/amd64") S6_OVERLAY_ARCH='x86_64'  ;; \
			"linux/arm64")  S6_OVERLAY_ARCH='aarch64'  ;; \
			*) S6_OVERLAY_ARCH='x86_64' ;; \
		esac && \
		curl -o /tmp/s6-overlay-noarch.tar.xz -L "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-noarch.tar.xz" && \
		tar -C / -Jxpf /tmp/s6-overlay-noarch.tar.xz && \
		curl -o /tmp/s6-overlay-arch.tar.xz -L "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-${S6_OVERLAY_ARCH}.tar.xz" && \
		tar -C / -Jxpf /tmp/s6-overlay-arch.tar.xz && \
		rm /tmp/s6-overlay-*.tar.xz

# Remove certain build dependencies
RUN apk del .build-dependencies

#
#	Prepare image for app
#
RUN mkdir -p /app /config /data && \
	chown ${CONTAINER_USER}:${CONTAINER_GROUP} /config /data

#
#	Setup application
#

# s6-overlay config
COPY root /

# copy application config files
COPY package.json /app/

# copy compiled application files
COPY --from=app-build /home/node/build/dist /app
RUN cd /app && \
		npm --verbose install --omit=dev ${NPM_ARGS}

ENTRYPOINT ["/init"]
