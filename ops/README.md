# 13asrs.com 运维与换电脑接手手册

> 适用对象：13asrs.com 网站所有者 / 后续接手的同事或技术人员。
> 本文档放在 GitHub 仓库 `ops/README.md`，**不含任何密码或 Token 明文**。密码与 Token 请单独保存在密码管理器或加密文档里。

---

## 1. 网站到底跑在哪里（三方分工）

| 部分 | 所在位置 | 说明 |
|---|---|---|
| **源码主仓库（母本）** | GitHub `https://github.com/feiyeiw/test1`（分支 `main`） | 页面源数据 `content/static-posts/generated/*.json`、内链 `content/static-posts/internal-links.json`、图片 `images/`、后端 `functions/`、构建与生成脚本 |
| **线上运行环境** | Cloudflare 账号 `Nathan180533@gmail.com`（Pages 项目 `13asrs`） | 跑的是每次部署上传的**编译成品**（`dist/` 静态页 + `functions/` 后台接口），不是源码仓库 |
| **内容数据库 KV** | Cloudflare KV 命名空间 `13asrs-blog-data`（绑定名 `BLOG_DATA`） | 供后台 `admin` 读写的文章/案例记录。**案例页的很多字段（设备清单、流程、相关推荐、内链）只存在仓库 JSON 里，KV 没有** |
| **域名注册与实名** | 阿里云 | 域名续费、实名信息在阿里云账号；DNS 解析已托管在 Cloudflare（NS：`christian.ns.cloudflare.com` / `julissa.ns.cloudflare.com`） |
| **邮箱** | `pjm@13asrs.com` | 收发走 MX 记录，与 Pages 部署无关 |

**核心原则：线上网站 7×24 运行在 Cloudflare 上，不依赖任何一台个人电脑开机。换电脑、电脑损坏都不影响线上访问。**

---

## 2. 换电脑怎么接手（5 步）

### 第 1 步：装工具
- 安装 **Git**（<https://git-scm.com/>）
- 安装 **Node.js LTS**（20 或 22，<https://nodejs.org/>）
- 验证：打开终端运行 `git --version` 和 `node -v`，有版本号即成功。

> **国内网络提示**：如果 `git clone` 报 `Connection timed out`，而浏览器能打开 GitHub，说明系统代理只走了浏览器没走 git。
> 在**仓库本地**设置代理（端口换成你自己的代理端口）：
> `git config --local http.proxy http://127.0.0.1:7890` 和 `git config --local https.proxy http://127.0.0.1:7890`

### 第 2 步：拉代码
```bash
git clone https://github.com/feiyeiw/test1.git
cd test1
npm install
```

### 第 3 步：准备两把钥匙（单独保管，不要写进仓库）
1. **Cloudflare API Token**（部署用，权限：`Pages: Write` + `Account Settings: Read`）
2. **后台管理员账号密码**（网站后台 `https://13asrs.com/admin` 的登录账号与密码，用于改内容和备份/恢复 KV）

### 第 4 步：验证能否部署（不改内容也能跑一遍，幂等）
- macOS / Linux / Windows Git Bash：
  `export CLOUDFLARE_API_TOKEN="你的token"` 后执行 `npm run deploy`
- Windows PowerShell：
  先设 `$env:CLOUDFLARE_API_TOKEN="你的token"`，再执行 `powershell -ExecutionPolicy Bypass -File ops/redeploy.ps1`

看到 `Compiled Worker successfully`、`Uploading Functions bundle` 和最后 5 个冒烟测试全是 `200`，说明新电脑已具备完整上线能力。

### 第 5 步：养成「改完就 push」的习惯
新电脑如果已配 GitHub 登录（`git push` 走 GitHub 登录弹窗或 Personal Access Token 认证）：
`git add -A && git commit -m "..." && git push origin main`

---

## 3. 关键标识速查（非密码，可放心记在手册里）

- Cloudflare Account ID：`2a06bd562a95d067d87266af1b076167`
- Cloudflare Pages 项目名：`13asrs`
- 正式域名：`13asrs.com`（`www` 已配置 301 跳裸域）；Pages 预览域：`13asrs.pages.dev`
- KV 命名空间：`13asrs-blog-data`，KV Namespace ID：`b96af3cbf0774777adc1ee426c0d1de5`，绑定名：`BLOG_DATA`
- Cloudflare Zone ID：`cbfa8182248b96a18465be47775790ec`
- GitHub 仓库：`https://github.com/feiyeiw/test1.git`（当前为 Public，仓库内**不要**放任何密码）

