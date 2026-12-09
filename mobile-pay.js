(() => {
  const form = document.querySelector('#mobile-pay-form');
  if (!form) return;
  const amount = document.querySelector('#mobile-amount');
  const note = document.querySelector('#mobile-note');
  const button = document.querySelector('#mobile-pay-button');
  const hint = document.querySelector('#mobile-pay-hint');

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const value = Number(amount.value);
    if (!Number.isFinite(value) || value < 0.01 || value > 100000) {
      hint.textContent = '请输入 0.01 至 100000.00 元之间的金额。';
      return;
    }
    button.disabled = true;
    button.textContent = '正在创建安全订单…';
    hint.textContent = '正在连接支付宝，请稍候。';
    try {
      const response = await fetch('/api/alipay/wap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amount.value, note: note.value })
      });
      const data = await response.json();
      if (!response.ok || !data.paymentUrl) throw new Error(data.error || '订单创建失败');
      window.location.assign(data.paymentUrl);
    } catch (error) {
      hint.textContent = error.message || '支付暂时不可用，请稍后重试。';
      button.disabled = false;
      button.innerHTML = '前往支付宝付款 <span>→</span>';
    }
  });
})();
