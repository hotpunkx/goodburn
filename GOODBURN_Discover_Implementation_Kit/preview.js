// Standalone mock interactions. Use the real app handlers when integrating.
const requests = [{title:'Medical support', amount:1}, {title:'Community clinic supplies', amount:25}];
const byId = (id) => document.getElementById(id);
const starred = new Set();
const filters = [...document.querySelectorAll('[data-view]')];
const presets = [...document.querySelectorAll('.gb-presets button')];
let index = 0;
let view = 'all';
let preset = 'Full';
const visible = () => requests.filter((request) => view === 'all' || starred.has(request));
function render() {
  const items = visible();
  index = (index + items.length) % (items.length || 1);
  const request = items[index];
  document.querySelector('.gb-card').hidden = !request;
  document.querySelector('.gb-actions').hidden = !request;
  byId('empty').hidden = Boolean(request);
  if (!request) return;
  byId('request-title').textContent = request.title;
  byId('request-amount').textContent = request.amount + ' USDC';
  byId('star').setAttribute('aria-pressed', starred.has(request));
  const amount = preset === 'Full' ? request.amount : Math.min(Number(preset), request.amount);
  const fee = amount * 0.05;
  byId('gift-amount').textContent = amount.toFixed(2) + ' USDC';
  byId('gift-fee').textContent = fee.toFixed(2) + ' USDC';
  byId('gift-net').textContent = (amount - fee).toFixed(2) + ' USDC';
}
filters.forEach((button) => button.onclick = () => {
  view = button.dataset.view;
  index = 0;
  filters.forEach((filter) => filter.setAttribute('aria-pressed', filter === button));
  render();
});
presets.forEach((button) => button.onclick = () => {
  preset = button.textContent;
  presets.forEach((option) => option.setAttribute('aria-pressed', option === button));
  render();
});
byId('skip').onclick = () => { index++; render(); };
byId('undo').onclick = () => { index--; render(); };
byId('star').onclick = () => {
  const request = visible()[index];
  if (!request) return;
  if (starred.has(request)) starred.delete(request);
  else starred.add(request);
  render();
};
function give() {
  if (!visible()[index]) return;
  byId('latest').textContent = 'Demo gift · ' + byId('gift-net').textContent + ' to the cause';
  byId('status').textContent = 'Preview only · no USDC was sent.';
}
byId('give').onclick = give;
byId('settle').onclick = give;
byId('quick').onclick = () => {
  if (byId('quick-setting').checked) give();
  else byId('status').textContent = 'Turn on Quick Give in Gift settings to try it.';
};
byId('bridge').onclick = () => { byId('status').textContent = 'Bridge opens the existing Bridge screen in the app.'; };
document.querySelectorAll('.gb-sidebar button').forEach((button) => button.onclick = () => {
  byId('status').textContent = button.textContent + ' uses the real app navigation when integrated.';
});
render();