---

## 4. 钥匙与密码的维护（到期、更换、重建）

### 4.1 Cloudflare API Token（只用于本地/脚本部署，不影响线上运行）
- **当前这把的到期日：2027-01-30**（权限：`Pages Write` + `Account Settings Read`）。
- Token 过期只会导致「新部署传不上去」，**已上线的网站照常运行**。
- 更换方法：登录 Cloudflare → 右上角头像 **My Profile → API Tokens** → 新建 Token，模板选 **Edit Cloudflare Workers** 或自定义权限：
  - `Account - Cloudflare Pages: Edit`
  - `Account - Account Settings: Read`
  - Account Resources 选 Include 你的账号（也可 Include All accounts）
  - Client IP Filtering 不要限制（除非你的 IP 固定），过期时间建议选 `1 year` 或 `No expiration`（安全允许的话）。
- 拿到新 Token 后：只在你本地环境变量里设置（`export CLOUDFLARE_API_TOKEN=...` 或 PowerShell `$env:CLOUDFLARE_API_TOKEN=...`），**不用改 Cloudflare 后台任何设置，也不用发给任何人**。旧的不再用的 Token 点 **Delete** 吊销即可。

### 4.2 后台密码与 Cloudflare Secrets（3 个变量）
网站后端 `functions/` 依赖以下变量，**它们存在 Cloudflare Pages 项目设置里，不在仓库里**：

| 变量名 | 作用 | 值怎么算/怎么来 |
|---|---|---|
| `ADMIN_USERNAME` | 后台登录账号 | 明文账号名（当前为 `admin`） |
| `ADMIN_PASSWORD_HASH` | 后台密码的 SHA-256 哈希 | 见下面命令生成 |
| `JWT_SECRET` | 后台登录态签名密钥 | 见下面命令生成 |

`ADMIN_PASSWORD_HASH` 生成命令（把 `你的密码` 换成新密码，区分大小写）：
```bash
node -e "console.log(require('crypto').createHash('sha256').update('你的密码').digest('hex'))"
```
`JWT_SECRET` 生成命令（随机 32 字节）：
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
**在哪里改**：Cloudflare 后台 → **Workers & Pages → 13asrs → Settings → Variables and Secrets** → 修改/添加后保存（**修改 Secret 后需要重新部署一次 Pages 才会生效**）。
**换 JWT_SECRET 的效果**：所有已登录后台的会话立即失效，需重新登录（不影响前台访客）。
**建议**：把「后台密码」本身写在密码管理器里；`ADMIN_PASSWORD_HASH` 和 `JWT_SECRET` 也在密码管理器留一份备份，万一换 Cloudflare 账号可以直接重建。

---

## 5. 日常怎么发新网页 / 改内容

### 方式 A（推荐）：直接发给豆包处理
手机上把 YouTube 链接 / 文案 / 图片发给豆包，说明「发成 case / 发成 blog」即可。豆包走完整链路：写 JSON → 配内链 → 生成 → 更新列表/sitemap/RSS → 构建部署 → 线上回读 → 推 GitHub。

### 方式 B：人工在电脑上改仓库后上线（完整命令链）
1. 改 `content/static-posts/generated/` 里的 JSON，或新增一个 JSON 文件。
2. 按顺序执行（顺序不能乱，**不要运行 `npm run bake:cases`**，它会读旧 API 快照覆盖案例列表）：
   ```bash
   node tools/generate-static-post.js --input=content/static-posts/generated --force
   node tools/bake-static-indexes.js
   node tools/generate-sitemap.js
   node tools/generate-rss.js
   npm run build
   ```
3. 部署：
   - `npm run deploy`（Linux/macOS/Git Bash）
   - Windows PowerShell 用 `ops/redeploy.ps1`
4. 线上打开页面回读确认后：`git add -A && git commit -m "..." && git push`

