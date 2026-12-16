# 红薯游戏大厅 · 欢乐连连看（公网联机版）

Web 端多人实时联机连连看对战游戏，支持免注册昵称极速入场、12 张 6 人环绕式圆桌选座、URL 指定牌桌与满桌实时观战、16 张特色地图、炸弹与乱序道具、60 秒生死消除倒计时以及获胜积分升级头衔体系。

## 一键部署到公网云平台

- **Render 一键部署**：[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/maotianyi94/hongshu-lianliankan)
- **Railway / Zeabur 部署**：导入本 GitHub 仓库，自动识别根目录 `package.json`（构建命令 `npm run build`，启动命令 `npm start`）。可选挂载 `DATABASE_URL` 连接云端 PostgreSQL 持久化排行榜（未配置时自动使用本地 JSON 存储）。
- **Docker 自有云服务器部署**：
  ```bash
  docker build -t hongshu-lianliankan .
  docker run -d --name lianliankan -p 3090:3090 -v $(pwd)/game-data:/app/backend/data hongshu-lianliankan
  ```

## 本机 + Cloudflare Tunnel 快速暴露公网链接

如果本机已安装 `cloudflared`（`brew install cloudflared`）：

```bash
bash start-public.sh
```

终端将直接输出 `https://xxxx.trycloudflare.com` 公网 HTTPS 链接，发给任何外网手机或电脑好友即可直接取名联机对战。

## 核心玩法特性

1. **零门槛昵称登录 & 存档**：首次打开输入昵称（或一键随机趣味名）即可开玩，浏览器自动生成专属凭证保存积分与等级，顶部导航栏支持随时改名。
2. **12 张 6 人环绕圆桌大厅**：最多 6 人同桌竞速，在座玩家全部点击【准备】即刻开局（1~6 人均可）。
3. **URL 指定桌子 & 满桌观战**：支持 `?table=1~12` 链接直达特定牌桌；若座位已满（6/6）或正在对局中，自动提示不可加入并切换至**实时观战席**，可自由切换观看场上任意玩家的实时彩色棋盘。
4. **16 张特色地图**：支持入门/进阶/高手难度筛选与一键随机抽图。
5. **道具与 60 秒消除倒计时**：开局自动赠送 **2 个炸弹**（消除一对并重置 60 秒）和 **1 个乱序**（重排剩余棋盘）；连续 60 秒未消除任何一对即判负淘汰。
6. **大厅与牌桌实时喊话**：支持自定义文字对话，内置“不要走，决战到天亮！”、“爱我你怕了吗”、“一起摸鱼”等一键快捷对话，带座位头顶漫画气泡与对局弹幕。
