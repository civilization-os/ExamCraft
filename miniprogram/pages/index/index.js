const config = require('../../config');

Page({
  data: {
    webViewUrl: ''
  },

  onLoad(options) {
    const baseUrl = String(config.webViewUrl || '').trim();
    if (!baseUrl) return;

    // 支持通过小程序分享参数直达指定试卷/页面（如 ?route=exam-generator）
    const targetRoute = options && options.route ? `#/${options.route}` : '';
    this.setData({
      webViewUrl: `${baseUrl}${targetRoute}`
    });
  },

  onWebViewMessage(e) {
    console.log('[ExamCraft MiniProgram] web-view message:', e.detail);
  },

  onWebViewError(e) {
    console.error('[ExamCraft MiniProgram] web-view load error:', e.detail);
    wx.showToast({
      title: '页面加载失败，请检查业务域名配置',
      icon: 'none',
      duration: 3000
    });
  },

  onShareAppMessage() {
    return {
      title: 'ExamCraft AI - 智能组卷与在线考练工作台',
      path: '/pages/index/index'
    };
  }
});
