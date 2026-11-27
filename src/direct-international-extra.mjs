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
    const tag = opening[1].toLowerCase();
    // HTML allows omitted cell/row endings (the official Salad table uses them).
    const closeImplicit = tags => {
      const index = stack.findLastIndex(n => tags.includes(n.tag));
      const tableIndex = stack.findLastIndex(n => n.tag === 'table');
      if (index > tableIndex && index > 0) stack.length = index;
    };
    if (tag === 'td' || tag === 'th') closeImplicit(['td', 'th']);
    if (tag === 'tr') closeImplicit(['tr']);
    if (['thead', 'tbody', 'tfoot'].includes(tag)) closeImplicit(['thead', 'tbody', 'tfoot']);
    const node = { tag, attrs, children: [] };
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
  const m = clean(value).match(/^(\$|US\$|USD|€|EUR)\s*([\d,.]+)(?:\s*\/\s*(?:h|hr|hour))?$/i);
  const hourly = m && positive(m[2]);
  return hourly ? { hourly, currency: /€|EUR/i.test(m[1]) ? 'EUR' : 'USD' } : null;
}
function gpuName(value, memory) {
  let name = clean(value).replace(/^NVIDIA\s+/i, '').replace(/^Tesla\s+/i, '')
    .replace(/^A(4000|5000|6000)$/i, 'RTX A$1').replace(/\bRTX Pro\b/gi, 'RTX PRO')
    .replace(/^Quadro-RTX(\d+)/i, 'Quadro RTX $1').replace(/^B\s+(\d+)/, 'B$1').replace(/\bPCIE\b/g, 'PCIe').replace(/RTX PRO\s*6000/i, 'RTX PRO 6000').replace(/^RTX(4000|5000)$/, 'Quadro RTX $1');
  if (memory !== null && !/\d+(?:\.\d+)?\s*GB$/i.test(name)) name += ` ${memory}GB`;
  return name;
}
function quote(model, memory, price, notes, extra = {}) {
  if (!price || !model || (memory !== null && !(memory > 0))) return null;
  return { gpu: gpuName(model, memory), memory, ...price, priceType: 'ondemand', priceBasis: 'per-gpu-hour', priceNature: 'list', notes, ...extra };
}
const children = node => node.children.filter(n => typeof n !== 'string');
const visibleText = node => node.attrs['aria-hidden'] === 'true' ? '' : clean(node.children.map(n => typeof n === 'string' ? n : visibleText(n)).join(' '));
const usd = hourly => ({ hourly, currency: 'USD' });

function modal(html) {
  const result = [];
  for (const li of all(tree(html), n => n.tag === 'li')) {
    const label = text(children(li)[0]);
    if (!/^Nvidia /i.test(label) || !/\$.*\/\s*sec$/.test(visibleText(li))) continue;
    const amounts = byClass(li, 'sr-only').map(text).filter(v => positive(v));
    if (amounts.length !== 1) continue;
    const memoryMatch = label.match(/,\s*(\d+)\s*GB$/i);
    const memory = memoryMatch ? Number(memoryMatch[1]) : null;
    const model = label.replace(/,\s*\d+\s*GB$/i, '');
    result.push(quote(model, memory, usd(Number((Number(amounts[0]) * 3600).toFixed(8))),
      `Official serverless GPU rate $${amounts[0]}/GPU-second × 3600. CPU and RAM, storage and network charges are additional. GPU functions are preemptible by default; this is the regular usage tariff, not a non-preemptible guarantee. GPU count and unlisted VRAM remain unknown.`, { variant: 'serverless-standard' }));
  }
  return result;
}

function beam(html) {
  const section = all(tree(html), n => n.tag === 'section' && n.attrs.id === 'serverless')[0];
  if (!section || !all(section,n=>n.tag==='button' && n.attrs['aria-pressed']==='true').some(n=>text(n)==='Per hour')) return [];
  const result = [];
  // Immediate group heading separates public instant rates from committed spend.
  for (const group of all(section, n => n.tag === 'div' && children(n).some(c => c.tag==='div' && text(c)==='Start instantly'))) {
    for (const row of children(group)) {
      const c = children(row).filter(n=>n.tag==='span' && n.attrs['aria-hidden']!=='true').map(text);
      if (c.length !== 3 || !/ GB VRAM$/.test(c[1]) || !/\/hr$/.test(c[2])) continue;
      const o = quote(c[0], gb(c[1].replace(' VRAM','')), money(c[2]),
        'Official serverless instant GPU hourly component, billed by the millisecond. Attached CPU and RAM are additional (not included in the GPU quote); committed-spend rows and example endpoint totals excluded.', { variant:'serverless-instant' });
      if (o) result.push(o);
    }
  }
  return result;
}

