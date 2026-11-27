// Public official price pages only. No network calls, credentials, inventory
// inference, currency conversion, or fallback decisions occur in these parsers.
const clean = value => String(value ?? '').replace(/\s+/gu, ' ').trim();
function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp|thinsp|ensp|emsp|dollar|euro);/gi, (_, entity) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', thinsp: ' ', ensp: ' ', emsp: ' ', dollar: '$', euro: '€' }[entity.toLowerCase()];
  });
}

// Small inert HTML tree for explicit published table/card structures. Scripts,
// styles, JSON-LD, navigation prices and embedded code are never executed.
function tree(html) {
  if (typeof html !== 'string') throw new TypeError('Official page input must be text.');
  const root = { tag: 'root', attrs: {}, children: [] };
  const stack = [root];
  const source = html.replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  for (const token of source.matchAll(/<(?:[^<>"']|"[^"]*"|'[^']*')+>|[^<]+/g)) {
    const s = token[0];
    if (s[0] !== '<') { stack.at(-1).children.push(decode(s)); continue; }
    const closing = s.match(/^<\/([\w-]+)/);
    if (closing) {
      const index = stack.findLastIndex(n => n.tag === closing[1].toLowerCase());
      if (index > 0) stack.length = index;
      continue;
    }
    const opening = s.match(/^<([\w-]+)/);
    if (!opening) continue;
    const attrs = {};
    for (const match of s.slice(opening[0].length).matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      attrs[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? '');
    }
    const node = { tag: opening[1].toLowerCase(), attrs, children: [] };
    stack.at(-1).children.push(node);
    if (!voidTags.has(node.tag) && !s.endsWith('/>')) stack.push(node);
  }
  return root;
}
function all(node, predicate) {
  const out = [];
  for (const child of node.children) if (typeof child !== 'string') {
    if (predicate(child)) out.push(child);
    out.push(...all(child, predicate));
  }
  return out;
}
const text = node => node ? clean(node.children.map(c => typeof c === 'string' ? c : text(c)).join(' ')) : '';
const hasClass = (n, name) => (n.attrs.class ?? '').split(/\s+/).includes(name);
const byClass = (n, name) => all(n, c => hasClass(c, name));
const firstClass = (n, name) => byClass(n, name)[0];
const cells = row => row.children.filter(n => typeof n !== 'string' && ['td', 'th'].includes(n.tag)).map(text);
const rows = table => all(table, n => n.tag === 'tr').map(cells).filter(c => c.length);
function positive(value) {
  const s = clean(value);
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s)) return null;
  const n = Number(s.replaceAll(',', ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}
function gb(value) { return positive(clean(value).match(/^([\d.]+)\s*GB$/i)?.[1]); }
function money(value) {
  const m = clean(value).match(/^(\$|US\$|USD|€|EUR)\s*([\d,.]+)(?:\s*\/(?:h|hr|hour))?$/i);
  const hourly = m && positive(m[2]);
  return hourly ? { hourly, currency: /€|EUR/i.test(m[1]) ? 'EUR' : 'USD' } : null;
}
function gpuName(value, memory) {
  let name = clean(value).replace(/^NVIDIA\s+/i, '').replace(/^Tesla\s+/i, '')
    .replace(/^A(4000|5000|6000)$/i, 'RTX A$1').replace(/\bRTX Pro\b/gi, 'RTX PRO')
    .replace(/^Quadro-RTX(\d+)/i, 'Quadro RTX $1').replace(/^B\s+(\d+)/, 'B$1');
  if (memory !== null && !/\d+(?:\.\d+)?\s*GB$/i.test(name)) name += ` ${memory}GB`;
  return name;
}
function quote(model, memory, price, notes, extra = {}) {
  if (!price || !model || (memory !== null && !(memory > 0))) return null;
  return { gpu: gpuName(model, memory), memory, ...price, priceType: 'ondemand', priceBasis: 'per-gpu-hour', priceNature: 'list', notes, ...extra };
}

function runpod(html) {
  const result = [];
  for (const row of byClass(tree(html), 'gpu_table-row')) {
    const model = text(firstClass(row, 'gpu_name'));
    if (!model || /\bMIG\b/i.test(model)) continue;
    const tags = text(firstClass(row, 'gpu_table-tags'));
    const memory = positive(tags.match(/([\d.]+)\s*GB\s*(?:VRAM|HBM\w*)/i)?.[1]);
    const priceNode = firstClass(row, 'gpu_table-price');
    if (!memory || !priceNode || !/\$.*\/hr/.test(text(priceNode))) continue;
    for (const [key, tier] of [['data-secure', 'Secure Cloud'], ['data-community', 'Community Cloud']]) {
      const hourly = positive(priceNode.attrs[key]);
      if (!hourly) continue;
      result.push(quote(model, memory, { hourly, currency: 'USD' },
        `Official Pods ${tier}; on-demand per-GPU hourly list rate; ${tags}; instance GPU count and stock not specified. Storage is additional.`,
        { variant: key === 'data-secure' ? 'secure' : 'community' }));
    }
  }
  return result;
}

function lambda(html) {
  const root = tree(html);
  const counts = new Map(all(root, n => n.attrs.role === 'tab').map(n => [n.attrs['aria-controls'], positive(text(n).match(/^(\d+)x$/)?.[1])]));
  const result = [];
  for (const panel of all(root, n => n.attrs.role === 'tabpanel')) {
    const count = counts.get(panel.attrs.id);
    if (!count || !Number.isInteger(count)) continue;
    for (const table of all(panel, n => n.tag === 'table')) {
      const [header, ...data] = rows(table);
      if (header?.join('|') !== 'Plan|VRAM/GPU|vCPUs|RAM|STORAGE|PRICE/GPU/HR*') continue;
      for (const c of data) {
        if (c.length !== 6 || !gb(c[1])) continue;
        const o = quote(c[0], gb(c[1]), money(c[5]),
          `Official on-demand ${count} GPU instance; original PRICE/GPU/HR ${c[5]} (already per GPU, not divided). Instance resources: ${c[2]} vCPUs, ${c[3]} RAM, ${c[4]} storage. Plus applicable sales tax/VAT/GST.`, { gpuCount: count });
        if (o) result.push(o);
      }
    }
  }
  return result;
}

function hyperstack(html) {
  const result = [];
  for (const card of byClass(tree(html), 'page-price_card')) {
    const heading = all(card, n => n.tag === 'h3').map(text).join(' ');
    if (heading !== 'On-Demand GPU Pricing') continue;
    const header = text(firstClass(card, 'page-price_card_head'));
    if (!/VRAM.*Max pCPUs per GPU.*Max RAM.*per GPU.*Pricing Per Hour/.test(header)) continue;
    for (const row of byClass(card, 'page-price_card_row_item')) {
      const c = byClass(row, 'page-price_card_row_item_col').map(text);
      if (c.length !== 5 || !positive(c[1])) continue;
      const o = quote(c[0], positive(c[1]), money(c[4]),
        `Official on-demand per-GPU hourly rate, billed per minute. Max pCPUs per GPU: ${c[2]}; Max RAM per GPU: ${c[3]} GB (maxima, not guaranteed allocation). GPU count/stock not specified.`);
      if (o) result.push(o);
    }
  }
  return result;
}

function verda(html) {
  const result = [];
  let gpuSection = false;
  for (const node of all(tree(html), n => n.tag === 'h2' || n.tag === 'table')) {
    if (node.tag === 'h2') { gpuSection = node.attrs.id === 'gpu-instances'; continue; }
    if (!gpuSection) continue;
    const [header, ...data] = rows(node);
    if (header?.join('|') !== 'Hardware|CPUs|RAM|GPU VRAM|Price|Spot price') continue;
    for (const c of data) {
      const hardware = c[0]?.match(/^(\d+)x\s+(.+?)\s+(\d+(?:\.\d+)?)GB$/);
      const memory = gb(c[3]);
      const count = hardware && positive(hardware[1]);
      // Only the currently published 1x rows establish the price basis here.
      // A future multi-GPU row needs re-verification before dividing its price.
      if (c.length !== 6 || count !== 1 || !memory || Number(hardware[3]) !== memory) continue;
      for (const [index, priceType] of [[4, 'ondemand'], [5, 'spot']]) {
        const price = money(c[index]);
        if (!price || !/\/h$/.test(c[index])) continue;
        const o = quote(hardware[2], memory, { ...price, hourly: price.hourly / count },
          `Official GPU instances ${priceType}; ${c[0]}; original ${price.hourly} ${price.currency}/instance-hour divided by ${count} confirmed GPU(s). ${c[1]} CPUs; ${c[2]} RAM. No live stock claim.`,
          { gpuCount: count, priceType, ...(positive(c[1]) ? { cpu: positive(c[1]) } : {}), ...(gb(c[2]) ? { ram: gb(c[2]) } : {}) });
        result.push(o);
      }
    }
  }
  return result;
}

function nebius(html) {
  const result = [];
  for (const block of byClass(tree(html), 'pc-highlight-table-block__root')) {
    const data = byClass(block, 'pc-highlight-table-block__row').map(row => byClass(row, 'pc-highlight-table-block__cell').map(text));
    if (data[0]?.join('|') !== 'Item|vCPUs|RAM, GB|Preemptible, GPU-hour *|On-demand, GPU-hour') continue;
    for (const c of data.slice(1)) {
      if (c.length !== 5) continue;
      // A lower bound or dynamic spot floor is not a fixed current offer.
      const o = quote(c[0], null, money(c[4]),
        `Official On-demand, GPU-hour price. VRAM and instance GPU count not specified; system resources shown: ${c[1]} vCPUs / ${c[2]} GB RAM. Dynamic spot/from prices excluded; no live stock claim.`);
      if (o) result.push(o);
    }
  }
  return result;
}

function ovh(html) {
  const result = [];
  for (const table of all(tree(html), n => n.tag === 'table')) {
    const [header, ...data] = rows(table);
    if (header?.join('|') !== 'Name|Memory|vCore|GPU|Storage|Public network|Private network|Price (excl. VAT / hour)|Price (excl. VAT / month)') continue;
    for (const c of data) {
      if (c.length !== 9 || /Coming soon/i.test(c[0])) continue;
      const gpu = c[3].match(/^(\d+)x\s+(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*GB\b[^)]*\)$/i);
      const price = money(c[7]);
      const count = gpu && positive(gpu[1]);
      if (!gpu || !count || !Number.isInteger(count) || !price) continue;
      const o = quote(gpu[2], positive(gpu[3]), { ...price, hourly: price.hourly / count },
        `Official public cloud Linux list rate; SKU ${c[0].split(' ')[0]}; original ${price.hourly} ${price.currency}/instance-hour divided by ${count} confirmed GPU(s). Excl. VAT; monthly/commitment column ignored. Instance resources: ${c[1]} RAM, ${c[2]} vCores, ${c[4]} storage. ${c[0]}.`,
        { gpuCount: count, variant: c[0].split(' ')[0], ...(positive(c[2]) ? { cpu: positive(c[2]) } : {}), ...(gb(c[1]) ? { ram: gb(c[1]) } : {}),
          ...(/out of stock/i.test(c[0]) ? { availability: 'unavailable' } : {}) });
      if (o) result.push(o);
    }
  }
  return result;
}

function tensordock(html) {
  const root = tree(html);
  const date = text(root).match(/Last Updated:\s*([A-Za-z]+ \d{1,2}, \d{4})/)?.[1];
  const timestamp = date ? Date.parse(`${date} 00:00:00 GMT`) : NaN;
  const sourcePublishedAt = Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : undefined;
  const result = [];
  for (const table of all(root, n => n.tag === 'table')) {
    const [header, ...data] = rows(table);
    if (header?.join('|') !== 'GPU model, resources not included|Typical hourly price, varies by host') continue;
    for (const c of data) {
      const gpu = c[0]?.match(/^(.+?)\s+(\d+(?:\.\d+)?)GB$/);
      if (c.length !== 2 || !gpu) continue;
      const o = quote(gpu[1], positive(gpu[2]), money(c[1]),
        `Official published typical hourly GPU price, varies by host; CPU/RAM/storage not included. Page Last Updated: ${date ?? 'not specified'}. Historical reference only, not current dashboard pricing or stock; instance GPU count not specified.`,
        { priceNature: 'typical', ...(sourcePublishedAt ? { sourcePublishedAt } : {}) });
      if (o) result.push(o);
    }
  }
  return result;
}

export const INTERNATIONAL_ADAPTERS = [
  { id: 'runpod', provider: 'RunPod', providerUrl: 'https://www.runpod.io/', url: 'https://www.runpod.io/pricing', parse: runpod },
  { id: 'lambda', provider: 'Lambda', providerUrl: 'https://lambda.ai/', url: 'https://lambda.com/instances', parse: lambda },
  { id: 'hyperstack', provider: 'Hyperstack', providerUrl: 'https://www.hyperstack.cloud/', url: 'https://www.hyperstack.cloud/gpu-pricing', parse: hyperstack },
  { id: 'verda', provider: 'Verda', providerUrl: 'https://verda.com/', url: 'https://verda.com/pricing', parse: verda },
  { id: 'nebius', provider: 'Nebius', providerUrl: 'https://nebius.com/', url: 'https://nebius.com/prices', parse: nebius },
  { id: 'ovh', provider: 'OVHcloud', providerUrl: 'https://www.ovhcloud.com/en/public-cloud/gpu/', url: 'https://www.ovhcloud.com/en/public-cloud/prices/', parse: ovh },
  { id: 'tensordock', provider: 'TensorDock', providerUrl: 'https://www.tensordock.com/', url: 'https://www.tensordock.com/cloud-gpus.html', parse: tensordock }
].map(adapter => Object.freeze({ ...adapter, kind: 'official-page' }));

// Evidence from an unauthenticated GET on 2026-11-28 (Asia/Shanghai). This is
// historical diagnostic context, not a permanent claim of inaccessibility.
export const INTERNATIONAL_BLOCKERS = [
  { provider: 'Scaleway', url: 'https://www.scaleway.com/en/pricing/gpu/', status: 'http-error',
    reason: '2026-11-28 public official GPU pricing GET returned HTTP 403 Forbidden in this environment. Search-index snippets were not used as direct pricing; no CAPTCHA bypass or authenticated endpoint attempted.' }
];
