// Public responses only. No cached prices, authentication, FX conversion or fallback orchestration.
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  if (e[0] === '#') {
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  }
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e.toLowerCase()] ?? m;
});

// Small non-executing tree. Scripts/styles are discarded; JSON hydration is read separately.
function tree(html) {
  if (typeof html !== 'string') throw new TypeError('Expected response text');
  const root = { tag: 'root', attrs: {}, children: [] }, stack = [root];
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
  for (const token of clean.match(/<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith('</')) {
      const tag = token.match(/^<\/\s*([\w:-]+)/)?.[1]?.toLowerCase();
      const i = stack.findLastIndex(n => n.tag === tag);
      if (i > 0) stack.length = i;
    } else if (/^<[a-z]/i.test(token)) {
      const tag = token.match(/^<([\w:-]+)/)[1].toLowerCase();
      const attrs = Object.fromEntries([...token.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => [m[1], decode(m[2] ?? m[3])]));
      const n = { tag, attrs, children: [] };
      stack.at(-1).children.push(n);
      if (!/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !token.endsWith('/>')) stack.push(n);
    } else if (!token.startsWith('<')) stack.at(-1).children.push(decode(token));
  }
  return root;
}
function all(node, predicate) {
  if (typeof node === 'string') return [];
  return [...(predicate(node) ? [node] : []), ...node.children.flatMap(c => all(c, predicate))];
}
const textOf = n => !n ? '' : typeof n === 'string' ? n : n.children.map(textOf).join(' ').replace(/\s+/g, ' ').trim();
const hasClass = (n, c) => (n.attrs.class ?? '').split(/\s+/).includes(c);
const byClass = (n, c) => all(n, x => hasClass(x, c));
const cells = row => row.children.filter(n => typeof n !== 'string' && /^(td|th)$/.test(n.tag)).map(textOf);
function positive(value, label) {
  if (!/^(?:\d+)(?:\.\d+)?$/.test(String(value).trim()) || !Number.isFinite(Number(value)) || Number(value) <= 0) throw new Error(`Invalid ${label}: ${value}`);
  return Number(value);
}
function nameOf(raw, memory) {
  let name = raw.trim().replace(/^NVIDIA[- ]*/i, '').replace(/^GeForce[- ]*/i, '').replace(/^Tesla[- ]*/i, '')
    .replace(/\s*[–—-]\s*高显存型/, '').replace(/[-\s]+\d+(?:\.\d+)?\s*G(?:B)?$/i, '')
    .replaceAll('-', ' ').replace(/RTX\s*(\d+)/i, 'RTX $1').replace(/(\d)Ti\b/i, '$1 Ti');
  if (/^(4090|5090)$/.test(name)) name = `RTX ${name}`;
  if (/^(?:RTX\s*)?PRO\s*6000$/i.test(name)) name = 'RTX PRO 6000';
  if (name === '华为 910B') name = '昇腾 910B';
  if (name === '摩尔线程S4000') name = '摩尔线程 S4000';
  return `${name}${memory === null ? '' : ` ${memory}GB`}`;
}
function offer(raw, memory, hourly, variant, notes, extra = {}) {
  return { gpu: nameOf(raw, memory), memory, hourly: positive(hourly, 'hourly price'), currency: 'CNY',
    priceBasis: 'per-gpu-hour', priceType: 'ondemand', priceNature: 'list', variant, notes, ...extra };
}

