# 绿光 Relay Check

一个只用 Node.js 就能运行的 API 中转站测试工具。给它一组脱敏记录，查看有效回复率、P95 延迟和返回模型 ID 差异。也可以向你有权使用的 OpenAI 兼容 Chat Completions 接口发 **一次** 测试请求。

[在线中转站检测](https://apijiance.com/?utm_source=github&utm_medium=readme&utm_campaign=relay_check#check) · [用浏览器计算成功率](https://apijiance.com/topics/ai-api-availability-test.html?utm_source=github&utm_medium=readme&utm_campaign=relay_check#tool) · [排查 401、403 和 404](https://apijiance.com/topics/api-relay-check.html?utm_source=github&utm_medium=readme&utm_campaign=relay_check#troubleshoot)

## 先试离线样例

需要 Node.js 20 或更高版本，无需 npm install。下面的命令只访问本地文件。

```sh
git clone https://github.com/ppppww/greenlight-relay-check.git
cd greenlight-relay-check
node check.mjs sample.json
node --test
```

样例模拟了 8 次文本请求。有 6 次 HTTP 200，其中一次没有文本。另外两次分别遭遇限流和超时。

|问题|样例结果|算法|
|---|---:|---|
|收到非空文本的比例|62.5%|5 次有正文的 2xx ÷ 8 次尝试|
|成功请求耗时中位数|160 ms|将 120、140、160、180、900 排序取中间值|
|成功请求耗时 P95|900 ms|从第 1 项起取第 ⌈0.95 × 5⌉ 项|
|有正文但 ID 不同 / 缺失|1 / 1|逐项比对 requested 和 returned|

这是演示数据。少于 20 个有效样本时按此算法 P95 等于最大值。超时单独计入失败，不能只看成功请求有多快。返回 ID 可能使用别名，单独看它无法断定底层模型身份。

## 换成自己的数据

准备一个 JSON 数组，每行只保留下列字段。不要粘贴请求头、密钥、正文或完整日志。每次重试都算一次尝试。

```json
[
  {"status":200,"ms":210,"text":true,"requested":"demo","returned":"demo"},
  {"status":0,"ms":30000,"text":false,"timeout":true}
]
```

- status 为 HTTP 状态码。没有取得 HTTP 响应时使用 0，超时另标 timeout 为 true。
- ms 为整次请求耗时，单位为毫秒。text 表示这一轮是否有非空回复文本。
- 仅对成功请求检查型号。缺少任一 ID 记为 missingIds。工具调用、纯推理输出和非文本任务不适用此口径。

## 可选的单次在线试连

仅对可信、有授权的端点操作。上游可能计费，请用低额度临时 Key。以下为 Bash 示例，先替换完整地址与型号。凭据只发给指定的 HTTPS 端点，不跟随重定向，不写入文件。客户端不会向绿光上传检测数据。

```bash
(
  export CHAT_URL='https://example.invalid/v1/chat/completions'
  export MODEL='your-model-id'
  read -r -s -p 'Temporary API key: ' API_KEY
  echo
  export API_KEY
  node check.mjs --live
)
```

在线模式等待最多 30 秒，仅支持非流式 Chat Completions。发送一条短提示，限制 max_tokens 为 32。部分模型不接受该参数或需要更大的推理预算。错误、空回复或一次失败都不足以判断整站质量。成功率和延迟分布请用多条可比的离线样本分析。

本仓库是绿光网站的独立命令行工具。网站后台、用户报告和供应商数据均不在仓库内。代码与文档由 Codex 协助编写。

## English

Dependency-free API response diagnostics for Node 20+. Run `node check.mjs sample.json` offline. Analyze redacted samples, distinguish empty 2xx replies from timeouts and rate limits, and calculate median and nearest-rank P95 over successful text responses. Optional `--live` sends one potentially billable request to your configured endpoint. No telemetry. MIT licensed.
