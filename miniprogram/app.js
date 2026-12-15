const config = require('./config');

App({
  onLaunch() {
    if (wx.cloud && config.cloudEnvId) {
      wx.cloud.init({
        env: config.cloudEnvId,
        traceUser: true
      });
    }
  }
});
