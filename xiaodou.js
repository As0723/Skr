(() => {
  const form = document.querySelector('#xd-form');
  const amount = document.querySelector('#xd-amount');
  const note = document.querySelector('#xd-note');
  const channel = document.querySelector('#xd-channel');
  const submit = document.querySelector('#xd-submit');
  const hint = document.querySelector('#xd-hint');
  const orderView = document.querySelector('#xd-order');
  const successView = document.querySelector('#xd-success');
  let current = null;
  let poll = null;
  let countdown = null;
  let stopAt = 0;

  const money = value => Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const valid = value => /^\d{1,6}(?:\.\d{1,2})?$/.test(String(value).trim()) && Number(value) >= .01 && Number(value) <= 100000;
  function stopTimers() { clearInterval(poll); clearInterval(countdown); poll = countdown = null; }
  function message(text) { hint.textContent = text; }
  document.querySelectorAll('[data-amount]').forEach(button => button.addEventListener('click', () => { amount.value = button.dataset.amount; amount.focus(); }));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!valid(amount.value)) { message('请输入 ¥0.01 至 ¥100,000.00，最多两位小数。'); amount.focus(); return; }
    submit.disabled = true;
    submit.querySelector('span').textContent = '正在创建安全订单…';
    message('正在连接小豆开放支付平台。');
    try {
      const response = await fetch('/api/xiaodou/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amount.value.trim(), note: note.value.trim(), channel: channel.value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '订单创建失败');
      current = data;
      showOrder(data);
    } catch (error) { message(error.message || '网络暂时不可用，请稍后重试。'); }
    finally { submit.disabled = false; submit.querySelector('span').textContent = '生成安全付款订单'; }
  });

  function showOrder(data) {
    form.hidden = true; orderView.hidden = false; successView.hidden = true;
    document.querySelector('#xd-order-amount').textContent = '¥' + money(data.amount);
    document.querySelector('#xd-order-no').textContent = data.orderNo;
    document.querySelector('#xd-status').textContent = data.channel === 'WECHAT_H5' ? '等待微信支付' : '等待支付宝支付';
    const image = document.querySelector('#xd-qr');
    if (data.qrImage) { image.src = data.qrImage; image.hidden = false; }
    else { image.hidden = true; }
    const link = document.querySelector('#xd-pay-link');
    if (data.payUrl) { link.href = data.payUrl; link.hidden = false; }
    else { link.hidden = true; }
    stopTimers();
    stopAt = data.expireAt ? new Date(data.expireAt).getTime() : Date.now() + 600000;
    updateCountdown();
    countdown = setInterval(updateCountdown, 1000);
    poll = setInterval(checkStatus, 4000);
  }
  function updateCountdown() {
    const seconds = Math.max(0, Math.floor((stopAt - Date.now()) / 1000));
    document.querySelector('#xd-countdown').textContent = seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '支付时间已到';
  }
  async function checkStatus() {
    if (!current) return;
    try {
      const url = '/api/xiaodou/status?out_trade_no=' + encodeURIComponent(current.orderNo);
      const response = await fetch(url, { cache: 'no-store' });
      const data = await response.json();
      if (response.ok && data.paid === true) {
        stopTimers(); orderView.hidden = true; successView.hidden = false;
        document.querySelector('#xd-success-amount').textContent = '¥' + money(data.amount || current.amount);
        return;
      }
      if (response.ok) {
        document.querySelector('#xd-status').textContent = data.status === 'CLOSED' ? '订单已关闭，等待最终核验' : '等待付款 / 核验中';
      }
    } catch (_) { /* transient query errors do not imply failure */ }
  }
  document.querySelector('#xd-copy').addEventListener('click', async () => {
    if (!current) return;
    try { await navigator.clipboard.writeText(current.orderNo); document.querySelector('#xd-copy').textContent = '已复制'; }
    catch (_) { document.querySelector('#xd-copy').textContent = current.orderNo; }
  });
  function reset() {
    stopTimers(); current = null; orderView.hidden = true; successView.hidden = true; form.hidden = false;
    amount.value = ''; note.value = ''; message('订单金额以服务端校验结果为准。'); amount.focus();
  }
  document.querySelector('#xd-again').addEventListener('click', reset);
  document.querySelector('#xd-finish').addEventListener('click', reset);
})();