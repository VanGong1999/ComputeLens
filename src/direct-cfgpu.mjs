// Anonymous homepage price listings only. No account, market, order or inventory calls.
const homepage = 'https://www.cfgpu.com/';
function positive(value, label) {
 const text = String(value).trim();
 if (!/^\d+(?:\.\d+)?$/.test(text) || !Number.isFinite(Number(text)) || Number(text) <= 0) throw new Error(`CFGPU invalid ${label}: ${value}`);
 return Number(text);
}
function gpuName(title, memory) {
 const model = title.trim().replace(/^NVIDIA\s*/i, '')
  .replace(/[-\s]+\d+\s*GB$/i, '').replace(/-PCIE\b/i, ' PCIe');
 return `${model}${memory === null ? '' : ` ${memory}GB`}`;
}
function parseListing(input, type) {
 const response = JSON.parse(input);
 if (response.success !== true || response.errorCode !== null || !Array.isArray(response.content)) throw new Error('CFGPU unsuccessful response or listing schema changed');
 const seen = new Set();
 return response.content.flatMap(row => {
  // In particular, bare_metal /台/月 teaser prices never become hourly prices.
  if (row.type !== type) return [];
  if (typeof row.id !== 'string' || !row.id.trim() || typeof row.title !== 'string' || !row.title.trim() || !Array.isArray(row.attribute)) throw new Error('CFGPU missing SKU or attributes');
  if (typeof row.priceUnit !== 'string' || row.priceUnit.trim() !== '/卡/小时') throw new Error('CFGPU price unit is not verified per-card per-hour');
  const attributes = new Map();
  for (const a of row.attribute) {
   if (typeof a.key !== 'string' || typeof a.value !== 'string' || attributes.has(a.key)) throw new Error('CFGPU ambiguous attribute schema');
   attributes.set(a.key, a.value.trim());
  }
  const vram = attributes.get('显存')?.match(/^(\d+(?:\.\d+)?)\s*GB$/i);
  const memory = vram ? positive(vram[1], 'VRAM') : null;
  const ram = attributes.get('内存')?.match(/^(\d+(?:\.\d+)?)\s*GB\s*\/卡$/i);
  const cpu = attributes.get('CPU')?.match(/^(\d+)\s*核[^/]*\/卡$/);
  const variant = `cfgpu:${type}:${row.id}`;
  if (seen.has(variant)) throw new Error('CFGPU duplicate SKU');
  seen.add(variant);
  return [{
   gpu: gpuName(row.title, memory), memory, hourly: positive(row.price, 'hourly price'), currency: 'CNY',
   priceBasis: 'per-gpu-hour', priceType: 'ondemand', priceNature: 'list', variant,
   ...(ram ? {ram: positive(ram[1], 'RAM per card')} : {}),
   ...(cpu ? {cpu: positive(cpu[1], 'CPU per card')} : {}),
   notes: `官方首页展示价，服务 ${type}，商品 ${row.id}，原型号 ${row.title}；原价 ${row.price.trim()} 元${row.priceUnit}。` +
    [...attributes].map(([key,value])=>`${key}：${value}`).join('；') +
    '。仅明确每卡单位的 CPU/RAM 写入数值字段；其余规格保留原描述。首页不证明当前可租库存；算力市场跳转登录，库存及详细报价需登录核实。未给地区、卡数或购买倍数，不推断。扩容盘独立计费，未并入基础小时价。'
  }];
 });
}
export const CFGPU_ADAPTERS = ['container', 'vm'].map(type => {
 const url = `${homepage}api/cpi/${type}/list.json`;
 return {
  id: `cfgpu-${type}`, provider: '骋风算力', providerUrl: homepage, url, kind: 'official-api',
  parse: text => parseListing(text, type),
  async collect({get}) {
   const response = await get(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({})});
   if (response.status !== 'online') throw new Error(`CFGPU ${type}: ${response.status}`);
   return parseListing(response.text, type);
  }
 };
});
