# ExamCraft 双模式部署指南（Docker 自建 & 微信云托管 + 微信小程序）

本项目同时支持 **Docker 容器化部署** 与 **微信云托管（免服务器运维）+ 微信小程序发布**，两种模式共用同一份源码与 `Dockerfile`，通过环境变量自动切换持久化后端。

---

## 一、存储模式自动适配原理

- **Docker / 本地开发模式（默认）**：未配置 MySQL 环境变量时，[cloudrun-storage.js](./cloudrun-storage.js) 自动跳过，所有用户账号、试卷库、错题本、模型配置与用量继续以 JSON 文件形式保存在 `./data` 与根目录（与原版完全一致）。
- **微信云托管模式**：检测到 `MYSQL_ADDRESS`（微信云托管开启 MySQL 后自动注入）或 `MYSQL_HOST` / `DATABASE_URL` / `STORAGE_DRIVER=mysql` 时，服务启动前自动从 MySQL `ec_kv_store` 表水合历史数据，并在每次写入时防抖异步双写同步到 MySQL，容器缩容至 `0` 或重启后数据不丢失。

---

## 二、方式 1：保留原有 Docker 部署（无任何破坏）

```bash
cp examcraft-config.example.json examcraft-config.json
docker compose up -d
```

- 默认映射宿主机 `3001` 端口到容器 `3000` 端口（可通过 `EXAMCRAFT_PORT` 覆盖）。
- `./data` 与 `./examcraft-config.json` 保持持久化挂载。

---

## 三、方式 2：微信云托管部署（零自建服务器）

### 1. 创建云托管服务
1. 登录 [微信云托管控制台](https://cloud.weixin.qq.com/)，关联您的小程序 AppID（需企业主体以支持 `<web-view>` 业务域名）。
2. 新建服务（例如服务名 `examcraft`）：
   - **代码来源**：关联本 GitHub 仓库或直接上传代码包
   - **Dockerfile 路径**：`Dockerfile`
   - **监听端口**：`3000`
   - **扩缩容策略**：可按需将“最小实例数”设为 `0`（无访问不计费）

### 2. 开启云托管 MySQL 数据库
1. 在云托管控制台 **数据库 -> MySQL** 中开通免费/按量实例，并创建库名 `examcraft`。
2. 在服务的 **服务设置 -> 环境变量** 中确认或补充以下变量：

| 环境变量 | 说明 | 示例 |
| :--- | :--- | :--- |
| `MYSQL_ADDRESS` | 云托管开启 MySQL 后通常自动注入（内网地址） | `10.x.x.x:3306` |
| `MYSQL_USERNAME` | MySQL 用户名 | `root` |
| `MYSQL_PASSWORD` | MySQL 密码 | `your_password` |
| `MYSQL_DATABASE` | 数据库名（默认 `examcraft`） | `examcraft` |
| `EXAMCRAFT_SECRET_KEY` | **强烈建议配置**，固定 JWT 登录态签名密钥 | 任意 32 位以上随机字符串 |
| `MODEL_API_KEY` | （可选）默认模型 API Key | `sk-xxx` |
| `MODEL_NAME` | （可选）默认模型名称 | `deepseek-chat` |

> 容器首次连接 MySQL 时会自动创建 `ec_kv_store` 表，无需手动执行建表 SQL。

### 3. 开启公网访问与绑定域名
1. 在云托管 **服务设置 -> 公网访问** 中开启公网访问，并绑定一个**已备案的 HTTPS 域名**（如 `https://examcraft.yourdomain.com`）。
2. 在 **微信公众平台 -> 开发管理 -> 开发设置 -> 业务域名** 中添加该域名并完成校验。

---

## 四、微信小程序发布步骤

1. 打开 **微信开发者工具**，选择“导入项目”，目录指向仓库中的 [`miniprogram/`](./miniprogram/)。
2. 修改 [`miniprogram/project.config.json`](./miniprogram/project.config.json) 中的 `appid` 为您自己的小程序 AppID。
3. 编辑 [`miniprogram/config.js`](./miniprogram/config.js)，填入云托管绑定的 HTTPS 域名与云托管环境 ID：
   ```js
   module.exports = {
     webViewUrl: 'https://examcraft.yourdomain.com',
     cloudEnvId: 'prod-xxxxxx',
     cloudServiceName: 'examcraft'
   };
   ```
4. 在开发者工具中预览无误后，点击 **上传 -> 提交微信审核 -> 发布**。
