# Cut Label Crosswalk · 下料实物标签换版核对台

[![工作台真实界面](docs/media/cover.png)](https://master-626.github.io/cut-label-crosswalk/)

[English](README.md) · [操作实录](https://master-626.github.io/cut-label-crosswalk/) · [下载离线包](https://github.com/Master-626/cut-label-crosswalk/releases/tag/v1.0.0) · [公开 CI](https://github.com/Master-626/cut-label-crosswalk/actions/workflows/verify.yml)

**柜体改版时，板件可能已经下料、封边，还贴着旧编号。哪些实物能用于新版？** 工作台把旧版需求、新版需求与现场实物清点分开，逐件给出可复核的候选及差异。设计数量不当作已有库存；只有有效的人工分配才占用新清单名额。

## 先从标签架开始

解压离线包，使用 **Node.js 22 或以上版本**运行 `node cli.mjs serve`，打开终端显示的本机地址。无需安装 npm 包或启动 SketchUp。端口冲突可加 `--port 0`。

1. **Tag rack（标签架）**有一套原创换版练习。选择一件带标签的板件，查看旧行、新目标和尺寸、材料、木纹、边与面的证据。即使只有一个候选也不自动分配。
2. 开始自己的项目时，先保存需要保留的练习会话，再到 **Lists & stock → New job（新项目）**打开空白草稿。导入旧、新 OpenCutList 部件清单 CSV，声明无单位数值的单位，以及是否只导出了选中部件。比较两份清单后再逐件录入现场标签、原编号和已观察的加工阶段；未经清点，标签架就是空的。
3. 到现场核实后再指定目标。**Revised demand（新版需求）**按已确认的占用更新；未覆盖的数量不等于应立即采购。
4. **Shop handoff（交班）**导出 JSON 或 CSV 证据。关闭前保存会话，保留两份源清单、实物和人工分配。会话可能含客户图纸信息或车间内部数据，请勿公开上传。

**用 Alder Lane 阅读柜做一次可核对的练习。** 初始状态下，`R-01`、`R-02` 两张旧架板标签均与新版 `42` 和 `43` 的记录相符，但不自动认领任何名额。试选 `R-01 → 42`，填写复核人和注明“练习”的说明后确认；`42` 的缺口变为 0，`43` 仍缺 1。解除分配，`42` 的名额恢复。再看 `R-04`：两条边的封边位置对不上。`R-05` 的编号虽然没变，长度却已改变。[查看完整工作台截图](docs/media/workbench.png)。

## 命令行与打印交班单

```sh
node cli.mjs demo bench.json
node cli.mjs audit bench.json --out bench-evidence.json
node tools/print-handoff.mjs bench.json shift-copy.html
```

HTML 可单独打开、查看及打印。它从案例重新核算实物和需求，**不是可贴到工件上的替换标签**。输出必须使用新文件名。也可直接引用本地文件：

```json
{"title":"柜体改版","baselineFile":"old-list.csv","candidateFile":"new-list.csv","unit":"mm","scope":"complete","stockFile":"counted-tags.json","assignmentsFile":"reviewed-assignments.json"}
```

路径相对于案例 JSON。没有实物或分配记录时可以用空数组 `[]`。启用 `node cli.mjs audit bench.json --fail-on-findings` 后，存在未完成的标签、剩余需求或需求证据问题时返回 3；输入/用法/读写失败返回 2。退出 0 表示报告生成，不代表可直接装配。

[输入格式、阶段和比较规则](docs/architecture.md) · [用户原始反馈与竞品边界](docs/research.md) · [真实格式 CSV 的独立核验](docs/export-control.md)

本工具不排样、不改模型、不采购板材，也不根据外形相同推断孔位、左右件、损伤情况或承载性能。

**源码复验**：运行 `npm test`（Node 22），再用 Python 3.10+ 运行 `python tools/package_smoke.py` 和 `python tools/package.py`。烟雾测试两次打包、比对字节并运行解压后的案例；Release 的 `SHA256SUMS.txt` 可用于核对下载文件。浏览器测试另需 Chrome：`npm ci --ignore-scripts` 后执行 `npm run test:browser`；可设置 `CHROME_PATH`。

[MIT 许可](LICENSE)。独立制作，开发使用了 AI 辅助，非 OpenCutList 或 EZNESTING 官方产品。

**工作台转纸质交接：** Save session 保存的作业 JSON 可直接交给 audit 或打印命令，写入前会重新核对两个指纹。JSON packet 是证据报告，不能当成可继续编辑的作业。