function jarvis(html) {
  const root = tree(html);
  const group = all(root,n=>n.attrs.role==='group' && n.attrs['aria-labelledby']==='gpu-qty-label')[0];
  // Only the verified initial 1-GPU state is supported; do not infer bundles.
  if (!group || !all(group,n=>n.tag==='button' && n.attrs['aria-pressed']==='true').some(n=>/^1\s*×$/.test(text(n)))) return [];
  const result=[];
  for(const table of all(root,n=>n.attrs.role==='table' && n.attrs['aria-label']==='GPU prices per hour')) {
    const rs=all(table,n=>n.attrs.role==='row').map(n=>children(n).map(text));
    if(rs[0]?.join('|')!=='GPU|VRAM|vCPUs|RAM|On-demand / hr|Spot / hr') continue;
    for(const c of rs.slice(1)) {
      if(c.length!==6 || !gb(c[1])) continue;
      for(const [index,priceType] of [[4,'ondemand'],[5,'spot']]) {
        const amounts=[...c[index].matchAll(/\$\s*(\d+(?:\.\d+)?)/g)];
        if(amounts.length!==1 || !positive(amounts[0][1])) continue;
        const hourly=Number(amounts[0][1]);
        result.push(quote(c[0],gb(c[1]),usd(hourly),
          `Official ${priceType} instance tariff; selected 1× GPU, original $${hourly}/instance-hour divided by 1 confirmed GPU. ${c[2]} vCPUs; ${c[3]} RAM. USD dollar column only; spot instances can be interrupted. Stock not inferred.`,
          {gpuCount:1,priceType,variant:'instance-1x',...(positive(c[2])?{cpu:positive(c[2])}:{}),...(gb(c[3])?{ram:gb(c[3])}:{})}));
      }
    }
  }
  return result;
}

function thunder(html) {
  const result=[];
  for(const table of all(tree(html),n=>n.tag==='table')) {
    if(text(all(table,n=>n.tag==='caption')[0])!=='GPU instance prices') continue;
    const rs=all(table,n=>n.tag==='tr');
    if(cells(rs[0]).join('|')!=='GPU|VRAM|vCPUs|RAM|Disk|Price|Action') continue;
    for(const row of rs.slice(1)) {
      const c=cells(row);
      const links=all(row,n=>n.tag==='a' && /[?&]gpuCount=1(?:&|$)/.test(n.attrs.href??''));
      if(c.length!==7 || !gb(c[1]) || !links.length) continue;
      const o=quote(c[0],gb(c[1]),money(c[5]),
        `Official instance hourly rate; launch URL explicitly selects gpuCount=1. Original ${c[5]}/instance divided by 1 GPU. vCPUs: ${c[2]}; RAM: ${c[3]}; disk: ${c[4]}. Ranges/maxima are not guaranteed allocations; extra resources/storage billed separately.`,{gpuCount:1,variant:'instance-1x'});
      if(o) result.push(o);
    }
  }
  return result;
}

function salad(html) {
  const result=[];
  for(const table of all(tree(html),n=>n.tag==='table')) {
    if(!/^USD per GPU-hour by priority tier/.test(text(all(table,n=>n.tag==='caption')[0]))) continue;
    const [header,...data]=rows(table);
    if(header?.join('|')!=='GPU|VRAM|High|Medium|Low|Lowest|$/mo (Lowest)') continue;
    for(const c of data) {
      if(c.length!==7 || !gb(c[1])) continue;
      for(const [index,tier] of [[2,'high'],[3,'medium'],[4,'low'],[5,'lowest']]) {
        const o=quote(c[0],gb(c[1]),money(c[index]),
          `Official on-demand ${tier} priority USD/GPU-hour list rate; billed by running seconds. vCPU and RAM included. Priority is not a spot auction: higher priority may preempt lower tiers; even high priority can lose a disconnected node. Replica/GPU count and live availability not specified by this price table.`,{variant:`priority-${tier}`});
        if(o)result.push(o);
      }
    }
  }
  return result;
}

