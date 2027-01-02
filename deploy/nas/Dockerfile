ARG BASE_IMAGE=subconverter:candidate-base
FROM node:24-alpine AS node
FROM ${BASE_IMAGE}
COPY deploy/nas/config-template.ini /base/config/houjia.local-template.ini
COPY deploy/nas/all_base.tpl /base/base/all_base.tpl
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/lib/libstdc++.so.6* /usr/lib/
COPY --from=node /usr/lib/libgcc_s.so.1 /usr/lib/
RUN apk add --no-cache python3 py3-yaml
COPY deploy/nas/profiles/store.mjs deploy/nas/profiles/convert.mjs deploy/nas/profiles/inventory.mjs deploy/nas/profiles/render.mjs deploy/nas/profiles/mobile.py deploy/nas/profiles/geosite.py /opt/profiles/
COPY --chmod=755 deploy/nas/start.sh /usr/local/bin/launch-nas
WORKDIR /base
EXPOSE 25500/tcp
CMD ["/usr/local/bin/launch-nas"]
