// 订单搜索自动填充脚本
// 功能：自动填充并搜索千牛、小红书千帆、快手小店和1688订单
// 立即执行，不需要等待插件初始化

(function() {
    'use strict';

    // --- 通用辅助函数 ---

    // 防止重复注入
    if (window.hasRunOrderSearch) return;
    window.hasRunOrderSearch = true;

    let showOrderJumpToast = true;
    let showProductJumpToast = true;

    // 初始化设置
    try {
        if (typeof chrome !== 'undefined' && chrome.storage) {
            chrome.storage.sync.get('pluginSettings', (result) => {
                if (result.pluginSettings) {
                    // 兼容旧设置：如果没有 show-order-jump-toast，尝试使用 show-jump-toast
                    if (typeof result.pluginSettings['show-order-jump-toast'] !== 'undefined') {
                        showOrderJumpToast = result.pluginSettings['show-order-jump-toast'];
                    } else if (typeof result.pluginSettings['show-jump-toast'] !== 'undefined') {
                        showOrderJumpToast = result.pluginSettings['show-jump-toast'];
                    }
                    
                    if (typeof result.pluginSettings['show-product-jump-toast'] !== 'undefined') {
                        showProductJumpToast = result.pluginSettings['show-product-jump-toast'];
                    }
                }
            });

            // 监听设置更新
            chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
                if (request.type === 'UPDATE_SETTINGS' && request.settings) {
                    if (typeof request.settings['show-order-jump-toast'] !== 'undefined') {
                        showOrderJumpToast = request.settings['show-order-jump-toast'];
                    }
                    // 同时也监听旧的 key 以防万一
                    if (typeof request.settings['show-jump-toast'] !== 'undefined' && typeof request.settings['show-order-jump-toast'] === 'undefined') {
                        showOrderJumpToast = request.settings['show-jump-toast'];
                    }
                    
                    if (typeof request.settings['show-product-jump-toast'] !== 'undefined') {
                        showProductJumpToast = request.settings['show-product-jump-toast'];
                    }
                }
            });
        }
    } catch (e) {
        console.error('[OrderSearch] Failed to init settings:', e);
    }

    // 模拟 Toast 提示
    function showToast(msg, type = 'info', isProduct = false, duration = 4000) {
        // 根据类型判断是否显示
        if (isProduct && !showProductJumpToast) return;
        if (!isProduct && !showOrderJumpToast) return;

        const run = () => {
            if (!document.body) {
                setTimeout(run, 50);
                return;
            }
            
            let div = document.getElementById('search-toast');
            
            // 如果已存在，清除之前的定时器并复用元素
            if (div) {
                if (div.dataset.timerId) {
                    clearTimeout(parseInt(div.dataset.timerId));
                }
            } else {
                div = document.createElement('div');
                div.id = 'search-toast';
                div.style.position = 'fixed';
                div.style.top = '10px';
                div.style.left = '50%';
                div.style.transform = 'translateX(-50%)';
                div.style.padding = '8px 16px';
                div.style.color = '#fff';
                div.style.borderRadius = '4px';
                div.style.zIndex = '1000000';
                div.style.boxShadow = '0 2px 8px rgba(0,0,0,0.2)';
                div.style.fontSize = '14px';
                div.style.transition = 'opacity 0.3s ease'; // 添加简单的淡入淡出过渡
                document.body.appendChild(div);
            }
            
            // 更新内容
            div.textContent = msg;
            div.style.backgroundColor = type === 'error' ? '#ff4d4f' : '#1890ff';
            div.style.opacity = '1';

            // 设置新的移除定时器
            const timerId = setTimeout(() => {
                if (div) {
                    div.style.opacity = '0';
                    setTimeout(() => {
                        if (div && div.parentNode) div.remove();
                    }, 300);
                }
            }, duration);
            
            div.dataset.timerId = timerId.toString();
        };
        run();
    }

    // --- 1688 逻辑 (优先处理) ---
    if (window.location.href.includes('1688.com')) {
        const STORAGE_KEY = '1688_auto_search_task';
        let isSearching = false;

        function querySelectorShadow(selector, root = document) {
            const queue = [root];
            while (queue.length > 0) {
                const currentRoot = queue.shift();
                const found = currentRoot.querySelector ? currentRoot.querySelector(selector) : null;
                if (found) return found;
                
                const elements = currentRoot.querySelectorAll ? currentRoot.querySelectorAll('*') : [];
                for (let i = 0; i < elements.length; i++) {
                    if (elements[i].shadowRoot) {
                        queue.push(elements[i].shadowRoot);
                    }
                }
            }
            return null;
        }

        function setNativeValue1688(element, value) {
            const valueSetter = Object.getOwnPropertyDescriptor(element, 'value').set;
            const prototype = Object.getPrototypeOf(element);
            const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototype, 'value').set;

            if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
                prototypeValueSetter.call(element, value);
            } else if (valueSetter) {
                valueSetter.call(element, value);
            } else {
                element.value = value;
            }
            element.dispatchEvent(new Event('input', { bubbles: true }));
        }

        async function executeSearch(targetId, searchType = 'orderId') {
            if (isSearching) return;
            isSearching = true;

            console.log(`[1688 AutoSearch] 开始查找输入框 (类型: ${searchType}, 支持 Shadow DOM)...`);
            showToast(`老范插件正在自动搜索${searchType === 'orderId' ? '订单' : '姓名'}: ${targetId}`, 'info');
            
            let inputSelectors = [];
            if (searchType === 'orderId') {
                inputSelectors = [
                    'input.quark-input[placeholder*="订单"]',
                    'order-search-keywords input',
                    'input[placeholder*="订单号"]',
                    '.search-value input'
                ];
            } else {
                // 姓名搜索 selectors
                inputSelectors = [
                    'order-search-receiver input',
                    'input[placeholder*="姓名"]',
                    'input[placeholder*="收货人"]'
                ];
            }

            let inputEl = null;
            const startTime = Date.now();
            const timeout = 30000; // 30秒超时

            while (Date.now() - startTime < timeout) {
                for (const selector of inputSelectors) {
                    inputEl = querySelectorShadow(selector);
                    // 针对姓名搜索，可能需要先找到 order-search-receiver 组件，再找里面的 input
                    if (!inputEl && searchType === 'receiverName') {
                        const receiverComp = querySelectorShadow('order-search-receiver');
                        if (receiverComp && receiverComp.shadowRoot) {
                            inputEl = receiverComp.shadowRoot.querySelector('input');
                        }
                    }
                    if (inputEl) break;
                }
                if (inputEl) break;
                await new Promise(r => setTimeout(r, 50)); // 50ms 快速轮询
            }

            if (!inputEl) {
                console.error('[1688 AutoSearch] 未找到搜索输入框');
                showToast('未找到搜索框，请手动搜索', 'error');
                isSearching = false;
                return;
            }

            console.log('[1688 AutoSearch] 找到输入框:', inputEl);

            try {
                inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch(e) {}
            
            // 1. 聚焦并输入
            inputEl.focus();
            inputEl.click();
            await new Promise(r => setTimeout(r, 50));

            let success = false;
            try {
                inputEl.value = '';
                document.execCommand('insertText', false, targetId);
                if (inputEl.value === targetId) success = true;
            } catch (e) {}

            if (!success || inputEl.value !== targetId) {
                setNativeValue1688(inputEl, targetId);
            }

            // 验证输入
            await new Promise(r => setTimeout(r, 50));
            if (inputEl.value !== targetId) {
                 inputEl.value = targetId;
                 inputEl.setAttribute('value', targetId);
                 inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                 // 部分组件可能监听 change 事件
                 inputEl.dispatchEvent(new Event('change', { bubbles: true }));
            }

            // 2. 模拟按键 (增强版)
            console.log('[1688 AutoSearch] 触发回车...');
            // 模拟完整的按键序列
            const keyOptions = {
                key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
                bubbles: true, cancelable: true, composed: true, view: window
            };
            
            inputEl.dispatchEvent(new KeyboardEvent('keydown', keyOptions));
            inputEl.dispatchEvent(new KeyboardEvent('keypress', keyOptions));
            inputEl.dispatchEvent(new KeyboardEvent('keyup', keyOptions));
            
            // 尝试在 form 上提交 (如果有)
            const form = inputEl.closest('form');
            if (form) {
                console.log('[1688 AutoSearch] 找到表单，尝试提交');
                form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            }

            await new Promise(r => setTimeout(r, 100));

            // 3. 查找并点击搜索按钮 (强制兜底)
            console.log('[1688 AutoSearch] 正在寻找搜索按钮...');
            
            // 策略 A: 查找 order-search-actions 组件里的按钮
            const actionArea = querySelectorShadow('order-search-actions');
            let searchBtn = null;
            
            if (actionArea) {
                 console.log('[1688 AutoSearch] 找到操作区域组件:', actionArea);
                 // 穿透 Shadow DOM 找按钮
                 if (actionArea.shadowRoot) {
                     const btns = actionArea.shadowRoot.querySelectorAll('button, [role="button"]');
                     for(const btn of btns) {
                         if (btn.innerText.includes('搜索') || btn.textContent.includes('搜索')) {
                             searchBtn = btn;
                             break;
                         }
                     }
                 }
            }

            // 策略 B: 全局 Shadow DOM 搜索按钮
            if (!searchBtn) {
                const findButton = () => {
                    let queue = [document];
                    while(queue.length > 0) {
                        const root = queue.shift();
                        // 查找 button 标签
                        const buttons = root.querySelectorAll ? root.querySelectorAll('button, [role="button"], a.next-btn-primary') : [];
                        for(const btn of buttons) {
                            const txt = (btn.innerText || btn.textContent || '').trim();
                            // 匹配 "搜索" 且排除 "搜索设置" 等长文本
                            if(txt === '搜索' || (txt.includes('搜索') && txt.length < 5)) {
                                // 排除隐藏的元素
                                if (btn.offsetParent !== null) return btn;
                            }
                        }
                        // 继续深入
                        const elements = root.querySelectorAll ? root.querySelectorAll('*') : [];
                        for(const el of elements) {
                            if(el.shadowRoot) queue.push(el.shadowRoot);
                        }
                    }
                    return null;
                };
                searchBtn = findButton();
            }

            if (searchBtn) {
                console.log('[1688 AutoSearch] 找到搜索按钮，执行点击:', searchBtn);
                // 模拟完整的鼠标点击
                searchBtn.focus();
                searchBtn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, composed: true }));
                searchBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
                searchBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, composed: true }));
                searchBtn.click();
                showToast('已自动点击搜索按钮', 'success');
            } else {
                console.warn('[1688 AutoSearch] 未找到搜索按钮，但回车事件已发送');
                showToast('自动搜索执行完毕', 'success', false, 2000);
            }
            
            // 标记完成
            const taskStr = sessionStorage.getItem(STORAGE_KEY);
            if (taskStr) {
                const task = JSON.parse(taskStr);
                task.status = 'done';
                sessionStorage.setItem(STORAGE_KEY, JSON.stringify(task));
            }
        }

        function init() {
            const urlParams = new URLSearchParams(window.location.search);
            let searchId = urlParams.get('id') || urlParams.get('orderId') || urlParams.get('keyword') || urlParams.get('q');
            let searchType = 'orderId';

            if (!searchId && window.location.search.length > 1) {
                 const rawSearch = window.location.search.substring(1);
                 if (!rawSearch.includes('=')) {
                     searchId = rawSearch;
                 }
            }

            if (searchId) {
                try {
                    searchId = decodeURIComponent(searchId);
                } catch (e) {}
                const hasChinese = /[\u4e00-\u9fa5]/.test(searchId);
                searchType = hasChinese ? 'receiverName' : 'orderId';

                console.log(`[1688 AutoSearch] 检测到搜索关键词: ${searchId}, 类型: ${searchType}`);
                sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                    id: searchId,
                    type: searchType,
                    status: 'pending',
                    timestamp: Date.now()
                }));
            }

            try {
                const taskStr = sessionStorage.getItem(STORAGE_KEY);
                if (taskStr) {
                    const task = JSON.parse(taskStr);
                    if (Date.now() - task.timestamp > 60000) {
                        sessionStorage.removeItem(STORAGE_KEY);
                        return;
                    }

                    if (task.status === 'pending' && task.id) {
                        console.log(`[1688 AutoSearch] 准备执行搜索: ${task.id} (${task.type || 'orderId'})`);
                        const startSearch = () => executeSearch(task.id, task.type || 'orderId');
                        
                        if (document.readyState === 'loading') {
                            document.addEventListener('DOMContentLoaded', startSearch);
                            window.addEventListener('load', startSearch);
                        } else {
                            startSearch();
                        }
                    }
                }
            } catch (e) {
                console.error('[1688 AutoSearch] 读取任务失败', e);
            }
        }

        init();
        return; // 1688 逻辑执行完毕，退出
    }

    // --- 其他平台逻辑 ---
    
    // 获取 URL 参数
    const urlParams = new URLSearchParams(window.location.search);
    let query = urlParams.get('q');
    let isProductJump = false;

    // 如果没有 q 参数，尝试获取特定平台的商品搜索参数
    if (!query) {
        if (window.location.href.includes('ark.xiaohongshu.com/app-item/list')) {
            query = urlParams.get('keywords');
            isProductJump = true;
        } else if (window.location.href.includes('s.kwaixiaodian.com/zone/goods/v1/list')) {
            query = urlParams.get('productNumberLikeQuery');
            isProductJump = true;
        } else if (window.location.href.includes('fxg.jinritemai.com/ffa/g/list')) {
            query = urlParams.get('sov_category_property_artnumber');
            isProductJump = true;
        }
    }

    if (!query) return;

    console.log(`[订单搜索脚本] 目标搜索词: ${query}, 类型: ${isProductJump ? '商品' : '订单'}`);

    // 通用的元素等待函数（用于千牛和小红书）
    const waitForElement = (selector, callback, timeout = 5000, interval = 100) => {
        const startTime = Date.now();
        const check = () => {
            const el = document.querySelector(selector);
            if (el) {
                callback(el);
            } else if (Date.now() - startTime < timeout) {
                setTimeout(check, interval);
            }
        };
        check();
    };

    // 使用 setNativeValue 模拟真实用户输入（适用于 React 受控组件）
    function setNativeValue(element, value) {
        const lastValue = element.value;
        element.value = value;

        // 创建并分发 input 事件
        const tracker = element._valueTracker;
        if (tracker) tracker.setValue(lastValue);

        const event = new Event('input', { bubbles: true });
        event.simulated = true;
        element.dispatchEvent(event);
    }

    // 根据不同 URL 执行不同的搜索逻辑
    if (window.location.href.includes('qn.taobao.com')) {
        // 千牛订单搜索逻辑
        const msg = isProductJump ? `老范插件正在自动跳转商品: ${query}` : `老范插件正在自动搜索订单: ${query}`;
        showToast(msg, 'info', isProductJump);
        
        if (!isProductJump) {
            waitForElement('.AccurateQuery_accurate-query__XCbJh', (container) => {
                const input = container.querySelector('input[aria-label="搜索"]');
                const button = container.querySelector('button[aria-label="搜索"]');

                if (!input || !button) {
                    console.error('[订单搜索脚本] 未找到千牛搜索框或按钮');
                    return;
                }

                // 确保 _valueTracker 存在（React 16+ 会注入）
                if (typeof input._valueTracker === 'undefined') {
                    // 强制 React 注入 _valueTracker
                    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
                        window.HTMLInputElement.prototype,
                        'value'
                    ).set;
                    nativeInputValueSetter.call(input, '');
                    nativeInputValueSetter.call(input, query);
                }

                // 设置值
                setNativeValue(input, query);

                // 聚焦
                input.focus();

                // 延迟点击按钮
                setTimeout(() => {
                    button.click();
                    console.log(`[订单搜索脚本] 千牛已点击搜索按钮: ${query}`);
                    showToast('自动搜索执行完毕', 'success', isProductJump);
                }, 600);
            }, 12000, 400);
        }

    } else if (window.location.href.includes('ark.xiaohongshu.com')) {
        // 小红书千帆订单搜索逻辑
        const msg = isProductJump ? `老范插件正在自动跳转商品: ${query}` : `老范插件正在自动搜索订单: ${query}`;
        showToast(msg, 'info', isProductJump);
        
        if (!isProductJump) {
            waitForElement('input.d-text[placeholder*="订单号"]', (input) => {
                input.value = query;

                // 触发 input 事件，确保框架感知到值的变化
                input.dispatchEvent(new Event('input', { bubbles: true }));

                // 聚焦输入框
                input.focus();

                // 创建并分发一个"回车"按键事件
                const enterEvent = new KeyboardEvent('keydown', {
                    key: 'Enter',
                    code: 'Enter',
                    keyCode: 13,
                    which: 13,
                    bubbles: true,
                    cancelable: true
                });

                input.dispatchEvent(enterEvent);

                console.log(`[订单搜索脚本] 小红书已自动搜索: ${query}`);
                showToast('自动搜索执行完毕', 'success', isProductJump, 2000);
            });
        }

    } else if (window.location.href.includes('s.kwaixiaodian.com')) {
        // 快手小店
        const msg = isProductJump ? `老范插件正在自动跳转商品: ${query}` : `老范插件正在自动搜索订单: ${query}`;
        showToast(msg, 'info', isProductJump);
        
        if (!isProductJump && /s\.kwaixiaodian\.com\/zone\/order\/list/.test(window.location.href)) {
            console.log(`[订单搜索脚本] 【快手】检测到快手小店页面，开始执行搜索逻辑`);
            
            // 强制保持输入框聚焦的辅助函数
            const keepInputFocused = (input) => {
                if (document.activeElement !== input) {
                    input.focus();
                    input.click();
                    try {
                        if (input.setSelectionRange) {
                            const len = input.value.length;
                            input.setSelectionRange(len, len);
                        }
                    } catch (e) {
                        // 忽略错误
                    }
                }
            };

            // 快速填入订单号（直接设置值，不逐字符模拟）
            const quickFillInput = (input, value) => {
                // 使用React的原生值设置器
                const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
                if (nativeInputValueSetter) {
                    nativeInputValueSetter.call(input, value);
                } else {
                    input.value = value;
                }

                // 触发完整事件链，确保React/Ant Design识别
                input.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
                input.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

                // 立即聚焦
                keepInputFocused(input);
            };

            // 触发搜索 - 回车键 + 按钮兜底
            const triggerSearch = (input) => {
                // 确保输入框聚焦
                keepInputFocused(input);

                // 临时拦截表单提交，防止页面刷新
                const form = input.closest('form');
                let submitInterceptor = null;
                if (form) {
                    submitInterceptor = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.log(`[订单搜索脚本] 【快手】已阻止表单提交，避免页面刷新`);
                        form.removeEventListener('submit', submitInterceptor, true);
                    };
                    form.addEventListener('submit', submitInterceptor, true);

                    // 3秒后自动移除拦截器
                    setTimeout(() => {
                        if (submitInterceptor) {
                            form.removeEventListener('submit', submitInterceptor, true);
                        }
                    }, 3000);
                }

                // 创建回车键事件
                const createKeyEvent = (type) => {
                    try {
                        return new KeyboardEvent(type, {
                            key: 'Enter',
                            code: 'Enter',
                            keyCode: 13,
                            which: 13,
                            charCode: type === 'keypress' ? 13 : 0,
                            bubbles: true,
                            cancelable: true,
                            view: window
                        });
                    } catch (e) {
                        return null;
                    }
                };

                // 在输入框上触发回车事件
                const keydown = createKeyEvent('keydown');
                const keypress = createKeyEvent('keypress');
                const keyup = createKeyEvent('keyup');

                if (keydown) input.dispatchEvent(keydown);
                if (keypress) input.dispatchEvent(keypress);
                if (keyup) input.dispatchEvent(keyup);

                console.log(`[订单搜索脚本] 【快手】已在输入框上触发回车事件`);

                // 延迟后点击查询按钮（如果回车键没反应）
                setTimeout(() => {
                    const findSearchButton = () => {
                    // 优先查找type="submit"的按钮
                    const submitButtons = [...document.querySelectorAll('button[type="submit"]')];
                    let searchBtn = submitButtons.find(btn => {
                        const text = btn.textContent?.trim() || btn.innerText?.trim() || '';
                        const spanText = btn.querySelector('span')?.textContent?.trim() || '';
                        return (text === '查询' || spanText === '查询') && btn.offsetParent !== null;
                    });
                    if (searchBtn) return searchBtn;

                    // 查找所有按钮
                    const allButtons = [...document.querySelectorAll('button')];
                    return allButtons.find(btn => {
                        const text = btn.textContent?.trim() || btn.innerText?.trim() || '';
                        const spanText = btn.querySelector('span')?.textContent?.trim() || '';
                        return (text === '查询' || spanText === '查询') && btn.offsetParent !== null;
                    });
                };

                const searchBtn = findSearchButton();
                if (searchBtn) {
                    console.log(`[订单搜索脚本] 【快手】点击查询按钮触发搜索（备选方案）`);
                    searchBtn.focus();
                    searchBtn.click();
                }
            }, 200); // 延迟200ms后点击按钮，给回车键一些时间
        };

        // 等待输入框出现（快手专用，检查 offsetParent）
        const waitForElementKuaishou = (selector, callback, timeout = 8000) => {
            const start = Date.now();
            const check = () => {
                const el = document.querySelector(selector);
                if (el && el.offsetParent !== null) {
                    callback(el);
                } else if (Date.now() - start < timeout) {
                    setTimeout(check, 100);
                }
            };
            check();
        };

        // 等待输入框可用（确保输入框完全就绪）
        const waitForInputReady = (input) => {
            return new Promise((resolve) => {
                const checkReady = () => {
                    if (input && input.offsetParent !== null && !input.disabled && !input.readOnly) {
                        resolve();
                    } else {
                        setTimeout(checkReady, 50);
                    }
                };
                setTimeout(checkReady, 50);
            });
        };

        // 优先使用id选择器，如果没有则使用placeholder选择器
        const selectors = ['#valueMixed', 'input[placeholder="请输入完整的订单编号"]'];

        let found = false;
        selectors.forEach(selector => {
            if (found) return;

            waitForElementKuaishou(selector, (input) => {
                if (found) return;
                found = true;

                console.log(`[订单搜索脚本] 【快手】找到输入框，准备快速填入订单号: ${query}`);

                // 等待输入框可用（确保输入框完全就绪）
                waitForInputReady(input).then(() => {
                    // 确保输入框仍然存在且可见
                    if (!input.offsetParent) {
                        console.warn('[订单搜索脚本] 【快手】输入框已不可见，重新查找');
                        return;
                    }

                    // 快速填入订单号
                    quickFillInput(input, query);
                    console.log(`[订单搜索脚本] 【快手】已填入订单号: ${query}`);

                    // 等待确保值稳定和React状态更新，然后触发搜索
                    setTimeout(() => {
                        // 再次确认值和聚焦（值校验逻辑）
                        keepInputFocused(input);

                        if (input.value !== query) {
                            console.log(`[订单搜索脚本] 【快手】值不匹配，重新设置: ${query}`);
                            quickFillInput(input, query);
                        }

                        console.log(`[订单搜索脚本] 【快手】准备触发搜索，当前值: ${input.value}`);

                        // 触发搜索
                        triggerSearch(input);
                        showToast('自动搜索执行完毕', 'success', false, 2000);

                        // 轻量级监控：只在搜索后短时间内监控值（2秒，减少资源占用）
                        let monitorCount = 0;
                        const monitorInterval = setInterval(() => {
                            monitorCount++;

                            // 检查值是否丢失（仅在搜索后短时间内）
                            if (input.value !== query && input.value !== '') {
                                console.log(`[订单搜索脚本] 【快手】检测到值丢失，重新设置: ${query}`);
                                quickFillInput(input, query);
                            }

                            // 2秒后停止监控（优化性能）
                            if (monitorCount > 4) { // 4次 * 500ms = 2秒
                                clearInterval(monitorInterval);
                                console.log(`[订单搜索脚本] 【快手】监控已停止，最终值: ${input.value}`);
                            }
                        }, 500); // 每500毫秒检查一次（降低频率）
                    }, 120); // 等待120ms确保值稳定（平衡速度和稳定性）
                });
            });
        });
    }
    } else if (window.location.href.includes('fxg.jinritemai.com')) {
        // 抖音
        const msg = isProductJump ? `老范插件正在自动跳转商品: ${query}` : `老范插件正在自动搜索订单: ${query}`;
        showToast(msg, 'info', isProductJump);
    }
})();
