---
title: 修改记录
description: 本仓定制修改与验证记录。
category: projects
created: 2026-10-27 09:29:51 CST (UTC+8)
updated: 2026-10-27 09:29:51 CST (UTC+8)
---

# 修改记录

## 2027-01-01 04:22:48 CST (UTC+8)

新增主线镜像构建、验证、校验和与 GHCR 发布。原上游工作流保存在 .github/upstream，避免触发上游发布及清理。实测转换输出，纯动态组缺少拒绝保护时阻断发布。

| 项目 | 内容 |
|---|---|
| 创建时间 | 2026-10-27 |
| 最后更新 | 2026-11-08 |

## 更新记录

| 时间 | 更新内容 |
|---|---|
| 2026-10-27 09:29:51 CST (UTC+8) | 更新 NAS 内置模板及可重建源：两份 INI 与生成物一致；保存现网 DNS/sniffer all_base.tpl，并让两种 Dockerfile 均显式复制基础模板及双文件名。运行镜像为 linux/amd64，保留回滚标签。 |
| 2026-11-08 23:06:46 CST (UTC+8) | NAS 内置模板同步新规则：境外 AI 分组新增 Claude Code 遥测域名；公开仓库副本不含节点入口 IP（该规则只在威联通现网模板里，由分流套件的本机私有覆写注入）。重建镜像后须用分流套件生成的模板覆盖容器内两份内置 INI。 |
| 2026-11-08 23:22:06 CST (UTC+8) | 内置模板合并为单一文件名 `houjia.local-template.ini`：默认配置 `default_external_config` 改指向它，两份 Dockerfile 只复制这一份，不再保留 `houjia-template.ini`。依据：NAS 日志显示所有在用订阅（Verge、旁路由 OpenClash）都显式使用它，没有请求使用旧名。 |
| 2026-11-08 23:33:55 CST (UTC+8) | 重建 NAS 镜像 `subconverter:nas-amd64`（= `nas-rules-20261108`，e72bcd82dbd4）：以旧运行基底叠加现网 pref、基础模板和含节点入口 IP 的完整模板，并在 Dockerfile 里删除基底自带的旧名 `houjia-template.ini`；构建用 `DOCKER_BUILDKIT=0`。与现网容器逐项一致，现网容器未替换。 |

## 验证

规则生成既有65项回归通过；Gist与转换服务交叉验证通过。运行时业务与模板散列详见知识库 OpenClash 项目2026-10-27验收报告。未推送本软件仓库。

## 2027-01-01 03:14:44 CST (UTC+8)

合并扩展版上游，迁移平铺节点、拉取 UA、子路径与纯文本版本接口。叠加公开模板，私有参数在启动时只读挂载。
