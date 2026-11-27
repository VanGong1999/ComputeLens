import { filterOffers, sortOffers, summarizeOffers, normalizeOffer } from './src/data-utils.mjs';

const state = { offers: [], filters: { region: '全部', chip: '全部', tag: '', gpu: '全部', minStock: 0, query: '' }, sort: 'price', resultTab: 'all' };
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

async function loadData() {
  const response = await fetch('./data/catalog.json');
  const json = await response.json();
  state.offers = json.offers.map(normalizeOffer);
  const summary = summarizeOffers(state.offers);
  $('#heroOffers').textContent = summary.offers;
  $('#heroStock').textContent = summary.stock;
  $('#heroProviders').textContent = summary.providers;
  $('#datasetCount').textContent = summary.offers;
  $('#allCount').textContent = summary.offers;
  $('#nvidiaCount').textContent = state.offers.filter((offer) => offer.chip === 'nvidia').length;
  $('#ascendCount').textContent = state.offers.filter((offer) => offer.chip === 'ascend').length;
  $('#updatedAt').textContent = new Date(json.meta.updatedAt).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }).replace('/', '.');
  const models = [...new Set(state.offers.map((offer) => offer.gpu))].sort((a, b) => a.localeCompare(b));
  $('#gpuSelect').insertAdjacentHTML('beforeend', models.map((model) => `<option value="${model}">${model}</option>`).join(''));
  render();
}

function getVisibleOffers() {
  let visible = filterOffers(state.offers, state.filters);
  if (state.resultTab !== 'all') visible = visible.filter((offer) => offer.chip === state.resultTab);
  return sortOffers(visible, state.sort);
}

function offerMarkup(offer) {
  const initials = offer.provider.slice(0, 2);
  const price = offer.hourly === 0 ? '<span class="price free">FREE<small> / 活动额度</small></span>' : offer.hourly === null ? '<span class="price">—</span>' : `<span class="price">¥${offer.hourly.toFixed(2)}<small> / 小时</small></span>`;
  const stockWidth = Math.min(100, Math.max(12, offer.stock * 2));
  const tags = offer.tags.slice(0, 2).map((tag) => `<span class="tag-pill">${tag}</span>`).join('');
  return `<article class="offer-row" data-id="${offer.id}" tabindex="0"><div class="provider"><span class="provider-logo">${initials}</span><div><div class="provider-name">${offer.provider}</div><div class="provider-sub">${offer.region} · ${offer.location}</div></div></div><div class="offer-cell"><span class="cell-label">芯片 / 显存</span><span class="cell-value">${offer.gpu} · ${offer.memory}G</span></div><div class="offer-cell"><span class="cell-label">起步价格</span>${price}</div><div class="offer-cell"><span class="cell-label">库存</span><span class="stock-bar"><i><b style="width:${stockWidth}%"></b></i><span class="cell-value">${offer.stock}</span></span></div><div class="offer-cell"><span class="cell-label">能力标签</span><span class="tag-pills">${tags}</span></div><div class="offer-cell"><span class="priority">${offer.priority} <span class="cell-label">采集优先级</span></span></div></article>`;
}

function render() {
  const offers = getVisibleOffers();
  $('#results').innerHTML = offers.map(offerMarkup).join('');
  $('#emptyState').hidden = offers.length !== 0;
  $$('.offer-row').forEach((row) => { row.addEventListener('click', () => openDetail(row.dataset.id)); row.addEventListener('keydown', (event) => { if (event.key === 'Enter') openDetail(row.dataset.id); }); });
}

function openDetail(id) {
  const offer = state.offers.find((item) => item.id === id);
  if (!offer) return;
  $('#detailContent').innerHTML = `<div class="detail-inner"><p class="eyebrow">RESOURCE DETAIL / ${offer.priority}</p><h2>${offer.provider} · ${offer.gpu}</h2><p class="detail-meta">${offer.region} · ${offer.location} · 数据源：${offer.source}</p><div class="detail-stats"><div class="detail-stat"><small>每小时起价</small><b>${offer.hourly === 0 ? 'FREE' : offer.hourly === null ? '—' : `¥${offer.hourly.toFixed(2)}`}</b></div><div class="detail-stat"><small>显存 / 数量</small><b>${offer.memory}G × ${offer.gpuCount}</b></div><div class="detail-stat"><small>可用库存</small><b>${offer.stock} 台</b></div></div><ul><li>软件栈：${offer.framework.join(' · ') || '待补充'}</li><li>互联：${offer.interconnect}</li><li>标签：${offer.tags.join(' · ')}</li></ul><a class="detail-source" href="${offer.sourceUrl}" target="_blank" rel="noreferrer">访问 ${offer.provider} 官方来源 ↗</a></div>`;
  $('#detailDialog').showModal();
}

function bindFilters() {
  $('#searchInput').addEventListener('input', (event) => { state.filters.query = event.target.value; render(); });
  $('#gpuSelect').addEventListener('change', (event) => { state.filters.gpu = event.target.value; render(); });
  $('#stockRange').addEventListener('input', (event) => { state.filters.minStock = Number(event.target.value); $('#stockOutput').textContent = event.target.value; render(); });
  $('#sortSelect').addEventListener('change', (event) => { state.sort = event.target.value; render(); });
  $$('[data-filter]').forEach((group) => group.addEventListener('click', (event) => { const button = event.target.closest('button'); if (!button) return; $$("[data-filter='${group.dataset.filter}'] button").forEach((item) => item.classList.remove('selected')); button.classList.add('selected'); state.filters[group.dataset.filter] = button.dataset.value === '全部' ? '全部' : button.dataset.value; render(); }));
  $$('[data-result-tab]').forEach((button) => button.addEventListener('click', () => { $$('[data-result-tab]').forEach((item) => item.classList.remove('active')); button.classList.add('active'); state.resultTab = button.dataset.resultTab; render(); }));
  $('#clearFilters').addEventListener('click', resetFilters); $('#emptyReset').addEventListener('click', resetFilters);
  $('#dialogClose').addEventListener('click', () => $('#detailDialog').close()); $('#detailDialog').addEventListener('click', (event) => { if (event.target === $('#detailDialog')) $('#detailDialog').close(); });
  $('#randomPick').addEventListener('click', () => { const offer = state.offers[Math.floor(Math.random() * state.offers.length)]; openDetail(offer.id); });
}

function resetFilters() { state.filters = { region: '全部', chip: '全部', tag: '', gpu: '全部', minStock: 0, query: '' }; $('#searchInput').value = ''; $('#gpuSelect').value = '全部'; $('#stockRange').value = 0; $('#stockOutput').textContent = 0; $$('[data-filter] button').forEach((button) => button.classList.toggle('selected', button.dataset.value === '全部')); render(); }
function updateClock() { $('#clock').textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false }); }

bindFilters(); updateClock(); setInterval(updateClock, 1000); loadData().catch((error) => { $('#results').innerHTML = `<div class="empty-state">数据加载失败：${error.message}</div>`; });
