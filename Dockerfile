# Sandbox image for the TRP2 Week 2 delivery harness.
#   docker build --platform linux/amd64 -t trp2-harness .
#   docker run --init -p 8080:8080 -e SIMHOURS_REGISTRATION_SECRET=... trp2-harness
# Serves the front door on $PORT. Models only through SIMHOURS_MODEL_* within
# SIMHOURS_BUDGET_USD; product repos pushed to SIMHOURS_GIT_REMOTE; all work in
# SIMHOURS_WORKDIR. The examiner and its checks run as a separate user.
# node:22 (Debian bookworm) already has git, ca-certificates and setpriv, so the
# build needs no apt access. Run with `docker run --init` so a small init reaps processes.
FROM node:22-bookworm
RUN groupadd -g 10001 harness && useradd -u 10001 -g harness -m -s /usr/sbin/nologin harness \
 && groupadd -g 10002 examiner && useradd -u 10002 -g examiner -m -s /usr/sbin/nologin examiner
WORKDIR /opt/harness
COPY package.json package-lock.json ./
# Behind a TLS-intercepting proxy: docker build --network host --build-arg HTTPS_PROXY=... --secret id=ca,src=<ca.pem>
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca npm_config_cafile=/run/secrets/ca; fi; \
    npm ci --omit=dev && npm cache clean --force
COPY harness.config.json routing.json ./
COPY src ./src
COPY kits ./kits
COPY sim ./sim
COPY checks ./checks
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
# Checks are readable only by the examiner user; builders and apps run as "harness".
RUN chmod 0755 /usr/local/bin/entrypoint.sh \
 && chown -R examiner:examiner /opt/harness/checks && chmod -R go-rwx /opt/harness/checks \
 && mkdir -p /work && chown harness:harness /work
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 SIMHOURS_WORKDIR=/work LOG_QUIET=0
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
