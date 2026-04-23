// 划词气泡脚本
(function() {
    let bubble = null;
    let isEnabled = true;
    let isMatchOnly = false;
    let isHoverEnabled = false; // 悬停模式开关
    let isNameSearchEnabled = true; // 姓名搜索开关
    let isHoverBubble = false;  // 标记当前是否为悬停气泡
    let currentRange = null;    // 当前操作的 Range (Selection 或 Hover)
    let hideTimeout = null;
    let hoverTimeout = null;
    let hoverHighlight = null;

    // 初始化配置
    function initConfig() {
        chrome.storage.sync.get('pluginSettings', (result) => {
            const settings = result.pluginSettings || {};
            // 兼容旧的设置键值，优先使用新的 smart-jump-enabled
            if (settings['smart-jump-enabled'] !== undefined) {
                isEnabled = settings['smart-jump-enabled'];
            } else {
                isEnabled = settings['selection-bubble-enabled'] !== false;
            }
            
            // 获取"仅显示匹配项"设置
            if (settings['smart-jump-match-only'] !== undefined) {
                isMatchOnly = settings['smart-jump-match-only'];
            }

            // 获取"悬停模式"设置
            if (settings['smart-jump-hover-enabled'] !== undefined) {
                isHoverEnabled = settings['smart-jump-hover-enabled'];
            }

            // 获取"姓名搜索"设置
            if (settings['smart-jump-name-search-enabled'] !== undefined) {
                isNameSearchEnabled = settings['smart-jump-name-search-enabled'];
            }
        });

        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'sync' && changes.pluginSettings) {
                const settings = changes.pluginSettings.newValue || {};
                // 兼容旧的设置键值，优先使用新的 smart-jump-enabled
                if (settings['smart-jump-enabled'] !== undefined) {
                    isEnabled = settings['smart-jump-enabled'];
                } else {
                    isEnabled = settings['selection-bubble-enabled'] !== false;
                }
                
                // 更新"仅显示匹配项"设置
                if (settings['smart-jump-match-only'] !== undefined) {
                    isMatchOnly = settings['smart-jump-match-only'];
                }

                // 更新"悬停模式"设置
                if (settings['smart-jump-hover-enabled'] !== undefined) {
                    isHoverEnabled = settings['smart-jump-hover-enabled'];
                }

                // 更新"姓名搜索"设置
                if (settings['smart-jump-name-search-enabled'] !== undefined) {
                    isNameSearchEnabled = settings['smart-jump-name-search-enabled'];
                }
            }
        });
    }

    // 创建气泡DOM
    function createBubble() {
        if (bubble) return bubble;

        const container = document.createElement('div');
        container.id = 'ali-tool-bubble-host';
        container.style.cssText = `
            position: fixed;
            z-index: 2147483647;
            display: none;
            left: -9999px;
            top: -9999px;
            pointer-events: none; /* 容器本身不阻挡点击，内容阻挡 */
        `;

        const shadow = container.attachShadow({mode: 'open'});
        const style = document.createElement('style');
        style.textContent = `
            :host {
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
                font-size: 12px;
                line-height: 1.4;
                color: #333;
            }
            .bubble-bar {
                background: #fff;
                border-radius: 10px;
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                padding: 0 8px;
                height: 35px;
                box-sizing: border-box;
                display: inline-flex;
                align-items: center;
                border: 1px solid #ebebeb;
                pointer-events: auto;
                animation: fadeIn 0.2s cubic-bezier(0.2, 0, 0.2, 1);
                white-space: nowrap;
                transform-origin: center bottom;
                cursor: default;
                user-select: none;
            }
            @keyframes fadeIn {
                from { opacity: 0; transform: translateY(8px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .logo-icon {
                width: 18px;
                height: 18px;
                margin-right: 6px;
                border-radius: 2px;
                vertical-align: middle;
            }
            .action-btn {
                display: inline-flex;
                align-items: center;
                padding: 4px 8px;
                margin: 0 2px;
                border-radius: 3px;
                cursor: pointer;
                color: #333;
                text-decoration: none;
                transition: all 0.2s;
                background: transparent;
                border: none;
                font-size: 13px;
                font-weight: 500;
                height: 24px;
            }
            .action-btn:hover {
                background: #f5f5f5;
            }
            /* 高亮按钮样式 */
            .action-btn.highlight {
                color: #ff5000;
                background: rgba(255, 80, 0, 0.08);
                font-weight: 600;
            }
            .action-btn.highlight:hover {
                background: rgba(255, 80, 0, 0.15);
            }
            .action-btn img {
                width: 12px;
                height: 12px;
                margin-right: 3px;
            }
            .divider {
                width: 1px;
                height: 12px;
                background: #e0e0e0;
                margin: 0 3px;
            }
            .copy-btn {
                padding: 3px 6px;
                color: #666;
            }
            .copy-btn:hover {
                color: #333;
                background: #f0f0f0;
            }
        `;

        const main = document.createElement('div');
        main.className = 'bubble-bar';
        
        shadow.appendChild(style);
        shadow.appendChild(main);
        document.body.appendChild(container);

        bubble = { container, main };
        return bubble;
    }

    // 更新气泡位置
    function updatePosition() {
        if (!bubble || bubble.container.style.display === 'none') return false;
        
        let rect;
        
        // 优先使用 currentRange (Hover 或 Selection 生成)
        if (currentRange) {
             try {
                rect = currentRange.getBoundingClientRect();
             } catch (e) {
                // Range 可能失效
             }
        }
        
        // 降级：如果 currentRange 无效，尝试获取当前 Selection
        if ((!rect || (rect.width === 0 && rect.height === 0))) {
            const selection = window.getSelection();
            if (selection.rangeCount > 0) {
                 try {
                    rect = selection.getRangeAt(0).getBoundingClientRect();
                 } catch (e) {}
            }
        }
        
        if (!rect || (rect.width === 0 && rect.height === 0)) {
            if (hoverHighlight) {
                hoverHighlight.style.display = 'none';
            }
            return false;
        }

        // 使用 fixed 定位，直接使用 clientRect 坐标，无需加上 scroll
        // 这样可以避免在某些复杂布局(如 1688)中 scrollX/Y 获取不准或者 body 定位问题
        
        const bubbleWidth = bubble.main.offsetWidth || 200;
        
        // 计算坐标 (Viewport Relative)
        let left = rect.left;
        let top = rect.bottom + 10; // 默认在下方

        // 边界检查：防止右侧溢出
        if (left + bubbleWidth > window.innerWidth - 10) {
            // 如果右侧空间不足，向左偏移
            left = window.innerWidth - bubbleWidth - 10;
        }
        
        // 边界检查：防止左侧溢出
        if (left < 10) {
            left = 10;
        }

        // 边界检查：防止底部溢出 (可选，如果底部不够显示在上方)
        const bubbleHeight = bubble.main.offsetHeight || 40;
        if (top + bubbleHeight > window.innerHeight) {
             top = rect.top - bubbleHeight - 10;
        }

        bubble.container.style.left = `${left}px`;
        bubble.container.style.top = `${top}px`;

        if (isHoverBubble) {
            if (!hoverHighlight) {
                hoverHighlight = document.createElement('div');
                hoverHighlight.id = 'ali-tool-hover-highlight';
                hoverHighlight.style.cssText = `
                    position: fixed;
                    z-index: 2147483646;
                    background: rgba(255, 165, 0, 0.16);
                    box-shadow: 0 0 0 1px rgba(255, 165, 0, 0.8);
                    border-radius: 3px;
                    pointer-events: none;
                    display: none;
                `;
                document.body.appendChild(hoverHighlight);
            }
            hoverHighlight.style.left = `${rect.left}px`;
            hoverHighlight.style.top = `${rect.top}px`;
            hoverHighlight.style.width = `${rect.width}px`;
            hoverHighlight.style.height = `${rect.height}px`;
            hoverHighlight.style.display = 'block';
        } else if (hoverHighlight) {
            hoverHighlight.style.display = 'none';
        }
        
        return true;
    }

    // 显示气泡
    function showBubble(text, actions) {
        const b = createBubble();
        
        // 清空现有内容
        b.main.innerHTML = '';

        // 1. Logo
        const logo = document.createElement('img');
        logo.src = chrome.runtime.getURL('icons/logo.png');
        logo.className = 'logo-icon';
        logo.title = '老范工具整合插件';
        b.main.appendChild(logo);

        // 分割线
        const div1 = document.createElement('div');
        div1.className = 'divider';
        b.main.appendChild(div1);

        // 2. 动作按钮
        // 根据用户需求：识别到什么平台就显示什么平台。
        // 并高亮显示
        
        // 判断是否是特定平台的规则匹配
        const isPlatformRule = actions.length === 1 && actions[0].platform !== 'web' && actions[0].title !== '淘宝/千牛订单'; // 排除默认的订单搜索列表中的第一项可能被误判的情况? 
        // 实际上 SmartJumper 对于特定规则 (platform_rule) 确实只会返回一个 action。
        // 对于纯数字，返回的是一组 search actions。
        
        // 简单逻辑：如果 actions 只有一个，且不是通用的搜索，那么它就是“识别出的当前ID属于的平台”，应当高亮。
        // 如果有多个 actions (纯数字)，则不高亮任何一个，或者全部列出。
        
        actions.forEach((action, index) => {
            const btn = document.createElement('a');
            btn.className = 'action-btn';
            btn.href = action.url;
            btn.target = '_blank';
            btn.title = action.title;
            
            // 按钮文本处理：去除 "打开 " 和 "搜索" 前缀，只保留平台名称
            let btnText = action.title.replace('打开 ', '').replace('搜索', '');
            btn.textContent = btnText;
            
            // 提示文本：跳转“ID”到平台
            // 移除可能存在的 "打开" 或 "搜索" 前缀，获取纯净的平台名称
            // 如果 btnText 包含 "订单" (如 "淘宝/千牛订单")，也可以保留
            btn.title = `跳转“${text}”到 ${btnText}`;
            
            // 高亮逻辑：
            // 如果只有 1 个动作，且不是默认的通用搜索（SmartJumper 对于 url/keyword 类型会返回 title="打开链接" 或 "淘宝搜索" 等）
            // 我们可以认为 actions.length === 1 时，就是命中了特定规则。
            // 或者如果这个 action 的 platform 属性对应了特定平台
            if (actions.length === 1) {
                btn.classList.add('highlight');
            }
            
            // 点击后隐藏气泡
            btn.addEventListener('click', (e) => {
                e.stopPropagation(); // 防止触发 selection change
                hideBubble();
            });

            b.main.appendChild(btn);
        });

        // 3. 复制按钮 (可选，为了接近 Figure 3 风格)
        const div2 = document.createElement('div');
        div2.className = 'divider';
        b.main.appendChild(div2);

        const copyBtn = document.createElement('div');
            copyBtn.className = 'action-btn copy-btn';
            copyBtn.textContent = '复制';
            copyBtn.title = `复制“${text}”`;
            copyBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            try {
                await navigator.clipboard.writeText(text);
                copyBtn.textContent = '已复制';
                setTimeout(() => hideBubble(), 800);
            } catch (err) {
                console.error('复制失败', err);
            }
        });
        b.main.appendChild(copyBtn);

        // 定位和显示
        // 先设置为不可见但占据空间，以便计算尺寸和位置
        b.container.style.visibility = 'hidden';
        b.container.style.display = 'block';
        
        // 更新位置，如果成功则显示，否则隐藏
        if (updatePosition()) {
            b.container.style.visibility = 'visible';
        } else {
            b.container.style.display = 'none';
        }
    }

    function hideBubble() {
        if (bubble) {
            bubble.container.style.display = 'none';
        }
        if (hoverHighlight) {
            hoverHighlight.style.display = 'none';
        }
        isHoverBubble = false;
        // 清理 Hover 状态，但如果是 selection 导致的隐藏，不一定需要清理 currentRange (除非 selection 真的没了)
        // 但为了安全，隐藏时清理 currentRange 是个好习惯，除非我们确定下次显示会重建
        // handleSelection 会重建 currentRange。
        // handleHover 也会重建。
    }

    // 辅助：从坐标获取文本和Range
    function getTextFromPoint(x, y) {
        let range;
        if (document.caretRangeFromPoint) {
            range = document.caretRangeFromPoint(x, y);
        } else if (document.caretPositionFromPoint) {
            const pos = document.caretPositionFromPoint(x, y);
            range = document.createRange();
            range.setStart(pos.offsetNode, pos.offset);
            range.collapse(true);
        }

        if (!range || !range.startContainer || range.startContainer.nodeType !== Node.TEXT_NODE) {
            return null;
        }

        const node = range.startContainer;
        const offset = range.startOffset;
        const text = node.textContent;

        // 简单的向左右扩展寻找"词" (以空白字符为界)
        let start = offset;
        while (start > 0 && !/[\s\u3000\t\n\r]/.test(text[start - 1])) {
            start--;
        }
        
        let end = offset;
        while (end < text.length && !/[\s\u3000\t\n\r]/.test(text[end])) {
            end++;
        }
        
        const candidate = text.substring(start, end).trim();
        if (!candidate) return null;

        const newRange = document.createRange();
        newRange.setStart(node, start);
        newRange.setEnd(node, end);
        
        return { text: candidate, range: newRange };
    }

    // 鼠标移动处理 (悬停模式)
    function handleHover(e) {
        if (!isHoverEnabled) return;
        
        if (hoverTimeout) clearTimeout(hoverTimeout);
        
        hoverTimeout = setTimeout(() => {
            // 1. 如果正在选中文本，不触发悬停
            const selection = window.getSelection();
            if (selection.toString().trim().length > 0) return;

            // 2. 如果鼠标在气泡上，保持显示
            if (bubble && bubble.container.contains(e.target)) return;
            
            const x = e.clientX;
            const y = e.clientY;
            
            let text = null;
            let range = null;

            const pointResult = getTextFromPoint(x, y);
            if (pointResult) {
                text = pointResult.text;
                range = pointResult.range;
            }

            if (!text) {
                let target = e.target;
                while (target && target !== document.body) {
                    if (target.tagName === 'A' && target.href) {
                        text = target.href;
                        range = document.createRange();
                        range.selectNode(target);
                        break;
                    }
                    target = target.parentElement;
                }
            }
            
            // 如果没有提取到有效文本
            if (!text || !range) {
                if (isHoverBubble) hideBubble();
                return;
            }
            
            // 5. 智能识别
             if (typeof SmartJumper === 'undefined') return;
             
             const info = SmartJumper.identify(text);
             // 悬浮模式强制仅显示匹配项 (不显示 generic order 或 keyword)
             // 过滤掉短数字(价格等)和普通关键词，只保留明确的规则匹配、链接和商品ID
             if (!info || (info.type !== 'platform_rule' && info.type !== 'url' && info.type !== 'product_id')) {
                 if (isHoverBubble) hideBubble();
                 return;
             }
             
             let actions = SmartJumper.getActions(text);
            // 悬停模式下，仅允许脱敏姓名(含*或.)显示，纯中文姓名(易误触)不显示
            actions = actions.filter(a => {
                if (a.title.indexOf('1688搜姓名') !== -1) {
                    return text.includes('*') || text.includes('.');
                }
                return true;
            });

            if (actions.length === 0) {
                if (isHoverBubble) hideBubble();
                return;
            }
             
             const displayText = info.value || text;
             
             isHoverBubble = true;
             currentRange = range;
             showBubble(displayText, actions);
             
        }, 150); // 150ms 防抖
    }

    // 核心逻辑：处理选区
    function handleSelection(e) {
        // 延时处理，确保选区完成
        setTimeout(() => {
            const selection = window.getSelection();
            const text = selection.toString().trim();

            // 如果有选区操作，清除悬停状态
            isHoverBubble = false;

            if (!text || text.length === 0) {
                hideBubble();
                currentRange = null;
                return;
            }

            // 更新当前 Range
            if (selection.rangeCount > 0) {
                currentRange = selection.getRangeAt(0);
            }

            // 智能识别
            if (typeof SmartJumper === 'undefined') return;
            
            // 如果开启了"仅显示匹配项"，先进行检查
            if (isMatchOnly) {
                const info = SmartJumper.identify(text);
                // 只有明确匹配到规则 (platform_rule, url, product_id) 才显示
                // 纯数字(order) 和 关键词(keyword) 不显示
                // 如果开启了姓名搜索，也保留姓名
                const allowedTypes = ['platform_rule', 'url', 'product_id'];
                if (isNameSearchEnabled) allowedTypes.push('name');

                if (!info || !allowedTypes.includes(info.type)) {
                    hideBubble();
                    return;
                }
            }
            
            let actions = SmartJumper.getActions(text);

            // 如果姓名搜索关闭，过滤掉姓名搜索结果
            if (!isNameSearchEnabled) {
                actions = actions.filter(a => a.title.indexOf('1688搜姓名') === -1);
            }

            // 无论是否有 actions，都尝试通知 background 更新右键菜单
            try {
                chrome.runtime.sendMessage({
                    type: 'UPDATE_CONTEXT_MENU',
                    text: text,
                    actions: actions
                });
            } catch (err) {
                // 忽略插件上下文失效错误
            }

            // 如果 actions 为空，添加默认搜索动作，确保气泡始终显示
            if (actions.length === 0) {
                actions.push({
                    title: '全网搜索',
                    url: `https://www.baidu.com/s?wd=${encodeURIComponent(text)}`,
                    platform: 'web'
                });
            }

            // 如果气泡功能关闭，则不显示气泡
            if (!isEnabled) {
                hideBubble();
                return;
            }

            // 获取选区坐标
            try {
                showBubble(text, actions);
            } catch (err) {
                console.error('显示气泡失败', err);
            }

        }, 50); // 稍微增加延迟
    }

    // 监听鼠标移动 (悬停功能)
    document.addEventListener('mousemove', handleHover);

    // 监听鼠标抬起事件
    document.addEventListener('mouseup', (e) => {
        // 如果点击的是气泡本身，不处理
        if (bubble && bubble.container.contains(e.target)) return;
        handleSelection(e);
    });

    // 监听键盘事件 (例如全选)
    document.addEventListener('keyup', (e) => {
        if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Meta') return;
        handleSelection(e);
    });

    // 滚动时更新位置，而不是隐藏
    window.addEventListener('scroll', updatePosition, { capture: true, passive: true });
    window.addEventListener('resize', updatePosition, { passive: true });
    
    // 点击页面其他地方隐藏
    document.addEventListener('mousedown', (e) => {
        if (bubble && !bubble.container.contains(e.target)) {
            hideBubble();
        }
    });

    initConfig();
})();
