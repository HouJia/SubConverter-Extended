# 自建订阅转换器

执行 bash deploy/nas/build-candidate.sh 从 scripts/ci/dependencies.lock.json 读取依赖。默认生成 linux/amd64 候选镜像。自有增量包括 /version.txt、反向代理子路径、ua 参数以及 Clash 的 list=true 平铺并保留模板。其他协议保留上游语义。指定 UA 之外的请求遵循上游默认行为，旧版自动轮换须单独验证。

内置 config/houjia.local-template.ini 仅包含公共模板。复制 deploy/nas/pref.toml 至仓库外，设置管理凭据、对外规则集前缀、访问策略后只读挂载到 /base/pref.toml。管理面板认证不等于订阅访问控制。不要发布包含密钥的镜像。只绑定测试回环端口，运行 python3 scripts/run-subconverter-smoke.py --base-url http://127.0.0.1:端口。核对 401、规则组、真实节点兼容和回滚路径后再考虑切换。

部署脚本只构建或传送候选。NAS_HOST 和 DOCKER_REMOTE 由操作者指定。原有容器保持运行。远端原生构建需要 BuildKit、Python 3 及依赖访问能力，尚未在生产 NAS 复验。

## 来源与发布

upstreams.json 记录本轮固定来源。merge 项用 git merge-base --is-ancestor 复核，review 只表示功能对照。开发线 jace/dev，交付线 jace/main。只读更新来源后先比较历史，再建独立任务树集成。不得将上游自动发行流程当成本仓发布授权。

更新时间 2027-01-01 03:14:44 CST (UTC+8)
