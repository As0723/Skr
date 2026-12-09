(() => {
  const params = new URLSearchParams(window.location.search);
  const orderNo = params.get('out_trade_no') || '';
  const title = document.querySelector('#result-title');
  const message = document.querySelector('#result-message');
  const order = document.querySelector('#result-order');
  order.textContent = orderNo ? '订单号：' + orderNo : '未找到订单编号';

  if (!/^SKR\\d{13}[A-Z0-9]{6}$/.test(orderNo)) {
    title.textContent = '无法识别订单';
    message.textContent = '请返回网站重新发起付款。';
    return;
  }

  let attempts = 0;
  const check = async () => {
    attempts += 1;
    try {
      const response = await fetch('/api/alipay/status?out_trade_no=' + encodeURIComponent(orderNo), { cache: 'no-store' });
      const data = await response.json();
      const state = String(data.tradeStatus || data.trade_status || data.status || '').toUpperCase();
      if (data.paid === true || state === 'TRADE_SUCCESS' || state === 'TRADE_FINISHED') {
        title.textContent = '付款成功';
        message.textContent = '支付宝已确认交易成功。';
        return;
      }
      if (data.paid === false && (state === 'WAIT_BUYER_PAY' || state === 'NOTPAY')) {
        title.textContent = '等待付款';
        message.textContent = '订单尚未支付。若已付款，请稍后刷新核验。';
      } else {
        title.textContent = '正在核验付款结果';
        message.textContent = '尚未收到最终支付状态，系统会继续查询。';
      }
    } catch {
      message.textContent = '暂时无法查询，请稍后刷新页面。';
    }
    if (attempts < 8) window.setTimeout(check, 2500);
  };
  check();
})();
