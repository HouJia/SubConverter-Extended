# 自建订阅转换器

执行 bash deploy/nas/build-candidate.sh 从 scripts/ci/dependencies.lock.json 读取依赖。默认生成 linux/amd64 候选镜像。自有增量包括 /version.txt、反向代理子路径、ua 参数以及 Clash 的 list=true 平铺并保留模板。其他协议保留上游语义。指定 UA 之外的请求遵循上游默认行为，旧版自动轮换须单独验证。

内置 config/houjia.local-template.ini 仅包含公共模板。复制 deploy/nas/pref.toml 至仓库外，设置管理凭据、对外规则集前缀、访问策略后只读挂载到 /base/pref.toml。管理面板认证不等于订阅访问控制。不要发布包含密钥的镜像。只绑定测试回环端口，运行 python3 scripts/run-subconverter-smoke.py --base-url http://127.0.0.1:端口。核对 401、规则组、真实节点兼容和回滚路径后再考虑切换。

部署脚本只构建或传送候选。NAS_HOST 和 DOCKER_REMOTE 由操作者指定。原有容器保持运行。远端原生构建需要 BuildKit、Python 3 及依赖访问能力，尚未在生产 NAS 复验。

## 后端责任与终端交付

[上游 SubConverter](https://github.com/tindy2013/subconverter) 负责格式转换。[上游 Subweb](https://github.com/CareyWang/sub-web) 负责表单和链接生成。本仓负责私有输入登记和转换。入口由反向代理发布。

| 入口 | 责任 |
|---|---|
| /subapi/sub | 转发到 25500 的 /sub，按参数转换。完整查询串可能含凭据，不能用作公开链接。 |
| /profiles/v1/ 与 /subw/profiles/v1/ | 18531 的 [订阅服务](deploy/nas/profiles/store.mjs) 保存输入记录，读取时由 [转换逻辑](deploy/nas/profiles/convert.mjs) 调用 127.0.0.1:25500/sub。/var/lib/subweb 是转换器内的历史目录名。 |
| /terminal-profile/ | 外层网关从独立发布目录提供已验收的静态 YAML。终端维护工具负责发布和回退。 |

新部署优先将个人订阅入口直接接入后端网关，保留旧 URL。变更前核对外层反代和服务端路由，验证登记、刷新、失败时的旧配置和日志脱敏。/subapi/profiles/v1/ 需要先配置路由，不能靠替换路径启用。

## 来源与发布

upstreams.json 记录本轮固定来源。merge 项用 git merge-base --is-ancestor 复核，review 只表示功能对照。开发线 jace/dev，交付线 jace/main。只读更新来源后先比较历史，再建独立任务树集成。不得将上游自动发行流程当成本仓发布授权。

更新时间 2027-01-02 12:47:29 CST (UTC+8)
