ARG BASE_IMAGE=subconverter:candidate-base
FROM ${BASE_IMAGE}
COPY deploy/nas/config-template.ini /base/config/houjia.local-template.ini
COPY deploy/nas/all_base.tpl /base/base/all_base.tpl
WORKDIR /base
EXPOSE 25500/tcp
CMD ["/usr/local/bin/start-subconverter"]
