ARG BASE_IMAGE=subconverter:candidate-base
FROM node:24-alpine AS node
FROM ${BASE_IMAGE}
COPY --chmod=644 deploy/nas/config-template.ini /base/config/houjia.local-template.ini
COPY --chmod=644 deploy/nas/all_base.tpl /base/base/all_base.tpl
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/lib/libstdc++.so.6* /usr/lib/
COPY --from=node /usr/lib/libgcc_s.so.1 /usr/lib/
# Alpine services use musl. Only start-subconverter sets the glibc search path.
ENV LD_LIBRARY_PATH=""
RUN python3 -B -c "import yaml" && node --version
COPY --chmod=644 deploy/nas/profiles/anywhere.mjs deploy/nas/profiles/edit.mjs deploy/nas/profiles/store.mjs deploy/nas/profiles/management.mjs deploy/nas/profiles/convert.mjs deploy/nas/profiles/inventory.mjs deploy/nas/profiles/render.mjs deploy/nas/profiles/inspect_sources.py deploy/nas/profiles/mobile.py deploy/nas/profiles/cores.py deploy/nas/profiles/verify_output.py deploy/nas/profiles/geosite.py /opt/profiles/
RUN chmod 0755 /opt/profiles /base/config /base/base
COPY --chmod=755 deploy/nas/start.sh /usr/local/bin/launch-nas
WORKDIR /base
EXPOSE 25500/tcp
CMD ["/usr/local/bin/launch-nas"]
