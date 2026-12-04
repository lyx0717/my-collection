/**
 * 特效详情页展示 / 复制的原始提示词。
 *
 * 这里存的是用户当时发来的原文，不再用摘要版。
 */
export const GLASS_TOGGLE_PROMPT = `做一个可以复制到任意网页里独立运行的「液态玻璃日夜开关」。目标不是截图、不是视频、不是贴图，而是一个真实可交互的日/夜主题控件；所有画面实时绘制，复制到任何 HTML 页面、任何框架里都能还原下面这套视觉和手感。

【0. 交付形态】
- 一个可挂载的独立组件，单文件 HTML/JS/CSS 或一个不依赖宿主设计系统的 JS 模块。
- 推荐对外接口：createGlassToggle({ mount, initial, onChange })，返回 { set(value, animate), toggle(), state, destroy() }；initial / set / state 使用 day | night，onChange 返回 day | night。
- 不引用图片、字体、图标、外部纹理或任何第三方库；只用 Canvas 2D + WebGL2。
- 不依赖固定页面布局：按父容器等比缩放，最大到设计稿 432×224，最小可用到 72×36；超过设计尺寸不再继续放大。
- 没有 WebGL2 或上下文创建失败时，退回一个普通但可访问的开关（原生 checkbox 或按钮），不能留下看不见的死控件。

【1. 设计坐标与缩放】
- 设计稿固定 432×224（CSS px），坐标原点在轨道中心，y 轴向上；屏幕坐标转设计坐标时 y 要翻转。
- 轨道：半宽 216、半高 112，圆角半径 72。
- 玻璃旋钮：198×198，圆角半径 58，倒角宽度 26。
- 旋钮在轨道内的左右极限：中心 x = ±104；轨道左右各留 13 的内边距（432 - 2×13 - 198 = 208 的行程）。
- 缩放：scale = min(1, (hostWidth - 8) / 432, (hostHeight - 8) / 224)。按这个 scale 同时缩放轨道、旋钮、倒角、行程和像素矩阵。不要只缩放画布而让内部几何保持固定。
- 画布比可见版位每边再外扩一圈，用来容纳 LED 光晕：小尺寸约 10px，大尺寸约 56px。最后 8 个 CSS px 做 alpha 羽化，让光晕在画布边界前自然归零，不能出现一条直切边。
- backing store：dpr = min(devicePixelRatio, 2, 2800 / max(cssWidth, cssHeight))；canvas.width/height = css 尺寸 × dpr。WebGL 视口和所有 uniform 都使用这套尺寸。
- 所有视觉常量以 432×224、旋钮 198 为基准；缩放后用 s = knobHalf.x / 99 统一折算倒角、模糊、光晕宽度，不能只缩一部分。

【2. 页面背景与轨道】
- 页面背景不是纯色，而是一盏从右上角打下来的柔光：以画布 uv 计算 sky = 1 - smoothstep(0, 1.5, length((uv - (0.92, -0.08)) × (1.0, 1.25)))。
- 夜晚底色在 vec3(0.040) 与 vec3(0.120) 之间按 sky 混合；白天在 vec3(0.800) 与 vec3(0.925) 之间混合。整个画面随主题连续插值，不做硬切。
- 轨道是一个圆角矩形 SDF。先画两层投影：第一层向下偏移 14，边缘从 -10 渐变到 34，暗色主题乘 0.5、亮色乘 0.17；第二层偏移 1.5，边缘从 -2 到 4，暗色乘 0.3、亮色乘 0.08。投影必须落在轨道外，不能糊进轨道内。
- 轨道外还有一层 LED 溢光：以旋钮中心为圆心，LED 胶囊 SDF 的距离做两段指数衰减，分别用 18 和 85 的尺度，权重 0.5 和 0.34，再乘 LED 亮度与 0.6。它让光洒到轨道之外。
- 轨道地面：夜晚 vec3(0.030)，白天 vec3(0.945)；从顶部到底部再压暗 5%（夜）到 1%（昼）。
- 地面内阴影：以轨道向下偏移 7 的 SDF，边缘 -14 到 3 平滑；先整体压暗 60%（夜）/ 8.5%（昼），再渲染一条更窄的暗边。
- 旋钮在轨道上投下影子：偏移 -(7 + hoverLift×5)，边缘 -8 到 20 + hoverLift×8，暗色乘 0.6、亮色乘 0.2；只在旋钮轮廓外生效，轮廓内不能变暗。
- 轨道内沿高光：用 |轨道SDF + 0.75| 做 1.3 宽的边；顶部和底部亮度不同，暗色/亮色分别取不同符号，形成一圈细边。
- 轨道与页面用 smoothstep(-0.6, 0.6, 轨道SDF) 混合，边缘 1.2px 左右过渡，不能有锯齿。
- 轨道以外必须透明，只保留 LED 光晕；把组件嵌到任何页面上，不能出现一块矩形白底或黑底。

【3. 像素日月矩阵】
- 轨道中心有一个 17×17 的像素矩阵，中心格 (8, 8)，pitch 5.7 设计 px，单个像素 4.6×4.6 设计 px。
- 月亮：主圆圆心 (8, 8)、半径 6.6；遮罩圆圆心 (11.3, 5.6)、半径 5.4。在主圆内、遮罩圆外的格子是亮月（b=1）；遮罩圆内每隔一格（x+y 为偶数）保留一点地照（b=0.2）。
- 月亮上的环形山固定三格：(3,9)、(6,12)、(4,12)，亮度改成 0.5。
- 月亮星星固定七颗：(15,1,1.0)、(14,1,0.45)、(16,1,0.45)、(15,0,0.45)、(15,2,0.45)、(11,0,0.75)、(16,5,0.6)。
- 太阳：核心圆圆心 (8,8)、半径 3.7 全部填满；再画 8 根光芒，角度 a×π/4（a=0..7）。偶数索引用半径 5.9、7.2 两段，奇数索引用 5.6、6.6、7.6 三段；坐标取整到网格。
- 两套图案不是交叉淡入淡出，而是按角度配对：对每个月亮像素计算 angleKey = ((atan2(y-8, x-8) + 0.75π) mod 2π) + 半径×0.001，按 angleKey 排序；太阳像素同样排序；用 i×sunCount/moonCount 的比例建立一一映射。
- 每个粒子的延迟：0.04 + (1 - moonX/16)×0.26 + random(0, 0.06)。进度 t = clamp((knobProgress - delay) / 0.62, 0, 1)，再用 easeInOutCubic。
- 粒子路径：起点是月亮像素、终点是配对太阳像素。除了直线插值，还要加两个位移：
  1) 切向 curl：垂直路径方向偏移 curl×1.62×sin(π×easeProgress)，curl 取 random(-1,1)×16 + (moonY-8)×0.9；
  2) 径向 lift：沿当前点到中心的方向再外扩 lift×sin(π×easeProgress)×1.4×0.38，lift 取 random(2, 12)。
- 每个粒子有独立弹簧：k 取 random(260, 460)，阻尼系数 0.72；每帧用 dt 积分，先追目标路径点，再叠加上一帧速度。粒子有拖影：按旋钮速度 kvx（设计 px/s）偏移 clamp(-kvx×random(0.004,0.016), -14, 14)。
- 亮度：从起始亮度 ba 到目标亮度 bb 按进度插值，再乘 1 + 0.3×sin(π×进度)；星星额外做 0.45 + 0.55×sin(time×tw + phase)² 的闪烁；太阳光芒做 0.78 + 0.22×sin(time×2.2 - 光芒角度) 的呼吸。
- 粒子尺寸在中途收缩到 55%（1 - 0.45×sin(π×进度)），小到 4.6×0.55 设计 px；低于亮度 0.004 不画。
- 粒子先画到一张 240×240 设计 px 的离屏 Canvas 上（按 dpr 放大），再用距离中心 240 的方形纹理采样；同时生成一张半分辨率、模糊 4×scale×dpr/2 的 glow 纹理，用来做玻璃下的柔光。
- 像素在玻璃下的颜色不是固定白：先看轨道地面的亮度。地面亮时用暖白 vec3(1.0, 0.965, 0.925)，地面暗时用近黑 vec3(0.11, 0.105, 0.10)；阈值在 luminance 0.40–0.56 之间平滑。夜晚再叠一层暖橙自发光。
- 白天稳定状态必须是一颗清晰的像素太阳，旋钮在右；夜晚必须是清晰的月牙 + 地照 + 星星，旋钮在左。切换中间可以散成粒子，但两端必须能停稳，不能抖动或漂移。

【4. 两遍渲染与玻璃】
- 第一遍把页面、轨道、像素矩阵画进一张带 mipmap 的 RGBA8 纹理（FBO），同时把像素覆盖度写进 alpha 通道。
- 第二遍只画玻璃和 LED：采样第一遍的纹理做折射，最终 canvas 必须用 premultipliedAlpha: true，片元输出 rgb 先乘 alpha；否则 Safari 会把 alpha=0 的像素颜色也糊到页面上，出现矩形白底。
- 玻璃轮廓用和旋钮相同的圆角矩形 SDF。倒角法线用 SDF 的有限差分：e = 0.5×s，n = normalize(vec2(sd(pp + (e,0)) - sd(pp - (e,0)), sd(pp + (0,e)) - sd(pp - (0,e))))。
- 倒角深度 d = max(-sd, 0)，t = clamp(d / bevel, 0, 1)，slope = pow(1 - t, 2.6)。
- 折射偏移：off = -n×slope×40×s - pp×0.055；mip = 0.12 + 1.7×slope。r 通道采样偏移乘 0.968，g 乘 1.0，b 乘 1.032，形成轻微色散；alpha 用 1.0 的 mip 采样，保持像素边缘清晰。
- 暗色玻璃：refr×0.84 + vec3(0.135)×(0.45 + 0.55×vyTop)，vyTop 是从旋钮底部到顶部的 0..1 渐变；亮色玻璃：mix(refr, vec3(0.99), 0.5×(1 - 像素alpha×0.8))，让玻璃在图标上方更通透。
- 玻璃内部还要有 LED 进光：以玻璃边缘的 LED SDF 距离 lq 做 24 和 64 两段指数衰减，权重 0.8/0.2，乘 LED 亮度×0.8；再加一圈内沿反射 exp(-d/(2.2s))×exp(-lq/(40s))×LED×1.3。
- 固定高光：光方向 normalize(-0.35, 1.0)；漫反射项 pow(max(dot(n,L),0), 2)×exp(-d/(1.25s))，暗色乘 0.42、亮色乘 0.70；再叠 slope×max(dot,0) 的 0.07/0.16，背光面 slope×max(-dot,0) 压暗 0.28/0.07；最外缘 exp(-d/(0.7s)) 加 0.07/0.12 的亮边。
- 加 1.2% 的逐像素噪声，避免大面积渐变出现色带；不要加扫描线或明显噪点。
- 玻璃轮廓外必须透明；轮廓内 alpha 为 1，轮廓边缘 1.4px 左右平滑过渡。

【5. LED 灯带】
- 灯带是贴着玻璃外侧的一圈胶囊 SDF：先取玻璃圆角矩形 SDF，减去 ring = knobHalf.x×0.061，再用角度窗口截断。
- 角度窗口以 uGlowAngle 为中心，半角 0.92 弧度；窗口外的部分用切线距离 (da - 0.92)×(knobHalf.x + 5) 拉长，形成一条有起点和终点的灯带，不要画成完整一圈。
- 灯带厚度约 knobHalf.x×0.015；核心是白热，外层是饱和色。颜色从夜晚 #6f86ff 连续插值到白天 #ffa82e。
- 亮度基准 1.78；hover 加 0.08，按下加 0.12，拨动 kick 加 0.12（按 exp(-3.5×dt) 衰减），速度再加 min(abs(vel)×0.05, 0.18)。
- 灯带外的柔光：4.5×s 的指数衰减，权重 0.55；轨道外还有 16/46 两段衰减的外部溢光，权重 0.34/0.20，并乘 2 映射到 alpha。
- 灯光模型统一：暗色是加色（col + light×amt）；亮色不能加色，否则会过曝，改成用同一条衰减曲线把颜色推向 light×1.04+0.03，最大混合 0.88。两套主题必须共用同一个光模型，不能各写一套。
- 灯带轨道方向：夜晚停在底部（-π/2）；切到白天时沿右侧扫到顶部（+π/2）；切回夜晚时沿左侧返回底部。方向要锁存，不能原路倒退，形成“绕一圈”的感觉。

【6. 物理与动画】
- 主状态是一个 0..1 的 knobProgress，0 = 夜晚，1 = 白天；目标值是 0 或 1。
- 旋钮弹簧：k=129，damping=0.6；每帧把 dt 切成 4 个子步积分，避免大 dt 爆炸；位置与目标差小于 0.0006 且速度小于 0.02 时直接吸附，停止抖动。
- 拖拽时不用弹簧追目标，直接让位置跟手；速度 = (pos - prevPos) / max(dt, 0.0005)，限幅到 ±14。
- LED 相位是另一根更慢的弹簧：k=70；它的目标不是原始 pos，而是 easeInOutCubic(pos)，所以灯带会比旋钮晚一点到位。
- 速度挤压：stretch 追 min(abs(vel)×6.5, 16)，平滑系数 dt×12；旋钮实际半宽 = (99s + stretch×s)×(1 - press×0.035)，半高 = max(99s - stretch×0.45×s, 88s)×(1 - press×0.035)。速度越快，玻璃越横向拉长、纵向略压。
- hover 用 dt×10 平滑，press 用 dt×18 平滑；按下时旋钮轻微收紧，松开回弹。
- dt 上限 0.033 秒；页面不可见时取消 rAF，重新可见时把 last 重置为当前时间再继续，不能补帧跳变。
- 所有动画参数用上面数值；不要改成 CSS transition 或第三方 spring，否则拖拽回弹和灯带相位会对不上。

【7. 交互与可访问性】
- 整个可点击区域是一个按钮，role="switch"，aria-checked 表示是否白天；aria-label 用“切换明暗”或等价文案。
- 指针按下：捕获 pointer，记录起点；移动超过 3px 才算拖拽，否则算点击。拖拽越界时用 0.22 的阻尼（超出 1 后只保留 22% 的位移，低于 0 同理）。
- 松手：拖拽则按位置 + 速度×0.02 判断吸附到 0 或 1；点击则直接切到另一侧。按下期间先压扁，松开后回弹。
- 键盘：空格/回车切换；← 拨到夜晚；→ 拨到白天；阻止默认滚动。
- 触屏：touch-action: none；按住可拖，第一下必须能切换，不能要求先聚焦。
- 焦点环在静止轮廓外 4px，1px 实线；不要给内部 canvas 加 tabindex。
- 外部 set('day'|'night', animate=false) 必须无动画直接到位，且不触发 onChange；animate=true 才走弹簧并触发一次 onChange。
- 点击/拖拽切换时，onChange 只调用一次，不能在动画每帧重复触发。

【8. 主题契约】
- 切换完成时设置 document.documentElement.dataset.theme = "light" | "dark"；同时派发自定义事件 themechange，detail = { daylight: boolean }。
- 组件自己不持久化主题，不读 localStorage，不覆盖宿主已有的主题系统；宿主可通过 set() 从外部同步。
- 初始没有显式主题时，可以读 prefers-color-scheme 决定初始侧，并监听它的变化；有显式主题时以显式值为准。
- prefers-reduced-motion: reduce 时，取消粒子飞行、弹簧回弹和灯带绕行，直接切换到目标侧，但保留颜色/明暗变化；不能整个组件消失。

【9. 性能与边界】
- 第一遍场景纹理开启 mipmap，第二遍玻璃用 textureLod 采样；不要在每帧重建 FBO，只在 resize 时重建。
- 像素粒子在 CPU 上算，画到小尺寸离屏 canvas，再上传纹理；不要每帧创建新 canvas 或新纹理。
- ResizeObserver 监听宿主尺寸，尺寸变化时重算 scale、dpr、FBO、纹理尺寸；不要每帧读布局。
- 页面隐藏时暂停 rAF；恢复时重置时间基准。
- WebGL2 不可用、上下文丢失、着色器编译失败，都必须走回退开关，不能抛异常把页面打白。
- 最后 8px 羽化；画布外扩区域要足够大，LED 光晕不能贴边截断。

【10. 验收清单】
- 432×224 下：白天旋钮中心在 x=+104，夜晚在 x=-104；白天是清晰太阳，夜晚是月牙+地照+星星；灯带夜晚在底部，白天在顶部。
- 点击一次，旋钮在约 0.3 秒内平滑过去，轻微回弹但不明显过冲；中途反向拖拽能立即反向，不跳变。
- 拖到一半松手，按位置和速度吸附，不会卡在中间。
- 速度拉到最大时玻璃明显横向拉长，停稳后恢复 198×198。
- 缩小到 72×36 时仍能分辨日月和玻璃轮廓，不能糊成一团；放大到 432×224 时倒角、色散、灯带都清晰。
- 组件放在白色、黑色、彩色页面上都不出现矩形底；轨道外只看到光的溢出。
- Safari 不出现白底矩形；Chrome/Firefox 边缘无色差断层。
- 键盘、触屏、鼠标都能切换；外部 set 不触发 onChange；无 WebGL2 有可访问回退。
- 页面上同时放多个实例互不干扰；切走标签页再回来，动画从当前状态继续，不跳帧。

数值按 432×224 的设计稿原样使用；所有阈值和系数都是有意的，不要凭感觉替换。`;

