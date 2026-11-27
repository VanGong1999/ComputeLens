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

function payload(input) {
 const d=JSON.parse(input);
 if(d.code!==200 || !Array.isArray(d.data)) throw new Error('Official API code/data schema changed');
 return d.data;
}
function parseFree(input) {
 return payload(input).map(r=>{
  const m=r.name?.match(/^(.+?)\s*\/\s*(\d+)G(?:B)?$/);
  if(!m || !r.code || r.type!=='GPU' || r.price?.strategy!=='NORMAL') throw new Error('GPFree model/normal price schema changed');
  const a=r.resourceAllocation;
  return offer(m[1],positive(m[2],'memory'),positive(r.price.price,'price cents')/100,`gpufree:${r.code}:NORMAL`,
   `官方热门资源 NORMAL 价格；price=${r.price.price} 分，官网除以100显示元/卡时。型号 ${r.name}；vendor=${r.vendor}（显存按商品名称，非 vendor 标识）。CPU/RAM 为该单卡规格资源；系统盘 ${a.systemDiskGb}GB、数据盘 ${a.dataDiskGb}GB；未核实库存及起租卡数。`,
   {cpu:positive(a.cpuCores,'cpu'),ram:positive(a.memoryGb,'ram'),disk:positive(a.dataDiskGb,'disk')});
 });
}
function parseDdd(input) {
 return all(tree(input),n=>n.tag==='table').filter(t=>byClass(t,'app-spec-box').length).flatMap(t=>{
  const rows=all(t,n=>n.tag==='tr'),header=cells(rows[0]);
  if(header[6]!=='小时价格'||header[7]!=='月价格')throw new Error('D hourly/monthly headers changed');
  return byClass(t,'app-spec').map(row=>{
   const r=JSON.parse(decodeURIComponent(row.attrs['data-spec'])),c=cells(row);
   const count=positive(r.gpu_count,'gpu_count'),price=positive(r.hour_price,'hour_price');
   if(!Number.isInteger(count)||!r.sn||c[0]!==`NVIDIA ${r.gpu_model}`||Number(c[1].replace(/\s*G$/,''))!==r.gpu||c[2]!==`${r.cpu}核`||c[3]!==`${r.memory}G`||c[4]!==`${r.system_disk_size}GB`||c[5]!==`${r.data_disk_size}GB`||!/^￥\d+(?:\.\d+)?$/.test(c[6])||Number(c[6].slice(1))!==price)throw new Error('D visible row does not match SKU metadata');
   return offer(/^(3090|4090)$/.test(r.gpu_model)?`RTX ${r.gpu_model}`:r.gpu_model,positive(r.gpu,'memory'),price/count,`ddd:container:${r.sn}`,`官方容器套餐原价 ${price} 元/小时；${count} 卡，折合每卡=${price}/${count}。须按原套餐租用；CPU/RAM 为整套餐；系统盘 ${r.system_disk_size}GB、数据盘 ${r.data_disk_size}GB。不使用首页宣传起价或月租价。`,{gpuCount:count,cpu:positive(r.cpu,'cpu'),ram:positive(r.memory,'ram'),disk:positive(r.data_disk_size,'disk')});
  });
 });
}
function parseSpace(input) {
 return payload(input).flatMap(r=>{
  // Generic “large VRAM” labels cannot identify a chip; never infer from FLOPS.
  if(!/^RTX\s+\d{4}D?(?:\s+高配版)?$/.test(r.gpu??''))return [];
  if(!Number.isInteger(r.id))throw new Error('SpaceHPC missing SKU id');
  return [offer(r.gpu.replace(/\s+高配版$/,''),positive(r.vram,'vram'),r.unitPrice,`spacehpc:sku-${r.id}:${r.gpu}`,`官方实时规格 API；原名称 ${r.gpu}；unitPrice 为官网“时”选项人民币报价，未使用 dayPrice/monthPrice 或前端备用样例。高配版保持独立 SKU；公开响应未列起租卡数、CPU/RAM 或可用库存。`)];
 });
}
function parseGitee(input) {
 const d=JSON.parse(input);
 if(!Array.isArray(d.items)||!Number.isInteger(d.total)||d.total<d.items.length)throw new Error('Gitee market items/total schema changed');
 return d.items.flatMap(r=>{
  if(r.cpu_product===true||r.product_type!=='physical_gpu')return [];
  if(!r.product_id||!r.machine_id||!r.gpu_model||r.gpu_type!=='gpu')throw new Error('Gitee GPU SKU schema changed');
  const model=r.gpu_model.replace(/^MTT S(\d+)$/,'摩尔线程 S$1').replace(/^Ascend /,'昇腾 ').replace('RTX 4090 D','RTX 4090D');
  return [offer(model,positive(r.vram,'vram'),r.hour_price,`gitee:physical_gpu:product-${r.product_id}:machine-${r.machine_id}`,`模力方舟官方算力市场；原型号 ${r.gpu_model}；hour_price 为人民币/卡时；gpu_num=${r.gpu_num}、gpu_idle=${r.gpu_idle} 是资源池总数/空闲数，不是报价套餐卡数，不据此除价。unavailable_for_start=${r.unavailable_for_start}，health_status=${r.health_status}；不保证当前可租。CPU/RAM 为商品所列资源；系统盘 ${r.system_disk}GB、数据盘 ${r.data_disk}GB。`,{cpu:positive(r.cpu_num,'cpu'),ram:positive(r.ram,'ram'),disk:positive(r.data_disk,'disk')})];
 });
}
function parseXiangong(input) {
 const d=JSON.parse(input);
 if(d.code!==200||d.success!==true||d.status!=='success'||!Array.isArray(d.data))throw new Error('Xiangong unsuccessful response or data schema changed');
 return d.data.map(r=>{
  if(typeof r.gpu_model!=='string'||!r.gpu_model.trim()||typeof r.name!=='string'||!r.name.trim()||!Array.isArray(r.data_center))throw new Error('Xiangong GPU schema changed');
  if(!Number.isSafeInteger(r.price_per_hour)||r.price_per_hour<=0||r.price_per_hour_max!==r.price_per_hour)throw new Error('Xiangong hourly price invalid or range not verified');
  if(r.min!==1)throw new Error(`Xiangong 最小选卡数语义未支持：min=${r.min}，当前仅接受 min===1`);
  if(!Number.isSafeInteger(r.max)||r.max<0)throw new Error('Xiangong maximum GPU quantity invalid');
  // Until the core supports minimum quantities separately from bundle multiples,
  // only explicitly single-card minimums are accepted.
  // max is a changing selection limit: never divide price or include it in identity.
  const model=r.gpu_model.replace(/RTX\s+4090\s+D\b/,'RTX 4090D');
  return offer(model,positive(r.gpu_memory,'gpu_memory'),r.price_per_hour/1e8,
   `xiangong:public:ondemand:${r.gpu_model}:${r.name}:${r.cpu_name}:minimum-${r.min}`,
   `匿名官方 machine/list；原型号 ${r.gpu_model}；price_per_hour=${r.price_per_hour}，官网除以1e8显示人民币“1 GPU / 小时”。min=${r.min} 为最少购买卡数，非整机套餐、非购买倍数；max=${r.max} 为当前数量上限，不据此除价。CPU ${r.cpu_core} 核、RAM ${r.memory}GB 为每卡所配资源，实际选卡总资源按官网乘数量；系统盘 ${r.system_disk}GB、数据盘 ${r.data_disk}GB。公开机房：${r.data_center.map(c=>c.name).join('、')||'无'}；不保证下单时库存。扩容盘、付费镜像及其他账单项目未计入。`,
   {minGpuCount:r.min,cpu:positive(r.cpu_core,'cpu_core'),ram:positive(r.memory,'memory'),disk:positive(r.data_disk,'data_disk')});
 });
}
const xiangongUrl='https://api.xiangongyun.com/api/machine/list';
const giteeUrl='https://moark.com/api/base/market/products?size=100&page=1';
export const DOMESTIC_EXTRA_ADAPTERS = [
 {id:'gpufree',provider:'算力自由',providerUrl:'https://www.gpufree.cn/',url:'https://www.gpufree.cn/api/v1/public/instance/resources/hot',kind:'official-api',parse:parseFree},
 {id:'ddd',provider:'D算力（亿速云）',providerUrl:'https://www.ddd.cn/',url:'https://www.ddd.cn/gpu/',kind:'official-page',parse:parseDdd},
 {id:'spacehpc',provider:'星海智算',providerUrl:'https://spacehpc.com/',url:'https://spacehpc.com/api/console/v2/VmGPU/listVmConfigUnit',kind:'official-api',parse:parseSpace},
 {id:'gitee-compute',provider:'Gitee AI',providerUrl:'https://ai.gitee.com/',url:giteeUrl,kind:'official-api',parse:parseGitee,
  async collect({get}) {
   const offers=[];let seen=0,total=Infinity;
   for(let page=1;seen<total;page++){
    if(page>20)throw new Error('Gitee pagination exceeded 20 pages');
    const response=await get(giteeUrl.replace('page=1',`page=${page}`));
    if(response.status!=='online')throw new Error(`Gitee page ${page}: ${response.status}`);
    const rows=parseGitee(response.text),data=JSON.parse(response.text);
    if(!data.items.length&&seen<data.total)throw new Error('Gitee incomplete pagination');
    seen+=data.items.length;total=data.total;offers.push(...rows);
   }
   if(new Set(offers.map(r=>r.variant)).size!==offers.length)throw new Error('Gitee pagination duplicated SKU');
   return offers;
  }},
 {id:'xiangong',provider:'仙宫云',providerUrl:'https://www.xiangongyun.com/',url:xiangongUrl,kind:'official-api',parse:parseXiangong,
  async collect({get}) {
   // The only POST endpoint used here is this verified anonymous read-only listing.
   const response=await get(xiangongUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({group:null})});
   if(response.status!=='online')throw new Error(`Xiangong machine/list: ${response.status}`);
   return parseXiangong(response.text);
  }}
];
const blocker=(provider,url,status,reason)=>({provider,url,status,reason:`2026-11-28（北京时间）实测：${reason}`});
export const DOMESTIC_EXTRA_BLOCKERS = [
 blocker('趋动云','https://www.virtaicloud.com/','service-change','首页公告开发、训练、推理等功能（模型广场除外）停止服务；未获取可用 GPU 小时报价表，不据旧介绍生成报价。'),
 blocker('潞晨云','https://cloud.luchentech.com/','no-public-hourly-price','实际页面为企业算力/模型服务介绍及联系入口，未返回可解析 GPU 小时规格价格。'),
 blocker('PPIO 派欧云','https://ppio.com/pricing?gpu=1','service-change','官方价格页显示“GPU服务即将下线”，所见模型价格不是 GPU 时租；未据 token 价格生成 GPU 报价。'),
 blocker('并行智算云','https://ai.paratera.com/','timeout','本次 HTTP 获取约16秒超时且未返回正文；浏览检索同样超时。原因未进一步确认，不推断需登录。'),
 blocker('无问芯穹','https://cloud.infini-ai.com/','no-public-hourly-price','直接 HTTP 获取 TLS 失败；浏览工具重定向至 infinigence-ai.com 企业介绍页，未取得 GPU 小时规格表。'),
 blocker('晨涧云','https://api.mornai.cn/app-api/cloud/resource/gpu?tenant-id=1','unsupported-price-unit','匿名 GET 成功返回 minPrice/basePrice；对应官网市场组件标注“/天”，不可除以24冒充按需小时价；容器询价客户端另用 POST。'),
 blocker('智川云','https://gpuhome.cc/','dynamic-unresolved','重试 HTTP 得到前端壳；其 /jse/index-index-B_nEKUv8.js 获取 TLS 失败，未取得单位和价格可一起核验的正文。'),
 blocker('骋风算力','https://www.cfgpu.com/','empty-response','本次 HTTP 请求成功结束但正文为空，未获得报价行；未推断登录或服务关闭。'),
 blocker('OneLinkAI 万联易算','https://onelinkai.cloud/gpucloud','timeout','官方 GPU 页面本次请求超时无正文；pricingList 返回的是模型 API 定价，不能充作 GPU 小时价。'),
 blocker('OneThingAI','https://onethingai.com/','quote-required','官网返回裸金属产品配置和联系商务询价入口；未返回可核对的 GPU 小时金额，不使用目录转载价格。')
];