### 重要纪律：不要只在后台点「发布」就以为上线了
在 `https://13asrs.com/admin` 后台直接新建/修改文章，**只写进 KV**：
- 不会出现在静态列表页 `/case-studies` 和 `/blog`（列表由构建生成）；
- 不会进 sitemap 和 RSS；
- 下次用仓库 JSON 重新生成部署时，如果后台改动没回写仓库 JSON，会被覆盖。
所以后台只适合临时查看，正式发布请走方式 A 或 B。如果不小心在后台改了正式内容想保留，**先跑一次 `npm run ops:backup-kv` 把备份拉回本地，再人工比对合并进仓库 JSON**。

---

## 6. KV 备份与恢复（已自动化脚本）

### 为什么要额外备份 KV
KV 里保存着后台接口读的数据。虽然大部分页面在仓库 JSON 里有完整版，但后台直接改动过的记录或草稿，仓库里未必有。本仓库已加入脚本：

- 备份文件位置：`ops/backups/kv-backup-latest.json`（**会被 Git 追踪**，随仓库提交到 GitHub，自带历史版本）。

### 做一次 KV 备份
需要电脑装有 Node.js，且知道后台账号密码（**不需要 Cloudflare API Token**）：
```bash
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD='你的后台密码'
npm run ops:backup-kv
git add ops/backups/kv-backup-latest.json && git commit -m "KV backup" && git push
```
Windows PowerShell 对应前两行：`$env:ADMIN_USERNAME="admin"` 和 `$env:ADMIN_PASSWORD="你的后台密码"`。
> 也可以在仓库里新建 `ops/.ops-credentials.json`（已被 `.gitignore` 忽略，不会上传），内容：
> `{"username":"admin","password":"你的密码"}`，之后直接 `npm run ops:backup-kv`。

### 恢复 KV（换 Cloudflare 账号、KV 数据被误删或损坏时）
默认**只补线上缺失的记录，绝不覆盖线上已有的改动**：
```bash
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD='你的后台密码'
node ops/restore-kv.mjs --dry     # 先预演，看会创建/更新多少条
node ops/restore-kv.mjs           # 正式恢复缺失记录（恢复页面原始 JSON 字段后需重新 build+deploy 同步列表）
```
如果确实要用备份覆盖线上同名记录，加 `--overwrite`（谨慎使用）：
`node ops/restore-kv.mjs --overwrite`

> 说明：脚本通过后台接口恢复标题、正文、SEO、封面、分类等字段；完整的案例专属字段（设备清单、内链、相关推荐卡）以仓库 JSON + `generate-static-post.js` 重建为准。新 Cloudflare 账号还要在 Pages 项目里重新绑定 `BLOG_DATA` KV、配置 4.2 的三个环境变量。

---

## 7. 线上出问题怎么回滚（不改代码最快 30 秒）

1. 登录 Cloudflare → **Workers & Pages → 13asrs → Deployments**。
2. 找到上一次正常工作的部署（每次部署都有独立预览域名如 `xxxx.13asrs.pages.dev` 可以先点开试）。
3. 点右侧 `...` → **Rollback to this deployment** → 确认。线上立即回到那一版（包括当时的 Functions）。

**防误部署铁律**：
- 不要用裸命令 `npx wrangler pages deploy dist` 直接部署。裸跑不会带上 `functions/` 目录，会导致 `/api/*` 和后台静默 404。必须用本目录的 `redeploy.sh` / `redeploy.ps1`（它会自动把 `functions/` 放进独立暂存目录再部署）。
- 根目录 `wrangler.toml` 已改为指向当前项目 `13asrs` 和当前 KV `b96af3cbf0774777adc1ee426c0d1de5`（历史版本曾指向旧账号 `1cube-machine-blog-api` 与旧 KV，已修正）。

---

## 8. 本目录文件说明

| 文件 | 作用 |
|---|---|
| `redeploy.sh` | 一键构建+部署（macOS / Linux / Git Bash），自动隔离 `functions/` 暂存并做冒烟测试 |
| `redeploy.ps1` | 一键构建+部署（Windows PowerShell） |
| `backup-kv.mjs` | 通过后台接口备份 KV 全部文章/案例（含草稿）与页面模块到 `ops/backups/kv-backup-latest.json` |
| `restore-kv.mjs` | 从备份恢复 KV（默认只补缺，`--dry` 预演，`--overwrite` 覆盖） |
| `backups/kv-backup-latest.json` | 最近一次提交的 KV 备份快照 |
