# 共享控件与业务外观的 CSS 层叠规则

本文规定 Vue 包内共享控件 primitive 与业务组件外观的层叠边界，不覆盖 Canvas 绘制与图表色板。

## 不使用 `@layer`

共享按钮及输入控件的默认外观保持无层（普通作者声明），业务组件的局部外观也是普通声明：两者按「特异性 → 出现顺序」比较，不使用 `@layer`。

作用域由 Vue scoped 样式保证。共享 primitive 只使用组件自己的单类选择器（编译后为 `.class[data-v-xxx]`）；业务覆盖必须让选择器更具体，例如加上所属容器的类，或从父组件用 `:deep()` 命中，不能依赖外部样式表的加载顺序，也不使用 `!important` 提权。

## 宿主全局 reset 必须是零特异性

宿主页面的全局 reset 只能是零特异性选择器：

```css
:where(*, *::before, *::after) {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
```

`:where()` 不贡献特异性，任何组件类都能压过 reset，因此 reset 只归零 UA 默认值，不会清掉控件自己的 padding、边框和盒模型。禁止用 `*`、`button`、`input` 等带特异性的选择器做全局 reset，这些声明会污染共享控件（例如按钮失去 padding、触发器丢失边框）。

## 公开覆盖变量与私有默认值

primitive 通过自定义属性暴露的公开覆盖变量（如 `--base-textarea-padding-block`、`--control-button-border`）只作为外部输入，primitive 自身不得声明同名默认值。默认值放在原语的私有变量（如 `--_base-textarea-padding-block`）中，实际属性通过 `var(公开变量, var(私有默认值))` 读取。

按钮原语 `BaseButton`、`BaseChipButton` 与 `BaseToggle` 移植 ReUI / shadcn base-nova 的 `variant` 与 `size` 档位，颜色、形状、尺寸与状态色全部由共享档位声明并消费设计 Token，不开放覆盖变量；`BaseChipButton` 与 `BaseChip` 共用胶囊视觉但根元素为原生按钮。业务组件只能选择共享档位/形状或传入根级布局属性，禁止通过局部选择器覆盖按钮原语的 padding、圆角、尺寸或内部图标样式；需要新规格时先在原语层扩展共享档位。

这样业务组件覆盖与 primitive 默认值使用不同命名空间，不需要选择器特异性技巧、`:where()` 降权或依赖加载顺序；业务组件只需声明要让 primitive 读取的公开变量，不通过提高选择器权重或写死默认值来覆盖外观。设置页等容器的共享 Token 同样用 `:where()` 声明，保持零优先级供组件级覆盖。
