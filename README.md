# 自建订阅转换器

推送之前在干净工作树运行 bash deploy/nas/preflight.sh。依赖 Node 24、Python 与 PyYAML、Docker。与 NAS 流水线共用入口，检查服务单测、完整 amd64 镜像、启动就绪、版本响应、转换和私有订阅。使用模拟输入，失败先修复并重跑。

执行 bash deploy/nas/build-candidate.sh 从 scripts/ci/dependencies.lock.json 读取依赖。默认生成 linux/amd64 候选镜像。自有增量包括 /version.txt、反向代理子路径、ua 参数以及 Clash 的 list=true 平铺并保留模板。其他协议保留上游语义。指定 UA 之外的请求遵循上游默认行为，旧版自动轮换须单独验证。

内置 config/houjia.local-template.ini 仅包含公共模板。复制 deploy/nas/pref.toml 至仓库外，设置管理凭据、对外规则集前缀、访问策略后只读挂载到 /base/pref.toml。管理面板认证不等于订阅访问控制。不要发布包含密钥的镜像。只绑定测试回环端口，运行 python3 scripts/run-subconverter-smoke.py --base-url http://127.0.0.1:端口。核对 401、规则组、真实节点兼容和回滚路径后再考虑切换。

部署脚本只构建或传送候选。NAS_HOST 和 DOCKER_REMOTE 由操作者指定。原有容器保持运行。远端原生构建需要 BuildKit、Python 3 及依赖访问能力，尚未在生产 NAS 复验。

## 后端责任与终端交付

[上游 SubConverter](https://github.com/tindy2013/subconverter) 负责格式转换。[上游 Subweb](https://github.com/CareyWang/sub-web) 负责表单和链接生成。本仓负责私有输入登记和转换。入口由反向代理发布。

| 入口 | 责任 |
|---|---|
| /subapi/sub | 转发到 25500 的 /sub，按参数转换。完整查询串可能含凭据，不能用作公开链接。 |
| /subapi/profiles/v1/ | 网关直接转发至转换器 18531。输入保存在 /var/lib/subconverter/profiles，读取时由后端调用内部 /sub 并按客户端生成。 |

Anywhere 输出独立节点列表，路由使用应用的 .arrs 文件。GET /version 接受 text/plain，浏览器仍显示版本页。

动态订阅保存输入。每次下载重新读取订阅源，按实际节点生成国家组。多来源按名称合并，重复节点名、缺少来源、无法导出的节点均拒绝发布。家庭 SOCKS5 由独立字段指定。主输入框里的 socks5:// 与 socks:// 都表示普通节点。

同一条订阅短链授权下载和编辑。浏览器同源 JSON 请求 POST 地址加 /edit 读取输入及版本，POST 加 /preview 预览，PUT 原地址带 If-Match 提交。成功后同一地址返回新配置，失败保留原记录。把短链当作私有凭据保管。独立管理密钥仅用于维护者注册新来源或撤销记录。

网关使用 [专属路由](deploy/nas/profiles/gateway.conf)，只在 HTTPS 站点启用。另在内网 IP 对应的 HTTP 站点加载 [旁路由下载规则](deploy/nas/profiles/gateway-lan.conf)，只允许指定路由器读取 YAML。加入转换器专用 Docker 网络，保持 18531 无宿主端口映射。日志映射只记录固定标签。容器只读挂载 /run/subconverter/editor.sha256 和 /run/subconverter，后者含 inventory.json 与 geosite.dat。入口记录目录需由 UID 101 读写。密钥、节点和订阅记录均留在运行环境。

移动端精简版的 format 为 quanx、loon 或 egern。可选 includeHome 和 homeOnly。当前已登记的节点源使用两条 HY2，VLESS 尚未验证，遇到不同拓扑拒绝发布。不能把私有成品或节点数据加入镜像。更新时先核验新地址、节点轮换、旧路径关闭和日志脱敏。

## 来源与发布

upstreams.json 记录本轮固定来源。merge 项用 git merge-base --is-ancestor 复核，review 只表示功能对照。开发线 jace/dev，交付线 jace/main。只读更新来源后先比较历史，再建独立任务树集成。不得将上游自动发行流程当成本仓发布授权。

更新时间 2027-01-02 14:03:19 CST (UTC+8)