function parseCompShare(html) {
  return byClass(tree(html), 'pl-table-card').flatMap(card => {
    const model = textOf(byClass(card, 'pl-table-name')[0]);
    const spec = textOf(byClass(card, 'pl-table-spec')[0]).match(/^(\d+)G$/);
    if (!model || !spec) throw new Error('CompShare GPU/model memory schema changed');
    const rows = all(card, n => n.tag === 'tr');
    const header = cells(rows[0]);
    if (header.length !== 6 || header[0] !== 'GPU' || !/CPU.*内存/.test(header[1]) || !/^按量计费\s*\/元$/.test(header[2]) || !/^抢占式定价\s*\/元$/.test(header[5])) throw new Error('CompShare 按量/抢占式表头 changed');
    return rows.slice(1).flatMap((row, index) => {
      const c = cells(row), count = c[0]?.match(/^(\d+)\*GPU$/), bundle = c[1]?.match(/^(\d+)C\s+(\d+)G$/);
      if (c.length !== 6 || !count || !bundle) throw new Error('CompShare GPU count/bundle schema changed');
      const gpuCount = positive(count[1], 'GPU count'), cpu = positive(bundle[1], 'CPU'), ram = positive(bundle[2], 'RAM');
      return [[2, 'ondemand'], [5, 'spot']].flatMap(([column, priceType]) => {
        if (column === 5 && /^[/—-]$/.test(c[column])) return [];
        const original = positive(c[column], 'instance hourly price');
        return [offer(model, Number(spec[1]), original / gpuCount, `compshare:${model}:${spec[1]}:${c[0]}:${c[1]}`,
          `官方价格表；原整实例 ${c[column]} 元/小时，${gpuCount} GPU；单卡小时价=原价/${gpuCount}。必须按原套餐租用；CPU ${cpu} 核、内存 ${ram}GB 为整实例资源，不随价格除卡数。未包含另计存储/网络；未核实库存。`,
          { gpuCount, cpu, ram, priceType })];
      });
    });
  });
}

function parseDamodel(input) {
  const data = JSON.parse(input);
  if (!Array.isArray(data.result)) throw new Error('DAMODEL schema: expected result array');
  return data.result.flatMap(row => {
    if (row.gpu_name === 'CPU-Only') return [];
    if (typeof row.gpu_name !== 'string' || !['ondemand', 'spot'].includes(row.capacity_type)) throw new Error('DAMODEL GPU/capacity schema changed');
    const memory = positive(row.gpu_mem, 'gpu_mem') / 1024;
    const base = positive(row.hourly_price, 'hourly_price'), discount = positive(row.hourly_discount, 'hourly_discount');
    if (discount > 1) throw new Error('DAMODEL discount outside verified multiplier range');
    // Official Home + FormatUtils: multiply decimal price/discount, round to two places.
    const hourly = Math.round((base * discount + Number.EPSILON) * 100) / 100;
    return [offer(row.gpu_name, memory, hourly, `damodel:cn-north-b:spec-${row.spec_id}`,
      `官方 cn-north-b 公开 API；规格 ${row.spec_id}；按卡小时价 ${base} × 官方折扣系数 ${discount}，按官网显示保留两位。原型号 ${row.gpu_name}；gpu_mem=${row.gpu_mem}，官网按 /1024 展示 GB。max_gpu_count 不是本报价租用数量或已验证库存；系统盘 ${row.sys_disk_size}GB、数据盘 ${row.data_disk_size}GB；优惠有效期及最终订单条件未核实。`,
      { gpuCount: 1, cpu: positive(row.cpu_per_gpu, 'cpu_per_gpu'), ram: positive(row.mem_per_gpu, 'mem_per_gpu'), disk: positive(row.data_disk_size, 'data_disk_size'), priceType: row.capacity_type })];
  });
}

function parseFeaturize(html) {
  const body = html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
  if (!body) return [];
  const hosts = JSON.parse(body).props?.pageProps?.ihosts;
  if (!Array.isArray(hosts)) throw new Error('Featurize schema: expected pageProps.ihosts');
  return hosts.flatMap((h, index) => {
    if (h.gpuType === 'CPU' || h.gpuMemory === 0) return [];
    if (!h.gpuType || typeof h.gpuMemory !== 'number') throw new Error('Featurize GPU schema changed');
    // An explicit marketed capacity is usable. Inconsistent hardware byte readings are
    // retained only in notes; they must never manufacture a 25.165824GB GPU variant.
    const explicit = `${h.name} ${h.gpuType}`.match(/\b(\d+)\s*G(?:B)?\b/i);
    const decimalGB = h.gpuMemory / 1e9;
    const memory = explicit ? Number(explicit[1]) : Number.isInteger(decimalGB) && decimalGB > 0 ? decimalGB : null;
    const result = offer(h.gpuType, memory, h.unitPrice, `featurize:host-${h.id ?? index}`,
      `公开实例页 ihosts.unitPrice，按单个 GPU 租用单位每小时计价；未使用宿主 gpuCount 或可用槽位作除数。原型号 ${h.gpuType}，名称 ${h.name}；原 gpuMemory=${h.gpuMemory}，${memory === null ? '容量单位/读数口径无法确认，memory 留空' : '显存采用明确标称或整十进制 GB 读数'}；unitMemory=${h.unitMemory} bytes，unitDisk=${h.unitDisk} bytes。可用槽位未作为全平台库存。`,
      { gpuCount: 1, cpu: positive(h.unitCpuCount, 'unitCpuCount'), ram: positive(h.unitMemory, 'unitMemory') / 1e9, disk: positive(h.unitDisk, 'unitDisk') / 1e9 });
    if (memory === null) result.gpu = h.gpuType;
    return [result];
  });
}

