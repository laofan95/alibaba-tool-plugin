// 商家编码跳转助手脚本
// 支持千牛、抖音、快手商家编码跳转；快手小店SKU自动搜索；左键跳平台商品页，右键跳1688；自动高亮关键信息

(function() {
    'use strict';

    // 检查功能是否启用
    let isEnabled = false;
    let showProductJumpToast = true;
    let featureStarted = false; // 防止重复启动

    // 初始化：检查设置并决定是否启用功能
    function init() {
        chrome.storage.sync.get('pluginSettings', (result) => {
            const settings = result.pluginSettings || {};
            isEnabled = settings['merchant-code-jumper'] !== false; // 默认启用
            
            if (typeof settings['show-product-jump-toast'] !== 'undefined') {
                showProductJumpToast = settings['show-product-jump-toast'];
            }

            if (isEnabled && !featureStarted) {
                featureStarted = true;
                startFeature();
            }
        });

        // 监听设置变化（只添加一次）
        if (!init.setupListener) {
            chrome.storage.onChanged.addListener((changes, areaName) => {
                if (areaName === 'sync' && changes.pluginSettings) {
                    const settings = changes.pluginSettings.newValue || {};
                    const newEnabled = settings['merchant-code-jumper'] !== false;
                    
                    if (typeof settings['show-product-jump-toast'] !== 'undefined') {
                        showProductJumpToast = settings['show-product-jump-toast'];
                    }

                    if (newEnabled !== isEnabled) {
                        isEnabled = newEnabled;
                        if (isEnabled && !featureStarted) {
                            featureStarted = true;
                            startFeature();
                        } else if (!isEnabled && featureStarted) {
                            featureStarted = false;
                            // 禁用功能时可以清理已添加的事件监听器（如果需要）
                            stopFeature();
                        }
                    }
                }
            });
            init.setupListener = true;
        }
    }

    // 模拟 Toast 提示
    function showToast(msg, type = 'info', duration = 3000) {
        if (!showProductJumpToast) return;

        const run = () => {
            if (!document.body) {
                setTimeout(run, 50);
                return;
            }
            const existing = document.getElementById('search-toast');
            if (existing) existing.remove();

            const div = document.createElement('div');
            div.id = 'search-toast';
            div.style.position = 'fixed';
            div.style.top = '10px';
            div.style.left = '50%';
            div.style.transform = 'translateX(-50%)';
            div.style.padding = '8px 16px';
            div.style.backgroundColor = type === 'error' ? '#ff4d4f' : '#1890ff';
            div.style.color = '#fff';
            div.style.borderRadius = '4px';
            div.style.zIndex = '1000000';
            div.style.boxShadow = '0 2px 8px rgba(0,0,0,0.2)';
            div.style.fontSize = '14px';
            div.textContent = msg;
            document.body.appendChild(div);
            setTimeout(() => div.remove(), duration);
        };
        run();
    }

    // 停止功能（清理）
    function stopFeature() {
        // 移除已添加的事件监听器（如果需要）
        // 这里可以添加清理逻辑
    }

    // 开始功能
    function startFeature() {
        // 检测当前页面类型
        const isQianniu = window.location.href.includes('qn.taobao.com');
        const isDouyin = window.location.href.includes('fxg.jinritemai.com');
        const isKuaishouOrder = window.location.href.includes('s.kwaixiaodian.com/zone/order/list');
        const isKuaishouGoods = window.location.href.includes('s.kwaixiaodian.com/zone/goods/v1/list');

            try {
                const params = new URLSearchParams(window.location.search);
                const qianniuSku = params.get('querySkuOuterId');
                const douyinPid = params.get('product_id');
                if (isQianniu && qianniuSku) {
                    showToast(`正在使用商家编码搜索：${qianniuSku}`, 'info', 2000);
                }
                if (isDouyin && douyinPid) {
                    showToast(`正在使用商品ID搜索：${douyinPid}`, 'info', 2000);
                }
            } catch(e) {}

        // ------------------ 快手小店SKU自动搜索功能 ------------------
        if (isKuaishouGoods) {
            const urlParams = new URLSearchParams(window.location.search);
            const sku = urlParams.get('sku');
            if (!sku) return;

            console.log(`【快手SKU】脚本启动，准备搜索SKU: ${sku}`);
            showToast(`老范插件正在自动搜索商品SKU: ${sku}`, 'info');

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

            // 快速填入SKU（直接设置值，不逐字符模拟）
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
                        console.log(`【快手SKU】已阻止表单提交，避免页面刷新`);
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

                console.log(`【快手SKU】已在输入框上触发回车事件`);

                // 延迟后点击查询按钮（如果回车键没反应）
                setTimeout(() => {
                    const findSearchButton = () => {
                        // 针对快手小店商品页的特定查询按钮查找
                        const kuaiShouBtns = [
                            // 优先查找快手小店特定class的查询按钮
                            '.goods-list-v1-pro-form-layout-button-group button[type="submit"]',
                            '.goods-list-v1-space-item button[type="submit"]',
                            'button.goods-list-v1-btn.goods-list-v1-btn-secondary[type="submit"]'
                        ];

                        for (const selector of kuaiShouBtns) {
                            const btn = document.querySelector(selector);
                            if (btn && btn.offsetParent !== null) {
                                const text = btn.textContent?.trim() || btn.innerText?.trim() || '';
                                const spanText = btn.querySelector('span')?.textContent?.trim() || '';
                                if (text === '查询' || spanText === '查询' || text === '查 询' || spanText === '查 询') {
                                    return btn;
                                }
                            }
                        }

                        // 优先查找type="submit"的按钮
                        const submitButtons = [...document.querySelectorAll('button[type="submit"]')];
                        let searchBtn = submitButtons.find(btn => {
                            const text = btn.textContent?.trim() || btn.innerText?.trim() || '';
                            const spanText = btn.querySelector('span')?.textContent?.trim() || '';
                            return (text === '查询' || spanText === '查询' || text === '查 询' || spanText === '查 询') && btn.offsetParent !== null;
                        });
                        if (searchBtn) return searchBtn;

                        // 查找所有按钮
                        const allButtons = [...document.querySelectorAll('button')];
                        return allButtons.find(btn => {
                            const text = btn.textContent?.trim() || btn.innerText?.trim() || '';
                            const spanText = btn.querySelector('span')?.textContent?.trim() || '';
                            return (text === '查询' || spanText === '查询' || text === '查 询' || spanText === '查 询') && btn.offsetParent !== null;
                        });
                    };

                    const searchBtn = findSearchButton();
                    if (searchBtn) {
                        console.log(`【快手SKU】点击查询按钮触发搜索（备选方案）`);
                        searchBtn.focus();
                        searchBtn.click();
                    }
                }, 200); // 延迟200ms后点击按钮，给回车键一些时间
            };

            // 等待输入框出现
            const waitForElement = (selector, callback, timeout = 8000) => {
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

            // 优先使用SKU相关的选择器
            const selectors = [
                'input[placeholder*="SKU编码"]',
                'input[placeholder*="多条之间用单个逗号分隔"]'
            ];

            let found = false;
            selectors.forEach(selector => {
                if (found) return;

                waitForElement(selector, (input) => {
                    if (found) return;
                    found = true;

                    console.log(`【快手SKU】找到SKU输入框，准备快速填入`);

                    // 等待输入框可用（确保输入框完全就绪）
                    waitForInputReady(input).then(() => {
                        // 确保输入框仍然存在且可见
                        if (!input.offsetParent) {
                            console.warn('【快手SKU】输入框已不可见，重新查找');
                            return;
                        }

                        // 快速填入SKU
                        quickFillInput(input, sku);
                        console.log(`【快手SKU】已填入SKU: ${sku}`);

                        // 等待确保值稳定和React状态更新，然后触发搜索
                        setTimeout(() => {
                            // 再次确认值和聚焦（值校验逻辑）
                            keepInputFocused(input);

                            if (input.value !== sku) {
                                console.log(`【快手SKU】值不匹配，重新设置: ${sku}`);
                                quickFillInput(input, sku);
                            }

                            console.log(`【快手SKU】准备触发搜索，当前值: ${input.value}`);

                            // 触发搜索
                            triggerSearch(input);
                            showToast('自动搜索执行完毕', 'success', 2000);

                            // 轻量级监控：只在搜索后短时间内监控值（2秒，减少资源占用）
                            let monitorCount = 0;
                            const monitorInterval = setInterval(() => {
                                monitorCount++;

                                // 检查值是否丢失（仅在搜索后短时间内）
                                if (input.value !== sku && input.value !== '') {
                                    console.log(`【快手SKU】检测到值丢失，重新设置: ${sku}`);
                                    quickFillInput(input, sku);
                                }

                                // 2秒后停止监控（优化性能）
                                if (monitorCount > 4) { // 4次 * 500ms = 2秒
                                    clearInterval(monitorInterval);
                                    console.log(`【快手SKU】监控已停止，脚本执行完成`);
                                }
                            }, 500); // 每500毫秒检查一次（降低频率）
                        }, 120); // 等待120ms确保值稳定（平衡速度和稳定性）
                    });
                });
            });
        }

        // ------------------ 商家编码跳转功能 ------------------
        if (isQianniu || isDouyin || isKuaishouOrder) {
            const observer = new MutationObserver(() => {
                processMerchantCodes();
            });

            observer.observe(document.body, { childList: true, subtree: true });

            function processMerchantCodes() {
                if (isQianniu) {
                    // 千牛页面：查找 span 元素
                    const spans = document.querySelectorAll('span:not(.processed)');
                    spans.forEach(span => {
                        if (span.textContent && span.textContent.trim().startsWith('商家编码：')) {
                            span.classList.add('processed');

                            const code = span.textContent.replace('商家编码：', '').trim();
                            if (!code) return;

                            // 高亮样式
                            span.style.backgroundColor = '#fffacd';
                            span.style.cursor = 'pointer';
                            span.title = '左键：跳转到该商品页\n右键：跳转1688商品页';

                            // 左键：跳转千牛
                            span.addEventListener('click', (e) => {
                                e.preventDefault();
                                const url = `https://qn.taobao.com/home.htm/SellManage/all?current=1&pageSize=20&querySkuOuterId=${encodeURIComponent(code)}`;
                                window.open(url, '_blank');
                            });

                            // 右键：跳转1688
                            span.addEventListener('contextmenu', (e) => {
                                e.preventDefault();
                                const url = `https://detail.1688.com/offer/${encodeURIComponent(code)}.html`;
                                window.open(url, '_blank');
                            });
                        }
                    });
                } else if (isDouyin) {
                    // 抖音页面：查找 div 元素（商家编码在 div.index_ellipsis__UvU56 中）
                    const divs = document.querySelectorAll('div.index_ellipsis__UvU56:not(.processed)');
                    divs.forEach(div => {
                        if (div.textContent && div.textContent.trim().startsWith('商家编码：')) {
                            div.classList.add('processed');

                            const code = div.textContent.replace('商家编码：', '').trim();
                            if (!code) return;

                            // 高亮样式
                            div.style.backgroundColor = '#fffacd';
                            div.style.cursor = 'pointer';
                            div.title = '左键：跳转到该商品页\n右键：跳转1688商品页';

                            // 左键：跳转抖音商品列表
                            div.addEventListener('click', (e) => {
                                e.preventDefault();
                                // 获取当前URL的查询参数
                                const urlParams = new URLSearchParams(window.location.search);
                                const btm_pre = urlParams.get('btm_pre') || 'a2427.b76571.c902327.d871297';
                                const btm_show_id = urlParams.get('btm_show_id') || 'f137370f-2293-4736-a867-53a213b55490';
                                const url = `https://fxg.jinritemai.com/ffa/g/list?btm_ppre=a0.b0.c0.d0&btm_pre=${btm_pre}&btm_show_id=${btm_show_id}&product_id=${encodeURIComponent(code)}&sov_draft_status=0&sov_goodsType=0`;
                                window.open(url, '_blank');
                            });

                            // 右键：跳转1688
                            div.addEventListener('contextmenu', (e) => {
                                e.preventDefault();
                                const url = `https://detail.1688.com/offer/${encodeURIComponent(code)}.html`;
                                window.open(url, '_blank');
                            });
                        }
                    });
                } else if (isKuaishouOrder) {
                    // 快手页面：查找 div 元素（SKU编码在 div.defaultDescText___cuSTW 中）
                    const divs = document.querySelectorAll('div.defaultDescText___cuSTW:not(.processed)');
                    divs.forEach(div => {
                        if (div.textContent && div.textContent.trim().startsWith('sku编码：')) {
                            div.classList.add('processed');

                            const code = div.textContent.replace('sku编码：', '').trim();
                            if (!code) return;

                            // 高亮样式
                            div.style.backgroundColor = '#fffacd';
                            div.style.cursor = 'pointer';
                            div.title = '左键：跳转到该商品页\n右键：跳转1688商品页';

                            // 左键：跳转快手商品列表（通过SKU编码搜索）
                            div.addEventListener('click', (e) => {
                                e.preventDefault();
                                // 跳转到快手商品列表页面，使用SKU编码作为搜索参数
                                const url = `https://s.kwaixiaodian.com/zone/goods/v1/list?sku=${encodeURIComponent(code)}`;
                                window.open(url, '_blank');
                            });

                            // 右键：跳转1688
                            div.addEventListener('contextmenu', (e) => {
                                e.preventDefault();
                                const url = `https://detail.1688.com/offer/${encodeURIComponent(code)}.html`;
                                window.open(url, '_blank');
                            });
                        }
                    });

                    // 快手页面：识别订单号（从链接和数据属性中提取）
                    // 查找包含orderId的链接
                    const links = document.querySelectorAll('a[href*="orderId"]:not(.order-processed)');
                    links.forEach(link => {
                        link.classList.add('order-processed');
                        const href = link.getAttribute('href');
                        if (href) {
                            const match = href.match(/[?&]orderId=(\d+)/);
                            if (match && match[1]) {
                                const orderId = match[1];
                                // 在链接附近查找订单号显示位置，如果没有则高亮链接本身
                                const parentRow = link.closest('.ant-pro-list-row-content');
                                if (parentRow) {
                                    // 尝试在订单行中查找订单号显示
                                    const orderIdElements = parentRow.querySelectorAll('*');
                                    let foundOrderIdDisplay = false;

                                    orderIdElements.forEach(el => {
                                        if (el.textContent && el.textContent.trim() === orderId && !el.classList.contains('order-id-highlighted')) {
                                            el.classList.add('order-id-highlighted');
                                            el.style.backgroundColor = '#e6f7ff';
                                            el.style.cursor = 'pointer';
                                            el.style.padding = '2px 4px';
                                            el.style.borderRadius = '3px';
                                            el.title = '左键：搜索该订单号\n右键：复制订单号';

                                            // 左键：跳转到订单搜索页面
                                            el.addEventListener('click', (e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                const url = `https://s.kwaixiaodian.com/zone/order/list?q=${encodeURIComponent(orderId)}`;
                                                window.open(url, '_blank');
                                            });

                                            // 右键：复制订单号
                                            el.addEventListener('contextmenu', (e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                navigator.clipboard.writeText(orderId).then(() => {
                                                    el.style.backgroundColor = '#bae7ff';
                                                    setTimeout(() => {
                                                        el.style.backgroundColor = '#e6f7ff';
                                                    }, 500);
                                                });
                                            });

                                            foundOrderIdDisplay = true;
                                        }
                                    });

                                    // 如果没有找到订单号显示，高亮链接本身
                                    if (!foundOrderIdDisplay && !link.classList.contains('order-id-highlighted')) {
                                        link.classList.add('order-id-highlighted');
                                        link.style.backgroundColor = '#e6f7ff';
                                        link.style.padding = '2px 4px';
                                        link.style.borderRadius = '3px';
                                        link.title = `订单号：${orderId}\n左键：搜索该订单号\n右键：复制订单号`;

                                        // 左键：跳转到订单搜索页面
                                        link.addEventListener('click', (e) => {
                                            if (e.ctrlKey || e.metaKey) return; // 允许Ctrl+点击打开原链接
                                            e.preventDefault();
                                            e.stopPropagation();
                                            const url = `https://s.kwaixiaodian.com/zone/order/list?q=${encodeURIComponent(orderId)}`;
                                            window.open(url, '_blank');
                                        });

                                        // 右键：复制订单号
                                        link.addEventListener('contextmenu', (e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            navigator.clipboard.writeText(orderId).then(() => {
                                                link.style.backgroundColor = '#bae7ff';
                                                setTimeout(() => {
                                                    link.style.backgroundColor = '#e6f7ff';
                                                }, 500);
                                            });
                                        });
                                    }
                                }
                            }
                        }
                    });
                }
            }

            setTimeout(processMerchantCodes, 800);
        }
    }

    // 页面加载完成后初始化
    function startInit() {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }

    // 立即开始初始化（不等待DOM，先检查设置）
    startInit();
})();
