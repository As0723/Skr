const form = document.querySelector('#payment-form');
const amountInput = document.querySelector('#amount');
const noteInput = document.querySelector('#note');
const payButton = document.querySelector('#pay-button');
const errorBox = document.querySelector('#form-error');
const qrPanel = document.querySelector('#qr-panel');
const successPanel = document.querySelector('#success-panel');
const qrcodeBox = document.querySelector('#qrcode');
const countdown = document.querySelector('#countdown');
const presets = [...document.querySelectorAll('[data-amount]')];

let currentOrder = null;
let pollTimer = null;
let countdownTimer = null;
let expiresAt = 0;

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}
function clearTimers() {
  if (pollTimer) clearInterval(pollTimer);
  if (countdownTimer) clearInterval(countdownTimer);
  pollTimer = null;
  countdownTimer = null;
}
function formatMoney(value) {
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function validAmount(value) {
  const raw = String(value).trim();
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)) return false;
  const cents = Math.round(Number(raw) * 100);
  return Number.isSafeInteger(cents) && cents >= 1 && cents <= 10000000;
}
presets.forEach(button => button.addEventListener('click', () => {
  amountInput.value = button.dataset.amount;
  amountInput.focus();
}));
amountInput.addEventListener('input', () => {
  errorBox.hidden = true;
  presets.forEach(button => button.classList.toggle('selected', button.dataset.amount === amountInput.value));
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  errorBox.hidden = true;
  const amount = amountInput.value.trim();
  if (!validAmount(amount)) {
    showError('请输入有效金额：¥0.01 至 ¥100,000.00，最多两位小数。');
    amountInput.focus();
    return;
  }

  payButton.disabled = true;
  payButton.querySelector('.button-text').textContent = '正在创建安全订单…';
  try {
    const response = await fetch('/api/alipay/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, note: noteInput.value.trim() || '自定义付款' })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '创建订单失败，请稍后重试。');
    currentOrder = result;
    renderQr(result);
  } catch (error) {
    showError(error.message || '网络连接失败，请稍后重试。');
  } finally {
    payButton.disabled = false;
    payButton.querySelector('.button-text').textContent = '生成支付宝付款码';
  }
});

function renderQr(order) {
  form.hidden = true;
  qrPanel.hidden = false;
  successPanel.hidden = true;
  document.querySelector('#qr-amount').textContent = '¥' + formatMoney(order.amount);
  document.querySelector('#order-no').textContent = order.orderNo;
  const openLink = document.querySelector('#open-alipay');
  openLink.href = order.qrCode;
  qrcodeBox.innerHTML = '';
  if (window.QRCode) {
    new QRCode(qrcodeBox, { text: order.qrCode, width: 220, height: 220, colorDark: '#11182b', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
  } else {
    const link = document.createElement('a');
    link.href = order.qrCode;
    link.textContent = '打开支付宝付款链接';
    link.target = '_blank';
    link.rel = 'noopener';
    qrcodeBox.appendChild(link);
  }
  expiresAt = Date.now() + (order.expiresIn || 900) * 1000;
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);
  pollTimer = setInterval(checkPayment, 4000);
}
function updateCountdown() {
  const seconds = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
  countdown.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  if (seconds === 0) {
    clearTimers();
    document.querySelector('.qr-live').innerHTML = '<i></i> 二维码已超时';
  }
}
async function checkPayment() {
  if (!currentOrder) return;
  try {
    const response = await fetch('/api/alipay/status?out_trade_no=' + encodeURIComponent(currentOrder.orderNo), { cache: 'no-store' });
    const result = await response.json();
    if (response.ok && result.paid === true) showSuccess(result);
  } catch (_) {
    // Keep polling; transient network errors do not imply payment failure.
  }
}
function showSuccess(result) {
  clearTimers();
  qrPanel.hidden = true;
  form.hidden = true;
  successPanel.hidden = false;
  document.querySelector('#success-amount').textContent = '¥' + formatMoney(result.amount || currentOrder.amount);
  document.querySelector('#success-order').textContent = '订单号：' + currentOrder.orderNo;
}
document.querySelector('#copy-order').addEventListener('click', async () => {
  if (!currentOrder) return;
  try {
    await navigator.clipboard.writeText(currentOrder.orderNo);
    document.querySelector('#copy-order').textContent = '已复制';
  } catch (_) {
    document.querySelector('#copy-order').textContent = currentOrder.orderNo;
  }
});
document.querySelector('#new-payment').addEventListener('click', () => {
  clearTimers();
  currentOrder = null;
  qrPanel.hidden = true;
  successPanel.hidden = true;
  form.hidden = false;
  qrcodeBox.innerHTML = '';
  amountInput.focus();
});
document.querySelector('#done-button').addEventListener('click', () => {
  clearTimers();
  currentOrder = null;
  successPanel.hidden = true;
  form.hidden = false;
  amountInput.value = '';
  noteInput.value = '';
});
