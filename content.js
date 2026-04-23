// 阿里巴巴工具整合插件 - 内容脚本

// ========== 性能监控 ==========
// 使用统一的性能监控模块
const PerformanceMonitor = typeof window !== 'undefined' && window.PerformanceMonitor 
    ? window.PerformanceMonitor 
    : {
        log: async (label, fn, options) => {
            const start = performance.now();
            try {
                const result = typeof fn === 'function' ? await fn() : fn;
                const duration = (performance.now() - start).toFixed(2);
                console.log(`(性能) ${label}: ${duration}ms`);
                return result;
            } catch (e) {
                const duration = (performance.now() - start).toFixed(2);
                console.log(`(性能) ${label}: ${duration}ms (失败)`);
                throw e;
            }
        },
        logSync: (label, fn, options) => {
            const start = performance.now();
            try {
                const result = typeof fn === 'function' ? fn() : fn;
                const duration = (performance.now() - start).toFixed(2);
                console.log(`(性能) ${label}: ${duration}ms`);
                return result;
            } catch (e) {
                const duration = (performance.now() - start).toFixed(2);
                console.log(`(性能) ${label}: ${duration}ms (失败)`);
                throw e;
            }
        }
    };

// ========== 浏览器兼容性 Polyfill ==========
// 为旧浏览器添加必要的 Polyfill
(function() {
    // Array.from polyfill
    if (!Array.from) {
        Array.from = function(object) {
            return [].slice.call(object);
        };
    }
    
    // Element.closest polyfill
    if (!Element.prototype.closest) {
        Element.prototype.closest = function(selector) {
            let el = this;
            if (!document.documentElement.contains(el)) {
                return null;
            }
            do {
                if (el.matches(selector)) {
                    return el;
                }
                el = el.parentElement || el.parentNode;
            } while (el !== null && el.nodeType === 1);
            return null;
        };
    }
    
    // Element.matches polyfill
    if (!Element.prototype.matches) {
        Element.prototype.matches = Element.prototype.msMatchesSelector || 
                                   Element.prototype.webkitMatchesSelector;
    }
    
    // String.includes polyfill
    if (!String.prototype.includes) {
        String.prototype.includes = function(search, start) {
            return this.indexOf(search, start || 0) !== -1;
        };
    }
    
    // Object.values polyfill
    if (!Object.values) {
        Object.values = function(object) {
            return Object.keys(object).map(function(key) {
                return object[key];
            });
        };
    }
})();

// ========== 设置管理模块 ==========
const SettingsManager = {
    settings: {
        'profit-calculator': true,
        'data-downloader': true,
        'one-click-copy': true,
        'copy-title': true,
        'copy-attributes': true,
        'copy-colors': true,
        'copy-sizes': true,
        'batch-copy': true,
        'link-cleaner': true,
        'platform-jumper': true,
        'listed-products': true
    },
    
    // 初始化设置
    init: function() {
        return PerformanceMonitor.log('设置初始化', () => {
            return new Promise((resolve) => {
                chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (response) => {
                    if (response && response.settings) {
                        this.settings = { ...this.settings, ...response.settings };
                    }
                    // 强制启用一键复制功能，确保复制按钮始终显示
                    this.settings['one-click-copy'] = true;
                    this.settings['copy-title'] = true;
                    this.settings['copy-attributes'] = true;
                    this.settings['copy-colors'] = true;
                    this.settings['copy-sizes'] = true;
                    this.settings['batch-copy'] = true;
                    console.log('Settings initialized with copy features enabled:', this.settings);
                    resolve();
                });
            });
        }, { category: '设置管理' });
    },
    
    // 更新设置
    update: function(newSettings) {
        this.settings = { ...this.settings, ...newSettings };
        this.applySettings();
    },
    
    // 应用设置
    applySettings: function() {
        // 根据设置启用或禁用各个功能
        if (this.settings['profit-calculator']) {
            ProfitCalculator.init();
        } else {
            ProfitCalculator.destroy();
        }
        
        if (this.settings['data-downloader']) {
            DataDownloader.init();
        } else {
            DataDownloader.destroy();
        }
        
        if (this.settings['one-click-copy']) {
            OneClickCopy.init();
        } else {
            OneClickCopy.destroy();
        }
        
        if (this.settings['link-cleaner']) {
            LinkCleaner.init();
        } else {
            LinkCleaner.destroy();
        }
        
        if (this.settings['platform-jumper']) {
            PlatformJumper.init();
        } else {
            PlatformJumper.destroy();
        }
        
        if (this.settings['listed-products']) {
            ListedProducts.init();
        } else {
            ListedProducts.destroy();
        }
    },
    
    // 检查功能是否启用
    isEnabled: function(feature) {
        return this.settings[feature] || false;
    }
};

