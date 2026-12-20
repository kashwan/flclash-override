// FLClash 配置覆写脚本
// 用法：FLClash -> 配置 -> 当前配置 -> 扩展 -> 扩展脚本 -> 导入本文件
// 作用：替换 DNS、嗅探、规则集、策略组和分流规则，实现：
//   1. 防 DNS 泄露（国外域名经代理节点查 DNS）
//   2. Fake-IP + 域名嗅探
//   3. 国内外分流、AI / 流媒体 / Telegram 分流
//   4. 广告域名与广告 IP 拦截

const GROUP = {
  auto: '⚡ 自动选择',
  select: '🛰 自选节点',
  ai: '🤖 AI 分流',
  media: '🎬 流媒体',
  telegram: '📲 电报',
  adblock: '🛑 广告',
};

const TEST_URL = 'https://www.gstatic.com/generate_204';
const PROVIDER_BASE =
  'https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/';

const makeProvider = (path, behavior) => ({
  type: 'http',
  behavior,
  format: 'mrs',
  interval: 86400,
  proxy: GROUP.select,
  url: PROVIDER_BASE + path,
});

const ruleProviders = {
  private_domain: makeProvider('geosite/private.mrs', 'domain'),
  cn_domain: makeProvider('geosite/cn.mrs', 'domain'),
  ads_domain: makeProvider('geosite/category-ads-all.mrs', 'domain'),
  ads_ip: makeProvider('geoip/ad.mrs', 'ipcidr'),
  ai_domain: makeProvider('geosite/category-ai-!cn.mrs', 'domain'),
  youtube_domain: makeProvider('geosite/youtube.mrs', 'domain'),
  netflix_domain: makeProvider('geosite/netflix.mrs', 'domain'),
  tiktok_domain: makeProvider('geosite/tiktok.mrs', 'domain'),
  telegram_domain: makeProvider('geosite/telegram.mrs', 'domain'),
  private_ip: makeProvider('geoip/private.mrs', 'ipcidr'),
  cn_ip: makeProvider('geoip/cn.mrs', 'ipcidr'),
  telegram_ip: makeProvider('geoip/telegram.mrs', 'ipcidr'),
  netflix_ip: makeProvider('geoip/netflix.mrs', 'ipcidr'),
};

const fakeIpFilter = [
  // Google Play 下载链路强制 fake-ip：域名规则不依赖嗅探结果，
  // 避免接口直连（拿到国内 CDN）而下载走代理（国外出口）的错配。
  'DOMAIN,services.googleapis.cn,fake-ip',
  'DOMAIN-SUFFIX,googleapis.cn,fake-ip',
  'DOMAIN-SUFFIX,googleapis-cn.com,fake-ip',
  'DOMAIN-SUFFIX,googlecnapps.cn,fake-ip',
  'DOMAIN-SUFFIX,gstaticcnapps.cn,fake-ip',
  'DOMAIN-SUFFIX,gkecnapps.cn,fake-ip',
  'DOMAIN-SUFFIX,xn--ngstr-lra8j.com,fake-ip',
  'DOMAIN-SUFFIX,gvt1-cn.com,fake-ip',
  'DOMAIN-SUFFIX,gvt2-cn.com,fake-ip',
  'DOMAIN-SUFFIX,gvt1.com,fake-ip',
  'DOMAIN-SUFFIX,gvt2.com,fake-ip',
  'DOMAIN-SUFFIX,gvt3.com,fake-ip',
  // private_domain 含 +.lan / +.local / +.localhost / +.home.arpa 等，一条覆盖
  'RULE-SET,private_domain,real-ip',
  'RULE-SET,cn_domain,real-ip',
  'DOMAIN,localhost.ptlogin2.qq.com,real-ip',
  // 用 REGEX 而不是 DOMAIN-SUFFIX 通配：通配符只匹配单个标签，匹配不到三层以上的域名
  'DOMAIN-REGEX,^time\\..+\\.(com|gov)$,real-ip',
  'DOMAIN-REGEX,^ntp\\..+\\.com$,real-ip',
  'DOMAIN-SUFFIX,ntp.org,real-ip',
  'DOMAIN-SUFFIX,push.apple.com,real-ip',
  'DOMAIN,mesu.apple.com,real-ip',
  'DOMAIN,swscan.apple.com,real-ip',
  'DOMAIN,captive.apple.com,real-ip',
  'DOMAIN,connectivitycheck.gstatic.com,real-ip',
  'DOMAIN,connectivitycheck.android.com,real-ip',
  'DOMAIN,www.msftconnecttest.com,real-ip',
  'DOMAIN,www.msftncsi.com,real-ip',
  'MATCH,fake-ip',
];

