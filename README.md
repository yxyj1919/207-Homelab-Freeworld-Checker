# Homelab Chrome Freeworld Checker

一个 Tampermonkey / 油猴脚本，用于在网页右上角以浮球显示 Google HTTP 访问延时，并提供一键打开 Clash 管理界面的入口。

浏览器脚本不能执行真正的 ICMP `ping`。本项目使用 `GM_xmlhttpRequest` 访问 `https://www.google.com`，以 HTTP 请求耗时近似判断网络可用性。

## 功能

- 右上角浮球显示 Google HTTP 访问延时
- 小于 `200 ms` 显示绿色
- 大于等于 `200 ms` 显示黄色
- 请求失败、超时或不可达显示红色
- 点击浮球展开详细信息
- 支持上下拖动浮球，拖动后位置会自动保存
- 支持手动刷新
- 默认每 `60` 秒自动刷新
- 一键打开 Clash Dashboard
- 可在浮球里配置检测 URL、自动刷新时间、管理地址、用户名、密码

## 安装

1. Chrome 安装 Tampermonkey 扩展。
2. 打开 Tampermonkey Dashboard。
3. 新建脚本。
4. 将 [chrome-freeworld-checker.user.js](./chrome-freeworld-checker.user.js) 的内容粘贴进去。
5. 保存并启用脚本。
6. 打开任意网页，右上角会显示检测浮球。

## 配置

基础配置在脚本顶部修改 `DEFAULT_CONFIG`：

```js
const DEFAULT_CONFIG = {
  checkUrl: "https://www.google.com",
  latencyThresholdMs: 200,
  requestTimeoutMs: 3000,
  checkIntervalMs: 60000,
  clashDashboardUrl: "http://127.0.0.1:9090/ui",
  managementUsername: "",
  managementPassword: "",
  panelPosition: "top-right",
  bubbleTopPx: null,
};
```

字段说明：

- `checkUrl`：检测目标地址，默认 `https://www.google.com`。
- `latencyThresholdMs`：绿色和黄色的延时阈值。
- `requestTimeoutMs`：单次请求超时时间。
- `checkIntervalMs`：自动检测间隔，默认 `60000`，也就是 1 分钟。
- `clashDashboardUrl`：点击 `Clash` 按钮打开的地址。
- `managementUsername`：管理页面用户名默认值。
- `managementPassword`：管理页面密码默认值。
- `panelPosition`：面板位置，支持 `top-right`、`bottom-right`、`top-left`、`bottom-left`。
- `bubbleTopPx`：浮球距离浏览器顶部的像素位置。默认 `null`，拖动后会自动保存。

也可以点击浮球展开详情，然后点击 `配置`，直接填写检测 URL、自动刷新秒数、管理页面地址、用户名、密码。保存后配置会进入 Tampermonkey 本地存储，不需要改脚本文件。

## 权限说明

脚本使用以下油猴权限：

```js
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      www.google.com
// @connect      google.com
// @connect      127.0.0.1
// @connect      localhost
// @connect      *
```

`GM_xmlhttpRequest` 用于跨站 HTTP 检测。因为检测 URL 支持用户自定义，脚本包含 `@connect *`。打开 Clash 管理界面只使用浏览器的 `window.open`。

## 测试建议

1. 正常代理可用时，确认状态显示绿色或黄色。
2. 将 `requestTimeoutMs` 临时改成 `1`，确认状态显示红色。
3. 在 `配置` 中将检测 URL 改成不可访问地址，确认状态显示红色。
4. 点击 `配置` 修改管理地址后点击 `Clash`，确认打开目标页面。
5. 在常用网站上观察浮球是否遮挡页面内容，必要时上下拖动浮球。

## 当前边界

- 这是 HTTP 延时检测，不是 ICMP ping。
- 当前版本不保存历史记录。
- 用户名和密码保存在 Tampermonkey 本地存储中，适合个人浏览器本地自用。