// ========== 新版代发利润计算器模块 ==========
const ProfitCalculator = {
    // 样式定义
    styles: `
        :root {
            --aliprofit-primary: #ff6b6b;
            --aliprofit-secondary: #4ecdc4;
            --aliprofit-success: #2ecc71;
            --aliprofit-warning: #f39c12;
            --aliprofit-text: #292f36;
            --aliprofit-light: #f7fff7;
            --aliprofit-card: #ffffff;
            --aliprofit-shadow: 0 8px 30px rgba(0, 0, 0, 0.1);
            --aliprofit-radius: 12px;
            --aliprofit-transition: all 0.3s ease;
        }

        .aliprofit-container {
            background: var(--aliprofit-card);
            border-radius: var(--aliprofit-radius);
            box-shadow: var(--aliprofit-shadow);
            padding: 20px;
            margin: 20px 0;
            transition: var(--aliprofit-transition);
            border: 1px solid #e9ecef;
        }

        .aliprofit-container:hover {
            transform: translateY(-2px);
            box-shadow: 0 12px 35px rgba(0, 0, 0, 0.15);
        }

        .aliprofit-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 15px;
            padding-bottom: 10px;
            border-bottom: 1px solid #e9ecef;
        }

        .aliprofit-title {
            font-size: 18px;
            font-weight: 600;
            color: var(--aliprofit-text);
            margin: 0;
        }

        .aliprofit-main {
            display: flex;
            flex-wrap: wrap;
            gap: 20px;
        }

        .aliprofit-input-section {
            flex: 1;
            min-width: 250px;
        }

        .aliprofit-result-section {
            flex: 1;
            min-width: 250px;
        }

        /* 并排显示的成本价和销售价格 */
        .aliprofit-price-inputs-row {
            display: flex;
            gap: 15px;
            margin-bottom: 20px;
        }

        .aliprofit-price-inputs-row .aliprofit-form-group {
            flex: 1;
            margin-bottom: 0;
        }

        /* 响应式布局调整 */
        @media (max-width: 768px) {
            .aliprofit-price-inputs-row {
                flex-direction: column;
                gap: 10px;
            }
        }

        .aliprofit-form-group {
            margin-bottom: 15px;
            position: relative;
        }

        .aliprofit-label {
            display: block;
            margin-bottom: 6px;
            font-weight: 600;
            color: var(--aliprofit-text);
            font-size: 14px;
        }

        .aliprofit-input {
            width: 100%;
            padding: 10px 12px;
            border: 2px solid #e9ecef;
            border-radius: 8px;
            font-size: 16px;
            transition: var(--aliprofit-transition);
            background-color: #fafafa;
        }

        .aliprofit-input:focus {
            outline: none;
            border-color: var(--aliprofit-primary);
            background-color: #ffffff;
            box-shadow: 0 0 0 3px rgba(255, 107, 107, 0.1);
        }

        .aliprofit-slider-container {
            margin-top: 10px;
        }

        .aliprofit-slider {
            width: 100%;
            height: 6px;
            border-radius: 3px;
            background: #e9ecef;
            outline: none;
            -webkit-appearance: none;
        }

        .aliprofit-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 20px;
            height: 20px;
            border-radius: 50%;
            background: var(--aliprofit-primary);
            cursor: pointer;
            box-shadow: 0 2px 6px rgba(255, 107, 107, 0.3);
            transition: var(--aliprofit-transition);
        }

        .aliprofit-slider::-webkit-slider-thumb:hover {
            transform: scale(1.1);
            box-shadow: 0 3px 10px rgba(255, 107, 107, 0.4);
        }

        .aliprofit-slider-value {
            text-align: center;
            margin-bottom: 8px;
            font-size: 14px;
            font-weight: 600;
            color: var(--aliprofit-primary);
        }

        .aliprofit-result-card {
            background: linear-gradient(135deg, var(--aliprofit-primary) 0%, #ee5a50 100%);
            color: white;
            border-radius: var(--aliprofit-radius);
            padding: 20px;
            position: relative;
            overflow: hidden;
            box-shadow: 0 10px 25px rgba(255, 107, 107, 0.2);
            height: 180px;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .aliprofit-result-card::before {
            content: '';
            position: absolute;
            top: -50%;
            right: -50%;
            width: 200%;
            height: 200%;
            background: radial-gradient(circle, rgba(255, 255, 255, 0.1) 0%, transparent 70%);
            transform: rotate(45deg);
        }

        .aliprofit-result-content {
            position: relative;
            z-index: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
        }

        .aliprofit-result-title {
            font-size: 16px;
            margin-bottom: 10px;
            opacity: 0.9;
        }

        .aliprofit-result-value {
            font-size: 28px;
            font-weight: 700;
            margin-bottom: 5px;
        }

        .aliprofit-result-details {
            display: flex;
            justify-content: space-between;
            gap: 20px;
            width: 100%;

            padding-left: 10px;
            padding-right: 10px;
            border-top: 1px solid rgba(255, 255, 255, 0.2);
        }

        .aliprofit-detail-item {
            text-align: center;
            flex: 1;
            padding: 8px 5px;
            border-radius: 6px;
            background-color: rgba(255, 255, 255, 0.05);
        }

        .aliprofit-detail-label {
            font-size: 13px;
            opacity: 0.9;
            margin-bottom: 4px;
            white-space: nowrap;
        }

        .aliprofit-detail-value {
            font-size: 18px;
            font-weight: 600;
        }

        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .aliprofit-fade-in {
            animation: fadeIn 0.5s ease-out;
        }

        @media (max-width: 768px) {
            .aliprofit-main {
                flex-direction: column;
            }

            .aliprofit-price-inputs-row {
                flex-direction: column;
                gap: 10px;
            }
        }

        /* 成本价输入容器 */
        .aliprofit-cost-input-container {
            position: relative;
        }

        /* 运费信息显示在商品成本价标签的右下角 */
        .aliprofit-shipping-info {
            position: absolute;
            top: 0;
            right: 0;
            font-size: 12px;
            color: #666;
            background-color: rgba(255, 255, 255, 0.95);
            padding: 3px 8px;
            border-radius: 4px;
            pointer-events: none;
            border: 1px solid #e9ecef;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
            z-index: 10;
            /* 让运费信息相对于aliprofit-form-group定位 */
            transform: translate(100%, -100%);
            margin-top: 22px;
            margin-right: 88px;
        }

        .aliprofit-shipping-cost {
            color: #ff6600;
            font-weight: 600;
            font-size: 12px;
        }
    `,
    
    // 保存当前运费
    shippingCost: 0,
    
    // 初始化
    init: function() {
        if (!SettingsManager.isEnabled('profit-calculator')) return;
        
        // 只在阿里巴巴宝贝详情页显示，不在非宝贝页面（如订单列表页）显示
        const url = window.location.href;
        const hostname = window.location.hostname;
        const pathname = window.location.pathname;
        
        // 检查是否是阿里巴巴宝贝详情页
        if (hostname.includes('1688.com') && 
            (pathname.includes('/offer/') || pathname.includes('/product/') || pathname.includes('/detail/'))) {
            console.log('新版代发利润计算器已初始化（仅在宝贝详情页）');
            this.initializeCalculator();
        }
    },
    
    // 销毁
    destroy: function() {
        try {
            // 移除所有添加的元素
            document.querySelectorAll('.aliprofit-container').forEach(el => el.remove());
            document.querySelectorAll('style[id="aliprofit-styles"]').forEach(el => el.remove());
            
            // 清理所有监听器
            if (this.listeners) {
                Object.values(this.listeners).forEach(listener => {
                    if (listener && typeof listener.destroy === 'function') {
                        listener.destroy();
                    } else if (listener && typeof listener.disconnect === 'function') {
                        listener.disconnect();
                    }
                });
                // 清空监听器对象
                this.listeners = {};
            }
            
            // 重置运费数据
            this.shippingCost = 0;
            
            console.log('新版代发利润计算器已禁用，资源已清理');
        } catch (error) {
            console.error('Error during calculator destruction:', error);
        }
    },
    
    // 等待页面加载完成
    waitForElement: function(selector, callback, maxWait = 10000) {
        const startTime = Date.now();
        const interval = setInterval(() => {
            const element = document.querySelector(selector);
            if (element) {
                clearInterval(interval);
                callback(element);
            } else if (Date.now() - startTime > maxWait) {
                clearInterval(interval);
                console.log('Element not found within time limit:', selector);
            }
        }, 500);
    },
    
    // 等待页面完全加载完成后再初始化脚本
    waitForPageLoad: function(callback) {
        // 检查页面是否已经完全加载
        if (document.readyState === 'complete') {
            // 额外等待500ms，确保动态内容也加载完成
            setTimeout(() => {
                console.log('页面完全加载完成，开始初始化脚本...');
                callback();
            }, 500);
        } else {
            // 监听页面加载完成事件
            window.addEventListener('load', () => {
                // 再额外等待500ms，确保动态内容也加载完成
                setTimeout(() => {
                    console.log('页面加载事件触发，开始初始化脚本...');
                    callback();
                }, 500);
            });
        }
    },
    
    // 检查运费元素是否存在
    checkShippingElements: function() {
        const shippingSelectors = [
            'span.service-item.split-border b[data-spm-anchor-id*="shippingServices"]',
            '.total-freight-fee .currency',
            '.freight-fee .currency',
            '#shippingServices b[data-spm-anchor-id*="shippingServices"]',
            '.module-od-shipping-services b'
        ];

        const foundElements = [];

        for (let selector of shippingSelectors) {
            const element = document.querySelector(selector);
            if (element) {
                foundElements.push({
                    selector: selector,
                    element: element,
                    text: element.textContent.trim()
                });
            }
        }

        console.log('检查到的运费元素:', foundElements);
        return foundElements.length > 0;
    },
    
    // 等待运费元素加载完成
    waitForShippingElements: function(callback, maxWait = 3000) {
        const startTime = Date.now();
        const interval = setInterval(() => {
            if (this.checkShippingElements()) {
                clearInterval(interval);
                console.log('运费元素已加载完成');
                callback();
            } else if (Date.now() - startTime > maxWait) {
                clearInterval(interval);
                console.log('等待运费元素超时，仍继续初始化脚本');
                callback();
            }
        }, 500); // 每500ms检查一次
    },
    
    // 存储所有监听器引用，用于销毁时清理
    listeners: {},
    
    // 主初始化函数
    initializeCalculator: function() {
        try {
            if (!SettingsManager.isEnabled('profit-calculator')) return;
            
            // 再次检查，确保只在阿里巴巴宝贝详情页执行
            const hostname = window.location.hostname;
            const pathname = window.location.pathname;
            
            if (!hostname.includes('1688.com') || 
                !(pathname.includes('/offer/') || pathname.includes('/product/') || pathname.includes('/detail/'))) {
                return;
            }
            
            console.log('开始初始化阿里利润计算器...');

            // 等待页面完全加载
            this.waitForPageLoad(() => {
                console.log('页面已完全加载，等待运费元素...');

                // 等待运费元素加载完成
                this.waitForShippingElements(() => {
                    console.log('运费元素已准备好，开始创建计算器...');

                    // 创建计算器
                    this.createProfitCalculator();

                    // 设置监听器并存储引用
                    this.listeners.skuPriceListener = this.setupSkuPriceListener((newPrice) => {
                        console.log('SKU价格变化:', newPrice);
                    });
                    
                    this.listeners.shippingListener = this.setupShippingListener((newShippingCost) => {
                        console.log('运费变化:', newShippingCost);
                    });

                    console.log('阿里利润计算器初始化完成！');
                });
            });
        } catch (error) {
            console.error('Error initializing calculator:', error);
        }
    },
    
    // 提取商品价格，支持SKU价格获取
    extractProductPrice: function() {
        try {
            // 价格提取逻辑优先级：
            // 1. 当前选中SKU的价格
            // 2. 主价格区域的价格
            // 3. 页面中其他价格元素
            
            // 首先尝试获取当前选中SKU的价格
            const activeSkuButton = document.querySelector('.sku-filter-button.active');
            if (activeSkuButton) {
                const skuContainer = activeSkuButton.closest('.feature-item');
                if (skuContainer) {
                    const priceElement = skuContainer.querySelector('.item-price-stock');
                    if (priceElement) {
                        const priceText = priceElement.textContent.trim();
                        const priceMatch = priceText.match(/¥?([\d,]+\.?\d*)/);
                        if (priceMatch) {
                            // 处理可能的千分位逗号
                            const cleanPrice = priceMatch[1].replace(/,/g, '');
                            const price = parseFloat(cleanPrice);
                            if (!isNaN(price)) {
                                return price;
                            }
                        }
                    }
                }
            }

            // 如果没有找到SKU价格，使用基础价格选择器
            const priceSelectors = [
                '#mainPrice .currency',
                '.module-od-main-price .currency',
                '.price-info .currency',
                '.price-comp .price-info span',
                '.current-price .currency',
                '.main-price .currency',
                '.item-price-stock',
                '.price',
                '.price-value',
                '[class*="price"] .currency',
                '[data-price]' // 支持数据属性
            ];

            for (let selector of priceSelectors) {
                const elements = document.querySelectorAll(selector);
                for (let el of elements) {
                    let priceText = el.textContent || el.innerText || el.getAttribute('data-price') || '';
                    priceText = priceText.trim();
                    
                    // 匹配价格格式：支持 ¥123,456.78 或 123.45 或 123
                    const priceMatch = priceText.match(/¥?([\d,]+\.?\d*)/);
                    if (priceMatch) {
                        const cleanPrice = priceMatch[1].replace(/,/g, '');
                        const price = parseFloat(cleanPrice);
                        if (!isNaN(price)) {
                            return price;
                        }
                    }
                }
            }

            // 作为最后的手段，搜索整个页面中的价格
            const pageText = document.body.textContent || '';
            const priceMatch = pageText.match(/[^\d,](\d+\.?\d+)[^\d,]/);
            if (priceMatch) {
                const price = parseFloat(priceMatch[1]);
                if (!isNaN(price)) {
                    return price;
                }
            }

            return 0;
        } catch (error) {
            console.error('Error extracting product price:', error);
            return 0;
        }
    },
    
    // 监听SKU选择变化，更新价格
    setupSkuPriceListener: function(callback) {
        // 性能优化：添加节流机制
        let priceUpdateTimeout = null;
        let priceObserver = null;
        
        // 监听SKU相关元素的点击事件
        const handleSkuClick = function(event) {
            const target = event.target;

            // 检查是否点击了SKU相关元素
            if (target.closest('.sku-filter-button') ||
                target.closest('.expand-view-item') ||
                target.classList.contains('item-price-stock')) {

                // 延迟一点时间，确保页面DOM已经更新
                if (priceUpdateTimeout) {
                    clearTimeout(priceUpdateTimeout);
                }
                
                priceUpdateTimeout = setTimeout(() => {
                    const newPrice = ProfitCalculator.extractProductPrice();
                    if (callback && typeof callback === 'function') {
                        callback(newPrice);
                    }
                }, 100);
            }
        };

        // 额外监听价格变化（有些页面可能通过其他方式更新价格）
        const createPriceObserver = function() {
            // 尝试找到价格相关的容器，限制监听范围
            const priceContainers = [
                '.price-info',
                '.current-price',
                '.main-price',
                '.price-comp',
                '#mainPrice',
                '.module-od-main-price'
            ];
            
            let targetContainer = document.body;
            for (let selector of priceContainers) {
                const container = document.querySelector(selector);
                if (container) {
                    targetContainer = container;
                    break;
                }
            }
            
            const priceObserver = new MutationObserver(function(mutations) {
                mutations.forEach(function(mutation) {
                    if (mutation.type === 'childList') {
                        // 检查是否有价格相关的DOM变化
                        const hasPriceChange = Array.from(mutation.addedNodes).some(node => {
                            if (node.nodeType === 1) {
                                return node.classList?.contains('item-price-stock') ||
                                       node.querySelector?.('.item-price-stock') ||
                                       node.classList?.contains('currency') ||
                                       node.textContent?.includes('¥');
                            }
                            return false;
                        });

                        if (hasPriceChange) {
                            if (priceUpdateTimeout) {
                                clearTimeout(priceUpdateTimeout);
                            }
                            
                            priceUpdateTimeout = setTimeout(() => {
                                try {
                                    const newPrice = ProfitCalculator.extractProductPrice();
                                    if (callback && typeof callback === 'function') {
                                        callback(newPrice);
                                    }
                                } catch (error) {
                                    console.error('Error updating price:', error);
                                }
                            }, 100);
                        }
                    }
                });
            });

            // 开始监听价格变化，限制监听范围
            priceObserver.observe(targetContainer, {
                childList: true,
                subtree: true,
                attributes: false,
                characterData: false
            });

            return priceObserver;
        };

        // 添加事件监听器
        document.addEventListener('click', handleSkuClick);
        
        // 创建并启动MutationObserver
        priceObserver = createPriceObserver();

        return {
            observer: priceObserver,
            clickListener: handleSkuClick,
            destroy: function() {
                // 清理资源
                if (priceObserver) {
                    priceObserver.disconnect();
                    priceObserver = null;
                }
                document.removeEventListener('click', handleSkuClick);
                if (priceUpdateTimeout) {
                    clearTimeout(priceUpdateTimeout);
                    priceUpdateTimeout = null;
                }
            }
        };
    },
    
    // 监听运费变化（SKU选择后运费变化）
    setupShippingListener: function(callback) {
        // 性能优化：添加节流机制
        let shippingUpdateTimeout = null;
        let shippingObserver = null;
        
        // 监听可能影响运费的元素点击事件
        const handleShippingClick = function(event) {
            const target = event.target;

            // 检查是否点击了可能影响运费的元素
            if (target.closest('.sku-filter-button') ||
                target.closest('.expand-view-item') ||
                target.closest('.order-select-models') ||
                target.closest('span.service-item')) {

                // 延迟一点时间，确保运费信息已经更新
                if (shippingUpdateTimeout) {
                    clearTimeout(shippingUpdateTimeout);
                }
                
                shippingUpdateTimeout = setTimeout(() => {
                    try {
                        const newShippingCost = ProfitCalculator.extractShippingCost();
                        if (callback && typeof callback === 'function') {
                            callback(newShippingCost);
                        }
                    } catch (error) {
                        console.error('Error updating shipping cost:', error);
                    }
                }, 200); // 运费更新可能比价格更新慢一点
            }
        };

        // 监听运费相关元素的变化
        const createShippingObserver = function() {
            // 尝试找到运费相关的容器，限制监听范围
            const shippingContainers = [
                '.shipping-services',
                '.logistics-info',
                '.freight-info',
                '.shipping-cost',
                '.total-freight-fee',
                '.freight-fee',
                '#shippingServices',
                '.module-od-shipping-services',
                '[data-module="od_shipping_services"]'
            ];
            
            let targetContainer = document.body;
            for (let selector of shippingContainers) {
                const container = document.querySelector(selector);
                if (container) {
                    targetContainer = container;
                    break;
                }
            }
            
            const shippingObserver = new MutationObserver(function(mutations) {
                mutations.forEach(function(mutation) {
                    if (mutation.type === 'childList') {
                        // 检查是否有运费相关的DOM变化
                        const hasShippingChange = Array.from(mutation.addedNodes).concat(mutation.removedNodes).some(node => {
                            if (node.nodeType === 1) {
                                return node.classList?.contains('total-freight-fee') ||
                                       node.classList?.contains('freight-fee') ||
                                       node.querySelector?.('.total-freight-fee') ||
                                       node.querySelector?.('.freight-fee') ||
                                       node.classList?.contains('service-item') ||
                                       node.querySelector?.('span.service-item') ||
                                       node.textContent?.includes('运费') ||
                                       node.textContent?.includes('配送') ||
                                       node.textContent?.includes('快递');
                            }
                            return false;
                        });

                        if (hasShippingChange) {
                            if (shippingUpdateTimeout) {
                                clearTimeout(shippingUpdateTimeout);
                            }
                            
                            shippingUpdateTimeout = setTimeout(() => {
                                try {
                                    const newShippingCost = ProfitCalculator.extractShippingCost();
                                    if (callback && typeof callback === 'function') {
                                        callback(newShippingCost);
                                    }
                                } catch (error) {
                                    console.error('Error updating shipping cost:', error);
                                }
                            }, 200);
                        }
                    }
                });
            });

            // 开始监听运费变化，限制监听范围
            shippingObserver.observe(targetContainer, {
                childList: true,
                subtree: true,
                attributes: false,
                characterData: false
            });

            return shippingObserver;
        };

        // 添加事件监听器
        document.addEventListener('click', handleShippingClick);
        
        // 创建并启动MutationObserver
        shippingObserver = createShippingObserver();

        return {
            observer: shippingObserver,
            clickListener: handleShippingClick,
            destroy: function() {
                // 清理资源
                if (shippingObserver) {
                    shippingObserver.disconnect();
                    shippingObserver = null;
                }
                document.removeEventListener('click', handleShippingClick);
                if (shippingUpdateTimeout) {
                    clearTimeout(shippingUpdateTimeout);
                    shippingUpdateTimeout = null;
                }
            }
        };
    },
    
    // 提取运费信息
    extractShippingCost: function() {
        try {
            // 优化的运费提取逻辑，支持多种场景：
            // 1. 直接提取运费元素
            // 2. 匹配运费文本模式
            // 3. 支持免运费场景
            
            // 简化运费选择器，优先使用最可靠的选择器
            const shippingSelectors = [
                // 主要运费元素
                '.total-freight-fee',
                '.freight-fee',
                '#shippingServices',
                '.module-od-shipping-services',
                '[data-module="od_shipping_services"]',
                '.shipping-services',
                '.shipping-cost',
                '.logistics-cost',
                '.shipping-fee'
            ];

            // 优化的运费文本模式
            const shippingTextPatterns = [
                // 包含数字的运费模式
                /运费[:：]?\s*¥?([\d,]+\.?\d*)/i,
                /配送[:：]?\s*¥?([\d,]+\.?\d*)/i,
                /快递[:：]?\s*¥?([\d,]+\.?\d*)/i,
                /邮费[:：]?\s*¥?([\d,]+\.?\d*)/i,
                /物流费[:：]?\s*¥?([\d,]+\.?\d*)/i,
                /另需运费.*?¥?([\d,]+\.?\d*)/i,
                // 免运费模式
                /(包邮|免运费|免费配送|免费邮寄)/i,
                /满\d+元?免运费/i,
                // 运费起价模式
                /¥?([\d,]+\.?\d*)\s*起/i
            ];

            // 优先从特定的运费元素中提取
            for (let selector of shippingSelectors) {
                const elements = document.querySelectorAll(selector);
                for (let el of elements) {
                    let text = el.textContent || el.innerText || '';
                    text = text.trim();
                    
                    // 跳过空文本
                    if (!text) continue;
                    
                    // 检查免运费
                    if (/包邮|免运费|免费配送|免费邮寄/i.test(text)) {
                        return 0;
                    }
                    
                    // 匹配运费价格
                    const priceMatch = text.match(/¥?([\d,]+\.?\d*)/);
                    if (priceMatch) {
                        const cleanPrice = priceMatch[1].replace(/,/g, '');
                        const price = parseFloat(cleanPrice);
                        if (!isNaN(price)) {
                            return price;
                        }
                    }
                }
            }

            // 如果没有找到，搜索整个页面文本
            const allText = document.body.textContent || document.body.innerText || '';
            for (let pattern of shippingTextPatterns) {
                const match = allText.match(pattern);
                if (match) {
                    if (/包邮|免运费|免费/i.test(match[0])) {
                        return 0; // 免费配送
                    } else if (match[1]) {
                        const cleanPrice = match[1].replace(/,/g, '');
                        const price = parseFloat(cleanPrice);
                        if (!isNaN(price)) {
                            return price;
                        }
                    }
                }
            }

            // 检查数据属性
            const dataElements = document.querySelectorAll('[data-shipping], [data-freight], [data-logistics]');
            for (let el of dataElements) {
                const shippingData = el.getAttribute('data-shipping') || 
                                  el.getAttribute('data-freight') || 
                                  el.getAttribute('data-logistics');
                if (shippingData) {
                    const cleanPrice = shippingData.replace(/[^\d.]/g, '');
                    const price = parseFloat(cleanPrice);
                    if (!isNaN(price)) {
                        return price;
                    }
                }
            }

            // 默认返回0，代表免运费或未找到
            return 0;
        } catch (error) {
            console.error('Error extracting shipping cost:', error);
            return 0;
        }
    },
    
    // 获取商品总金额（商品价格+运费）
    getTotalAmount: function() {
        // 尝试从订单摘要区域获取总金额
        const totalPriceSelectors = [
            '.total-price strong',
            '.order-total .currency',
            '.summary-total .currency',
            '[data-spm*="submitOrder"]'
        ];

        for (let selector of totalPriceSelectors) {
            const element = document.querySelector(selector);
            if (element) {
                const text = element.textContent.trim();
                const priceMatch = text.match(/¥?(\d+\.?\d*)/);
                if (priceMatch) {
                    return parseFloat(priceMatch[1]);
                }
            }
        }

        // 如果没找到总金额，通过商品价格+运费计算
        const productPrice = this.extractProductPrice();
        const shippingCost = this.extractShippingCost();
        return productPrice + shippingCost;
    },
    
    // 创建利润计算器
    createProfitCalculator: function() {
        // 再次检查，确保只在阿里巴巴页面执行
        if (!window.location.hostname.includes('1688.com')) return;
        
        // 检查是否已经存在计算器
        if (document.querySelector('.aliprofit-container')) {
            return;
        }
        
        // 获取商品价格
        const productPrice = this.extractProductPrice();
        // 获取运费
        this.shippingCost = this.extractShippingCost();

        // 计算初始成本价显示格式
        let costInputDisplay = productPrice.toFixed(2);
        if (this.shippingCost > 0) {
            // 如果有运费，显示为 X+Y 格式
            costInputDisplay = `${productPrice.toFixed(2)}+${this.shippingCost.toFixed(2)}`;
        }

        // 添加样式
        const styleElement = document.createElement('style');
        styleElement.id = 'aliprofit-styles';
        styleElement.textContent = this.styles;
        document.head.appendChild(styleElement);

        // 创建计算器容器
        const container = document.createElement('div');
        container.className = 'aliprofit-container aliprofit-fade-in';
        container.innerHTML = `
            <div class="aliprofit-header">
                <h3 class="aliprofit-title">🧮 代发利润计算器</h3>
            </div>
            <div class="aliprofit-main">
                <div class="aliprofit-input-section">
                    <div class="aliprofit-price-inputs-row">
                        <div class="aliprofit-form-group">
                            <label class="aliprofit-label">商品成本价</label>
                            <div class="aliprofit-cost-input-container">
                                <input type="text" id="aliprofitCostInput" class="aliprofit-input" value="${costInputDisplay}" placeholder="输入成本价，支持1+1格式">
                            </div>
                            <div class="aliprofit-shipping-info">
                                ${this.shippingCost > 0 ? `运费¥<span class="aliprofit-shipping-cost">${this.removeTrailingZeros(this.shippingCost.toFixed(2))}</span>` : '免运费'}
                            </div>
                        </div>
                        <div class="aliprofit-form-group">
                            <label class="aliprofit-label">销售价格</label>
                            <input type="number" id="aliprofitSellPriceInput" class="aliprofit-input" value="${((productPrice + this.shippingCost) * 2.5).toFixed(2)}" step="0.01" min="0">
                        </div>
                    </div>
                    <div class="aliprofit-form-group">
                        <label class="aliprofit-label">倍率调整</label>
                        <div class="aliprofit-slider-value">当前倍率：<span id="aliprofitMultiplierValue">2.5</span>倍</div>
                        <input type="range" id="aliprofitMultiplierSlider" class="aliprofit-slider" min="1" max="5" step="0.1" value="2.5">
                    </div>
                </div>
                <div class="aliprofit-result-section">
                    <div class="aliprofit-result-card" id="aliprofitResultCard">
                        <div class="aliprofit-result-content">
                            <div class="aliprofit-result-title">利润预估</div>
                            <div class="aliprofit-result-value">¥<span id="aliprofitProfitValue">0.00</span></div>
                            <div class="aliprofit-result-details">
                                <div class="aliprofit-detail-item">
                                    <div class="aliprofit-detail-label">销售价格</div>
                                    <div class="aliprofit-detail-value">¥<span id="aliprofitSellPriceDisplay">0.00</span></div>
                                </div>
                                <div class="aliprofit-detail-item">
                                    <div class="aliprofit-detail-label">利润率</div>
                                    <div class="aliprofit-detail-value"><span id="aliprofitProfitRate">0.0</span>%</div>
                                </div>
                                <div class="aliprofit-detail-item">
                                    <div class="aliprofit-detail-label">淘宝定价(x2)</div>
                                    <div class="aliprofit-detail-value">¥<span id="aliprofitTaobaoPrice">0.00</span></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // 改进的插入逻辑，确保始终在价格区域下方显示
        const insertSelectors = [
            '#mainPrice',
            '.module-od-main-price',
            '.price-info',
            '.current-price',
            '.main-price',
            '.price-comp'
        ];

        let inserted = false;
        for (let selector of insertSelectors) {
            const targetElement = document.querySelector(selector);
            if (targetElement) {
                // 尝试在价格信息后面插入
                const parent = targetElement.parentNode;
                if (parent) {
                    parent.insertBefore(container, targetElement.nextSibling);
                    inserted = true;
                    break;
                }
            }
        }

        // 如果还是没有找到合适位置，尝试在商品标题下方
        if (!inserted) {
            const titleSelectors = [
                '.title-wrap',
                '.product-title',
                '.offer-title',
                '.item-title'
            ];

            for (let selector of titleSelectors) {
                const titleElement = document.querySelector(selector);
                if (titleElement) {
                    const parent = titleElement.parentNode;
                    if (parent) {
                        // 在标题下面找合适的价格区域插入
                        const nextElement = titleElement.nextElementSibling;
                        if (nextElement) {
                            parent.insertBefore(container, nextElement.nextSibling);
                            inserted = true;
                            break;
                        } else {
                            parent.appendChild(container);
                            inserted = true;
                            break;
                        }
                    }
                }
            }
        }

        // 如果还是找不到，放到页面主体中靠前的位置
        if (!inserted) {
            const mainContent = document.querySelector('main') ||
                              document.querySelector('.detail-page') ||
                              document.querySelector('.product-detail') ||
                              document.body;
            if (mainContent && mainContent.firstChild) {
                mainContent.insertBefore(container, mainContent.firstChild.nextSibling);
            } else if (mainContent) {
                mainContent.appendChild(container);
            }
        }

        // 获取输入元素
        const costInput = document.getElementById('aliprofitCostInput');
        const multiplierSlider = document.getElementById('aliprofitMultiplierSlider');
        const multiplierValue = document.getElementById('aliprofitMultiplierValue');
        const sellPriceInput = document.getElementById('aliprofitSellPriceInput');
        const profitValue = document.getElementById('aliprofitProfitValue');
        const profitRate = document.getElementById('aliprofitProfitRate');
        const taobaoPrice = document.getElementById('aliprofitTaobaoPrice');
        const resultCard = document.getElementById('aliprofitResultCard');
        const sellPriceDisplay = document.getElementById('aliprofitSellPriceDisplay');

        // 设置SKU价格变化监听器
        this.setupSkuPriceListener(function(newPrice) {
            // 当SKU价格变化时，更新成本价输入框
            if (newPrice && newPrice > 0) {
                // 获取当前倍率
                const multiplier = parseFloat(multiplierSlider.value) || 2.5;

                // 如果有运费，显示为X+Y格式
                let costDisplay = newPrice.toFixed(2);
                if (ProfitCalculator.shippingCost > 0) {
                    costDisplay = `${newPrice.toFixed(2)}+${ProfitCalculator.shippingCost.toFixed(2)}`;
                }

                // 更新成本价显示
                costInput.value = costDisplay;

                // 重新计算销售价格
                const totalCost = newPrice + ProfitCalculator.shippingCost;
                const newSellPrice = (totalCost * multiplier).toFixed(2);
                sellPriceInput.value = newSellPrice;

                // 重新计算利润
                ProfitCalculator.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);

                // 添加视觉效果提示价格已更新
                costInput.style.backgroundColor = '#e6f7ff';
                setTimeout(() => {
                    costInput.style.backgroundColor = '';
                }, 800);
            }
        });

        // 设置运费变化监听器
        this.setupShippingListener(function(newShippingCost) {
            // 当运费变化时，更新成本价输入框和运费信息显示
            if (newShippingCost >= 0) {
                // 更新运费信息
                ProfitCalculator.shippingCost = newShippingCost;

                // 检查用户是否正在编辑输入框（通过检查是否获得焦点和编辑状态）
                const isUserEditing = document.activeElement === costInput ||
                                     costInput.matches(':focus') ||
                                     costInput.dataset.editing === 'true';

                if (!isUserEditing) {
                    // 只有在用户没有编辑时才更新成本价显示
                    // 获取当前商品价格（不包含运费）
                    const currentProductPrice = parseFloat(costInput.value) || ProfitCalculator.extractProductPrice();

                    // 如果有运费，显示为X+Y格式
                    let costDisplay = currentProductPrice.toFixed(2);
                    if (ProfitCalculator.shippingCost > 0) {
                        costDisplay = `${currentProductPrice.toFixed(2)}+${ProfitCalculator.shippingCost.toFixed(2)}`;
                    }

                    // 更新成本价显示
                    costInput.value = costDisplay;

                    // 添加视觉效果提示运费已更新
                    costInput.style.backgroundColor = '#fff3cd';
                    setTimeout(() => {
                        costInput.style.backgroundColor = '';
                    }, 800);
                }

                // 更新运费信息显示
                const shippingInfoElement = document.querySelector('.aliprofit-shipping-info');
                if (shippingInfoElement) {
                    if (ProfitCalculator.shippingCost > 0) {
                        shippingInfoElement.innerHTML = `运费¥<span class="aliprofit-shipping-cost">${ProfitCalculator.removeTrailingZeros(ProfitCalculator.shippingCost.toFixed(2))}</span>`;
                    } else {
                        shippingInfoElement.innerHTML = '免运费';
                    }
                }

                // 重新计算销售价格
                const currentProductPrice = parseFloat(costInput.value) || ProfitCalculator.extractProductPrice();
                const totalCost = currentProductPrice + ProfitCalculator.shippingCost;
                const multiplier = parseFloat(multiplierSlider.value) || 2.5;
                const newSellPrice = (totalCost * multiplier).toFixed(2);
                sellPriceInput.value = newSellPrice;

                // 重新计算利润
                ProfitCalculator.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);
            }
        });

        // 成本输入变化时，优化用户输入体验
        let inputTimeout;
        let isUserCurrentlyEditing = false;

        // 监听输入框获得焦点，标记用户正在进行输入
        costInput.addEventListener('focus', function() {
            isUserCurrentlyEditing = true;
            this.dataset.editing = 'true';
            console.log('成本输入框获得焦点 - 开始编辑模式');
        });

        // 监听输入框失去焦点，结束编辑并进行格式化
        costInput.addEventListener('blur', function() {
            isUserCurrentlyEditing = false;
            this.dataset.editing = 'false';
            console.log('成本输入框失去焦点 - 结束编辑模式');
            // 延迟一下确保输入事件完成
            setTimeout(() => {
                if (!isUserCurrentlyEditing && !document.activeElement?.matches(':focus')) {
                    ProfitCalculator.formatCostInput(this, multiplierSlider, sellPriceInput);
                    ProfitCalculator.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);
                }
            }, 100);
        });

        // 监听输入框输入事件，只更新计算，不立即格式化
        costInput.addEventListener('input', function() {
            console.log('用户正在输入:', this.value);

            // 清除之前的延迟执行
            if (inputTimeout) {
                clearTimeout(inputTimeout);
            }

            // 延迟执行格式化，给用户更多时间输入
            const self = this;
            inputTimeout = setTimeout(() => {
                // 检查用户是否还在编辑或输入框是否仍有焦点
                if (!isUserCurrentlyEditing &&
                    (!document.activeElement || !document.activeElement.matches(':focus')) &&
                    !self.matches(':focus')) {
                    console.log('延迟格式化执行 - 用户已停止编辑');
                    ProfitCalculator.formatCostInput(self, multiplierSlider, sellPriceInput);
                    ProfitCalculator.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);
                } else {
                    console.log('跳过格式化 - 用户仍在编辑状态');
                }
            }, 1500); // 增加延迟时间到1500ms，让用户有更多时间输入
        });

        // 倍率滑块变化时，根据总成本更新销售价格
        multiplierSlider.addEventListener('input', function() {
            const multiplier = parseFloat(this.value);
            multiplierValue.textContent = multiplier.toFixed(1);

            const cost = parseFloat(costInput.value) || 0;
            const totalCost = cost + ProfitCalculator.shippingCost;
            const newSellPrice = (totalCost * multiplier).toFixed(2);
            sellPriceInput.value = newSellPrice;
            ProfitCalculator.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);
        });

        // 销售价格输入变化时，重新计算并同步倍率
        sellPriceInput.addEventListener('input', function() {
            const sellPrice = parseFloat(this.value) || 0;
            const cost = parseFloat(costInput.value) || 0;
            const totalCost = cost + ProfitCalculator.shippingCost;

            // 计算对应的倍率
            let calculatedMultiplier = 2.5; // 默认倍率
            if (totalCost > 0) {
                calculatedMultiplier = sellPrice / totalCost;
                // 限制倍率的合理范围（0.5到10.0）
                calculatedMultiplier = Math.max(0.5, Math.min(10.0, calculatedMultiplier));
            }

            // 更新倍率滑块显示
            multiplierSlider.value = calculatedMultiplier.toFixed(1);
            multiplierValue.textContent = calculatedMultiplier.toFixed(1);

            // 重新计算利润
            ProfitCalculator.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);
        });

        // 初始化计算
        this.calculateProfit(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay);
    },
    
    // 计算利润
    calculateProfit: function(costInput, multiplierSlider, sellPriceInput, profitValue, profitRate, taobaoPrice, sellPriceDisplay) {
        const cost = parseFloat(costInput.value) || 0;
        const multiplier = parseFloat(multiplierSlider.value) || 2.5;
        const sellPrice = parseFloat(sellPriceInput.value) || 0;

        // 总成本 = 商品成本 + 运费
        const totalCost = cost + this.shippingCost;
        const profit = sellPrice - totalCost;
        const margin = totalCost > 0 ? (profit / totalCost) * 100 : 0;
        const taobaoValue = sellPrice * 2;

        // 更新显示
        profitValue.textContent = profit.toFixed(2);
        profitRate.textContent = margin.toFixed(1);
        taobaoPrice.textContent = taobaoValue.toFixed(2);
        sellPriceDisplay.textContent = sellPrice.toFixed(2);
    },
    
    // 去除数字末尾的0，如果小数部分为0则去除
    removeTrailingZeros: function(value) {
        const num = parseFloat(value);
        if (isNaN(num)) return value;

        // 如果是整数，返回整数形式
        if (num === Math.floor(num)) {
            return Math.floor(num).toString();
        }

        // 如果是小数，去除末尾的0
        return num.toFixed(2).replace(/\.?0+$/, '');
    },
    
    // 解析输入值，支持1+1格式
    parseInputValue: function(inputStr) {
        if (!inputStr) return 0;
        const str = inputStr.toString().trim();

        // 如果包含+号，尝试解析1+1格式
        if (str.includes('+')) {
            const parts = str.split('+');
            let total = 0;
            for (const part of parts) {
                const num = parseFloat(part.trim());
                if (!isNaN(num)) {
                    total += num;
                }
            }
            return total;
        }

        // 否则直接解析数字
        const num = parseFloat(str);
        return isNaN(num) ? 0 : num;
    },
    
    // 格式化成本输入框的函数（更智能的格式化）
    formatCostInput: function(inputElement, multiplierSlider, sellPriceInput) {
        const originalValue = inputElement.value.trim();
        const cost = this.parseInputValue(originalValue);
        const multiplier = parseFloat(multiplierSlider.value) || 2.5;
        const totalCost = cost + this.shippingCost;
        const newSellPrice = (totalCost * multiplier).toFixed(2);

        // 智能格式化逻辑
        let formattedValue;

        if (originalValue.includes('+')) {
            // 用户使用了X+Y格式
            const parts = originalValue.split('+');
            const productPart = parseFloat(parts[0].trim()) || 0;

            if (this.shippingCost > 0) {
                // 有运费，保持X+Y格式，但只格式化商品部分（不显示小数点后的0）
                formattedValue = `${this.removeTrailingZeros(productPart.toFixed(2))}+${this.removeTrailingZeros(this.shippingCost.toFixed(2))}`;
            } else {
                // 没有运费，只保留商品价格（不显示小数点后的0）
                formattedValue = this.removeTrailingZeros(productPart.toFixed(2));
            }
        } else if (this.shippingCost > 0 && cost > 0) {
            // 有运费且用户输入了纯数字，自动添加运费信息（不显示小数点后的0）
            formattedValue = `${this.removeTrailingZeros(cost.toFixed(2))}+${this.removeTrailingZeros(this.shippingCost.toFixed(2))}`;
        } else {
            // 没有运费或用户输入无效，直接显示商品价格（不显示小数点后的0）
            formattedValue = this.removeTrailingZeros(cost.toFixed(2));
        }

        // 只有在格式化结果与原值不同时才更新（避免不必要的重写）
        if (formattedValue !== originalValue) {
            inputElement.value = formattedValue;
        }

        // 更新销售价格
        sellPriceInput.value = newSellPrice;
    }
};

// ========== 数据下载器模块 ==========
const DataDownloader = {
    
    // 初始化
    init: function() {
        if (!SettingsManager.isEnabled('data-downloader')) return;
        
        console.log('商品数据下载功能已初始化');
        this.initializeScript();
    },
    
    // 销毁
    destroy: function() {
        // 移除所有添加的按钮和元素
        document.querySelectorAll('button[data-script="data-downloader"]').forEach(el => el.remove());
        document.querySelectorAll('.download-notification').forEach(el => el.remove());
        console.log('商品数据下载功能已禁用');
    },
    
    // 显示居中通知的函数
    showNotification: function(message) {
        const notification = document.createElement('div');
        notification.classList.add('download-notification');
        notification.style.position = 'fixed';
        notification.style.top = '50%';
        notification.style.left = '50%';
        notification.style.transform = 'translate(-50%, -50%)';
        notification.style.zIndex = '9999';
        notification.style.padding = '15px 30px';
        notification.style.backgroundColor = '#4CAF50';
        notification.style.color = 'white';
        notification.style.borderRadius = '5px';
        notification.innerText = message;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 500);
        }, 2000);
    },
    
    // 高亮店铺名称的函数
    highlightShopName: function() {
        const shopNameElement = document.querySelector('span[title]');
        if (shopNameElement) {
            console.log('找到店铺名称:', shopNameElement.title);
            shopNameElement.style.backgroundColor = '#FFFF00';
            shopNameElement.style.borderRadius = '5px';
            shopNameElement.style.padding = '2px 5px';
            return shopNameElement.title;
        } else {
            console.warn('未找到店铺名称');
            return '未知店铺';
        }
    },
    
    // 获取代发价格和运费信息的函数
    getConsignPriceInfo: function() {
        return new Promise((resolve) => {
            const checkPriceInfo = setInterval(() => {
                const totalCount = document.querySelector('.total-count')?.textContent.trim();
                const totalPrice = document.querySelector('.total-price .value')?.textContent.trim();
                const postageValue = document.querySelector('.postage-value .value, .postage-value')?.textContent.trim();
                const deliveryTime = document.querySelector('.order-price-wrapper span[style*="color"]')?.textContent.trim();

                if (totalCount && totalPrice && postageValue && deliveryTime) {
                    clearInterval(checkPriceInfo);
                    resolve({
                        totalCount,
                        totalPrice,
                        postageValue,
                        deliveryTime,
                    });
                }
            }, 200);
        });
    },
    
    // 获取代发参谋信息的函数
    getConsignAdviserInfo: function() {
        const result = {};
        const labels = ['24小时揽收率', '48小时揽收率', '月代发订单数'];
        const container = document.querySelector('div[style*="background-color: rgb(255, 255, 255); padding: 8px 0px;"]');

        if (container) {
            labels.forEach(label => {
                const labelElement = Array.from(container.querySelectorAll('span')).find(span => span.textContent.trim() === label);
                if (labelElement) {
                    const valueElement = labelElement.nextElementSibling;
                    result[label] = valueElement ? valueElement.textContent.trim() : '未知';
                } else {
                    result[label] = '未找到';
                }
            });
        } else {
            console.warn('未找到代发参谋信息容器');
            labels.forEach(label => {
                result[label] = '未找到';
            });
        }

        return result;
    },
    
    // 高亮下载成功的区域
    highlightDownloadedArea: function() {
        const areasToHighlight = [
            document.querySelector('span[title]'), // 店铺名称
            document.querySelector('.od-pc-offer-title-contain .title-text'), // 产品标题
            document.querySelector('.title-sale-column .title-info-number'), // 成交量
            document.querySelector('.total-count'), // 代发数量
            document.querySelector('.total-price .value'), // 商品金额
            document.querySelector('.postage-value .value, .postage-value'), // 运费
            document.querySelector('div[style*="background-color: rgb(255, 255, 255); padding: 8px 0px;"]'), // 代发参谋信息
        ];

        areasToHighlight.forEach(area => {
            if (area) {
                area.style.border = '2px dashed #00FF00'; // 绿色虚线框
                area.style.borderRadius = '5px';
                area.style.padding = '2px';
            }
        });
    },
    
    // 自动下载数据的函数
    autoDownloadData: async function() {
        if (!SettingsManager.isEnabled('data-downloader')) return;
        
        try {
            // 获取店铺名称
            const shopName = this.highlightShopName();

            // 获取产品标题
            const productTitleElement = document.querySelector('.od-pc-offer-title-contain .title-text');
            const productTitle = productTitleElement ? productTitleElement.textContent.trim() : '未知产品标题';

            // 获取成交量
            const salesVolumeElement = document.querySelector('.title-sale-column .title-info-number');
            const salesVolume = salesVolumeElement ? salesVolumeElement.textContent.trim() : '未知成交量';

            // 获取当前页面链接
            const pageLink = window.location.href;

            // 获取采集时间
            const currentTime = new Date().toLocaleString();

            // 设置第一个 SKU 的数量为 1（通过点击加号按钮）
            const plusButton = document.querySelector('.sku-item-wrapper:first-child .next-input-group-addon.next-after button');
            if (plusButton) {
                console.log('正在点击加号按钮以增加 SKU 数量...');
                plusButton.click();

                // 触发相关事件
                const inputElement = document.querySelector('.sku-item-wrapper:first-child .next-input input');
                if (inputElement) {
                    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
                    inputElement.dispatchEvent(new Event('change', { bubbles: true }));
                    inputElement.dispatchEvent(new Event('blur', { bubbles: true }));
                }

                // 增加等待时间，确保页面更新
                await new Promise((resolve) => setTimeout(resolve, 1000));
            } else {
                console.warn('未找到加号按钮');
                this.showNotification('未找到加号按钮，请检查页面结构');
                return;
            }

            // 获取代发价格和运费信息
            const consignPriceInfo = await this.getConsignPriceInfo();

            let consignPriceSection = '';
            if (consignPriceInfo) {
                consignPriceSection = `
-----------
代发价格信息：
代发数量：${consignPriceInfo.totalCount}
商品金额：${consignPriceInfo.totalPrice}元
另需运费(预估)：${consignPriceInfo.postageValue} ${consignPriceInfo.deliveryTime}
--------------------
`;
            } else {
                consignPriceSection = `
-----------
代发价格信息：
无法获取代发价格信息
--------------------
`;
            }

            // 获取代发参谋信息
            const consignAdviserInfo = this.getConsignAdviserInfo();
            const consignAdviserSection = `
-----------
代发参谋信息：
24小时揽收率：${consignAdviserInfo['24小时揽收率']}
48小时揽收率：${consignAdviserInfo['48小时揽收率']}
月代发订单数：${consignAdviserInfo['月代发订单数']}
--------------------
`;

            // 组织数据为TXT格式
            const txtContent = `
店铺名称: ${shopName}
产品标题:
${productTitle}
成交量:
${salesVolume}
${consignPriceSection}
${consignAdviserSection}
商品链接:
${pageLink}
采集时间:
${currentTime}
`;

            // 创建并触发下载
            const blob = new Blob([txtContent], { type: 'text/plain;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${shopName || '商品数据'}-${Date.now()}.txt`;
            a.click();
            URL.revokeObjectURL(url);

            console.log('数据已下载');
            this.showNotification('数据已成功下载');

            // 高亮显示下载成功的区域
            this.highlightDownloadedArea();
        } catch (error) {
            console.error('发生错误:', error);
            this.showNotification('下载失败，请检查控制台日志');
        }
    },
    
    // 创建“自动跳转并下载”按钮
    createAutoDownloadButton: function() {
        // 检查按钮是否已存在
        if (document.querySelector('button[data-script="data-downloader"][data-type="auto"]')) {
            return;
        }
        
        const autoDownloadButton = document.createElement('button');
        autoDownloadButton.setAttribute('data-script', 'data-downloader');
        autoDownloadButton.setAttribute('data-type', 'auto');
        autoDownloadButton.innerText = '自动跳转并下载';
        autoDownloadButton.style.position = 'fixed';
        autoDownloadButton.style.top = '65px';
        autoDownloadButton.style.right = '150px';
        autoDownloadButton.style.zIndex = '9999';
        autoDownloadButton.style.padding = '10px 20px';
        autoDownloadButton.style.backgroundColor = '#4CAF50';
        autoDownloadButton.style.color = 'white';
        autoDownloadButton.style.border = 'none';
        autoDownloadButton.style.borderRadius = '5px';
        autoDownloadButton.style.cursor = 'pointer';
        document.body.appendChild(autoDownloadButton);

        autoDownloadButton.addEventListener('click', () => {
            if (!SettingsManager.isEnabled('data-downloader')) return;
            
            const consignTab = document.querySelector('#sceneKey .module-od-scene-key .scene-tabs a.scene-tab-item[data-trace="SK_CONSIGN"]');
            if (consignTab) {
                console.log('正在跳转到“一件代发”页面...');
                this.showNotification('正在跳转到一件代发页面');
                setTimeout(() => {
                    consignTab.click();
                }, 100);
            } else {
                console.warn('未找到“一件代发”按钮');
                this.showNotification('未找到一件代发选项');
            }
        });
    },
    
    // 创建“手动下载代发信息”按钮
    createManualDownloadButton: function() {
        // 检查按钮是否已存在
        if (document.querySelector('button[data-script="data-downloader"][data-type="manual"]')) {
            return;
        }
        
        const manualDownloadButton = document.createElement('button');
        manualDownloadButton.setAttribute('data-script', 'data-downloader');
        manualDownloadButton.setAttribute('data-type', 'manual');
        manualDownloadButton.innerText = '手动下载代发信息';
        manualDownloadButton.style.position = 'fixed';
        manualDownloadButton.style.top = '65px';
        manualDownloadButton.style.right = '20px';
        manualDownloadButton.style.zIndex = '9999';
        manualDownloadButton.style.padding = '10px 20px';
        manualDownloadButton.style.backgroundColor = '#FF9800';
        manualDownloadButton.style.color = 'white';
        manualDownloadButton.style.border = 'none';
        manualDownloadButton.style.borderRadius = '5px';
        manualDownloadButton.style.cursor = 'pointer';
        document.body.appendChild(manualDownloadButton);

        manualDownloadButton.addEventListener('click', () => {
            if (!SettingsManager.isEnabled('data-downloader')) return;
            
            console.log('手动触发下载操作...');
            this.autoDownloadData();
        });
    },
    
    // 初始化脚本
    initializeScript: function() {
        if (SettingsManager.settings['data-downloader']) {
            this.createAutoDownloadButton();
            this.createManualDownloadButton();
        }
    }
};