const dns = {
  enable: true,
  'prefer-h3': false,
  ipv6: false,
  'enhanced-mode': 'fake-ip',
  'fake-ip-range': '198.18.0.0/16',
  'fake-ip-filter-mode': 'rule',
  'fake-ip-filter': fakeIpFilter,
  'default-nameserver': ['223.5.5.5', '119.29.29.29'],
  'proxy-server-nameserver': [
    'https://dns.alidns.com/dns-query',
    'https://doh.pub/dns-query',
  ],
  'direct-nameserver': [
    'https://dns.alidns.com/dns-query',
    'https://doh.pub/dns-query',
  ],
  'nameserver-policy': {
    // 私有域名（.lan / .local / 路由器后台）走系统 DNS：公共 DoH 查不到局域网域名，
    // 会直接 NXDOMAIN。对象里靠前的一条先命中，所以 private_domain 放在
    // cn_domain 前面（两者都含 localhost.weixin.qq.com 之类的条目）。
    // 若局域网域名仍解析失败（如系统 DNS 只剩 TUN 自己的地址），改成：
    //   'rule-set:private_domain': 'dhcp://以太网'
    'rule-set:private_domain': 'system',
    'rule-set:cn_domain': [
      'https://dns.alidns.com/dns-query',
      'https://doh.pub/dns-query',
    ],
  },
  nameserver: [
    `https://8.8.8.8/dns-query#${GROUP.select}`,
    `https://1.1.1.1/dns-query#${GROUP.select}`,
  ],
  // 下面几项逐键覆盖：dns 只替换写到的键，订阅自带的同名键会残留并继续生效
  'respect-rules': false,
  'proxy-server-nameserver-policy': {},
  'direct-nameserver-follow-policy': false,
  listen: '',
  'use-system-hosts': true,
};

const sniffer = {
  enable: true,
  'force-dns-mapping': true,
  'parse-pure-ip': true,
  'override-destination': true,
  sniff: {
    HTTP: { ports: [80, '8080-8880'] },
    TLS: { ports: [443, 8443] },
    QUIC: { ports: [443, 8443] },
  },
  'skip-domain': ['+.push.apple.com'],
};

const proxyGroups = [
  {
    name: GROUP.auto,
    type: 'url-test',
    'include-all': true,
    url: TEST_URL,
    interval: 300,
    timeout: 5000,
    tolerance: 50,
    lazy: true,
    'max-failed-times': 3,
    'expected-status': 204,
    'empty-fallback': 'DIRECT',
  },
  {
    name: GROUP.select,
    type: 'select',
    'include-all': true,
    proxies: [GROUP.auto, 'DIRECT'],
  },
  {
    name: GROUP.ai,
    type: 'select',
    'include-all': true,
    proxies: [GROUP.select],
  },
  {
    name: GROUP.media,
    type: 'select',
    'include-all': true,
    proxies: [GROUP.select],
  },
  {
    name: GROUP.telegram,
    type: 'select',
    'include-all': true,
    proxies: [GROUP.select],
  },
  {
    name: GROUP.adblock,
    type: 'select',
    proxies: ['REJECT', 'DIRECT'],
  },
];