function parseSuanli(html) {
  return all(tree(html), n => n.tag === 'table').flatMap(table => {
    const rows = all(table, n => n.tag === 'tr'), header = cells(rows[0]);
    const kind = header[0] === 'GPU 卡型' && header[1] === '显存' ? (header.length === 3 ? 'service' : header.length === 4 && /抢占式/.test(header[3]) ? 'job' : null)
      : header[0] === '机型' && /小时时长包\s*\(8\s*卡\)/.test(header[2]) ? 'bare-metal' : null;
    if (!kind) return [];
    return rows.slice(1).flatMap((row, index) => {
      const c = cells(row), memory = c[1]?.match(/^(\d+)\s*GB?$/);
      if (!memory) throw new Error('Suanli memory schema changed');
      return [[2, 'ondemand'], ...(kind === 'job' ? [[3, 'spot']] : [])].map(([column, priceType]) => {
        const price = c[column]?.match(kind === 'bare-metal' ? /^(\d+(?:\.\d+)?)\s*元$/ : /^(\d+(?:\.\d+)?)\s*元\/小时$/);
        if (!price) throw new Error('Suanli hourly unit/price schema changed');
        const gpuCount = kind === 'bare-metal' ? 8 : 1;
        return offer(c[0], Number(memory[1]), Number(price[1]) / gpuCount, `suanli:${kind}:${c[0]}:${c[1]}`,
          kind === 'bare-metal' ? `裸金属原 ${price[1]} 元/小时，8 GPU 整机小时时长包；单卡小时价=原价/8，必须租用原整机套餐；不使用24小时/周/月价折算。`
            : `${kind === 'job' ? 'Job 批处理' : '弹性服务部署/云主机'}官方卡时定价；${priceType === 'spot' ? '抢占式，任务可被中断' : '按量计费'}；无库存承诺，存储另计。`,
          { gpuCount, priceType });
      });
    });
  });
}

function parseJyGpu(html) {
  return byClass(tree(html), 'gpu-combo').flatMap((card, index) => {
    const raw = textOf(byClass(card, 'title')[0]), text = textOf(card);
    const memory = text.match(/显存\s*(\d+)GB/), priceNode = byClass(card, 'price')[0];
    if (!raw || !memory || !/\/\s*时/.test(textOf(priceNode))) return [];
    const price = textOf(byClass(priceNode, 'price-num')[0]);
    const extra = {};
    for (const [key, re] of [['cpu', /CPU\s*(\d+)核/], ['ram', /内存\s*(\d+)GB/], ['disk', /数据盘\s*(\d+)GB/]]) {
      const value = text.match(re); if (value) extra[key] = Number(value[1]);
    }
    return [offer(raw, Number(memory[1]), price, `jygpu:homepage:${raw}:${memory[1]}:${extra.cpu ?? ""}:${extra.ram ?? ""}:${extra.disk ?? ""}`,
      '官方首页 GPU 容器小时价；采用当前 price-num，不采用划线原价、月付折扣或首充赠金。公开促销报价的截止日/资格未公布；实例卡数与库存未核实，资源配置按页面原样记录。', extra)];
  });
}

function parseGalaxy(html) {
  return byClass(tree(html), 'gpu-card').flatMap((card, index) => {
    const m = textOf(card).match(/^(?:NVIDIA|GeForce)\s+(.+?)\s+(\d+)G\s+[￥¥]\s*(\d+(?:\.\d+)?)\s*元\/小时/);
    if (!m) return [];
    return [offer(m[1], Number(m[2]), m[3], `galaxy:homepage:${m[1]}:${m[2]}`,
      '官网限时优惠卡片的元/小时展示价；不是预订成功报价。优惠截止日、资格、实例卡数、CPU/RAM及库存未核实；保留 SXM4 和显存变体，最终条件以选机订单为准。')];
  });
}