// ========== 链接精简器模块 ==========
const LinkCleaner = {
    // 初始化链接精简器
    init: function() {
        if (SettingsManager.settings['link-cleaner']) {
            PerformanceMonitor.logSync('链接精简器初始化', () => {
                this.cleanCurrentUrl();
                this.setupUrlChangeObserver();
                // 只在商品详情页显示按钮面板
                if (this.isProductPage()) {
                    this.createButtonPanel();
                }
            }, { category: '链接精简' });
        }
    },
    
    // 判断是否是阿里巴巴首页
    isAlibabaHomepage: function() {
        const url = window.location.href;
        return url === 'https://www.1688.com/' || url.startsWith('https://www.1688.com/index.html');
    },
    
    // 判断是否是商品详情页
    isProductPage: function() {
        const url = window.location.href;
        const pathname = window.location.pathname;
        
        // 1688商品详情页
        if (url.includes('1688.com') && 
            (pathname.includes('/offer/') || pathname.includes('/product/') || pathname.includes('/detail/'))) {
            return true;
        }
        
        // 淘宝/天猫商品详情页
        if ((url.includes('taobao.com') || url.includes('tmall.com')) && 
            (pathname.includes('/item.htm') || pathname.includes('/detail.htm') || pathname.includes('/product/'))) {
            return true;
        }
        
        // 京东商品详情页
        if (url.includes('jd.com') && 
            (pathname.includes('/product/') || pathname.includes('/item/'))) {
            return true;
        }
        
        // 拼多多商品详情页
        if (url.includes('pdd.com') && 
            (pathname.includes('/goods/') || pathname.includes('/product/'))) {
            return true;
        }
        
        return false;
    },
    
    // 销毁链接精简器（移除事件监听等）
    destroy: function() {
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        // 移除按钮面板
        const panel = document.getElementById('tm-button-panel');
        if (panel) {
            panel.remove();
        }
    },
    
    // 精简当前URL
    cleanCurrentUrl: function() {
        const currentUrl = window.location.href;
        const cleanedUrl = this.getCleanedUrl(currentUrl);
        
        if (cleanedUrl && cleanedUrl !== currentUrl) {
            // 检查是否需要重定向（避免无限循环）
            if (!this.isRedirecting) {
                this.isRedirecting = true;
                window.history.replaceState(null, document.title, cleanedUrl);
                setTimeout(() => {
                    this.isRedirecting = false;
                }, 500);
                console.log('链接已精简:', cleanedUrl);
            }
        }
    },
    
    // 获取商品ID
    getItemId: function() {
        // 1688 从路径提取
        const offerMatch = window.location.pathname.match(/\/offer\/(\d+)\.html/);
        if (offerMatch) return offerMatch[1];

        // 淘宝/天猫 从参数提取
        const params = new URLSearchParams(window.location.search);
        return params.get('id');
    },
    
    // 获取用于复制的精简链接
    getCopyableCleanUrl: function() {
        const id = this.getItemId();
        if (!id) return null;

        if (window.location.hostname.includes('1688.com')) {
            return `https://detail.1688.com/offer/${id}.html`;
        } else {
            return `https://${window.location.hostname}/item.htm?id=${id}`;
        }
    },
    
    // 显示成功通知
    showSuccessNotification: function(targetBtn, content) {
        const notif = document.createElement('div');
        notif.style.cssText = `
            position: absolute;
            top: -40px;
            left: 50%;
            transform: translateX(-50%) translateY(10px);
            background: #4CAF50;
            color: white;
            padding: 6px 16px;
            border-radius: 20px;
            font-size: 12px;
            white-space: nowrap;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
            z-index: 99999;
            opacity: 0;
            pointer-events: none;
        `;
        notif.innerText = `✅ ${content}`;

        const container = targetBtn.closest('#tm-button-panel');
        if (!container) return;

        container.appendChild(notif);

        setTimeout(() => {
            notif.style.transition = 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
            notif.style.opacity = '1';
            notif.style.transform = 'translateX(-50%) translateY(0)';
        }, 10);

        setTimeout(() => {
            notif.style.transition = 'all 0.3s ease';
            notif.style.opacity = '0';
            notif.style.transform = 'translateX(-50%) translateY(-10px)';
            setTimeout(() => {
                if (notif && notif.parentNode) {
                    notif.parentNode.removeChild(notif);
                }
            }, 300);
        }, 2000);
    },
    
    // 创建涟漪效果
    createRippleEffect: function(element) {
        const rect = element.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const ripple = document.createElement('div');
        ripple.style.cssText = `
            position: absolute;
            border-radius: 50%;
            background: rgba(255,255,255,0.3);
            transform: scale(0);
            animation: ripple 0.6s ease-out;
            pointer-events: none;
        `;
        ripple.style.width = ripple.style.height = `${size}px`;
        element.style.position = 'relative';
        element.appendChild(ripple);
        setTimeout(() => {
            if (ripple && ripple.parentNode) {
                ripple.parentNode.removeChild(ripple);
            }
        }, 600);
    },
    
    // 保存面板位置
    savePosition: function(left, top, isRight) {
        // 使用localStorage替代GM_setValue，因为Chrome扩展不支持Tampermonkey API
        localStorage.setItem('tm_panel_left', left);
        localStorage.setItem('tm_panel_top', top);
        localStorage.setItem('tm_panel_isRight', isRight);
    },
    
    // 加载面板位置
    loadPosition: function() {
        return {
            left: localStorage.getItem('tm_panel_left') === 'null' ? null : localStorage.getItem('tm_panel_left'),
            top: localStorage.getItem('tm_panel_top') ? parseInt(localStorage.getItem('tm_panel_top')) : 200,
            isRight: localStorage.getItem('tm_panel_isRight') === 'true'
        };
    },
    
    // 创建侧边栏按钮面板
    createButtonPanel: function() {
        // 检查面板是否已存在
        if (document.getElementById('tm-button-panel')) {
            return;
        }
        
        // 添加ripple动画样式
        this.addRippleStyles();
        
        const panel = document.createElement('div');
        panel.id = 'tm-button-panel';
        panel.style.cssText = `
            position: fixed;
            width: 60px;
            background: white;
            border: 1px solid #e0e0e0;
            box-shadow: 0 4px 20px rgba(0,0,0,0.15);
            padding: 10px 0;
            z-index: 999999;
            cursor: move;
            user-select: none;
            display: flex;
            flex-direction: column;
            align-items: center;
        `;

        const savedPos = this.loadPosition();
        if (savedPos.isRight) {
            panel.style.right = '0px';
            panel.style.left = 'auto';
            panel.style.borderRadius = '18px 0 0 18px';
        } else {
            panel.style.left = '0px';
            panel.style.right = 'auto';
            panel.style.borderRadius = '0 18px 18px 0';
        }
        panel.style.top = `${savedPos.top}px`;

        const btnStyle = `
            width: 44px;
            height: 44px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            border-radius: 12px;
            transition: all 0.2s ease;
            position: relative;
            overflow: hidden;
        `;

        const btnLabelStyle = `
            margin: 6px 0 0 0;
            font-size: 10px;
            color: #666;
            font-weight: 500;
            line-height: 1;
        `;

        const btn1 = document.createElement('div');
        btn1.innerHTML = `
            <svg viewBox="0 0 24 24" width="20" height="20" fill="#ff4d4d">
                <path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/>
            </svg>
            <p style="${btnLabelStyle}">链接</p>
        `;
        btn1.style.cssText = btnStyle;
        btn1.addEventListener('mouseenter', () => {
            btn1.style.transform = 'translateY(-2px)';
            btn1.style.boxShadow = '0 4px 12px rgba(255,77,77,0.2)';
        });
        btn1.addEventListener('mouseleave', () => {
            btn1.style.transform = 'translateY(0)';
            btn1.style.boxShadow = 'none';
        });
        btn1.addEventListener('click', (e) => {
            e.stopPropagation();
            this.createRippleEffect(btn1);
            const cleanUrl = this.getCopyableCleanUrl();
            if (cleanUrl) {
                // 使用Chrome扩展的复制API
                navigator.clipboard.writeText(cleanUrl).then(() => {
                    this.showSuccessNotification(btn1, `已复制商品短链接`);
                }).catch(() => {
                    alert('❌ 复制失败，请重试');
                });
            } else {
                alert('❌ 未找到有效链接');
            }
        });

        const btn2 = document.createElement('div');
        btn2.innerHTML = `
            <svg viewBox="0 0 24 24" width="20" height="20" fill="#4CAF50">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
            </svg>
            <p style="${btnLabelStyle}">ID</p>
        `;
        btn2.style.cssText = btnStyle;
        btn2.addEventListener('mouseenter', () => {
            btn2.style.transform = 'translateY(-2px)';
            btn2.style.boxShadow = '0 4px 12px rgba(76,175,80,0.2)';
        });
        btn2.addEventListener('mouseleave', () => {
            btn2.style.transform = 'translateY(0)';
            btn2.style.boxShadow = 'none';
        });
        btn2.addEventListener('click', (e) => {
            e.stopPropagation();
            this.createRippleEffect(btn2);
            const id = this.getItemId();
            if (id) {
                // 使用Chrome扩展的复制API
                navigator.clipboard.writeText(id).then(() => {
                    this.showSuccessNotification(btn2, `已复制商品ID`);
                }).catch(() => {
                    alert('❌ 复制失败，请重试');
                });
            } else {
                alert('❌ 未找到商品ID');
            }
        });

        let isDragging = false;
        
        panel.addEventListener('mousedown', (e) => {
            if (e.target.closest('svg') || e.target.tagName === 'path' || e.target.tagName === 'p') return;
            e.preventDefault();
            isDragging = true;
            const rect = panel.getBoundingClientRect();
            const offsetX = e.clientX - rect.left;
            const offsetY = e.clientY - rect.top;
            
            // 创建闭包函数，确保offsetX和offsetY在正确的作用域内
            const dragMoveHandler = (e) => {
                if (!panel) return;
                
                const x = e.clientX - offsetX;
                const y = e.clientY - offsetY;
                const isLeft = x < 100;
                const isRight = x > window.innerWidth - 100;

                if (isLeft) {
                    panel.style.left = '0px';
                    panel.style.right = 'auto';
                    panel.style.borderRadius = '0 18px 18px 0';
                    this.savePosition(0, y, false);
                } else if (isRight) {
                    panel.style.right = '0px';
                    panel.style.left = 'auto';
                    panel.style.borderRadius = '18px 0 0 18px';
                    this.savePosition(null, y, true);
                } else {
                    panel.style.left = `${x}px`;
                    panel.style.right = 'auto';
                    panel.style.borderRadius = '18px';
                    this.savePosition(x, y, false);
                }

                const maxY = window.innerHeight - panel.offsetHeight - 20;
                const newY = Math.max(20, Math.min(y, maxY));
                panel.style.top = `${newY}px`;
                this.savePosition(isLeft ? 0 : (isRight ? null : x), newY, isRight);
            };
            
            const dragEndHandler = () => {
                isDragging = false;
                document.removeEventListener('mousemove', dragMoveHandler);
                document.removeEventListener('mouseup', dragEndHandler);
            };
            
            document.addEventListener('mousemove', dragMoveHandler);
            document.addEventListener('mouseup', dragEndHandler);
        });

        panel.appendChild(btn1);
        
        // 只在商品详情页添加复制ID按钮
        if (this.isProductPage()) {
            panel.appendChild(btn2);
        }
        
        // 确保document.body存在后再添加面板
        if (document.body) {
            document.body.appendChild(panel);
        } else {
            // 如果body不存在，等待DOMContentLoaded事件
            document.addEventListener('DOMContentLoaded', () => {
                if (document.body && !document.getElementById('tm-button-panel')) {
                    document.body.appendChild(panel);
                }
            });
        }
    },
    
    // 添加ripple动画样式
    addRippleStyles: function() {
        if (!document.getElementById('link-cleaner-ripple-style')) {
            const style = document.createElement('style');
            style.id = 'link-cleaner-ripple-style';
            style.textContent = `
                @keyframes ripple {
                    to { transform: scale(2); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
    },
    
    // 拖拽功能已通过闭包实现，这些函数不再需要
    dragMove: function() {},
    dragEnd: function() {},
    
    // 精简URL的核心函数
    getCleanedUrl: function(url) {
        try {
            const urlObj = new URL(url);
            const hostname = urlObj.hostname;
            let cleanedUrl = url;
            
            // 针对不同网站的精简规则
            if (hostname.includes('1688.com')) {
                cleanedUrl = this.clean1688Url(urlObj);
            } else if (hostname.includes('taobao.com') || hostname.includes('tmall.com')) {
                cleanedUrl = this.cleanTaobaoTmallUrl(urlObj);
            } else if (hostname.includes('jd.com')) {
                cleanedUrl = this.cleanJdUrl(urlObj);
            } else if (hostname.includes('pdd.com')) {
                cleanedUrl = this.cleanPddUrl(urlObj);
            } else if (hostname.includes('douyin.com') || hostname.includes('ixigua.com')) {
                cleanedUrl = this.cleanDouyinUrl(urlObj);
            }
            
            return cleanedUrl;
        } catch (e) {
            console.error('URL解析错误:', e);
            return url;
        }
    },
    
    // 精简1688网站URL
    clean1688Url: function(urlObj) {
        const pathname = urlObj.pathname;
        let cleanedUrl = urlObj.origin + pathname;
        
        // 处理商品详情页
        if (pathname.includes('/offer/') || pathname.includes('/product/')) {
            // 保留商品ID参数
            const idMatch = pathname.match(/(offer|product)\/(\d+)/i);
            if (idMatch && idMatch[2]) {
                cleanedUrl = urlObj.origin + '/offer/' + idMatch[2] + '.html';
            }
        } 
        // 处理搜索页面，保留keywords参数
        else if (pathname.includes('/selloffer/')) {
            // 保留原始查询字符串中的keywords参数，确保编码正确
            const searchParams = new URLSearchParams(urlObj.search);
            const newSearchParams = new URLSearchParams();
            
            // 只保留keywords参数
            if (searchParams.has('keywords')) {
                // 直接使用原始搜索字符串中的keywords参数，避免编码问题
                const originalSearch = urlObj.search;
                const keywordsMatch = originalSearch.match(/[&?]keywords=([^&]+)/);
                if (keywordsMatch && keywordsMatch[1]) {
                    cleanedUrl = urlObj.origin + pathname + '?keywords=' + keywordsMatch[1];
                }
            }
        }
        
        return cleanedUrl;
    },
    
    // 精简淘宝/天猫网站URL
    cleanTaobaoTmallUrl: function(urlObj) {
        const searchParams = new URLSearchParams(urlObj.search);
        const itemId = searchParams.get('id');
        const pathname = urlObj.pathname;
        let cleanedUrl = urlObj.origin + pathname;
        
        // 处理商品详情页
        if ((pathname.includes('/item.htm') || pathname.includes('/detail.htm')) && itemId) {
            cleanedUrl = urlObj.origin + '/item.htm?id=' + itemId;
        } else if (pathname.includes('/product/') || pathname.includes('/detail/')) {
            // 保留商品ID
            const idMatch = pathname.match(/(product|detail)[\/\.](\d+)/i);
            if (idMatch && idMatch[2]) {
                cleanedUrl = urlObj.origin + '/item.htm?id=' + idMatch[2];
            }
        } else if (pathname.includes('/search')) {
            // 处理淘宝搜索结果页，保留关键词参数
            if (searchParams.has('q')) {
                // 直接使用原始搜索字符串中的q参数，避免编码问题
                const originalSearch = urlObj.search;
                const qMatch = originalSearch.match(/[&?]q=([^&]+)/);
                if (qMatch && qMatch[1]) {
                    cleanedUrl = urlObj.origin + pathname + '?q=' + qMatch[1];
                }
            }
        }
        
        return cleanedUrl;
    },
    
    // 精简京东网站URL
    cleanJdUrl: function(urlObj) {
        const searchParams = new URLSearchParams(urlObj.search);
        const itemId = searchParams.get('skuId') || searchParams.get('id');
        const pathname = urlObj.pathname;
        let cleanedUrl = urlObj.origin + pathname;
        
        // 处理商品详情页
        if (pathname.includes('/product/') || pathname.includes('/item/')) {
            // 提取商品ID
            let id = itemId;
            if (!id) {
                const idMatch = pathname.match(/(product|item)[\/\.](\d+)/i);
                if (idMatch && idMatch[2]) {
                    id = idMatch[2];
                }
            }
            
            if (id) {
                cleanedUrl = urlObj.origin + '/product/' + id + '.html';
            }
        }
        
        return cleanedUrl;
    },
    
    // 精简拼多多网站URL
    cleanPddUrl: function(urlObj) {
        const searchParams = new URLSearchParams(urlObj.search);
        const itemId = searchParams.get('goods_id') || searchParams.get('id');
        const pathname = urlObj.pathname;
        let cleanedUrl = urlObj.origin + pathname;
        
        // 处理商品详情页
        if (pathname.includes('/goods/') || pathname.includes('/product/')) {
            // 提取商品ID
            let id = itemId;
            if (!id) {
                const idMatch = pathname.match(/(goods|product)[\/\.](\d+)/i);
                if (idMatch && idMatch[2]) {
                    id = idMatch[2];
                }
            }
            
            if (id) {
                cleanedUrl = urlObj.origin + '/goods/' + id;
            }
        }
        
        return cleanedUrl;
    },
    
    // 精简抖音/西瓜视频网站URL
    cleanDouyinUrl: function(urlObj) {
        const searchParams = new URLSearchParams(urlObj.search);
        const itemId = searchParams.get('item_id') || searchParams.get('id');
        const pathname = urlObj.pathname;
        let cleanedUrl = urlObj.origin + pathname;
        
        // 处理商品详情页
        if (pathname.includes('/product/') || pathname.includes('/item/')) {
            // 提取商品ID
            let id = itemId;
            if (!id) {
                const idMatch = pathname.match(/(product|item)[\/\.](\d+)/i);
                if (idMatch && idMatch[2]) {
                    id = idMatch[2];
                }
            }
            
            if (id) {
                cleanedUrl = urlObj.origin + '/product/' + id;
            }
        }
        
        return cleanedUrl;
    },
    
    // 设置URL变化监听器
    setupUrlChangeObserver: function() {
        this.observer = new MutationObserver(() => {
            this.cleanCurrentUrl();
        });
        
        this.observer.observe(document, {
            childList: true,
            subtree: true
        });
        
        // 监听popstate事件（浏览器前进/后退按钮）
        window.addEventListener('popstate', () => {
            setTimeout(() => this.cleanCurrentUrl(), 100);
        });
    }
};

// ========== 一键复制功能模块 ==========
const OneClickCopy = {
    // 判断当前平台
    is1688: false,
    isTaobao: false,
    isTmall: false,
    
    // 性能优化：添加节流和防抖相关属性
    observer: null,
    enhanceTimeout: null,
    throttleDelay: 1000, // 1秒节流延迟
    
    // 执行标志，避免重复执行
    isEnhancing1688: false,
    isEnhancingTaobaoTmall: false,
    isAddingBatchCopy: false,
    
    // 初始化
    init: function() {
        if (!SettingsManager.isEnabled('one-click-copy')) return;
        
        PerformanceMonitor.logSync('一键复制功能初始化', () => {
            // 判断当前平台
            this.is1688 = location.host.includes('detail.1688.com');
            this.isTaobao = location.host.includes('item.taobao.com');
            this.isTmall = location.host.includes('detail.tmall.com');
            
            if (!this.is1688 && !this.isTaobao && !this.isTmall) return;
            
            console.log('一键复制功能已初始化');
            
            // 添加自定义样式
            this.addCustomStyles();
            
            // 添加事件委托
            // 使用箭头函数确保this指向正确
            this.boundHandleElementClick = (e) => this.handleElementClick(e);
            document.addEventListener('click', this.boundHandleElementClick, true);
            
            // 执行所有功能
            this.enhanceAll();
            
            // 设置DOM观察器
            this.observeDOM();
        }, { category: '一键复制' });
    },
    
    // 销毁
    destroy: function() {
        // 移除事件委托
        if (this.boundHandleElementClick) {
            document.removeEventListener('click', this.boundHandleElementClick, true);
            this.boundHandleElementClick = null;
        }
        
        // 移除所有添加的样式和元素
        document.querySelectorAll('style[data-script="one-click-copy"]').forEach(el => el.remove());
        document.querySelectorAll('.copy-notification-container').forEach(el => el.remove());
        
        // 移除所有增强效果
        const enhancedElements = document.querySelectorAll('[data-copy-enhanced="true"]');
        enhancedElements.forEach(el => {
            el.style.fontWeight = '';
            el.style.fontSize = '';
            el.style.cursor = '';
            delete el.dataset.copyEnhanced;
        });
        
        // 断开Mutation Observer
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        
        // 清除节流定时器
        if (this.enhanceTimeout) {
            clearTimeout(this.enhanceTimeout);
            this.enhanceTimeout = null;
        }
        
        console.log('一键复制功能已禁用');
    },
    
    // 添加自定义样式
    addCustomStyles: function() {
        // 检查样式是否已存在
        if (document.querySelector('style[data-script="one-click-copy"]')) {
            return;
        }
        
        const style = document.createElement('style');
        style.setAttribute('data-script', 'one-click-copy');
        style.textContent = `
            .copy-notification-container {
                position: fixed;
                top: 20%;
                left: 50%;
                transform: translate(-50%, -50%);
                z-index: 9999;
                max-width: 80%;
                width: 320px;
                display: flex;
                flex-direction: column;
                align-items: center;
                pointer-events: none;
                gap: 8px;
            }
            .copy-notification-item {
                width: 100%;
                display: flex;
                align-items: center;
                padding: 10px 14px;
                background-color: white;
                border: 1px solid #e6e6e6;
                border-radius: 6px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                opacity: 0;
                transform: translateY(10px) scale(0.95);
                transition: all 0.3s cubic-bezier(0.22, 0.61, 0.36, 1);
                font-size: 14px;
                color: #333;
            }
            .copy-notification-item.show {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
            .copy-notification-item.success {
                border-left: 4px solid #52c41a;
                background-color: #f6ffed;
            }
            .copy-notification-item.error {
                border-left: 4px solid #ff4d4f;
                background-color: #fff2f0;
            }
            .copy-notification-item.info {
                border-left: 4px solid #1890ff;
                background-color: #e6f7ff;
            }
            .copy-notification-item.warning {
                border-left: 4px solid #faad14;
                background-color: #fffbe6;
            }
            .copy-notification-item .icon {
                margin-right: 8px;
                font-size: 16px;
            }
            .copy-notification-item.success .icon {
                color: #52c41a;
            }
            .copy-notification-item.error .icon {
                color: #ff4d4f;
            }
            .copy-notification-item.info .icon {
                color: #1890ff;
            }
            .copy-notification-item.warning .icon {
                color: #faad14;
            }
            .copy-notification-item .message {
                flex: 1;
            }
            .copy-notification-item .close-btn {
                background: none;
                border: none;
                font-size: 16px;
                cursor: pointer;
                color: #999;
                opacity: 0.5;
                transition: opacity 0.2s;
                pointer-events: auto;
            }
            .copy-notification-item .close-btn:hover {
                opacity: 1;
            }
            
            /* 批量复制按钮样式 */
            .batch-copy-btn {
                margin-left: 1px;
                // padding: 4px 8px;
                font-size: 12px;
                color: #1890ff;
                background-color: transparent;
                border: 1px solid #1890ff;
                border-radius: 4px;
                cursor: pointer;
                transition: all 0.2s;
            }
            
            .batch-copy-btn:hover {
                color: white;
                background-color: #1890ff;
            }
            
            /* 鼠标悬停高亮效果 */
            [data-copy-enhanced="true"] {
                transition: all 0.2s ease;
            }
            
            [data-copy-enhanced="true"]:hover {
                color: #1890ff !important;
                font-weight: bold !important;
                cursor: pointer !important;
            }
            
            /* 图片元素不添加复制功能 */
            [data-copy-enhanced="true"] img {
                cursor: default !important;
                pointer-events: none;
            }
            
            /* 确保文字元素可点击 */
            .label-name, .field-value, .ant-descriptions-item-label span, .ant-descriptions-item-content span {
                cursor: pointer;
                transition: all 0.2s ease;
            }
            
            .label-name:hover, .field-value:hover, .ant-descriptions-item-label span:hover, .ant-descriptions-item-content span:hover {
                color: #1890ff !important;
                font-weight: bold !important;
            }
        `;
        
        document.head.appendChild(style);
    },
    
    // 通用显示通知方法
    showNotification: function(message, type = 'success') {
        // 确保通知容器存在
        let container = document.querySelector('.copy-notification-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'copy-notification-container';
            document.body.appendChild(container);
        }
        
        // 检查是否已经存在相同内容的通知，如果存在则不再添加
        const existingNotifications = container.querySelectorAll('.copy-notification-item');
        for (let existing of existingNotifications) {
            const existingMessage = existing.querySelector('.message').textContent;
            // 检查消息内容是否相同
            if (existingMessage === message) {
                // 如果存在相同内容的通知，不再重复添加
                return;
            }
        }
        
        // 创建通知项
        const notification = document.createElement('div');
        notification.className = `copy-notification-item ${type}`;
        
        // 图标映射
        const icons = {
            success: '✅',
            error: '❌',
            info: 'ℹ️',
            warning: '⚠️'
        };
        
        notification.innerHTML = `
            <span class="icon">${icons[type] || icons.info}</span>
            <span class="message">${message}</span>
            <button class="close-btn" title="关闭">×</button>
        `;
        
        // 添加关闭按钮事件
        const closeBtn = notification.querySelector('.close-btn');
        closeBtn.addEventListener('click', () => {
            notification.remove();
            // 如果容器为空，移除容器
            if (container.children.length === 0) {
                container.remove();
            }
        });
        
        // 添加到容器
        container.appendChild(notification);
        
        // 显示动画
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);
        
        // 自动移除
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                notification.remove();
                // 如果容器为空，移除容器
                if (container.children.length === 0) {
                    container.remove();
                }
            }, 300);
        }, 3000);
    },
    
    // 批量复制处理函数
    handleBatchCopy: function(values, label) {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('batch-copy')) return;
        
        // 依次复制每个值，带延迟，确保通知依次显示
        // 增加延迟时间，添加重试机制，提高可靠性
        const copyWithRetry = (value, attempt = 0) => {
            navigator.clipboard.writeText(value)
                .then(() => {
                    this.showNotification(`已复制 ${value}`);
                })
                .catch(err => {
                    // 最多重试2次
                    if (attempt < 2) {
                        // 重试延迟增加1000ms
                        setTimeout(() => {
                            copyWithRetry(value, attempt + 1);
                        }, 1000);
                    } else {
                        this.showNotification('复制失败，请手动复制', 'error');
                        console.error('复制失败:', err);
                    }
                });
        };
        
        values.forEach((value, index) => {
            setTimeout(() => {
                copyWithRetry(value);
            }, index * 500); // 批量复制延迟时间 调整延迟到600ms，加快复制速度同时保证成功率 
        });
    },
    
    // 事件委托处理函数
    handleElementClick: function(e) {
        if (!SettingsManager.isEnabled('one-click-copy')) return;
        
        // 查找被点击的增强元素
        let target = e.target;
        let clickedElement = null;
        
        // 向上冒泡查找最近的增强元素
        while (target && target !== document.body) {
            if (target.dataset.copyEnhanced === 'true') {
                clickedElement = target;
                break;
            }
            target = target.parentElement;
        }
        
        if (!clickedElement) return;
        
        // 处理批量复制按钮
        if (clickedElement.classList.contains('batch-copy-btn')) {
            return; // 批量复制按钮由专门的事件处理
        }
        
        e.stopPropagation();
        e.preventDefault();
        
        let text = '';
        
        // 优先查找SKU名称元素，只复制SKU名称和颜色分类
        const skuNameElement = clickedElement.querySelector('.item-label, .label-name, .color-label, .size-label, .spec-text, .label-text');
        if (skuNameElement) {
            // 只提取SKU名称元素的内容
            text = skuNameElement.textContent.trim();
        } else {
            // 否则提取元素自身文本，但过滤掉价格和库存信息
            text = clickedElement.textContent.trim();
            // 过滤掉价格和库存信息
            text = text.replace(/¥\d+\.\d+/g, '').replace(/库存(\d+|不足)/g, '').trim();
        }
        
        // 只在有文本内容时才复制
        if (text) {
            // 复制文本到剪贴板
            navigator.clipboard.writeText(text)
                .then(() => {
                    this.showNotification(`已复制: ${text}`);
                })
                .catch(err => {
                    this.showNotification('复制失败，请手动复制', 'error');
                    console.error('复制失败:', err);
                });
        }
    },
    
    // 增强元素样式和点击事件
    enhanceElement: function(element, styles) {
        if (!element || element.dataset.copyEnhanced) return;
        
        // 跳过图片元素，不添加复制功能
        if (element.tagName === 'IMG') return;
        
        // 添加样式
        Object.assign(element.style, styles);
        element.style.cursor = 'pointer';
        
        // 标记为已增强
        element.dataset.copyEnhanced = 'true';
    },
    
    // 阿里巴巴功能模块
    enhance1688: function() {
        if (!this.is1688 || !SettingsManager.isEnabled('one-click-copy')) return;
        
        // 性能优化：添加执行标志，避免短时间内重复执行
        if (this.isEnhancing1688) return;
        this.isEnhancing1688 = true;
        
        try {
            // ========== 批量复制功能 ==========
            if (SettingsManager.isEnabled('batch-copy')) {
                this.addBatchCopy1688();
            }
            
            // ========== 原有功能（保持不变）==========
            if (SettingsManager.isEnabled('copy-title')) {
                this.enhanceTitle1688();
            }
            
            if (SettingsManager.isEnabled('copy-attributes')) {
                this.enhanceAttributes1688();
            }
            
            if (SettingsManager.isEnabled('copy-colors')) {
                this.enhanceColors1688();
            }
            
            if (SettingsManager.isEnabled('copy-sizes')) {
                this.enhanceSizes1688();
            }
        } finally {
            // 延迟重置执行标志，避免短时间内重复执行
            setTimeout(() => {
                this.isEnhancing1688 = false;
            }, 500);
        }
    },
    
    // 添加1688批量复制功能
    addBatchCopy1688: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('batch-copy')) return;
        
        // 性能优化：添加执行标志，避免短时间内重复执行
        if (this.isAddingBatchCopy) return;
        this.isAddingBatchCopy = true;
        
        // 性能优化：使用缓存减少DOM查询
        const cache = new WeakMap();
        
        // 性能优化：复用事件处理函数，减少闭包数量
        const createBatchCopyHandler = (getValuesFn, titleText) => {
            return (e) => {
                if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('batch-copy')) return;
                
                e.stopPropagation();
                e.preventDefault();
                
                // 查找所有属性值
                const values = getValuesFn();
                
                if (values.length === 0) {
                    this.showNotification('没有可复制的选项');
                    return;
                }
                
                // 调用最终版的批量复制函数
                this.handleBatchCopy(values, titleText);
            };
        };
        
        // 性能优化：统一的属性值提取函数
        const extractValues = (container, titleText) => {
            const values = [];
            const seenValues = new Set(); // 性能优化：使用Set快速去重，替代Array.includes
            
            // 优化：减少查询次数，使用更精确的选择器
            let targetElements = [];
            
            if (titleText.includes('颜色') || titleText.includes('Color') || titleText.includes('color')) {
                // 颜色组：复制所有颜色选项，无论是否选中
                targetElements = container.querySelectorAll('.sku-filter-button, .sku-item, .color-item, .item, .option-item, .expand-view-item');
            } else if (titleText.includes('尺码') || titleText.includes('Size') || titleText.includes('size') || titleText.includes('规格')) {
                // 尺码组：复制所有尺码选项，无论是否选中
                targetElements = container.querySelectorAll('.expand-view-item, .size-item, .spec-item, .sku-filter-button, .item, .option-item');
            } else {
                // 其他属性组：复制所有属性选项
                targetElements = container.querySelectorAll('.sku-filter-button, .sku-item, .expand-view-item, .size-item, .spec-item, .attr-item, .property-item, .feature-option, .item, .option-text');
            }
            
            // 优化：限制处理的元素数量，避免过多DOM操作
            const MAX_ELEMENTS = 50;
            targetElements = Array.from(targetElements).slice(0, MAX_ELEMENTS);
            
            // 优化：减少DOM访问，使用更高效的遍历方式
            for (let i = 0; i < targetElements.length; i++) {
                const item = targetElements[i];
                let text = '';
                
                // 优化：先从缓存获取，再查询DOM
                if (cache.has(item)) {
                    text = cache.get(item);
                } else {
                    // 优先查找SKU名称元素，只复制SKU名称和颜色分类
                    const skuNameElements = item.querySelectorAll('.item-label, .label-name, .color-label, .size-label, .spec-text, .label-text, .item-text, .option-text');
                    if (skuNameElements.length > 0) {
                        // 只提取SKU名称元素的内容
                        text = skuNameElements[0].textContent.trim();
                    } else {
                        // 否则提取元素自身文本，但过滤掉价格和库存信息
                        text = item.textContent.trim();
                        // 过滤掉价格和库存信息
                        text = text.replace(/¥\d+\.\d+/g, '').replace(/库存(\d+|不足)/g, '').trim();
                    }
                    // 缓存结果
                    cache.set(item, text);
                }
                
                if (text && !seenValues.has(text)) {
                    seenValues.add(text);
                    values.push(text);
                }
            }
            
            return values;
        };
        
        try {
            // ========== 旧版结构批量复制支持 ==========
            // 优化：减少DOM查询，使用更精确的选择器
            const oldSpecItems = document.querySelectorAll('.spec-items');
            for (let i = 0; i < oldSpecItems.length; i++) {
                const specItems = oldSpecItems[i];
                // 查找属性组标题
                const specTitle = specItems.previousElementSibling;
                if (!specTitle || specTitle.querySelector('.batch-copy-btn')) continue;
                
                const titleText = specTitle.textContent.trim() || '属性';
                const btn = document.createElement('button');
                btn.className = 'batch-copy-btn';
                btn.textContent = '批量复制';
                btn.title = `复制所有【${titleText}】选项`;
                
                // 使用函数封装，减少闭包内存占用
                const getValues = () => {
                    const values = [];
                    const seenValues = new Set();
                    const items = specItems.querySelectorAll('.spec-item');
                    for (let j = 0; j < items.length; j++) {
                        const item = items[j];
                        let text = '';
                        
                        // 优先查找SKU名称元素
                        const skuNameElements = item.querySelectorAll('.item-label, .label-name, .color-label, .size-label, .spec-text, .label-text');
                        if (skuNameElements.length > 0) {
                            text = skuNameElements[0].textContent.trim();
                        } else {
                            // 否则提取元素自身文本，但过滤掉价格和库存信息
                            text = item.textContent.trim();
                            // 过滤掉价格和库存信息
                            text = text.replace(/¥\d+\.\d+/g, '').replace(/库存(\d+|不足)/g, '').trim();
                        }
                        
                        if (text && !seenValues.has(text)) {
                            seenValues.add(text);
                            values.push(text);
                        }
                    }
                    return values;
                };
                
                btn.addEventListener('click', createBatchCopyHandler(getValues, titleText));
                
                // 添加到标题后面
                specTitle.style.display = 'flex';
                specTitle.style.alignItems = 'center';
                specTitle.appendChild(btn);
            }
            
            // ========== 新版结构批量复制支持 ==========
            // 优化：减少DOM查询，使用更精确的选择器
            const newContainers = document.querySelectorAll('.feature-item, .sku-selection, .sku-filter, .sku-container');
            for (let i = 0; i < newContainers.length; i++) {
                const container = newContainers[i];
                // 查找属性组标题（新版结构）- 支持多种标题选择器
                let featureTitle = container.querySelector('.feature-title, .feature-item-label, .spec-title, .sku-title');
                
                // 如果没有找到标题，尝试从容器外部查找
                if (!featureTitle) {
                    // 检查是否是直接的属性组
                    const titleText = container.classList.contains('sku-selection') ? '规格' : 
                                     container.classList.contains('sku-filter') ? '规格' : 
                                     container.classList.contains('sku-container') ? '规格' : '属性';
                    
                    // 创建临时标题元素
                    featureTitle = document.createElement('div');
                    featureTitle.className = 'feature-title';
                    featureTitle.textContent = titleText;
                    container.appendChild(featureTitle);
                }
                
                if (!featureTitle || featureTitle.querySelector('.batch-copy-btn')) continue;
                
                const titleText = featureTitle.textContent.trim() || '属性';
                const btn = document.createElement('button');
                btn.className = 'batch-copy-btn';
                btn.textContent = '批量复制';
                btn.title = `复制所有【${titleText}】选项`;
                
                // 优化：使用函数封装，减少闭包内存占用
                const getValues = () => {
                    let values = extractValues(container, titleText);
                    
                    // 如果当前容器没有找到足够的选项，检查页面上所有可能的规格选项容器
                    if (values.length === 0) {
                        // 优化：减少DOM查询次数，只查询一次
                        const additionalContainers = document.querySelectorAll('.sku-selection, .sku-filter, .sku-container, .transverse-filter, .attr-selector');
                        for (let j = 0; j < additionalContainers.length; j++) {
                            const additionalValues = extractValues(additionalContainers[j], titleText);
                            additionalValues.forEach(val => {
                                if (!values.includes(val)) {
                                    values.push(val);
                                }
                            });
                        }
                    }
                    
                    return values;
                };
                
                btn.addEventListener('click', createBatchCopyHandler(getValues, titleText));
                
                // 添加到标题后面
                featureTitle.style.display = 'flex';
                featureTitle.style.alignItems = 'center';
                featureTitle.appendChild(btn);
            }
            
            // ========== 特殊处理：直接在页面上显示的规格选项（单颜色商品） ==========
            // 优化：减少DOM查询，使用更精确的选择器
            const specAreas = document.querySelectorAll('.transverse-filter, .sku-list, .attr-selector, .product-options');
            for (let i = 0; i < specAreas.length; i++) {
                const specArea = specAreas[i];
                
                // 跳过已经有批量复制按钮的区域
                // 检查当前区域或其父区域是否已经有批量复制按钮
                if (specArea.querySelector('.batch-copy-btn') || 
                    specArea.parentNode.querySelector('.batch-copy-btn') ||
                    specArea.querySelector('.feature-title') ||
                    specArea.querySelector('.feature-item-label')) {
                    continue;
                }
                
                // 检查是否有规格选项
                const hasOptions = specArea.querySelectorAll('.sku-filter-button, .sku-item, .item, .option-item').length > 0;
                if (!hasOptions) continue;
                
                // 检查是否已经有标题和按钮容器
                const existingContainer = specArea.parentNode.querySelector('div[style*="display: flex; align-items: center;"]');
                if (existingContainer) continue;
                
                // 创建标题和按钮容器
                const container = document.createElement('div');
                container.style.cssText = 'display: flex; align-items: center; margin-bottom: 8px;';
                
                const title = document.createElement('span');
                title.textContent = '规格';
                title.style.marginRight = '8px';
                
                const btn = document.createElement('button');
                btn.className = 'batch-copy-btn';
                btn.textContent = '批量复制';
                btn.title = '复制所有规格选项';
                
                // 优化：使用函数封装，减少闭包内存占用
                const getValues = () => {
                    const values = [];
                    const seenValues = new Set();
                    const items = specArea.querySelectorAll('.sku-filter-button, .sku-item, .item, .option-item, .expand-view-item');
                    
                    // 性能优化：限制处理的元素数量
                    const MAX_ITEMS = 50;
                    const itemsToProcess = Array.from(items).slice(0, MAX_ITEMS);
                    
                    for (let j = 0; j < itemsToProcess.length; j++) {
                        const item = itemsToProcess[j];
                        let text = '';
                        
                        if (cache.has(item)) {
                            text = cache.get(item);
                        } else {
                            // 优先查找SKU名称元素，只复制SKU名称和颜色分类
                            const skuNameElements = item.querySelectorAll('.item-label, .label-name, .color-label, .size-label, .spec-text, .label-text, .item-text, .option-text');
                            if (skuNameElements.length > 0) {
                                // 只提取SKU名称元素的内容
                                text = skuNameElements[0].textContent.trim();
                            } else {
                                // 否则提取元素自身文本，但过滤掉价格和库存信息
                                text = item.textContent.trim();
                                // 过滤掉价格和库存信息
                                text = text.replace(/¥\d+\.\d+/g, '').replace(/库存(\d+|不足)/g, '').trim();
                            }
                            // 缓存结果
                            cache.set(item, text);
                        }
                        
                        if (text && !seenValues.has(text)) {
                            seenValues.add(text);
                            values.push(text);
                        }
                    }
                    return values;
                };
                
                btn.addEventListener('click', createBatchCopyHandler(getValues, '规格'));
                
                container.appendChild(title);
                container.appendChild(btn);
                
                // 将容器添加到规格区域的前面
                specArea.parentNode.insertBefore(container, specArea);
            }
        } finally {
            // 延迟重置执行标志，避免短时间内重复执行
            setTimeout(() => {
                this.isAddingBatchCopy = false;
            }, 1000);
        }
    },
    
    // 增强阿里巴巴标题
    enhanceTitle1688: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-title')) return;
        
        const titleEl = document.querySelector('#productTitle h1, .product-title h1, .od-pc-offer-title');
        if (titleEl && !titleEl.dataset.copyEnhanced) {
            this.enhanceElement(titleEl, { fontWeight: 'bold' });
        }
    },
    
    // 增强阿里巴巴属性
    enhanceAttributes1688: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-attributes')) return;
        
        // 性能优化：检测Edge浏览器，进一步限制元素数量
        const isEdge = /Edg\//i.test(navigator.userAgent);
        
        // 性能优化：减少DOM查询次数，只查询必要的元素
        const attributeSelectors = [
            // 旧版结构
            '.property-list .property-value',
            '.offer-attr-item .attr-value',
            // 新版Ant Design结构
            '.ant-descriptions-item-label span',
            '.ant-descriptions-item-content span',
            // 通用结构
            '.field-value',
            // 精选的新版结构，只增强必要的属性元素
            '.detail-prop-content li',
            '.product-attr-item .attr-value',
            '.feature-item-content .item-label',
            '.feature-item-content .label-name',
            '.detail-attribute-value',
            '.product-spec-value',
            '.product-prop-value'
        ];
        
        // 合并所有选择器并增强属性
        const allAttributes = document.querySelectorAll(attributeSelectors.join(','));
        
        // 性能优化：限制增强元素的数量，避免过度增强
        let enhancedCount = 0;
        const MAX_ENHANCED_ELEMENTS = isEdge ? 50 : 100; // Edge浏览器进一步限制最大增强元素数量
        
        allAttributes.forEach(valueEl => {
            if (enhancedCount >= MAX_ENHANCED_ELEMENTS) return; // 达到上限，停止增强
            
            if (!valueEl.dataset.copyEnhanced && !valueEl.classList.contains('batch-copy-btn')) {
                this.enhanceElement(valueEl, { fontSize: '14px' });
                enhancedCount++;
            }
        });
    },
    
    // 增强阿里巴巴颜色
    enhanceColors1688: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-colors')) return;
        
        // 性能优化：检测Edge浏览器，进一步限制元素数量
        const isEdge = /Edg\//i.test(navigator.userAgent);
        
        // 性能优化：减少DOM查询次数，只查询一次最可能包含颜色的容器
        const colorContainers = document.querySelectorAll('.feature-item, .sku-selection, .sku-filter, .sku-container');
        
        // 性能优化：限制增强元素的数量，Edge浏览器进一步减少
        let enhancedCount = 0;
        const MAX_ENHANCED_ELEMENTS = isEdge ? 15 : 30; // Edge浏览器进一步限制最大增强元素数量
        
        // 性能优化：使用Set存储已增强的元素，快速查找
        const enhancedElements = new Set();
        
        // 性能优化：使用更精确的选择器，只选择文字元素
        const textSelector = '.label-name, .item-label, .color-label, .label-text';
        
        // 遍历所有可能的颜色容器
        for (let i = 0; i < colorContainers.length; i++) {
            const container = colorContainers[i];
            
            // 快速检查容器是否可能包含颜色选项
            const containerText = container.textContent.toLowerCase();
            if (!containerText.includes('颜色') && !containerText.includes('color')) {
                continue;
            }
            
            // 只在包含颜色相关文字的容器中查找元素
            const colorElements = container.querySelectorAll(textSelector);
            
            for (let j = 0; j < colorElements.length; j++) {
                const colorEl = colorElements[j];
                
                if (enhancedCount >= MAX_ENHANCED_ELEMENTS) break; // 达到上限，停止增强
                
                // 跳过已增强的元素
                if (colorEl.dataset.copyEnhanced || enhancedElements.has(colorEl)) continue;
                
                // 跳过图片元素，只增强文字
                if (colorEl.tagName === 'IMG') continue;
                
                // 增强元素
                this.enhanceElement(colorEl, { fontSize: '14px' });
                enhancedElements.add(colorEl);
                enhancedCount++;
            }
            
            if (enhancedCount >= MAX_ENHANCED_ELEMENTS) break; // 达到上限，停止遍历容器
        }
    },
    
    // 增强阿里巴巴尺码
    enhanceSizes1688: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-sizes')) return;
        
        // 性能优化：检测Edge浏览器，进一步限制元素数量
        const isEdge = /Edg\//i.test(navigator.userAgent);
        
        // 性能优化：减少DOM查询次数，合并选择器，优先处理文字元素
        const sizeSelectors = [
            // 新版结构 - 只选择文字元素，避免对整个按钮进行增强
            '.expand-view-item .item-label',
            '.size-item .item-label',
            '.spec-item .spec-text',
            '.sku-filter-button .label-name',
            '.size-label',
            '.spec-text',
            '.label-text',
            // 旧版结构 - 低优先级
            '.spec-item'
        ];
        
        // 合并所有选择器并增强尺码
        const allSizeElements = document.querySelectorAll(sizeSelectors.join(','));
        
        // 性能优化：限制增强元素的数量
        let enhancedCount = 0;
        const MAX_ENHANCED_ELEMENTS = isEdge ? 15 : 30; // Edge浏览器进一步限制最大增强元素数量
        
        // 性能优化：使用Set存储已增强的元素，快速查找
        const enhancedElements = new Set();
        
        allSizeElements.forEach(sizeEl => {
            if (enhancedCount >= MAX_ENHANCED_ELEMENTS) return; // 达到上限，停止增强
            
            // 跳过已增强的元素
            if (sizeEl.dataset.copyEnhanced || enhancedElements.has(sizeEl)) return;
            
            // 跳过图片元素，只增强文字
            if (sizeEl.tagName === 'IMG') return;
            
            // 增强元素
            this.enhanceElement(sizeEl, { fontSize: '14px' });
            enhancedElements.add(sizeEl);
            enhancedCount++;
        });
    },
    
    // 淘宝 & 天猫 功能模块（含批量复制）
    enhanceTaobaoTmall: function() {
        if ((!this.isTaobao && !this.isTmall) || !SettingsManager.isEnabled('one-click-copy')) return;
        
        // 性能优化：添加执行标志，避免短时间内重复执行
        if (this.isEnhancingTaobaoTmall) return;
        this.isEnhancingTaobaoTmall = true;
        
        try {
            // ========== 批量复制功能 ==========
            if (SettingsManager.isEnabled('batch-copy')) {
                this.addBatchCopyTaobaoTmall();
            }

            // ========== 原有功能（保持不变）==========
            if (SettingsManager.isEnabled('copy-title')) {
                this.enhanceTitleTaobaoTmall();
            }
            
            if (SettingsManager.isEnabled('copy-attributes')) {
                this.enhanceAttributesTaobaoTmall();
            }
            
            if (SettingsManager.isEnabled('copy-colors')) {
                this.enhanceColorsTaobaoTmall();
            }
            
            if (SettingsManager.isEnabled('copy-sizes')) {
                this.enhanceSizesTaobaoTmall();
            }
        } finally {
            // 延迟重置执行标志，避免短时间内重复执行
            setTimeout(() => {
                this.isEnhancingTaobaoTmall = false;
            }, 500);
        }
    },
    
    // 添加淘宝天猫批量复制功能
    addBatchCopyTaobaoTmall: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('batch-copy')) return;
        
        document.querySelectorAll('.skuItem--Z2AJB9Ew').forEach(skuItem => {
            const labelEl = skuItem.querySelector('.ItemLabel--psS1SOyC');
            if (!labelEl || labelEl.querySelector('.batch-copy-btn')) return;

            const labelText = labelEl.querySelector('span')?.textContent.trim() || '属性';
            const btn = document.createElement('button');
            btn.className = 'batch-copy-btn';
            btn.textContent = '批量复制';
            btn.title = `复制所有【${labelText}】选项`;

            btn.addEventListener('click', (e) => {
                if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('batch-copy')) return;
                
                e.stopPropagation();
                e.preventDefault();

                const values = [];
                
                // 查找已选选项
                const selectedItem = skuItem.querySelector('.valueItem--smR4pNt4.active, .valueItem--smR4pNt4.selected');
                if (selectedItem) {
                    // 只复制已选选项
                    const span = selectedItem.querySelector('span[title]');
                    if (span) values.push(span.title.trim());
                } else {
                    // 如果没有选中的选项，复制所有可用选项
                    skuItem.querySelectorAll('.valueItem--smR4pNt4').forEach(item => {
                        if (item.classList.contains('isDisabled--BhZbtUdR')) return;
                        const span = item.querySelector('span[title]');
                        if (span) values.push(span.title.trim());
                    });
                }

                if (values.length === 0) {
                    this.showNotification('没有可复制的选项');
                    return;
                }

                // 调用最终版的批量复制函数
                this.handleBatchCopy(values, labelText);
            });

            labelEl.style.display = 'flex';
            labelEl.style.alignItems = 'center';
            labelEl.appendChild(btn);
        });
    },
    
    // 增强淘宝天猫标题
    enhanceTitleTaobaoTmall: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-title')) return;
        
        const titleSpan = document.querySelector('.mainTitle--R75fTcZL');
        const titleContainer = document.querySelector('.MainTitle--PiA4nmJz');
        if (titleSpan && titleContainer) {
            titleContainer.style.cursor = 'pointer';
            this.enhanceElement(titleSpan, { fontWeight: 'bold' });
        }
        const blockTitle = document.querySelector('.block1--PlRzQppo .mainTitle--R75fTcZL');
        if (blockTitle && !blockTitle.dataset.copyEnhanced) {
            const wrapper = blockTitle.closest('.ItemTitle--n4_pxQxz') || blockTitle.parentElement;
            if (wrapper) wrapper.style.cursor = 'pointer';
            this.enhanceElement(blockTitle, { fontWeight: 'bold' });
        }
    },
    
    // 增强淘宝天猫属性
    enhanceAttributesTaobaoTmall: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-attributes')) return;
        
        document.querySelectorAll('.emphasisParamsInfoItemTitle--IGClES8z, .generalParamsInfoItemSubTitle--S4pgp6b9').forEach(el => {
            this.enhanceElement(el, { fontSize: '14px' });
        });
    },
    
    // 增强淘宝天猫颜色
    enhanceColorsTaobaoTmall: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-colors')) return;
        
        document.querySelectorAll('.valueItem--smR4pNt4 span[title]').forEach(el => {
            const parent = el.closest('.valueItem--smR4pNt4');
            if (parent && parent.classList.contains('isDisabled--BhZbtUdR')) return;
            this.enhanceElement(el, { fontSize: '14px' });
        });
    },
    
    // 增强淘宝天猫尺码
    enhanceSizesTaobaoTmall: function() {
        if (!SettingsManager.isEnabled('one-click-copy') || !SettingsManager.isEnabled('copy-sizes')) return;
        
        document.querySelectorAll('.valueItem--smR4pNt4 span[title]').forEach(el => {
            const text = el.textContent.trim();
            if (/[SMLX]|尺码|建议体重|身高|cm/.test(text)) {
                this.enhanceElement(el, { fontSize: '14px' });
            }
        });
    },
    
    // 主函数与监听
    enhanceAll: function() {
        if (!SettingsManager.isEnabled('one-click-copy')) return;
        
        this.enhance1688();
        this.enhanceTaobaoTmall();
    },
    
    // 监听DOM变化
    // 监听DOM变化
    observeDOM: function() {
        if (!SettingsManager.isEnabled('one-click-copy')) return;
        
        // 性能优化：检测Edge浏览器，增加额外的优化
        const isEdge = /Edg\//i.test(navigator.userAgent);
        if (isEdge) {
            console.log('检测到Edge浏览器，应用额外性能优化');
            this.throttleDelay = 1500; // Edge浏览器增加节流延迟
        }
        
        // 性能优化：使用节流函数减少enhanceAll调用频率
        const throttledEnhanceAll = () => {
            if (this.enhanceTimeout) {
                clearTimeout(this.enhanceTimeout);
            }
            
            this.enhanceTimeout = setTimeout(() => {
                if (SettingsManager.isEnabled('one-click-copy')) {
                    this.enhanceAll();
                }
            }, this.throttleDelay);
        };
        
        // 保存observer实例，以便后续断开
        this.observer = new MutationObserver(() => {
            if (SettingsManager.isEnabled('one-click-copy')) {
                throttledEnhanceAll();
            } else {
                this.observer.disconnect();
            }
        });
        
        // 性能优化：限制监听范围，只监听可能包含商品信息的容器
        // 而不是整个document.body，减少DOM变化事件触发次数
        const observeTarget = () => {
            // 尝试找到商品信息相关的主要容器
            const targetSelectors = [
                // 1688商品信息容器
                '.product-detail',
                '.offer-detail',
                '#mod-detail-content',
                '.feature-item-container',
                '.sku-selection',
                '.property-list',
                // 淘宝/天猫商品信息容器
                '.tb-main-content',
                '.detail-content',
                '#detail',
                '.sku-wrap',
                '.attributes'               
            ];
            
            for (const selector of targetSelectors) {
                const container = document.querySelector(selector);
                if (container) {
                    console.log('MutationObserver 监听目标已找到:', selector);
                    this.observer.observe(container, {
                        childList: true,
                        subtree: true,
                        attributes: false,
                        characterData: false
                    });
                    return;
                }
            }
            
            // 如果没有找到特定容器，才监听body，但增加节流延迟
            console.log('未找到特定容器，回退到监听body');
            if (isEdge) {
                this.throttleDelay = 2000; // Edge浏览器在回退模式下进一步增加节流延迟
            }
            this.observer.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: false,
                characterData: false
            });
        };
        
        // 立即尝试找到目标容器
        observeTarget();
        
        // 2秒后再次尝试，确保动态加载的容器也能被找到
        setTimeout(observeTarget, 2000);
    }
};

// ========== 平台跳转面板模块 ==========
const PlatformJumper = {
    // 初始化
    init: function() {
        if (!SettingsManager.isEnabled('platform-jumper')) return;
        
        PerformanceMonitor.logSync('平台跳转面板初始化', () => {
            // 只在阿里巴巴商品详情页执行
            if (!window.location.href.match(/https:\/\/detail\.1688\.com\/offer\//)) return;
            
            console.log('平台跳转面板功能已初始化');
            this.createFloatingPanel();
        }, { category: '平台跳转' });
    },
    
    // 销毁
    destroy: function() {
        // 移除悬浮面板
        const panel = document.getElementById('ali-platform-panel');
        if (panel) {
            panel.remove();
        }
        console.log('平台跳转面板功能已禁用');
    },
    
    // 创建悬浮面板
    createFloatingPanel: function() {
        // 检查面板是否已存在
        if (document.getElementById('ali-platform-panel')) return;
        
        // 从 URL 提取阿里巴巴商品 ID（offerId）
        const url = window.location.href;
        const offerIdMatch = url.match(/offer\/(\d+)/);
        const currentPageOfferId = offerIdMatch ? offerIdMatch[1] : null;
        
        if (!currentPageOfferId) return;
        
        // 定义跳转链接
        const xhsUrl = `https://ark.xiaohongshu.com/app-item/list/all?keywords=${encodeURIComponent(currentPageOfferId)}`;
        const tbUrl  = `https://qn.taobao.com/home.htm/SellManage/all?current=1&pageSize=20&queryOuterId=${encodeURIComponent(currentPageOfferId)}`;
        
        // 添加样式
        const style = document.createElement('style');
        style.textContent = `
            #ali-platform-panel {
                position: fixed;
                top: 35%;
                left: 0;
                width: 50px;
                background: white;
                border-radius: 8px 0 0 8px;
                box-shadow: 0 2px 6px rgba(0,0,0,0.1);
                padding: 8px 4px;
                z-index: 99999;
                cursor: move;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
                user-select: none;
            }
            .platform-status {
                font-size: 10px;
                text-align: center;
                margin-bottom: 6px;
                padding: 2px 0;
                color: #999;
            }
            .platform-status.listed {
                color: green;
                font-weight: bold;
            }
            .platform-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                margin: 4px 0;
                padding: 4px 0;
                border-radius: 4px;
                text-decoration: none;
                color: white !important;
                font-weight: bold;
                font-size: 10px;
                text-align: center;
                transition: all 0.2s ease;
                box-shadow: 0 1px 2px rgba(0,0,0,0.05);
            }
            .platform-btn:hover {
                transform: scale(1.05);
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .xhs-btn {
                background: linear-gradient(135deg, #ff2a6d, #ff5e62);
                width: 36px;
                height: 36px;
            }
            .tb-btn {
                background: linear-gradient(135deg, #ff6a00, #ff8c00);
                width: 36px;
                height: 36px;
            }
            .drag-handle {
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                height: 8px;
                cursor: move;
                border-top-left-radius: 8px;
                border-top-right-radius: 8px;
                background: rgba(0,0,0,0.05);
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .drag-handle::after {
                content: "⋮";
                font-size: 8px;
                color: #999;
            }
            .divider {
                height: 1px;
                background: #eee;
                margin: 4px 0;
            }
            .import-button {
                background: #e0e0e0; /* 浅灰色，不抢眼 */
                color: #666;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                font-size: 10px;
                text-align: center;
                padding: 2px 0; /* 减小内边距 */
                width: 100%;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                height: 30px; /* 减小高度 */
            }
            .import-button:hover {
                background: #d5d5d5;
            }
            .import-button .count {
                font-size: 10px;
                color: #666;
                margin-bottom: 1px;
            }
            .import-button .text {
                font-size: 10px;
            }
        `;
        document.head.appendChild(style);
        
        // 创建面板
        const panel = document.createElement('div');
        panel.id = 'ali-platform-panel';
        
        // 拖拽逻辑
        let isDragging = false, startX, startY, initialX, initialY;
        
        const startDrag = (e) => {
            isDragging = true;
            startX = e.clientX || e.touches?.[0]?.clientX;
            startY = e.clientY || e.touches?.[0]?.clientY;
            initialX = panel.offsetLeft;
            initialY = panel.offsetTop;
            document.body.style.cursor = 'grabbing';
            e.preventDefault();
        };
        
        const drag = (e) => {
            if (!isDragging) return;
            const x = (e.clientX || e.touches?.[0]?.clientX) ?? 0;
            const y = (e.clientY || e.touches?.[0]?.clientY) ?? 0;
            const dx = x - startX;
            const dy = y - startY;
            panel.style.left = `${initialX + dx}px`;
            panel.style.top = `${initialY + dy}px`;
        };
        
        const stopDrag = () => {
            isDragging = false;
            document.body.style.cursor = '';
        };
        
        panel.addEventListener('mousedown', startDrag);
        panel.addEventListener('touchstart', startDrag, { passive: false });
        document.addEventListener('mousemove', drag);
        document.addEventListener('touchmove', drag, { passive: false });
        document.addEventListener('mouseup', stopDrag);
        document.addEventListener('touchend', stopDrag);
        
        // 拖拽把手
        const dragHandle = document.createElement('div');
        dragHandle.className = 'drag-handle';
        panel.appendChild(dragHandle);
        
        // 检查上架状态
        chrome.storage.local.get(['listed_products'], (result) => {
            const listedProducts = result.listed_products || {};
            
            // 首先检查当前页面的offerId是否直接匹配
            let isListed = !!listedProducts[currentPageOfferId];
            
            // 如果没有直接匹配，检查是否有商品记录了相同的offerId
            if (!isListed) {
                for (const key in listedProducts) {
                    if (listedProducts[key].offerId === currentPageOfferId) {
                        isListed = true;
                        break;
                    }
                }
            }
            
            // 上架状态显示
            const statusEl = document.createElement('div');
            statusEl.className = 'platform-status';
            if (isListed) {
                statusEl.classList.add('listed');
                statusEl.textContent = '✓ 已上架';
            } else {
                statusEl.textContent = '未上架';
            }
            panel.appendChild(statusEl);
        });
        
        // 小红书按钮
        const xhsBtn = document.createElement('a');
        xhsBtn.href = xhsUrl;
        xhsBtn.target = '_blank';
        xhsBtn.className = 'platform-btn xhs-btn';
        xhsBtn.textContent = '小红书';
        panel.appendChild(xhsBtn);
        
        // 淘宝千牛按钮
        const tbBtn = document.createElement('a');
        tbBtn.href = tbUrl;
        tbBtn.target = '_blank';
        tbBtn.className = 'platform-btn tb-btn';
        tbBtn.textContent = '千牛';
        panel.appendChild(tbBtn);
        
        // 分割线
        const divider = document.createElement('div');
        divider.className = 'divider';
        panel.appendChild(divider);
        
        // 导入按钮（合并了导入和配置功能）
        const importBtn = document.createElement('button');
        importBtn.className = 'import-button';
        
        // 导入数量
        chrome.storage.local.get(['listed_products'], (result) => {
            const listedProducts = result.listed_products || {};
            const productCount = Object.keys(listedProducts).length;
            
            const countEl = document.createElement('div');
            countEl.className = 'count';
            countEl.textContent = `(${productCount})`;
            
            const textEl = document.createElement('div');
            textEl.className = 'text';
            textEl.textContent = '导入';
            
            importBtn.appendChild(countEl);
            importBtn.appendChild(textEl);
        });
        
        importBtn.addEventListener('click', () => this.importData()); // 左键导入
        importBtn.addEventListener('contextmenu', (e) => { // 右键配置
            e.preventDefault();
            this.selectImportFile();
        });
        
        panel.appendChild(importBtn);
        
        document.body.appendChild(panel);
    },
    
    // 选择导入文件
    selectImportFile: function() {
        // 创建隐藏的文件输入元素
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json';
        fileInput.style.display = 'none';
        
        fileInput.addEventListener('change', function(event) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    try {
                        const data = JSON.parse(e.target.result);
                        const listedProducts = data.listed_products || data;
                        
                        // 保存到本地存储
                        chrome.storage.local.set({'listed_products': listedProducts}, () => {
                            // 更新导入按钮显示的数量
                            const countEl = document.querySelector('.import-button .count');
                            if (countEl) {
                                const productCount = Object.keys(listedProducts).length;
                                countEl.textContent = `(${productCount})`;
                            }
                            
                            // 显示导入成功提示
                            PlatformJumper.showImportToast('配置已保存并导入成功');
                            
                            // 1秒后刷新页面以显示上架状态
                            setTimeout(() => {
                                location.reload();
                            }, 1000);
                        });
                    } catch (parseError) {
                        PlatformJumper.showImportToast('数据解析失败: ' + parseError.message, true);
                        console.error('[阿里巴巴脚本] 数据解析失败:', parseError);
                    }
                };
                reader.readAsText(file);
            }
        });
        
        document.body.appendChild(fileInput);
        fileInput.click();
        document.body.removeChild(fileInput);
    },
    
    // 导入数据（使用上次选择的文件路径直接导入）
    importData: function() {
        // 直接导入上次保存的数据
        this.showImportToast('正在导入最新数据...');
        
        // 更新导入按钮显示的数量
        chrome.storage.local.get(['listed_products'], (result) => {
            const listedProducts = result.listed_products || {};
            const countEl = document.querySelector('.import-button .count');
            if (countEl) {
                const productCount = Object.keys(listedProducts).length;
                countEl.textContent = `(${productCount})`;
            }
            
            // 更新按钮文本
            const textEl = document.querySelector('.import-button .text');
            if (textEl) {
                textEl.textContent = '成功';
                setTimeout(() => {
                    // 恢复按钮文本
                    textEl.textContent = '导入';
                    this.showImportToast('导入完成');
                }, 1500);
            }
        });
    },
    
    // 显示导入提示信息
    showImportToast: function(message, isError = false) {
        // 检查是否已经存在提示，避免重复显示
        const existingToast = document.querySelector('#ali-import-toast');
        if (existingToast) {
            existingToast.textContent = message;
            existingToast.style.background = isError ? '#f44336' : '#4CAF50';
            return;
        }
        
        const toast = document.createElement('div');
        toast.id = 'ali-import-toast';
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${isError ? '#f44336' : '#4CAF50'};
            color: white;
            padding: 10px 20px;
            border-radius: 4px;
            z-index: 99999;
            font-size: 14px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        `;
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 3000);
    }
};

// ========== 已上架商品记录模块 ==========
const ListedProducts = {
    // 配置信息 - 本地导出
    CONFIG: {
        EXPORT_DIRECTORY: '',
        FILE_NAME: 'ali_listed_products.json'
    },
    
    // 优化：使用防抖函数减少检查频率
    checkTimeout: null,
    DEBOUNCE_DELAY: 2000, // 2秒防抖延迟
    
    // 优化：减少定时检查频率
    CHECK_INTERVAL: 5000, // 5秒检查一次
    MAX_CHECK_TIME: 30000, // 30秒后停止检查
    
    checkInterval: null,
    observer: null,
    
    // 初始化
    init: function() {
        if (!SettingsManager.isEnabled('listed-products')) return;
        
        PerformanceMonitor.logSync('已上架商品记录初始化', () => {
            // 只在千牛页面执行
            if (!window.location.href.match(/https:\/\/qn\.taobao\.com\//)) return;
            
            console.log('已上架商品记录功能已初始化');
            
            // 定时检查，确保在页面各种加载情况下都能执行
            this.checkInterval = setInterval(() => {
                PerformanceMonitor.logSync('商品记录检查', () => {
                    this.checkAndRecord();
                }, { category: '商品记录', threshold: 500 });
            }, this.CHECK_INTERVAL);
            
            // 30秒后停止检查，避免无限循环
            setTimeout(() => {
                clearInterval(this.checkInterval);
                console.log('[千牛脚本] 停止定时检查');
            }, this.MAX_CHECK_TIME);
            
            // 优化：使用防抖监听 DOM 变化，避免频繁触发
            this.observer = new MutationObserver(() => {
                clearTimeout(this.checkTimeout);
                this.checkTimeout = setTimeout(() => {
                    PerformanceMonitor.logSync('商品记录检查(DOM变化)', () => {
                        this.checkAndRecord();
                    }, { category: '商品记录', threshold: 500 });
                }, this.DEBOUNCE_DELAY);
            });
            
            this.observer.observe(document.body, {
                childList: true,
                subtree: true
            });
            
            // 页面卸载时断开监听器
            window.addEventListener('beforeunload', () => {
                this.destroy();
            });
            
            // 创建导出按钮
            this.createExportButton();
        }, { category: '商品记录' });
    },
    
    // 销毁
    destroy: function() {
        // 清除定时检查
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
            this.checkInterval = null;
        }
        
        // 清除防抖定时器
        if (this.checkTimeout) {
            clearTimeout(this.checkTimeout);
            this.checkTimeout = null;
        }
        
        // 断开监听器
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        
        // 移除导出按钮
        const exportBtn = document.getElementById('export-listed-products');
        if (exportBtn) {
            exportBtn.remove();
        }
        
        console.log('已上架商品记录功能已禁用');
    },
    
    // 检查并记录已上架商品
    checkAndRecord: function() {
        // 判断是否有商品数据（通过 .next-table-empty 元素）
        const noDataEl = document.querySelector('.next-table-empty');
        const hasData = !noDataEl ||
                        (noDataEl && !noDataEl.textContent.includes('没有数据'));
        
        // 只有当表格中有数据并且没有"没有数据"的提示时，才认为有上架商品
        if (hasData) {
            // 检查表格中是否真的有商品数据
            const productTable = document.querySelector('table') || 
                               document.querySelector('.sell-manage-table') ||
                               document.querySelector('.product-table');
            
            if (productTable) {
                // 查找所有商品行
                const productRows = productTable.querySelectorAll('tbody tr.next-table-row');
                
                // 如果有商品行，则继续处理
                if (productRows.length > 0) {
                    // 获取当前存储的已上架商品数据
                    chrome.storage.local.get(['listed_products'], (result) => {
                        let listedStatus = result.listed_products || {};
                        let updated = false;
                        
                        // 遍历每一行商品查找阿里巴巴编码
                        productRows.forEach(row => {
                            // 查找阿里巴巴编码链接
                            const alibabaLink = row.querySelector('.highlighted-encoded-id-link');
                            
                            if (alibabaLink) {
                                // 从链接中提取阿里巴巴商品ID（offerId）
                                const href = alibabaLink.href;
                                const offerIdMatch = href.match(/offer\/(\d+)/);
                                
                                if (offerIdMatch) {
                                    const offerId = offerIdMatch[1];
                                    
                                    // 检查是否已经记录过，避免重复记录
                                    if (!listedStatus[offerId]) {
                                        listedStatus[offerId] = {
                                            listedOnQianniu: true,
                                            listedAt: new Date().toISOString(),
                                            offerId: offerId, // 记录真实的offerId
                                            title: '' // 商品标题（可选）
                                        };
                                        
                                        console.log(`✅ 已记录：1688商品 ${offerId} 在千牛已上架`);
                                        updated = true;
                                    }
                                }
                            }
                        });
                        
                        // 如果有更新，则保存到存储并显示提示
                        if (updated) {
                            chrome.storage.local.set({'listed_products': listedStatus}, () => {
                                // 显示成功提示
                                this.showSuccessToast(`已记录 ${Object.keys(listedStatus).length} 个商品为"已上架"`);
                                
                                // 记录成功后清除定时检查
                                clearInterval(this.checkInterval);
                                
                                // 更新导出按钮
                                this.updateExportButton();
                                
                                // 显示调试信息
                                console.log('[千牛脚本] 当前存储的已上架商品列表:', listedStatus);
                            });
                        } else {
                            // 如果没有更新，也显示调试信息
                            console.log('[千牛脚本] 没有新的商品需要记录');
                            console.log('[千牛脚本] 当前存储的已上架商品列表:', listedStatus);
                        }
                    });
                }
            }
        }
    },
    
    // 创建导出按钮
    createExportButton: function() {
        // 检查是否已经存在导出按钮
        if (document.getElementById('export-listed-products')) return;
        
        // 创建导出按钮
        const exportBtn = document.createElement('button');
        exportBtn.id = 'export-listed-products';
        exportBtn.textContent = '📤 手动导出';
        exportBtn.style.cssText = `
            padding: 8px 12px;
            background: #2196F3;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 12px;
            position: fixed;
            top: 65px;
            right: 10px;
            z-index: 9999;
        `;
        
        // 绑定事件
        exportBtn.addEventListener('click', () => this.exportData()); // 左键导出
        exportBtn.addEventListener('contextmenu', (e) => { // 右键配置
            e.preventDefault();
            this.showConfigDialog();
        });

        document.body.appendChild(exportBtn);
        
        // 更新导出按钮状态
        this.updateExportButton();
    },
    
    // 显示配置对话框
    showConfigDialog: function() {
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.5);
            z-index: 1000001;
            display: flex;
            justify-content: center;
            align-items: center;
        `;

        const dialog = document.createElement('div');
        dialog.style.cssText = `
            background: white;
            padding: 20px;
            border-radius: 8px;
            width: 80%;
            max-width: 500px;
            max-height: 80vh;
            overflow-y: auto;
            box-shadow: 0 4px 20px rgba(0,0,0,0.3);
        `;

        dialog.innerHTML = `
            <h3>本地导出配置</h3>
            <div style="margin-bottom: 15px;">
                <label>导出目录:</label><br>
                <input type="text" id="export-directory" value="${this.CONFIG.EXPORT_DIRECTORY}" style="width: 100%; padding: 8px; margin-top: 5px;">
                <small>请输入完整的目录路径，如: C:/ali_export</small>
            </div>
            <div style="margin-bottom: 15px;">
                <label>文件名前缀:</label><br>
                <input type="text" id="file-name-prefix" value="已上架ID列表" style="width: 100%; padding: 8px; margin-top: 5px;">
                <small>文件名格式为: [前缀]_[导出时间].json</small>
            </div>
            <div style="display: flex; justify-content: space-between;">
                <button id="save-config" style="padding: 8px 16px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;">保存配置</button>
                <button id="cancel-config" style="padding: 8px 16px; background: #9E9E9E; color: white; border: none; border-radius: 4px; cursor: pointer;">取消</button>
            </div>
        `;

        document.body.appendChild(overlay);
        overlay.appendChild(dialog);

        // 绑定事件
        dialog.querySelector('#save-config').addEventListener('click', () => {
            const exportDir = dialog.querySelector('#export-directory').value;
            const fileNamePrefix = dialog.querySelector('#file-name-prefix').value;
            
            this.CONFIG.EXPORT_DIRECTORY = exportDir;
            
            this.showSuccessToast('配置已保存！');
            document.body.removeChild(overlay);
        });

        dialog.querySelector('#cancel-config').addEventListener('click', () => {
            document.body.removeChild(overlay);
        });
    },
    
    // 导出数据
    exportData: function() {
        try {
            // 获取当前存储的已上架商品数据
            chrome.storage.local.get(['listed_products'], (result) => {
                const listedProducts = result.listed_products || {};
                const count = Object.keys(listedProducts).length;
                
                // 创建要导出的数据
                const exportData = {
                    listed_products: listedProducts,
                    export_time: new Date().toISOString(),
                    export_count: count
                };
                
                // 生成带时间戳的文件名 (修改为新的格式)
                const now = new Date();
                const year = now.getFullYear();
                const month = String(now.getMonth() + 1).padStart(2, '0');
                const day = String(now.getDate()).padStart(2, '0');
                const hour = String(now.getHours()).padStart(2, '0');
                const minute = String(now.getMinutes()).padStart(2, '0');
                
                // 使用新的文件名格式: 已上架ID列表_2025年11月24日 21时32
                const fileName = `已上架ID列表_${year}年${month}月${day}日 ${hour}时${minute}.json`;
                
                // 转换为JSON字符串
                const jsonData = JSON.stringify(exportData, null, 2);
                
                // 创建Blob对象
                const blob = new Blob([jsonData], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                
                // 下载文件
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(url);
                
                this.showSuccessToast(`数据导出成功！共导出 ${count} 条记录`);
            });
        } catch (error) {
            console.error('[千牛脚本] 导出数据时出错:', error);
            this.showSuccessToast('导出数据时发生错误: ' + error.message, true);
        }
    },
    
    // 更新导出按钮状态
    updateExportButton: function() {
        const exportBtn = document.getElementById('export-listed-products');
        if (exportBtn) {
            chrome.storage.local.get(['listed_products'], (result) => {
                const listedProducts = result.listed_products || {};
                const count = Object.keys(listedProducts).length;
                exportBtn.textContent = `📤 手动导出 (${count})`;
            });
        }
    },
    
    // 简易提示函数
    showSuccessToast: function(message, isError = false) {
        // 检查是否已经存在提示，避免重复显示
        const existingToast = document.querySelector('#ali-qianniu-toast');
        if (existingToast) {
            existingToast.textContent = message;
            existingToast.style.background = isError ? '#f44336' : '#4CAF50';
            return;
        }
        
        const toast = document.createElement('div');
        toast.id = 'ali-qianniu-toast';
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${isError ? '#f44336' : '#4CAF50'};
            color: white;
            padding: 10px 20px;
            border-radius: 4px;
            z-index: 99999;
            font-size: 14px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        `;
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 3000);
    }
};

// ========== 消息监听 ==========
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.type) {
        case 'UPDATE_SETTINGS':
            // 更新设置
            if (message.settings) {
                SettingsManager.update(message.settings);
            }
            break;
        
        case 'PAGE_LOADED':
            // 页面加载完成，重新应用设置
            SettingsManager.applySettings();
            break;
        
        default:
            console.log('收到未知类型的消息:', message.type);
    }
});

// ========== 初始化插件 ==========
// 性能优化：添加初始化标志，防止重复初始化
let isPluginInitialized = false;
let isInitializing = false;

async function initPlugin() {
    // 防止重复初始化
    if (isPluginInitialized || isInitializing) {
        console.log('插件已初始化，跳过重复初始化');
        return;
    }
    
    isInitializing = true;
    
    try {
        await PerformanceMonitor.log('插件初始化', async () => {
            // 初始化设置
            await SettingsManager.init();
            
            // 应用设置
            PerformanceMonitor.logSync('应用设置', () => {
                SettingsManager.applySettings();
            }, { category: '插件初始化' });
            
            isPluginInitialized = true;
            console.log('阿里巴巴工具整合插件已成功启动');
        }, { category: '插件初始化' });
    } catch (error) {
        console.error('插件初始化失败:', error);
    } finally {
        isInitializing = false;
    }
}

// 优化：只在页面完全加载后初始化插件，避免过早初始化导致的问题
function safeInitPlugin() {
    // 检查是否已经初始化
    if (isPluginInitialized || isInitializing) {
        return;
    }
    
    // 检查是否是阿里巴巴相关页面
    const hostname = window.location.hostname;
    if (hostname.includes('1688.com') || hostname.includes('taobao.com') || hostname.includes('tmall.com')) {
        console.log('检测到阿里巴巴/淘宝/天猫页面，开始初始化插件...');
        initPlugin();
    } else {
        console.log('非阿里巴巴/淘宝/天猫页面，跳过插件初始化');
    }
}

// 优化：只在页面完全加载后初始化，避免不必要的重复初始化
if (document.readyState === 'complete') {
    // 页面已经完全加载，直接初始化
    safeInitPlugin();
} else {
    // 页面未完全加载，监听load事件
    window.addEventListener('load', () => {
        console.log('页面完全加载，开始初始化插件...');
        safeInitPlugin();
    });
}

// 优化：添加页面URL变化监听，只在URL变化时重新初始化
let lastUrl = window.location.href;
setInterval(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
        lastUrl = currentUrl;
        // URL变化，重置初始化标志，允许重新初始化
        isPluginInitialized = false;
        safeInitPlugin();
    }
}, 1000);