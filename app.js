import { filterOffers, sortOffers, summarizeOffers, normalizeOffer } from './src/data-utils.mjs';
import { AUTO_REFRESH_MS, cacheBustedUrl } from './src/refresh-config.mjs';

const defaultFilters = () => ({ region: '全部', chip: '全部', tag: '', deployment: '全部', gpu: '全部', minStock: 0, minMemory: 0, gpuCount: '全部', interconnect: '全部', query: '' });
const state = { offers: [], platforms: [], meta: {}, filters: defaultFilters(), sort: 'price', resultTab: 'all', directoryTab: '全部', directoryQuery: '', loading: false };
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));

async function loadData({ silent = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  const refreshLabel = $('#syncState');
  if (refreshLabel) refreshLabel.textContent = silent ? 'REFRESHING / LIVE' : 'LOADING / LIVE';
  const updated = Date.now();
  try {
  const [catalogResponse, platformsResponse] = await Promise.all([fetch(cacheBustedUrl('./data/catalog.json', updated)), fetch(cacheBustedUrl('./data/platforms.json', updated))]);
  if (!catalogResponse.ok || !platformsResponse.ok) throw new Error('catalog request failed');
  const catalog = await catalogResponse.json();
  state.platforms = await platformsResponse.json(); state.meta = catalog.meta; state.offers = catalog.offers.map(normalizeOffer);
  const summary = summarizeOffers(state.offers);
  $('#heroOffers').textContent = summary.offers; $('#heroStock').textContent = summary.stock; $('#heroProviders').textContent = summary.providers; $('#datasetCount').textContent = summary.offers; $('#allCount').textContent = summary.offers; $('#nvidiaCount').textContent = state.offers.filter((offer) => offer.chip === 'nvidia').length; $('#ascendCount').textContent = state.offers.filter((offer) => offer.chip === 'ascend').length;
  $('#updatedAt').textContent = new Date(catalog.meta.updatedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); $('#liveOfferCount').textContent = catalog.meta.liveOfferCount ?? state.offers.length; $('#rssCount').textContent = catalog.meta.rssItemCount ?? 0; $('#platformCount').textContent = state.platforms.length; $('#liveSources').textContent = (catalog.meta.sourceHealth ?? []).filter((item) => item.status === 'online').length; $('#nativeCount').textContent = state.offers.filter((offer) => offer.chip === 'ascend').length;
  const models = [...new Set(state.offers.map((offer) => offer.gpu))].sort((a, b) => a.localeCompare(b)); $('#gpuSelect').querySelectorAll('option:not(:first-child)').forEach((option) => option.remove()); $('#gpuSelect').insertAdjacentHTML('beforeend', models.map((model) => `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`).join(''));
  render(); renderNetwork(); renderDirectory(); renderLiveLog();
  if (refreshLabel) refreshLabel.textContent = `SYNC / ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`;
  } finally { state.loading = false; }
}

function getVisibleOffers() { let visible = filterOffers(state.offers, state.filters); if (state.resultTab !== 'all') visible = visible.filter((offer) => offer.chip === state.resultTab); return sortOffers(visible, state.sort); }

function offerMarkup(offer) {
  const price = offer.hourly === 0 ? '<span class="price free">FREE<small> / 活动额度</small></span>' : offer.hourly === null ? '<span class="price">—</span>' : `<span class="price">¥${offer.hourly.toFixed(2)}<small> / 小时</small></span>`; const stockWidth = Math.min(100, Math.max(12, offer.stock * 2)); const tags = offer.tags.slice(0, 2).map((tag) => `<span class="tag-pill">${escapeHtml(tag)}</span>`).join('');
  return `<article class="offer-row" data-id="${escapeHtml(offer.id)}" tabindex="0"><div class="provider"><span class="provider-logo">${escapeHtml(offer.provider.slice(0, 2))}</span><div><div class="provider-name">${escapeHtml(offer.provider)}</div><div class="provider-sub">${escapeHtml(offer.region)} · ${escapeHtml(offer.location)}</div></div></div><div class="offer-cell"><span class="cell-label">芯片 / 显存</span><span class="cell-value">${escapeHtml(offer.gpu)} · ${offer.memory}G</span></div><div class="offer-cell"><span class="cell-label">起步价格</span>${price}</div><div class="offer-cell"><span class="cell-label">库存</span><span class="stock-bar"><i><b style="width:${stockWidth}%"></b></i><span class="cell-value">${offer.stock}</span></span></div><div class="offer-cell"><span class="cell-label">能力标签</span><span class="tag-pills">${tags}</span></div><div class="offer-cell"><span class="priority">${escapeHtml(offer.priority)} <span class="cell-label">采集优先级</span></span></div></article>`;
}

function render() { const offers = getVisibleOffers(); $('#results').innerHTML = offers.map(offerMarkup).join(''); $('#emptyState').hidden = offers.length !== 0; $$('.offer-row').forEach((row) => { row.addEventListener('click', () => openDetail(row.dataset.id)); row.addEventListener('keydown', (event) => { if (event.key === 'Enter') openDetail(row.dataset.id); }); }); }

function openDetail(id) {
  const offer = state.offers.find((item) => item.id === id); if (!offer) return;
  $('#detailContent').innerHTML = `<div class="detail-inner"><p class="eyebrow">RESOURCE DETAIL / ${escapeHtml(offer.priority)}</p><h2>${escapeHtml(offer.provider)} · ${escapeHtml(offer.gpu)}</h2><p class="detail-meta">${escapeHtml(offer.region)} · ${escapeHtml(offer.location)} · 数据源：${escapeHtml(offer.source)}</p><div class="detail-stats"><div class="detail-stat"><small>每小时起价</small><b>${offer.hourly === 0 ? 'FREE' : offer.hourly === null ? '—' : `¥${offer.hourly.toFixed(2)}`}</b></div><div class="detail-stat"><small>显存 / 数量</small><b>${offer.memory}G × ${offer.gpuCount}</b></div><div class="detail-stat"><small>可用库存</small><b>${offer.stock} 台</b></div></div><ul><li>软件栈：${escapeHtml(offer.framework.join(' · ') || '待补充')}</li><li>互联：${escapeHtml(offer.interconnect)}</li><li>标签：${escapeHtml(offer.tags.join(' · '))}</li></ul><a class="detail-source" href="${escapeHtml(offer.sourceUrl)}" target="_blank" rel="noreferrer">访问 ${escapeHtml(offer.provider)} 来源链接 ↗</a></div>`; $('#detailDialog').showModal();
}

function renderNetwork() {
  const svg = $('#networkGraph'); const edges = $('#networkEdges'); const nodes = $('#networkNodes'); const grid = $('.graph-grid'); grid.innerHTML = Array.from({ length: 12 }, (_, index) => `<line x1="${index * 70}" y1="0" x2="${index * 70}" y2="390"/><line x1="0" y1="${index * 38}" x2="760" y2="${index * 38}"/>`).join('');
  const topOffers = sortOffers(state.offers.filter((offer) => offer.stock > 0), 'stock').slice(0, 10); const chipNames = [...new Set(topOffers.map((offer) => offer.gpu))].slice(0, 5); const chipPositions = chipNames.map((name, index) => ({ name, x: 280 + (index % 3) * 95, y: 125 + Math.floor(index / 3) * 105 })); const providerPositions = topOffers.map((offer, index) => ({ offer, x: 55 + (index % 2) * 155, y: 55 + Math.floor(index / 2) * 70 }));
  edges.innerHTML = providerPositions.map(({ offer, x, y }) => { const chip = chipPositions.find((item) => item.name === offer.gpu); return chip ? `<line class="network-edge" x1="${x}" y1="${y}" x2="${chip.x}" y2="${chip.y}"/>` : ''; }).join('');
  const chipMarkup = chipPositions.map(({ name, x, y }) => { const offer = state.offers.find((item) => item.gpu === name); const type = offer?.chip === 'ascend' ? 'ascend' : 'nvidia'; return `<g class="network-node ${type} pulse" data-gpu="${escapeHtml(name)}"><circle cx="${x}" cy="${y}" r="${Math.max(12, Math.min(24, (offer?.stock ?? 1) / 2))}"/><text x="${x}" y="${y + 4}" text-anchor="middle">${escapeHtml(name.replace('RTX ', ''))}</text><text class="node-label" x="${x}" y="${y + 34}" text-anchor="middle">${offer?.stock ?? 0} 台库存</text></g>`; }).join('');
  const providerMarkup = providerPositions.map(({ offer, x, y }) => `<g class="network-node platform" data-provider="${escapeHtml(offer.provider)}"><circle cx="${x}" cy="${y}" r="${Math.max(5, Math.min(10, offer.stock / 4))}"/><text x="${x + 15}" y="${y + 3}">${escapeHtml(offer.provider.slice(0, 8))}</text></g>`).join(''); nodes.innerHTML = chipMarkup + providerMarkup; $$('.network-node.platform').forEach((node) => node.addEventListener('click', () => { const offer = state.offers.find((item) => item.provider === node.dataset.provider); if (offer) openDetail(offer.id); })); svg.querySelectorAll('.network-node').forEach((node) => node.addEventListener('mouseenter', () => node.classList.add('pulse')));
}

function renderLiveLog() { const items = state.meta.rssItems ?? []; const fallback = state.offers.slice(0, 8).map((offer) => ({ title: `${offer.provider} / ${offer.gpu}`, description: `¥${offer.hourly ?? '—'} / 小时 · ${offer.source}` })); $('#liveLog').innerHTML = (items.length ? items : fallback).slice(0, 8).map((item, index) => `<div><b>${String(index + 1).padStart(2, '0')}</b> ${escapeHtml(item.title || item.description || 'source sync')}</div>`).join(''); }

function renderDirectory() {
  const health = new Map((state.meta.sourceHealth ?? []).map((item) => [item.name, item.status])); const query = state.directoryQuery.toLowerCase(); const platforms = state.platforms.filter((platform) => (state.directoryTab === '全部' || platform.region === state.directoryTab || (state.directoryTab === '国内' && platform.region === '全球')) && platform.name.toLowerCase().includes(query));
  $('#platformDirectory').innerHTML = platforms.map((platform) => { const status = health.get(platform.name); const isOffline = status && status !== 'online'; return `<article class="directory-card ${isOffline ? 'offline' : ''}"><a href="${escapeHtml(platform.url)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(platform.name)}</strong><span class="external">↗</span></a><p>${escapeHtml(platform.type)} · ${escapeHtml(platform.region)}${status ? ` · ${escapeHtml(status)}` : ''}</p><div class="directory-badges"><span class="priority">${escapeHtml(platform.priority)}</span><span>${status === 'online' ? 'ONLINE' : '待核实'}</span></div></article>`; }).join('');
}

function bindFilters() {
  $('#searchInput').addEventListener('input', (event) => { state.filters.query = event.target.value; render(); }); $('#gpuSelect').addEventListener('change', (event) => { state.filters.gpu = event.target.value; render(); }); $('#stockRange').addEventListener('input', (event) => { state.filters.minStock = Number(event.target.value); $('#stockOutput').textContent = event.target.value; render(); }); $('#sortSelect').addEventListener('change', (event) => { state.sort = event.target.value; render(); });
  $('#memorySelect').addEventListener('change', (event) => { state.filters.minMemory = Number(event.target.value); render(); }); $('#gpuCountSelect').addEventListener('change', (event) => { state.filters.gpuCount = event.target.value; render(); }); $('#interconnectSelect').addEventListener('change', (event) => { state.filters.interconnect = event.target.value; render(); });
  $$('[data-filter]').forEach((group) => group.addEventListener('click', (event) => { const button = event.target.closest('button'); if (!button) return; $$(`[data-filter="${group.dataset.filter}"] button`).forEach((item) => item.classList.remove('selected')); button.classList.add('selected'); state.filters[group.dataset.filter] = button.dataset.value === '全部' ? '全部' : button.dataset.value; render(); })); $$('[data-result-tab]').forEach((button) => button.addEventListener('click', () => { $$('[data-result-tab]').forEach((item) => item.classList.remove('active')); button.classList.add('active'); state.resultTab = button.dataset.resultTab; render(); })); $$('[data-directory-tab]').forEach((button) => button.addEventListener('click', () => { $$('[data-directory-tab]').forEach((item) => item.classList.remove('active')); button.classList.add('active'); state.directoryTab = button.dataset.directoryTab; renderDirectory(); })); $('#directorySearch').addEventListener('input', (event) => { state.directoryQuery = event.target.value; renderDirectory(); });
  $('#clearFilters').addEventListener('click', resetFilters); $('#emptyReset').addEventListener('click', resetFilters); $('#dialogClose').addEventListener('click', () => $('#detailDialog').close()); $('#detailDialog').addEventListener('click', (event) => { if (event.target === $('#detailDialog')) $('#detailDialog').close(); }); $('#randomPick').addEventListener('click', () => { const offer = state.offers[Math.floor(Math.random() * state.offers.length)]; openDetail(offer.id); });
}

function resetFilters() { state.filters = defaultFilters(); $('#searchInput').value = ''; $('#gpuSelect').value = '全部'; $('#memorySelect').value = '0'; $('#gpuCountSelect').value = '全部'; $('#interconnectSelect').value = '全部'; $('#stockRange').value = 0; $('#stockOutput').textContent = 0; $$('[data-filter] button').forEach((button) => button.classList.toggle('selected', button.dataset.value === '全部')); render(); }
function updateClock() { $('#clock').textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false }); }

bindFilters(); updateClock(); setInterval(updateClock, 1000); loadData().catch((error) => { $('#results').innerHTML = `<div class="empty-state">数据加载失败：${escapeHtml(error.message)}</div>`; const refreshLabel = $('#syncState'); if (refreshLabel) refreshLabel.textContent = 'SYNC / RETRYING'; }); setInterval(() => loadData({ silent: true }).catch(() => { const refreshLabel = $('#syncState'); if (refreshLabel) refreshLabel.textContent = 'SYNC / RETRYING'; }), AUTO_REFRESH_MS);
