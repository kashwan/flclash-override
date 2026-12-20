# flclash-override

适配 [FLClash](https://github.com/chen08209/FlClash) 的配置扩展脚本，从
[`clash-verge-rev-override`](https://github.com/kashwan/clash-verge-rev-override)
迁移而来。它是脚本，不是订阅链接；订阅更新后会自动重新应用到该配置。

功能：防 DNS 泄露、Fake-IP、域名嗅探、国内外分流、AI / 流媒体 / Telegram 分流、广告拦截。

## 脚本链接

本项目提供的是 FLClash 扩展脚本，可直接把下面的脚本地址当作远程脚本链接导入：

- GitHub 原始链接：`https://raw.githubusercontent.com/kashwan/flclash-override/main/flclash-override.js`
- 国内加速链接：`https://ghfast.top/https://raw.githubusercontent.com/kashwan/flclash-override/main/flclash-override.js`
- CDN 备用链接：`https://cdn.jsdelivr.net/gh/kashwan/flclash-override@main/flclash-override.js`

## 使用方法

1. 打开 FLClash，进入 `配置`，选择要套用的订阅配置。
2. 进入该配置的 `扩展` → `扩展脚本`，选择 `前往配置脚本`。
3. 新增脚本后选择 `导入 URL`，填入上面的脚本链接或国内加速链接；也可以直接粘贴 `flclash-override.js` 的全部内容。
4. 回到配置页，对要添加覆写的订阅右键选择扩展，扩展脚本选择刚才添加的flclash-override，点击立即应用

## 使用前提

FLClash 的应用级 DNS 覆写优先级高于脚本生成的配置，因此不要重复添加冲突项：

- `工具` → `进阶` → `DNS`：不要添加 `Nameserver`、`Fake-IP 范围`、`Nameserver Policy` 等项，保持为空。
- 当前配置自己的 DNS 设置：同样保持默认，不要另设 DNS 或 Fake-IP。
- `工具` → `常规` → `内核`：关闭 `IPv6`，并关闭 `追加系统DNS`，避免出现 IPv6 出口或系统 DNS 兜底。

脚本已写入顶层 `ipv6: false` 和 `dns.ipv6: false`；但应用级 IPv6 覆写会在这之后合并，
如果那里强制开启 IPv6，仍会覆盖脚本结果。

## 验证

脚本生效后，在连接/日志里确认：

- 国外域名解析为 `198.18.x.x`，`baidu.com`、`time.windows.com` 等返回真实 IP，局域网域名（如路由器后台）能解析。
- `nameserver` 包含 `https://8.8.8.8/dns-query#🛰 自选节点`。
- `nameserver-policy` 只有两项：`rule-set:private_domain` → `system`，`rule-set:cn_domain` → 国内 DoH；`hosts` 为空对象（订阅自带的策略和 hosts 已被替换/清空）。
- `fake-ip-filter-mode` 为 `rule`，`fake-ip-filter` 末条为 `MATCH,fake-ip`。
- 打开 `ipleak.net`、`dnsleaktest.com`，确认没有出现本地运营商 DNS。
- 在 Play 商店下载/更新应用能正常开始并完成。

## 策略组与规则

脚本会整体替换订阅自带的 `proxy-groups` 和 `rules`，节点通过 `include-all`
自动吸收，不写死节点名。规则顺序：私有地址 → Google Play 下载 → 广告 → AI →
流媒体 → Telegram → 国内域名/IP → `MATCH` 走 `🛰 自选节点`。

### Google Play 下载

Android 上的 Play 服务先用 `services.googleapis.cn` 申请下载地址，再连接
`*.xn--ngstr-lra8j.com`、`gvt*.com` 等 CDN 拉取安装包。`services.googleapis.cn`
是 `.cn` 域名，会命中 `cn_domain` 被判为直连；CDN 域名不在国内规则集里，默认走代理。
结果就是「国内出口拿地址、国外出口下载」，CDN 拒绝来自其他出口的连接，下载一直停在
等待中。

脚本因此把整条下载链路固定到同一个出口（`🛰 自选节点`），并把这些规则排在国内、
广告规则之前；同时在 DNS 层把这条链路设为 fake-ip（国内域名仍返回真实 IP），
保证按域名命中规则、不依赖嗅探结果。不要把它们挪到 `RULE-SET,cn_domain` 之后，
也不要单独改成 `DIRECT`：申请地址和下载文件必须同进同出，否则问题会复现。

## 说明

- 规则集来自 [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)。
- 规则集默认通过 `🛰 自选节点` 下载；若 GitHub 下载失败，请先确认已选中可用节点。
- 脚本会移除订阅自带的 `fallback` / `fallback-filter`，并用本脚本的 `nameserver-policy` 覆盖订阅策略，同时清空顶层 `hosts`：`nameserver` 已是指定代理出口的加密 DNS，重复的 fallback 只会让每次解析多等一路结果；保留订阅的策略或 hosts 还可能让国内域名或特定域名绕过本脚本的 DNS。
- `dns` 是逐键覆盖（`{...oldDns, ...dns}`），订阅自带而脚本未写到的键会保留。脚本因此显式关掉了几个有影响的键：`respect-rules: false`、`proxy-server-nameserver-policy: {}`、`direct-nameserver-follow-policy: false`、`listen: ""`、`use-system-hosts: true`。
- 私有域名（`.lan` / `.local` / 路由器后台）走系统 DNS：公共 DoH 查不到局域网域名。若局域网域名仍解析失败（如系统 DNS 只剩 TUN 自己的地址），把 `nameserver-policy` 里的 `'rule-set:private_domain'` 改成 `'dhcp://以太网'`（网卡名按实际填）。
- **IP 规则只对直连 IP 生效**：fake-ip 下域名的连接命中映射后 `DstIP` 被清空，而 IP 规则带 `no-resolve`，`cn_ip` / `ads_ip` 不会对域名流量做二次解析。
- 原始 YAML 覆写版见 [clash-verge-rev-override](https://github.com/kashwan/clash-verge-rev-override)。
