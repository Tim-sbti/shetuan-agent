# 部署说明（Deployment）

ClubPilot 只需要 Node.js 18 以上，**没有任何第三方依赖**，不需要 `npm install`，也不需要构建。

## 1. 上传代码

把整个 `clubpilot` 文件夹传到服务器，例如 `/opt/clubpilot`。
不要上传 `data/db.json`、`data/campus.json` 和 `data/settings.json`（它们是运行时生成的；第一次启动会自动生成虚构示例数据）。

## 2. 先在服务器上跑一遍测试

```bash
cd /opt/clubpilot
node -v            # 需要 v18 以上
npm test           # 应显示 "TOTAL 92/95 passed"，其中 3 条是故意保留的留出集失败
```

## 3. 启动

最简单（前台运行）：

```bash
PORT=3000 APP_PASSWORD='换成你的密码' node server.js
```

长期运行，推荐用 pm2：

```bash
npm i -g pm2
PORT=3000 APP_PASSWORD='换成你的密码' pm2 start server.js --name clubpilot
pm2 save && pm2 startup
```

或 systemd（`/etc/systemd/system/clubpilot.service`）：

```ini
[Unit]
Description=ClubPilot
After=network.target

[Service]
WorkingDirectory=/opt/clubpilot
ExecStart=/usr/bin/node server.js
Environment=PORT=3000
Environment=APP_PASSWORD=换成你的密码
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now clubpilot
```

> **一定要设 `APP_PASSWORD`。** 设置页可以保存 API Key，不设密码的话任何拿到链接的人都能用你的额度。
> 评委访问时浏览器会弹出登录框：用户名随便填，密码填 `APP_PASSWORD`。提交表单时把链接和这个密码一起写进“访问方式”。

## 4. 反向代理 + HTTPS（推荐）

Nginx 示例：

```nginx
server {
    server_name clubpilot.你的域名.com;
    client_max_body_size 10m;          # 收据照片上传
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_read_timeout 120s;       # 大模型规划可能要几十秒
    }
}
```

然后 `sudo certbot --nginx -d clubpilot.你的域名.com` 申请证书。

## 5. 接入真实大模型

两种方式任选：

- **环境变量**：`LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`，可选 `LLM_VISION_MODEL`（读收据照片用）、`LLM_TIMEOUT_MS`（默认 45000）。
- **网页设置页**：打开 `/#/settings`，填接口地址、模型和 Key，点“测试连接”。

常见配置示例：

| 服务商 | Base URL | 模型示例 |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini`（也能读图） |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat`（不能读图，收据照片需另配视觉模型） |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus`，视觉 `qwen-vl-plus` |
| OpenRouter | `https://openrouter.ai/api/v1` | 任选支持 tools 的模型 |

**模型必须支持 function calling（tools）。** 不支持也没关系：调用失败时 Agent 会自动切到规则规划器，并在日志里写明原因。

接好之后跑一次真实模型评测，结果会写进同一份测试报告：

```bash
LLM_BASE_URL=... LLM_API_KEY=... LLM_MODEL=... npm run eval:llm
```

## 6. API 费用报销要留的材料

比赛可报销最多 RM150，需要：
1. 服务商的正式收据 / 发票；
2. 付款凭证；
3. 后台用量截图（含用量明细和费用）。

设置页底部也显示本次运行的调用次数和 token 数，可一并截图。

## 7. 重置演示数据

设置页点“重置示例数据”，或删除 `data/db.json` 和 `data/campus.json` 后重启。