// Google Play 下载链路：先由 services.googleapis.cn 返回下载地址，再到
// xn--ngstr-lra8j.com / gvt*.com 这批 CDN 拉取安装包。services.googleapis.cn
// 属于 .cn，会命中 cn_domain 被判定直连；CDN 域名不在国内规则集里，默认走代理。
// 这样会变成「国内出口拿地址、国外出口下载」，CDN 拒绝连接导致进度条卡住。
// 因此整条链路必须固定到同一个出口，且规则要排在国内、广告规则之前。
const playDownloadRules = [
  'DOMAIN,services.googleapis.cn',
  'DOMAIN-SUFFIX,googleapis.cn',
  'DOMAIN-SUFFIX,googleapis-cn.com',
  'DOMAIN-SUFFIX,googlecnapps.cn',
  'DOMAIN-SUFFIX,gstaticcnapps.cn',
  'DOMAIN-SUFFIX,gkecnapps.cn',
  'DOMAIN-SUFFIX,xn--ngstr-lra8j.com',
  'DOMAIN-SUFFIX,gvt1-cn.com',
  'DOMAIN-SUFFIX,gvt2-cn.com',
  'DOMAIN-SUFFIX,gvt1.com',
  'DOMAIN-SUFFIX,gvt2.com',
  'DOMAIN-SUFFIX,gvt3.com',
].map((rule) => `${rule},${GROUP.select}`);

const rules = [
  'RULE-SET,private_domain,DIRECT',
  'RULE-SET,private_ip,DIRECT,no-resolve',
  ...playDownloadRules,
  `RULE-SET,ads_domain,${GROUP.adblock}`,
  `RULE-SET,ads_ip,${GROUP.adblock},no-resolve`,
  `RULE-SET,ai_domain,${GROUP.ai}`,
  `RULE-SET,youtube_domain,${GROUP.media}`,
  `RULE-SET,netflix_domain,${GROUP.media}`,
  `RULE-SET,tiktok_domain,${GROUP.media}`,
  `RULE-SET,telegram_domain,${GROUP.telegram}`,
  `RULE-SET,telegram_ip,${GROUP.telegram},no-resolve`,
  `RULE-SET,netflix_ip,${GROUP.media},no-resolve`,
  'RULE-SET,cn_domain,DIRECT',
  'RULE-SET,cn_ip,DIRECT,no-resolve',
  `MATCH,${GROUP.select}`,
];

const main = (config) => {
  if (!config || typeof config !== 'object') {
    throw new Error('profile is not an object');
  }

  const oldDns =
    config.dns && typeof config.dns === 'object' && !Array.isArray(config.dns)
      ? config.dns
      : {};
  const oldRuleProviders =
    config['rule-providers'] &&
    typeof config['rule-providers'] === 'object' &&
    !Array.isArray(config['rule-providers'])
      ? config['rule-providers']
      : {};

  // 不要在 nameserver-policy 上合并旧订阅：mihomo 对 rule-set 策略按顺序
  // 首个匹配生效，订阅的 rule-set:cn_domain 会先于本配置命中，可能把国内
  // 域名交给订阅指定的 DNS。这里整体替换，只保留本配置的策略。
  const mergedDns = {
    ...oldDns,
    ...dns,
  };

  // 订阅自带的 fallback 会与 nameserver 并行查询，拖慢解析，且可能把明文 DNS
  // 重新引回来；fallback-filter 还会要求加载 GeoIP 数据。这里统一移除。
  delete mergedDns.fallback;
  delete mergedDns['fallback-filter'];

  return {
    ...config,
    ipv6: false,
    // 清空订阅顶层 hosts，避免用固定 IP 映射绕过 DNS 策略
    hosts: {},
    dns: mergedDns,
    sniffer,
    'rule-providers': {
      ...oldRuleProviders,
      ...ruleProviders,
    },
    'proxy-groups': proxyGroups,
    rules,
  };
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { main };
}