export const DOCK_PROMPT = `A desktop-style dock animated on a 1080 × 1350 stage that scales to the window, looping every 10 seconds. A white-frosted dock with a soft reflection holds five icons, each a solid colour shape behind a frosted glass pane: Files (a blue folder), Messages (a coral bubble with typing dots), Music (a violet record in a glass sleeve), Photos (sun and pink circles behind a glass print) and Calendar (a green page reading 18). The dock grows open and the icons spring up one by one; a drawn cursor sweeps along it and the icons near it magnify (a Gaussian falloff), rise and tilt in 3D toward it while the dock stretches, a label pill rises over the nearest icon and a highlight follows along the dock's top edge. Clicks press the icons in: Files tips its glass front and two sheets lift out, a red badge springs onto Messages, Music parts its sleeve and spins the record with a dancing equalizer, and Messages sends a little bubble and clears its badge; opened icons get running dots. Then the icons blur away right to left and the dock folds back. One pure render(t) writes every moving style, so any frame can be drawn on its own (?rec, window.__render(t), window.__ready, window.__LOOP). Geist, no images, a reduced-motion still.`

export const BOOK_CARD_PROMPT = `新增一个特效：
Make the cards in my product open a little, like a book, when hovered.
At rest a card must look exactly as it does today; only hover or focus
reveals that it is a small book with pages inside.

## 0. Start from what exists
- Find the card component I name (or the one used in the grid or list I
  point to) and retrofit it in place. Reuse its markup, design tokens,
  radius, shadow and motion or spring utilities.
- Keep the card's footprint, padding, content and layout unchanged.
  Nothing around the card may move.
- If I ask for new cards instead, build a fresh square card (about
  280 x 280) in the style I choose below.
- Any option I leave unset uses the default marked *.

## 1. Choose a style
Default*: ordinary product cards, identical to normal ones until hovered.
- Surface: plain white (or my card surface token), no texture.
- Edge: a 1px hairline in my border colour.
- Shadow: light, neutral cool grey, half strength.
- Type: the product sans. Title 24/600, description 15 muted,
  meta 14 muted.
- Cover: the existing card UI: a 48px icon tile, a ↗ arrow top right,
  title, description, and a meta footer below a hairline.
- Wall: my normal page background.
- Pages: white, a faint shade toward the spine, a small heading and
  4-6 grey text lines.

Skeuomorphic: hardcover books on a gallery wall.
- Surface: fine bookcloth grain over a deep cover colour.
- Edge: a lit bevel: bright top edge, darker foot.
- Shadow: warm, near-neutral grey (never orange), full strength.
- Type: one serif title, bottom left. Nothing else on the cover.
- Cover: a full-bleed image or animated ASCII scene, with a soft gloss
  at the top and shade at the foot.
- Wall: warm plaster with a fine grain and a spotlight over each book.
- Pages: cream paper with grain, an italic chapter heading, justified
  lines, and thin page edges along the fore-edge.

Minimal: documentation volumes.
- Surface: flat off-white, light grey or graphite, one tone per card.
- Edge: a faint bevel or hairline.
- Shadow: cool neutral grey.
- Type: a mono section number and version on top, over a hairline rule;
  a two-line sans title and a small grey label at the foot.
- Cover: one small grey line diagram with a single element in the ink
  colour.
- Wall: cool grey with a faint 24px dot grid and soft light from above.
- Pages: cool white, a sans heading and grey lines.

Match my product: take surface, edge, shadow, type and wall from my
tokens, and keep the cover exactly as the card is today.

## 2. Options (defaults marked *)
- Intensity: subtle (A = 24deg) | book* (A = 42deg) | dramatic
  (A = 60deg).
- Pages: 2 | 3 | 4* | 6.
- Hinge: left* | right | top.
- Trigger: hover* | press (open while pressed) | scroll into view (open
  once when 60% visible, close after ~1.2s). Keyboard focus always
  opens it too.
- Pages show: blank paper | lines of text* | real preview content from
  the card (its next fields, a short list, a chart thumbnail).
- Cover: existing card UI* | image | animated ASCII scene | solid colour.
- Shadow direction: from above* | from top-left.
- Shadow strength: none | light | normal* | deep.
- Corners: match my tokens* | continuous (superellipse).
- Motion feel: snappy (k 320, damping 0.9) | default* (k 240,
  damping 0.86) | soft (k 160, damping 0.8). All barely overshoot.
- Reduced motion: tiny lift* | nothing.
- Touch: press* | scroll into view | off.

## 3. Layer stack
- Inside the card's link, put the cover on a body element with
  transform-style: preserve-3d. Behind it stack N pages and a back
  board, all absolutely positioned on the same square.
- Order, front to back: cover (n = 0), pages (n = 1..N), back board
  (n = N + 1, never moves).
- The cover keeps all of the card's existing content. Pages and the
  back board are decorative: aria-hidden, no links, no tab stops.
- Perspective on the static outer element: about 1100px, origin toward
  the hinge (30% 50% for left, 70% 50% for right, 50% 30% for top).
- transform-origin on the hinge edge of every layer: left 0 50%,
  right 100% 50%, top 50% 0. backface-visibility: hidden.
- Lift layer n by translateZ((N + 1 - n) x 0.6px) so layers never
  fight in depth.
- Pages sit 8px inside the cover (4px at the spine), like a book block,
  with radius = cover radius - 8.
- Back board: on flat cards (Default, Minimal) inset it ~6px from the
  cover with radius = cover radius - 6, so it never peeks out past the
  cover's foreshortened corners. On Skeuomorphic it is flush, the cover
  colour darkened ~28%.

## 4. Motion
- Layer n turns toward the viewer by
    angle(n) = A x 0.7^n
  and starts
    delay(n) = 28ms x n
  later. The cover leads; pages fan out behind it.
- Direction: rotateY(-angle) for a left hinge, rotateY(+angle) for
  right, rotateX(+angle) for top.
- Each layer runs on its own spring (see Motion feel), settling in
  about 0.3s.
- Close in reverse: the innermost page first, delay = 28ms x (N - n),
  back to 0deg.
- If the pointer leaves mid-way, retarget from the current angle and
  velocity. Never jump.
- No spring helper in the project? CSS transitions are fine: transition
  transform over ~420ms with a slight overshoot, e.g.
  cubic-bezier(0.3, 1.2, 0.5, 1), and set transition-delay to 28ms x n
  in the open state and 28ms x (N - n) at rest (the target state's delay
  applies, so closing runs in reverse).

## 5. Light and shading
- Light comes from above, so the shadow falls down the wall.
- The shadow is two solid shapes behind the card, each blurred once.
  At rest it hugs the card like any flat card's:
  - contact: small and darker, at the foot. Lower half of the card,
    ~4px in from each side, blur ~4px, ~2px down, ~22% opacity.
  - ambient: faint. Blur ~14px, ~6px down, ~12% opacity.
- Never a box-shadow: it is a hollow ring and shows as an outline once
  the cover swings off it.
- Tint: near-neutral grey nudged toward the wall (warm grey on a warm
  wall, cool grey on a cool one). Never pure black, never saturated.
- Strength scales both opacities: light 0.5 (Default style), normal 1,
  deep 1.4.
- Opening: crossfade to a second pre-blurred pair that is longer and
  softer (contact blur ~12px, 12px down; ambient blur ~38px, 26px down),
  and move it ~14px further down and ~4% wider with transform. Drive it
  with one progress value o (0..1) on its own spring (k 200, damping
  0.9): rest pair opacity 1 - o, open pair opacity o.
- Leaf shading: every page has an overlay gradient from the spine
  (32% dark -> 8% at 55% -> 0 at 85%). Its opacity is
    clamp(gap / 6, 0, 1) x max(0, 1 - gap / 30)
  where gap = the angle of the leaf in front minus this leaf's angle.
  A page is shaded while the leaf in front is just lifting off it, then
  lit once they part.
- Covers (Skeuomorphic, Minimal): a soft gloss at the top edge and a
  little shade at the foot.

## 6. Corners and edges
- Clip every layer (cover, pages, back board) to one shape path, and
  draw its edge (hairline or bevel) along that exact path, e.g. an SVG
  path stroked over the layer. Do not mix a CSS border or inset
  box-shadow with the clip: they disagree at the corners and show a
  second rim when the layers part.
- Match my tokens: use the token radius; nested radius = outer - inset.
- Continuous: superellipse corners |x|^n + |y|^n = 1 with n = 2^1.25
  (the same curve as CSS corner-shape: superellipse(1.25)). Generate a
  clip-path: path(...) per layer size, reuse it for the edge, and
  regenerate on resize.

## 7. Interaction and accessibility
- Hit-test on the resting footprint: listen for hover on the static
  outer element and give every moving layer pointer-events: none, so a
  swinging cover never moves the target and the card never flickers
  open and closed at its edges.
- Cursor: a pointing hand over the whole card.
- The whole card stays one <a> or <button> with its current accessible
  name. Pages add nothing to the accessibility tree.
- :focus-visible opens it exactly like hover. Keep the focus ring on the
  outer element, along the resting shape.
- Reduced motion: no fan and no rotation. The cover lifts ~2px and the
  shadow crossfades to the open pair.
- Touch: no hover. Use the Touch option; a tap must still activate the
  card on the first try.

## 8. Performance
- Animate transform and opacity only. Never animate blur, box-shadow,
  clip-path, width, height or top/left.
- Never animate a blur radius: blur each shadow once and crossfade the
  two pre-blurred versions.
- One requestAnimationFrame loop for all cards. Skip cards whose springs
  are at rest, and stop the loop when nothing moves.
- Write a style only when its value changes (cache the last string per
  element).
- No layout reads per frame: measure once, and again on resize
  (ResizeObserver).
- Animated canvas covers: draw at ~30fps at most, and pause when off
  screen (IntersectionObserver) or when the tab is hidden.

## 9. Animated ASCII cover (only if chosen)
- Paint a small scene as one colour per character cell (~6 x 9px).
- Pick each character by brightness from " .:-=+*#%@".
- Draw a dimmed copy of the colours (~40%) underneath and the coloured
  characters on top, so the gaps read like a halftone.
- Stamp characters from a pre-rendered glyph atlas instead of laying out
  text every frame. Keep the motion slow and seamlessly looping.

## 10. When done
- List every file you changed or added.
- List the style and every option you used, marking which were
  defaults.
- Note anything that no longer looks identical at rest.`