function paperspace(html) {
  const root=tree(html), result=[];
  // The official explanation establishes base per-GPU rates: 2x/4x/8x
  // instances multiply the specs AND price of the base type. No bundle inferred.
  if(!/Simply double, quadruple, etc\. the specs and price of each type above/.test(text(root)))return [];
  for(const card of byClass(root,'instance-type-holder-flex')) {
    const name=text(firstClass(card,'instance-names'));
    const prices=byClass(card,'instance-price-2');
    if(!name || /\bx\d+/i.test(name) || prices.length!==1)continue;
    const wraps=byClass(card,'instance-price-wrap');
    if(wraps.length!==1 || !/^\$\s*[\d.]+\s*\/ hour$/.test(text(wraps[0]))) continue;
    const specs=all(card,n=>n.tag==='li').map(text);
    if(!specs.some(s=>/\bGPU\b/.test(s)))continue;
    const memory=positive(specs.join(' ').match(/(\d+(?:\.\d+)?)\s*GB\s*GPU\b/)?.[1]);
    const o=quote(name,memory,money(text(wraps[0])),
      `Official base GPU instance hourly list rate. The page states multi-GPU variants multiply base specs and price by GPU number, establishing this per-GPU rate; bundle count omitted. ${specs.join('; ')}. Storage/add-ons may cost extra. Starred commitment prices, ambiguous multi-price cards, monthly/effective-hourly prices and multi-GPU cards excluded.`,{variant:`core-${name.toLowerCase()}`});
    if(o)result.push(o);
  }
  return result;
}

export const INTERNATIONAL_EXTRA_ADAPTERS = [
  {id:'modal-extra',provider:'Modal',providerUrl:'https://modal.com/',url:'https://modal.com/pricing',kind:'official-page',parse:modal},
  {id:'beam-extra',provider:'Beam',providerUrl:'https://www.beam.cloud/',url:'https://www.beam.cloud/pricing',kind:'official-page',parse:beam},
  {id:'jarvislabs-extra',provider:'JarvisLabs',providerUrl:'https://jarvislabs.ai/',url:'https://jarvislabs.ai/pricing',kind:'official-page',parse:jarvis},
  {id:'thundercompute-extra',provider:'Thunder Compute',providerUrl:'https://www.thundercompute.com/',url:'https://www.thundercompute.com/pricing',kind:'official-page',parse:thunder},
  {id:'salad-extra',provider:'SaladCloud',providerUrl:'https://salad.com/',url:'https://salad.com/pricing/',kind:'official-page',parse:salad},
  {id:'paperspace-extra',provider:'Paperspace',providerUrl:'https://www.paperspace.com/',url:'https://www.paperspace.com/pricing',kind:'official-page',parse:paperspace},
];

// Dated observations of these exact public GETs, not claims that a provider
// has no API. Never bypass access controls or supply login credentials here.
export const INTERNATIONAL_EXTRA_BLOCKERS = [
  {provider:'QuickPod',url:'https://www.quickpod.io/',status:'dynamic',reason:'2026-11-27 UTC anonymous GET 200: 2,409-byte JavaScript app shell; no public GPU price rows in the response. Browser/API investigation needed; aggregator fallback allowed.'},
  {provider:'Clore.ai',url:'https://clore.ai/',status:'no-public-price',reason:'2026-11-27 UTC anonymous GET 200: marketing/application page did not expose extractable current USD/EUR/CNY hourly GPU rental rows. No authenticated marketplace calls attempted; aggregator fallback allowed.'},
  {provider:'Novita AI',url:'https://novita.ai/pricing',status:'no-public-price',reason:'2026-11-27 UTC anonymous GET 200: server-rendered default model API pricing is token-based; GPU tab hourly rows absent from this response. No token prices treated as GPU prices; aggregator fallback allowed.'},
  {provider:'DigitalOcean',url:'https://www.digitalocean.com/pricing/gpu-droplets',status:'http-403',reason:'2026-11-27 UTC direct anonymous GET returned HTTP 403 in this environment; search/browser index can read the official page but is not the collector response. No access-control bypass attempted; aggregator fallback allowed.'},
];