function parseSuanjia(html) {
  return byClass(tree(html), 'suanli-content1').flatMap((card, index) => {
    const raw = textOf(all(card, n => n.tag === 'h3')[0]), text = textOf(card);
    const m = text.match(/TFLOPS\s+(\d+)G\s+[\d.]+\s*GB\/s\s*￥\s*(\d+(?:\.\d+)?)\s+原价￥[\d.]+\/小时/);
    // The 3060 card lacks a time unit: exclude instead of inheriting another card's unit.
    if (!m || !raw) return [];
    return [offer(raw, Number(m[1]), m[2], `suanjia:homepage:${raw}:${m[1]}`,
      '官网算力服务区公开优惠小时价，未采用划线原价；不是包月折算价。适用机房、资格、优惠截止日及实例卡数未核实；存储另计，不能据此推定有库存。')];
  });
}

export const DOMESTIC_ADAPTERS = [
  { id: 'domestic-compshare', provider: '优云智算', providerUrl: 'https://www.compshare.cn/', url: 'https://www.compshare.cn/price-list', kind: 'official-page', parse: parseCompShare },
  { id: 'domestic-damodel', provider: '丹摩 DAMODEL', providerUrl: 'https://www.damodel.com/', url: 'https://www.damodel.com/api/public/price?region=cn-north-b', kind: 'official-api', parse: parseDamodel },
  { id: 'domestic-featurize', provider: 'Featurize', providerUrl: 'https://featurize.cn/', url: 'https://featurize.cn/vm/available', kind: 'official-page', parse: parseFeaturize },
  { id: 'domestic-suanli', provider: '共绩算力', providerUrl: 'https://suanli.cn/', url: 'https://suanli.cn/price/', kind: 'official-page', parse: parseSuanli },
  { id: 'domestic-jygpu', provider: '极智算', providerUrl: 'https://www.jygpu.com/', url: 'https://www.jygpu.com/', kind: 'official-page', parse: parseJyGpu },
  { id: 'domestic-galaxy', provider: '智星云', providerUrl: 'https://www.ai-galaxy.cn/', url: 'https://www.ai-galaxy.cn/', kind: 'official-page', parse: parseGalaxy },
  { id: 'domestic-suanjia', provider: '算家云', providerUrl: 'https://suanjiayun.com/', url: 'https://suanjiayun.com/', kind: 'official-page', parse: parseSuanjia },
];

// Observations on 2026-11-28, not permanent claims that these providers have no public API.
export const DOMESTIC_BLOCKERS = [
  { provider: 'AutoDL', url: 'https://www.autodl.com/api/v1/machine/search', status: 'auth-required', reason: '2026-11-28：官方前端指定的 POST 价格搜索匿名请求返回 code=AuthorizeFailed、登录超时，请重新登录。GET 返回404；公开 gpu_type 仅型号规格，无小时价格。' },
  { provider: '恒源云', url: 'https://api.gpushare.com/app/api/market/machine/list', status: 'auth-required', reason: '2026-11-28：官方前端 apiAddress 与 market/machine/list 拼接的匿名 GET 返回 status=401、msg=Authentication Failed；官网 HTML 仅 Loading。' },
  { provider: '矩池云', url: 'https://matpool.com/host-market/gpu', status: 'unavailable', reason: '2026-11-28：官网链接的 GPU 市场多次 GET 超时；公开 catalog/pricing 只列计费规则和课程价格，没有可核实的 GPU 型号小时价表。' },
  { provider: '骋风算力', url: 'https://www.cfgpu.com/', status: 'unavailable', reason: '2026-11-28：浏览工具只返回需启用 JavaScript 的应用壳；直接 GET 返回空正文，未取得可核实小时报价。未证明必须登录。' },
  { provider: '晨涧云', url: 'https://www.mornai.cn/', status: 'no-public-price', reason: '2026-11-28：公开首页返回 GPU 型号、显存与宣传折扣比例，没有型号对应的每小时金额；本次未取得其他可核实公开价表，不据此假定需要 API key。' },
];
