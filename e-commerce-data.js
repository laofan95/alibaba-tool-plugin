/**
 * 电商平台数据获取脚本
 * 功能：在用户访问各平台数据页面时，自动抓取销售金额等数据
 * 支持平台：淘宝生意参谋、小红书经营数据、抖音电商罗盘、快手生意通
 * 
 * 注意：Chrome扩展不支持无头浏览器，数据仅在用户打开对应页面时获取
 * 后续可扩展：售后数据、订单数据等
 */

(function() {
    'use strict';
    
    // 数据存储键名
    const STORAGE_KEY = 'ecommerceData';
    
    // ========== 性能监控 ==========
    // 使用统一的性能监控模块
    // 如果 PerformanceMonitor 未加载，使用简化版本
    const PerformanceMonitor = typeof window !== 'undefined' && window.PerformanceMonitor 
        ? window.PerformanceMonitor 
        : {
            log: async (label, fn) => {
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
            logSync: (label, fn) => {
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
    
    // 兼容性函数（保持向后兼容）
    async function performanceLog(label, fn, options) {
        return PerformanceMonitor.log(label, fn, { category: '电商数据', ...options });
    }
    
    function performanceLogSync(label, fn, options) {
        return PerformanceMonitor.logSync(label, fn, { category: '电商数据', ...options });
    }
    
    // ========== 多标签页锁机制 ==========
    // 用于确保多个标签页中只有一个在执行爬取任务
    const LOCK_KEY = 'ecommerce-data-fetch-lock'; // background.js 使用的锁
    const CONTENT_LOCK_KEY = 'ecommerce-data-content-lock'; // content script 使用的锁
    const LOCK_TIMEOUT = 5 * 60 * 1000; // 锁超时时间：5分钟
    const CONTENT_LOCK_TIMEOUT = 30000; // content script 锁超时：30秒
    const ACTIVE_TABS_KEY = 'ecommerce-data-active-tabs'; // 记录活跃的标签页
    
    /**
     * 获取当前标签页ID
     */
    async function getCurrentTabId() {
        try {
            const response = await new Promise((resolve) => {
                chrome.runtime.sendMessage({ type: 'GET_TAB_ID' }, (response) => {
                    if (chrome.runtime.lastError) {
                        resolve(null);
                    } else {
                        resolve(response);
                    }
                });
            });
            return response && response.tabId ? response.tabId : null;
        } catch (e) {
            return null;
        }
    }
    
    /**
     * 尝试获取 content script 锁
     * @returns {Promise<boolean>} 是否成功获取锁
     */
    async function acquireContentLock() {
        try {
            if (!chrome || !chrome.storage || !chrome.storage.local) {
                return false;
            }
            
            const lockResult = await chrome.storage.local.get(CONTENT_LOCK_KEY);
            const contentLock = lockResult[CONTENT_LOCK_KEY];
            
            if (!contentLock) {
                // 没有锁，可以获取
                const tabId = await getCurrentTabId();
                await chrome.storage.local.set({
                    [CONTENT_LOCK_KEY]: {
                        tabId: tabId || `tab-${Date.now()}`,
                        timestamp: Date.now()
                    }
                });
                return true;
            }
            
            // 检查锁是否过期
            const lockAge = Date.now() - contentLock.timestamp;
            if (lockAge > CONTENT_LOCK_TIMEOUT) {
                // 锁已过期，可以获取
                const tabId = await getCurrentTabId();
                await chrome.storage.local.set({
                    [CONTENT_LOCK_KEY]: {
                        tabId: tabId || `tab-${Date.now()}`,
                        timestamp: Date.now()
                    }
                });
                return true;
            }
            
            // 锁被其他标签页持有
            return false;
        } catch (error) {
            console.error('【电商数据】 获取 content script 锁失败:', error);
            return false;
        }
    }
    
    /**
     * 释放 content script 锁
     */
    async function releaseContentLock() {
        try {
            if (!chrome || !chrome.storage || !chrome.storage.local) {
                return;
            }
            await chrome.storage.local.remove(CONTENT_LOCK_KEY);
        } catch (error) {
            console.error('【电商数据】 释放 content script 锁失败:', error);
        }
    }
    
    /**
     * 检查是否有其他标签页或 background.js 正在执行爬取任务
     * @returns {Promise<{isLocked: boolean, activeTabCount: number, lockInfo: object, executingTabUrl: string}>}
     */
    async function checkLockStatus() {
        try {
            if (!chrome || !chrome.storage || !chrome.storage.local) {
                return { isLocked: false, activeTabCount: 1, lockInfo: null, executingTabUrl: null };
            }
            
            // ========== 优化：合并存储操作 ==========
            // 一次性读取所有需要的键，减少异步操作次数（性能监控）
            const storageKeys = [LOCK_KEY, CONTENT_LOCK_KEY, ACTIVE_TABS_KEY];
            const storageResult = await performanceLog('存储读取（合并）', () => 
                chrome.storage.local.get(storageKeys)
            );
            
            const lock = storageResult[LOCK_KEY];
            const contentLock = storageResult[CONTENT_LOCK_KEY];
            const activeTabs = storageResult[ACTIVE_TABS_KEY] || {};
            
            // 获取当前平台信息
            const platform = getCurrentPlatform();
            if (!platform) {
                // 当前页面不是有效金额页面，不统计
                return { isLocked: false, activeTabCount: 0, lockInfo: null, executingTabUrl: null };
            }
            
            // 获取当前标签页ID和URL
            const currentTabId = await getCurrentTabId();
            const currentTabUrl = window.location.href;
            
            // 清理过期的标签页记录，并只统计当前平台的有效金额页面
            const now = Date.now();
            let activeTabCount = 0;
            const cleanedTabs = {};
            
            // 获取所有标签页的URL，验证是否为当前平台的有效金额页面
            const tabIds = Object.keys(activeTabs);
            
            // 先清理过期记录，不包含当前标签页
            const tempCleanedTabs = {};
            for (const tabId of tabIds) {
                const tabInfo = activeTabs[tabId];
                if (!tabInfo) continue;
                
                const tabAge = now - (typeof tabInfo === 'object' ? (tabInfo.timestamp || 0) : tabInfo);
                if (tabAge < LOCK_TIMEOUT) {
                    tempCleanedTabs[tabId] = tabInfo;
                }
            }
            
                    // 批量获取标签页信息（性能监控）
            const validTabIds = Object.keys(tempCleanedTabs);
            if (validTabIds.length > 0) {
                try {
                    const response = await performanceLog(`批量获取标签页信息（${validTabIds.length}个）`, () => 
                        new Promise((resolve) => {
                            chrome.runtime.sendMessage({ 
                                type: 'GET_TABS_INFO', 
                                tabIds: validTabIds 
                            }, (response) => {
                                if (chrome.runtime.lastError) {
                                    resolve({ tabs: {} });
                                } else {
                                    resolve(response || { tabs: {} });
                                }
                            });
                        })
                    );
                    
                    // 验证每个标签页是否为当前平台的有效金额页面
                    for (const tabId of validTabIds) {
                        const tabInfo = tempCleanedTabs[tabId];
                        if (!tabInfo) continue;
                        
                        // 获取标签页URL
                        let tabUrl = typeof tabInfo === 'object' ? tabInfo.url : null;
                        if (!tabUrl && response.tabs && response.tabs[tabId]) {
                            tabUrl = response.tabs[tabId].url;
                        }
                        
                        // 只统计当前平台的有效金额页面
                        if (tabUrl && isValidAmountPage(tabUrl)) {
                            // 根据URL判断标签页的平台
                            let tabPlatformKey = null;
                            for (const [key, config] of Object.entries(platformConfigs)) {
                                if (config.urlPattern.test(tabUrl)) {
                                    tabPlatformKey = key;
                                    break;
                                }
                            }
                            
                            // 检查是否是当前平台
                            if (tabPlatformKey === platform.key) {
                                activeTabCount++;
                                cleanedTabs[tabId] = {
                                    timestamp: typeof tabInfo === 'object' ? (tabInfo.timestamp || Date.now()) : tabInfo,
                                    url: tabUrl,
                                    platform: platform.key
                                };
                            }
                        }
                    }
                } catch (e) {
                    // 如果批量获取失败，使用存储的URL信息
                    for (const [tabId, tabInfo] of Object.entries(tempCleanedTabs)) {
                        const tabUrl = typeof tabInfo === 'object' ? tabInfo.url : null;
                        if (tabUrl && isValidAmountPage(tabUrl)) {
                            // 根据URL判断标签页的平台
                            let tabPlatformKey = null;
                            for (const [key, config] of Object.entries(platformConfigs)) {
                                if (config.urlPattern.test(tabUrl)) {
                                    tabPlatformKey = key;
                                    break;
                                }
                            }
                            
                            // 检查是否是当前平台
                            if (tabPlatformKey === platform.key) {
                                activeTabCount++;
                                cleanedTabs[tabId] = typeof tabInfo === 'object' ? tabInfo : { timestamp: tabInfo };
                            }
                        }
                    }
                }
            }
            
            // 注册当前标签页（当前页面是有效金额页面）
            // 注意：activeTabCount 不包括当前页面，只统计其他页面
            if (currentTabId) {
                // 检查当前标签页是否已经在统计中
                if (!cleanedTabs[currentTabId]) {
                    // 当前标签页不在统计中，添加到列表但不计入 activeTabCount
                    cleanedTabs[currentTabId] = {
                        timestamp: Date.now(),
                        url: currentTabUrl,
                        platform: platform.key
                    };
                }
            }
            
            // 更新活跃标签页列表（只包含当前平台的有效金额页面）（性能监控）
            await performanceLog('更新活跃标签页列表', () => 
                chrome.storage.local.set({ [ACTIVE_TABS_KEY]: cleanedTabs })
            );
            
            // 检查锁是否有效（background.js 正在执行）
            let isLocked = false;
            let lockInfo = null;
            let executingTabUrl = null;
            
            if (lock) {
                const lockAge = Date.now() - lock.timestamp;
                if (lockAge < LOCK_TIMEOUT) {
                    isLocked = true;
                    lockInfo = lock;
                    executingTabUrl = '自动获取功能';
                }
            }
            
            // 检查 content script 锁（其他标签页正在执行）
            // 注意：contentLock 已经在上面合并读取时获取了
            if (!isLocked && contentLock) {
                const lockAge = Date.now() - contentLock.timestamp;
                if (lockAge < CONTENT_LOCK_TIMEOUT) {
                    // 检查持有锁的标签页是否还存在
                    const lockTabId = contentLock.tabId;
                    if (lockTabId && cleanedTabs[lockTabId]) {
                        // 锁持有者仍然活跃
                        isLocked = true;
                        lockInfo = contentLock;
                        // 尝试获取标签页URL
                        try {
                            const response = await new Promise((resolve) => {
                                chrome.runtime.sendMessage({ 
                                    type: 'GET_TAB_URL', 
                                    tabId: lockTabId 
                                }, (response) => {
                                    if (chrome.runtime.lastError) {
                                        resolve(null);
                                    } else {
                                        resolve(response);
                                    }
                                });
                            });
                            executingTabUrl = response && response.url ? response.url : `标签页 ${lockTabId}`;
                        } catch (e) {
                            executingTabUrl = `标签页 ${lockTabId}`;
                        }
                    } else {
                        // 锁持有者已关闭，清除过期锁
                        await chrome.storage.local.remove(CONTENT_LOCK_KEY);
                    }
                }
            }
            
            return { 
                isLocked, 
                activeTabCount: activeTabCount, // 返回实际统计的数量（不包括当前页面）
                lockInfo, 
                executingTabUrl: executingTabUrl || null 
            };
        } catch (error) {
            console.error('【电商数据】 检查锁状态失败:', error);
            return { isLocked: false, activeTabCount: 1, lockInfo: null, executingTabUrl: null };
        }
    }
    
    /**
     * 注册当前标签页为活跃标签页
     */
    async function registerActiveTab() {
        try {
            if (!chrome || !chrome.storage || !chrome.storage.local) {
                return;
            }
            
            const tabsResult = await chrome.storage.local.get(ACTIVE_TABS_KEY);
            const activeTabs = tabsResult[ACTIVE_TABS_KEY] || {};
            
            // 获取当前标签页ID（通过消息传递获取）
            try {
                const response = await new Promise((resolve) => {
                    chrome.runtime.sendMessage({ type: 'GET_TAB_ID' }, (response) => {
                        if (chrome.runtime.lastError) {
                            resolve(null);
                        } else {
                            resolve(response);
                        }
                    });
                });
                
                if (response && response.tabId) {
                    activeTabs[response.tabId] = Date.now();
                    await chrome.storage.local.set({ [ACTIVE_TABS_KEY]: activeTabs });
                } else {
                    // 如果无法获取标签页ID，使用时间戳作为标识
                    const tabId = `tab-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                    activeTabs[tabId] = Date.now();
                    await chrome.storage.local.set({ [ACTIVE_TABS_KEY]: activeTabs });
                }
            } catch (e) {
                // 如果无法获取标签页ID，使用时间戳作为标识
                const tabId = `tab-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                activeTabs[tabId] = Date.now();
                await chrome.storage.local.set({ [ACTIVE_TABS_KEY]: activeTabs });
            }
        } catch (error) {
            console.error('【电商数据】 注册活跃标签页失败:', error);
        }
    }
    
    /**
     * 显示提示信息
     * @param {number} activeTabCount - 活跃标签页数量（包括当前页面）
     * @param {string} executingTabUrl - 正在执行的标签页URL
     * @param {boolean} isFirstPage - 是否是第一个页面（只有1个页面时）
     */
    function showLockMessage(activeTabCount, executingTabUrl, isFirstPage = false) {
        const platform = getCurrentPlatform();
        const platformName = platform ? platform.config.name : '网页';
        
        if (isFirstPage && activeTabCount === 1) {
            // 只有1个页面，显示首次打开提示
            console.log(`【电商数据】 首次打开${platformName}页面，销售数据获取中。`);
            return;
        }
        
        // 多个页面时，显示详细信息
        if (executingTabUrl) {
            let executingPageInfo = '';
            if (executingTabUrl === '自动获取功能') {
                executingPageInfo = '自动获取功能';
            } else {
                // 简化URL显示（只显示域名和路径的一部分）
                try {
                    const urlObj = new URL(executingTabUrl);
                    const shortUrl = urlObj.hostname + urlObj.pathname.substring(0, 30);
                    executingPageInfo = shortUrl;
                } catch (e) {
                    executingPageInfo = executingTabUrl;
                }
            }
            
            // 确定是第几页（简化处理，显示第一个页面）
            const pageNumber = 1; // 第一个页面正在执行
            console.log(`【电商数据】 检测到同时打开${activeTabCount}个${platformName}页面，第${pageNumber}页正在获取销售数据，本网页不重复获取。`);
        } else {
            console.log(`【电商数据】 检测到同时打开${activeTabCount}个${platformName}页面，有页面正在获取销售数据，本网页不重复获取。`);
        }
    }
    
    // 平台配置 - 只在这些特定页面获取数据
    const platformConfigs = {
        // 淘宝生意参谋 - 只在首页获取
        taobao: {
            name: '淘宝',
            // 精确匹配：只匹配 /portal/home.htm，允许查询参数
            urlPattern: /^https:\/\/sycm\.taobao\.com\/portal\/home\.htm(\?|$)/,
            baseUrl: 'https://sycm.taobao.com/portal/home.htm',
            selectors: {
                // 支付金额
                payAmount: {
                    selector: '[data-onetrace-index-id="payAmt"] .value',
                    label: '支付金额'
                },
                // 昨日全天
                yesterdayAmount: {
                    selector: '[data-onetrace-index-id="ystValue"] .value',
                    label: '昨日全天'
                }
            }
        },
        // 小红书经营数据 - 只在概览页获取
        xiaohongshu: {
            name: '小红书',
            // 精确匹配：只匹配 /app-datacenter/overview
            urlPattern: /^https:\/\/ark\.xiaohongshu\.com\/app-datacenter\/overview(\?|$)/,
            baseUrl: 'https://ark.xiaohongshu.com/app-datacenter/overview',
            selectors: {
                // 支付金额
                payAmount: {
                    selector: '.dc-metric-card__value',
                    label: '支付金额',
                    // 需要找到包含"支付金额"的卡片
                    findByLabel: '支付金额'
                },
                // 昨日金额
                yesterdayAmount: {
                    selector: '.metric-footer',
                    label: '昨日',
                    findByLabel: '支付金额'
                }
            }
        },
        // 抖音电商罗盘 - 只在首页获取（允许查询参数）
        douyin: {
            name: '抖音',
            // 匹配 /shop 或 /shop?xxx，但不匹配 /shop/xxx 子页面
            urlPattern: /^https:\/\/compass\.jinritemai\.com\/shop(\?|$)/,
            baseUrl: 'https://compass.jinritemai.com/shop',
            selectors: {
                // 用户支付金额
                payAmount: {
                    selector: '[data-btm*="支付金额"] .ecom-dorami-data-card-content-text div',
                    label: '支付金额',
                    // 备用选择器
                    altSelector: '.ecom-dorami-data-card-content-text'
                },
                // 昨日金额
                yesterdayAmount: {
                    selector: '[data-btm*="支付金额"] .ecom-dorami-data-card-extra-item-content div',
                    label: '昨日'
                }
            }
        },
        // 快手生意通 - 只在首页获取
        kuaishou: {
            name: '快手',
            // 精确匹配：只匹配 /zones/home
            urlPattern: /^https:\/\/syt\.kwaixiaodian\.com\/zones\/home(\?|$)/,
            baseUrl: 'https://syt.kwaixiaodian.com/zones/home',
            selectors: {
                // 成交金额
                payAmount: {
                    selector: '.value___rslZ0',
                    label: '成交金额',
                    findByLabel: '成交金额'
                }
            }
        }
    };
    
    // 获取当前平台（只在特定页面返回平台信息）
    function getCurrentPlatform() {
        const url = window.location.href;
        for (const [key, config] of Object.entries(platformConfigs)) {
            if (config.urlPattern.test(url)) {
                return { key, config };
            }
        }
        return null;
    }
    
    // 检查URL是否是有效的金额页面（用于统计）
    function isValidAmountPage(url) {
        if (!url) return false;
        for (const [key, config] of Object.entries(platformConfigs)) {
            if (config.urlPattern.test(url)) {
                return true;
            }
        }
        return false;
    }
    
    // 检查销售记录功能是否启用
    function isSalesRecordsEnabled() {
        return new Promise((resolve) => {
            if (typeof chrome !== 'undefined' && chrome.storage) {
                chrome.storage.sync.get('showSalesRecords', (result) => {
                    // 默认启用（如果未设置则返回true）
                    const enabled = result.showSalesRecords !== undefined ? result.showSalesRecords : true;
                    resolve(enabled);
                });
            } else {
                // 如果没有chrome.storage，默认启用
                resolve(true);
            }
        });
    }
    
    // 同步检查销售记录功能是否启用（用于快速检查）
    let cachedSalesRecordsEnabled = true;
    function checkSalesRecordsEnabledSync() {
        return cachedSalesRecordsEnabled;
    }
    
    // 更新缓存的状态
    function updateSalesRecordsCache() {
        if (typeof chrome !== 'undefined' && chrome.storage) {
            chrome.storage.sync.get('showSalesRecords', (result) => {
                cachedSalesRecordsEnabled = result.showSalesRecords !== undefined ? result.showSalesRecords : true;
            });
        }
    }
    
    // 初始化时更新缓存
    updateSalesRecordsCache();
    
    // 监听存储变化，更新缓存
    if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'sync' && changes.showSalesRecords) {
                cachedSalesRecordsEnabled = changes.showSalesRecords.newValue !== undefined ? changes.showSalesRecords.newValue : true;
            }
        });
    }
    
    // 清理金额文本，提取数字
    function cleanAmountText(text) {
        if (!text) return null;
        // 移除所有空白字符
        text = text.trim();
        
        // 先移除换行符和其他空白字符，只保留一个空格
        text = text.replace(/\s+/g, ' ');
        
        // 提取金额数字（支持千分位逗号、小数点、万/亿单位）
        // 匹配格式：¥14,009.27 或 14,009.27 或 1.25万
        const match = text.match(/[¥￥]?\s*([\d,]+\.?\d*)\s*(万|亿)?/);
        if (match) {
            let amount = match[1].replace(/,/g, ''); // 移除千分位逗号
            const unit = match[2];
            if (unit === '万') {
                amount = (parseFloat(amount) * 10000).toString();
            } else if (unit === '亿') {
                amount = (parseFloat(amount) * 100000000).toString();
            }
            // 确保返回的是有效的数字字符串
            const num = parseFloat(amount);
            if (!isNaN(num)) {
                return num.toString();
            }
        }
        
        // 如果正则匹配失败，尝试直接提取数字（移除所有非数字字符，保留小数点）
        const numMatch = text.replace(/[^\d.]/g, '');
        if (numMatch) {
            const num = parseFloat(numMatch);
            if (!isNaN(num)) {
                return num.toString();
            }
        }
        
        console.warn('【电商数据】 cleanAmountText: 无法解析金额文本:', text);
        return null;
    }
    
    // 格式化金额显示
    function formatAmount(amount) {
        if (!amount || amount === '-' || amount === '--') return '--';
        const num = parseFloat(amount);
        if (isNaN(num)) return amount;
        
        if (num >= 10000) {
            return (num / 10000).toFixed(2) + '万';
        }
        return num.toFixed(2);
    }
    
    // 从页面提取数据
    async function extractData(platform) {
        // 检查销售记录功能是否启用
        const enabled = await isSalesRecordsEnabled();
        if (!enabled) {
            console.log('【电商数据】显示销售金额查询:功能关闭了，请在自获取销售数据开启');
            return {
                platform: platform.key,
                name: platform.config.name,
                payAmount: null,
                payAmountRaw: null,
                yesterdayAmount: null,
                timeRange: 'realtime',
                timeRangeLabel: '实时',
                updateTime: new Date().toISOString(),
                updateTimeDisplay: new Date().toLocaleString('zh-CN')
            };
        }
        
        const { key, config } = platform;
        const data = {
            platform: key,
            name: config.name,
            payAmount: null,
            payAmountRaw: null,
            yesterdayAmount: null,
            timeRange: 'realtime', // 默认实时
            timeRangeLabel: '实时', // 显示标签
            updateTime: new Date().toISOString(),
            updateTimeDisplay: new Date().toLocaleString('zh-CN')
        };
        
        try {
            // 提取时间范围
            function extractTimeRange() {
                console.log(`【电商数据】 ${config.name}：开始提取时间范围...`);
                
                if (key === 'taobao') {
            // 首先检查是否有明确的日期选择器文本
            const datePickerText = document.querySelector('.oui-date-picker-current-date')?.textContent?.trim();
            if (datePickerText) {
                console.log('【电商数据】 淘宝：提取到日期选择器文本:', datePickerText);
                data.statsTime = datePickerText;
                
                // 检查是否包含"昨日"关键词
                if (datePickerText.includes('昨日')) {
                    data.timeRange = 'day';
                    data.timeRangeLabel = '昨日';
                    console.log('【电商数据】 淘宝：根据日期选择器文本确定为昨日');
                } 
                // 检查是否包含"实时"或"实 时"关键词
                else if (datePickerText.includes('实时') || datePickerText.includes('实 时')) {
                    data.timeRange = 'realtime';
                    data.timeRangeLabel = '实时';
                    console.log('【电商数据】 淘宝：根据日期选择器文本确定为实时');
                }
                // 检查是否包含"今日"关键词
                else if (datePickerText.includes('今日')) {
                    data.timeRange = 'day';
                    data.timeRangeLabel = '今日';
                    console.log('【电商数据】 淘宝：根据日期选择器文本确定为今日');
                }
                // 处理日期范围格式，如"2025-12-15 ~ 2025-12-21"
                else if (datePickerText.includes('~')) {
                    // 范围时间，如 "统计时间 2025-12-15 ~ 2025-12-21" 或 "2025-11-01 ~ 2025-11-30"
                    const rangeStr = datePickerText.replace('统计时间 ', '');
                    const [startDateStr, endDateStr] = rangeStr.split(' ~ ');
                    
                    // 检查是否为完整月份范围
                    const startParts = startDateStr.split('-');
                    const endParts = endDateStr.split('-');
                    
                    if (startParts[2] === '01') {
                        // 开始是月初
                        const endDay = parseInt(endParts[2]);
                        const isFullMonth = endDay === 28 || endDay === 29 || endDay === 30 || endDay === 31;
                        
                        if (isFullMonth) {
                            // 完整月份范围
                            const startDate = new Date(startDateStr);
                            const today = new Date();
                            
                            // 检查是否为本月或上月
                            if (startDate.getFullYear() === today.getFullYear() && startDate.getMonth() === today.getMonth()) {
                                data.timeRange = 'month';
                                data.timeRangeLabel = '本月';
                            } else {
                                data.timeRange = 'month';
                                data.timeRangeLabel = '上月';
                            }
                        } else {
                            // 非完整月份范围
                            data.timeRange = 'week';
                            data.timeRangeLabel = '本周';
                        }
                    } else {
                        // 非月初开始的范围
                        data.timeRange = 'week';
                        data.timeRangeLabel = '本周';
                    }
                    console.log('【电商数据】 淘宝：根据日期范围确定的时间范围:', data.timeRange, data.timeRangeLabel);
                }
                // 处理单个日期格式
                else {
                    // 单个日期或带时间的日期
                    const dateStr = datePickerText.replace('统计时间 ', '');
                    const statsDate = new Date(dateStr);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    
                    // 检查是否带有时分秒
                    const hasTime = dateStr.includes(' ');
                    
                    statsDate.setHours(0, 0, 0, 0);
                    const diffDays = Math.floor((today - statsDate) / (1000 * 60 * 60 * 24));
                    
                    if (diffDays === 0) {
                        // 今天
                        data.timeRange = 'day';
                        data.timeRangeLabel = '今日';
                    } else if (diffDays === 1) {
                        // 昨天
                        data.timeRange = 'day';
                        data.timeRangeLabel = '昨日';
                    } else {
                        // 其他日期，显示具体日期
                        const month = String(statsDate.getMonth() + 1).padStart(2, '0');
                        const day = String(statsDate.getDate()).padStart(2, '0');
                        data.timeRange = 'day';
                        data.timeRangeLabel = `${month}-${day}日`;
                    }
                    console.log('【电商数据】 淘宝：根据单个日期确定的时间范围:', data.timeRange, data.timeRangeLabel);
                }
            } 
            // 如果日期选择器文本不明确，使用按钮状态
            else {
                const timeButtons = document.querySelectorAll('.oui-date-picker-particle-button button, .ant-calendar-picker-panel button');
                for (const button of timeButtons) {
                    const text = button.textContent.trim();
                    
                    // 检查是否为选中状态
                    const isSelected = button.classList.contains('ant-btn-primary') || button.classList.contains('active');
                    
                    if (isSelected) {
                        if (text === '实 时' || text === '实时') {
                            data.timeRange = 'realtime';
                            data.timeRangeLabel = '实时';
                        } else if (text === '日' || text === '今日') {
                            data.timeRange = 'day';
                            data.timeRangeLabel = '今日';
                        } else if (text === '周') {
                            data.timeRange = 'week';
                            data.timeRangeLabel = '本周';
                        } else if (text === '月') {
                            data.timeRange = 'month';
                            data.timeRangeLabel = '本月';
                        } else if (text.includes('自定义')) {
                            data.timeRange = 'custom';
                            data.timeRangeLabel = '自定义';
                        }
                        console.log('【电商数据】 淘宝：根据按钮确定的时间范围:', data.timeRange, data.timeRangeLabel);
                        break;
                    }
                }
            }
                } else if (key === 'douyin') {
                    // 抖音电商罗盘时间范围提取
                    const timeRadios = document.querySelectorAll('.ecom-dorami-date-picker-picker-main input[type="radio"]');
                    let found = false;
                    
                    for (const radio of timeRadios) {
                        if (radio.checked) {
                            const value = radio.value;
                            if (value === 'realTime') {
                                data.timeRange = 'realtime';
                                data.timeRangeLabel = '实时';
                            } else if (value === 'one') {
                                data.timeRange = 'day';
                                data.timeRangeLabel = '今日';
                            } else if (value === 'seven') {
                                data.timeRange = 'week';
                                data.timeRangeLabel = '近7天';
                            } else if (value === 'thirty') {
                                data.timeRange = 'month';
                                data.timeRangeLabel = '近30天';
                            }
                            console.log('【电商数据】 抖音：提取到时间范围:', data.timeRange, data.timeRangeLabel);
                            found = true;
                            break;
                        }
                    }
                    
                    // 提取显示的日期范围
                    const dateDisplayEl = document.querySelector('.ecom-dorami-date-picker-default-display');
                    if (dateDisplayEl) {
                        const dateDisplayText = dateDisplayEl.textContent.trim();
                        console.log('【电商数据】 抖音：提取到日期范围显示:', dateDisplayText);
                        data.dateDisplay = dateDisplayText;
                    }
                } else if (key === 'kuaishou') {
                    // 快手生意通时间范围提取
                    const timeButtons = document.querySelectorAll('.dateFilter___LCa7W .quickButton___nBWoX');
                    let found = false;
                    
                    for (const button of timeButtons) {
                        const text = button.textContent.trim();
                        if (button.id === 'quickActive') {
                            if (text === '实时') {
                                data.timeRange = 'realtime';
                                data.timeRangeLabel = '实时';
                            } else if (text === '近1天') {
                                data.timeRange = 'day';
                                data.timeRangeLabel = '今日';
                            } else if (text === '近7天') {
                                data.timeRange = 'week';
                                data.timeRangeLabel = '近7天';
                            } else if (text === '近30天') {
                                data.timeRange = 'month';
                                data.timeRangeLabel = '近30天';
                            }
                            console.log('【电商数据】 快手：提取到时间范围:', data.timeRange, data.timeRangeLabel);
                            found = true;
                            break;
                        }
                    }
                    
                    // 提取统计时间
                    const statsTimeEl = document.querySelector('.selected-daterange-promotion');
                    if (statsTimeEl) {
                        const statsTimeText = statsTimeEl.textContent.trim();
                        console.log('【电商数据】 快手：提取到统计时间:', statsTimeText);
                        data.statsTime = statsTimeText;
                    }
                } else if (key === 'xiaohongshu') {
                    // 小红书经营数据时间范围提取
                    const timeButtons = document.querySelectorAll('.time-range-selector button');
                    for (const button of timeButtons) {
                        if (button.classList.contains('active')) {
                            const text = button.textContent.trim();
                            if (text.includes('实时')) {
                                data.timeRange = 'realtime';
                                data.timeRangeLabel = '实时';
                            } else if (text.includes('今日') || text.includes('近1天')) {
                                data.timeRange = 'day';
                                data.timeRangeLabel = '今日';
                            } else if (text.includes('近7天')) {
                                data.timeRange = 'week';
                                data.timeRangeLabel = '近7天';
                            } else if (text.includes('近30天') || text.includes('月')) {
                                data.timeRange = 'month';
                                data.timeRangeLabel = '近30天';
                            }
                            console.log('【电商数据】 小红书：提取到时间范围:', data.timeRange, data.timeRangeLabel);
                            break;
                        }
                    }
                }
            }
            
            // 先提取时间范围
            extractTimeRange();
            
            // 淘宝生意参谋
            if (key === 'taobao') {
                console.log('【电商数据】 淘宝：开始提取数据...');
                
                // 尝试多种选择器提取支付金额
                let amountText = '';
                let payAmountEl = null;
                
                // 选择器列表：按优先级顺序
                const selectors = [
                    // 主选择器：使用data-onetrace-index-id
                    '[data-onetrace-index-id="payAmt"]',
                    // 备选选择器1：包含支付金额的卡片
                    '.dashboard-card:has(.card-title:contains(支付金额))',
                    // 备选选择器2：包含支付金额的卡片（兼容不同class）
                    '.metric-card:has(.metric-name:contains(支付金额))',
                    // 备选选择器3：包含支付金额的卡片（另一种结构）
                    '.data-card:has(.card-header:contains(支付金额))',
                    // 备选选择器4：直接查找包含支付金额的元素
                    '[class*="pay"]',
                    '[class*="amount"]',
                    '[class*="sales"]'
                ];
                
                // 尝试所有选择器，直到找到元素
                for (const selector of selectors) {
                    try {
                        payAmountEl = document.querySelector(selector);
                        if (payAmountEl) {
                            console.log('【电商数据】 淘宝：使用选择器找到元素:', selector);
                            break;
                        }
                    } catch (e) {
                        console.log('【电商数据】 淘宝：选择器执行出错:', selector, e.message);
                    }
                }
                
                // 如果没有找到元素，尝试手动查找包含支付金额的卡片
                if (!payAmountEl) {
                    console.log('【电商数据】 淘宝：所有选择器失败，尝试手动查找包含支付金额的卡片...');
                    
                    // 查找所有可能的卡片元素
                    const cardElements = document.querySelectorAll('.dashboard-card, .metric-card, .data-card, .card');
                    for (const card of cardElements) {
                        const cardText = card.textContent;
                        if (cardText.includes('支付金额')) {
                            payAmountEl = card;
                            console.log('【电商数据】 淘宝：手动查找找到包含支付金额的卡片');
                            break;
                        }
                    }
                }
                
                // 如果找到了支付金额相关元素
                if (payAmountEl) {
                    console.log('【电商数据】 淘宝：找到支付金额元素，开始提取金额...');
                    
                    // 尝试多种方法提取金额
                    
                    // 方法1：查找包含value的子元素
                    const valueElements = payAmountEl.querySelectorAll('.value, .smallValue, .metric-value, .card-value, .data-value');
                    if (valueElements.length > 0) {
                        console.log('【电商数据】 淘宝：找到', valueElements.length, '个包含value的元素');
                        for (const el of valueElements) {
                            const text = el.textContent.trim();
                            if (text && !text.includes('支付金额') && !text.includes('万+')) {
                                amountText = text;
                                console.log('【电商数据】 淘宝：从value元素提取到金额文本:', amountText);
                                break;
                            }
                        }
                    }
                    
                    // 方法2：如果方法1失败，查找所有包含数字的子元素
                    if (!amountText) {
                        console.log('【电商数据】 淘宝：方法1失败，尝试方法2...');
                        const allChildElements = payAmountEl.querySelectorAll('*');
                        for (const el of allChildElements) {
                            const text = el.textContent.trim();
                            if (text && /[\d,.]/.test(text) && !el.classList.contains('up-colored') && !el.classList.contains('down-colored') && 
                                !el.classList.contains('card-title') && !el.classList.contains('metric-name') && !el.classList.contains('subtitle')) {
                                amountText = text;
                                console.log('【电商数据】 淘宝：从子元素提取到金额文本:', amountText);
                                break;
                            }
                        }
                    }
                    
                    // 方法3：如果方法2失败，直接获取元素文本并提取金额
                    if (!amountText) {
                        console.log('【电商数据】 淘宝：方法2失败，尝试方法3...');
                        const elementText = payAmountEl.textContent;
                        // 从文本中提取金额
                        const textMatch = elementText.match(/([\d,.]+\s*万?)\s*元?/);
                        if (textMatch) {
                            amountText = textMatch[1];
                            console.log('【电商数据】 淘宝：从元素文本中提取到金额:', amountText);
                        }
                    }
                    
                    // 方法4：如果方法3失败，直接获取元素的innerText
                    if (!amountText) {
                        console.log('【电商数据】 淘宝：方法3失败，尝试方法4...');
                        amountText = payAmountEl.innerText;
                        console.log('【电商数据】 淘宝：直接获取元素innerText:', amountText);
                    }
                } 
                // 如果没有找到支付金额相关元素，尝试在整个页面中查找
                else {
                    console.log('【电商数据】 淘宝：未找到支付金额相关元素，尝试在整个页面中查找...');
                    
                    // 尝试多种正则表达式匹配
                    const bodyText = document.body.innerText;
                    const regexPatterns = [
                        /今日支付金额[:：]?\s*([\d,.]+\s*万?)/i,
                        /支付金额[:：]?\s*([\d,.]+\s*万?)/i,
                        /今日销售[:：]?\s*([\d,.]+\s*万?)/i,
                        /销售额[:：]?\s*([\d,.]+\s*万?)/i,
                        /实付[:：]?\s*([\d,.]+\s*万?)/i,
                        /([\d,.]+\s*万?)\s*元?\s*支付金额/i,
                        /([\d,.]+\s*万?)\s*元?\s*销售额/i
                    ];
                    
                    for (const pattern of regexPatterns) {
                        const match = bodyText.match(pattern);
                        if (match) {
                            amountText = match[1];
                            console.log('【电商数据】 淘宝：从页面文本中提取到金额:', amountText, '（使用正则：', pattern.source, '）');
                            break;
                        }
                    }
                    
                    // 最后的最后：查找页面中所有包含数字和万的元素
                    if (!amountText) {
                        console.log('【电商数据】 淘宝：所有正则匹配失败，尝试查找页面中所有包含数字的元素...');
                        const allElements = document.querySelectorAll('*');
                        for (const el of allElements) {
                            const text = el.textContent.trim();
                            if (/^[\d,.]+\s*万?$/.test(text) && text.length > 0 && text.length < 20) {
                                amountText = text;
                                console.log('【电商数据】 淘宝：从页面中直接找到金额文本:', amountText);
                                break;
                            }
                        }
                    }
                }
                
                // 如果提取到了金额文本，处理并保存
                if (amountText) {
                    console.log('【电商数据】 淘宝：最终提取到的金额文本:', amountText);
                    data.payAmountRaw = cleanAmountText(amountText);
                    data.payAmount = formatAmount(data.payAmountRaw);
                    console.log('【电商数据】 淘宝：提取到支付金额:', data.payAmountRaw, '->', data.payAmount);
                } else {
                    console.log('【电商数据】 淘宝：所有方法都未能提取到支付金额');
                }
                
                // 再次确认时间范围：检查数据卡片上的时间范围标签
                // 这是为了确保即使统计时间提取有误，也能根据卡片上的标签正确识别时间范围
                const cardTimeLabels = document.querySelectorAll('.dashboard-card .card-subtitle, .card-footer, .card-meta');
                for (const labelEl of cardTimeLabels) {
                    if (labelEl) {
                        const labelText = labelEl.textContent.trim();
                        if (labelText.includes('昨日')) {
                            // 明确显示了昨日，直接设置
                            data.timeRange = 'day';
                            data.timeRangeLabel = '昨日';
                            console.log('【电商数据】 淘宝：根据卡片标签确认时间范围为昨日');
                            break;
                        } else if (labelText.includes('实 时') || labelText.includes('实时')) {
                            // 明确显示了实时，直接设置
                            data.timeRange = 'realtime';
                            data.timeRangeLabel = '实时';
                            console.log('【电商数据】 淘宝：根据卡片标签确认时间范围为实时');
                            break;
                        } else if (labelText.includes('今日')) {
                            // 明确显示了今日，直接设置
                            data.timeRange = 'day';
                            data.timeRangeLabel = '今日';
                            console.log('【电商数据】 淘宝：根据卡片标签确认时间范围为今日');
                            break;
                        }
                    }
                }
                
                // 提取昨日金额
                const ystEl = document.querySelector('[data-onetrace-index-id="ystValue"] .value');
                if (ystEl) {
                    data.yesterdayAmount = formatAmount(cleanAmountText(ystEl.textContent));
                    console.log('【电商数据】 淘宝：提取到昨日金额:', data.yesterdayAmount);
                } else {
                    console.log('【电商数据】 淘宝：未找到昨日金额元素');
                }
            }
            
            // 小红书经营数据
            else if (key === 'xiaohongshu') {
                // 查找所有数据卡片
                const cards = document.querySelectorAll('.dc-metric-card');
                for (const card of cards) {
                    const nameEl = card.querySelector('.dc-metric-card__name');
                    // 精确匹配"支付金额"，排除"笔记支付金额"等
                    if (nameEl && nameEl.textContent.trim() === '支付金额') {
                        const valueEl = card.querySelector('.dc-metric-card__value');
                        if (valueEl) {
                            const valueText = valueEl.textContent.trim();
                            data.payAmountRaw = cleanAmountText(valueText);
                            data.payAmount = formatAmount(data.payAmountRaw);
                            console.log('【电商数据】 小红书支付金额:', valueText, '->', data.payAmount);
                        }
                        const footerEl = card.querySelector('.metric-footer');
                        if (footerEl) {
                            const footerText = footerEl.textContent;
                            const match = footerText.match(/昨日\s*([\d,.]+万?)/);
                            if (match) {
                                data.yesterdayAmount = match[1];
                            }
                        }
                        // 找到第一个精确匹配的就退出
                        break;
                    }
                }
            }
            
            // 抖音电商罗盘
            else if (key === 'douyin') {
                console.log('【电商数据】 开始提取抖音数据...');
                // 查找包含"用户支付金额"的数据卡片
                const cards = document.querySelectorAll('.ecom-dorami-data-card-wrapper-right');
                console.log(`【电商数据】 找到 ${cards.length} 个数据卡片`);
                
                for (const card of cards) {
                    const titleEl = card.querySelector('.ecom-dorami-data-card-title-content');
                    if (titleEl) {
                        const titleText = titleEl.textContent.trim();
                        console.log(`【电商数据】 检查卡片标题: "${titleText}"`);
                        // 支持"用户支付金额"和"支付金额"两种标题
                        if (titleText.includes('支付金额')) {
                            console.log('【电商数据】 找到支付金额卡片，开始提取金额...');
                            
                            // 查找金额值 - 使用更直接的选择器
                            const amountDiv = card.querySelector('.ecom-dorami-data-card-content-text div[style*="display: flex"]');
                            if (amountDiv) {
                                const amountText = amountDiv.textContent.trim();
                                console.log(`【电商数据】 提取到原始文本: "${amountText}"`);
                                data.payAmountRaw = cleanAmountText(amountText);
                                data.payAmount = formatAmount(data.payAmountRaw);
                                console.log(`【电商数据】 抖音支付金额提取成功: ${amountText} -> ${data.payAmountRaw} -> ${data.payAmount}`);
                            } else {
                                // 备用方法：遍历所有子元素查找包含¥的文本
                                const contentWrapper = card.querySelector('.ecom-dorami-data-card-content-text');
                                if (contentWrapper) {
                                    const allElements = contentWrapper.querySelectorAll('*');
                                    for (const el of allElements) {
                                        const text = el.textContent.trim();
                                        if (text.includes('¥')) {
                                            console.log(`【电商数据】 备用方法提取到金额文本: "${text}"`);
                                            data.payAmountRaw = cleanAmountText(text);
                                            data.payAmount = formatAmount(data.payAmountRaw);
                                            console.log(`【电商数据】 抖音支付金额（备用）提取成功: ${text} -> ${data.payAmountRaw} -> ${data.payAmount}`);
                                            break;
                                        }
                                    }
                                }
                            }
                            
                            // 查找昨日金额
                            const ystEl = card.querySelector('.ecom-dorami-data-card-extra-item-content div');
                            if (ystEl) {
                                const ystText = ystEl.textContent.trim();
                                data.yesterdayAmount = formatAmount(cleanAmountText(ystText));
                                console.log(`【电商数据】 抖音昨日金额: ${ystText} -> ${data.yesterdayAmount}`);
                            }
                            break; // 找到后退出循环
                        }
                    }
                }
                
                // 如果还是没有找到数据，输出调试信息
                if (!data.payAmountRaw) {
                    console.warn('【电商数据】 抖音：未能提取到支付金额数据');
                    console.log('【电商数据】 页面中的所有卡片:', document.querySelectorAll('.ecom-dorami-data-card-wrapper-right').length);
                    // 输出页面结构便于调试
                    const allCardContents = document.querySelectorAll('.ecom-dorami-data-card-content-text');
                    allCardContents.forEach((content, index) => {
                        console.log(`【电商数据】 卡片 ${index} 内容:`, content.innerHTML);
                    });
                }
            }
            
            // 快手生意通
            else if (key === 'kuaishou') {
                console.log('【电商数据】 开始提取快手数据...');
                
                // 方法1：查找所有卡片容器（优先使用）
                let cards = document.querySelectorAll('.cardItemContain___HzDwb');
                console.log(`【电商数据】 快手：方法1找到 ${cards.length} 个卡片`);
                
                // 方法2：如果方法1没找到，尝试查找 overview-card-slim 容器
                if (cards.length === 0) {
                    const overviewCards = document.querySelectorAll('.overview-card-slim');
                    console.log(`【电商数据】 快手：方法2找到 ${overviewCards.length} 个 overview-card-slim 容器`);
                    
                    // 从 overview-card-slim 中查找 cardItemContain
                    for (const overviewCard of overviewCards) {
                        const card = overviewCard.querySelector('.cardItemContain___HzDwb');
                        if (card) {
                            cards = [card];
                            console.log('【电商数据】 快手：从 overview-card-slim 中找到卡片');
                            break;
                        }
                    }
                }
                
                console.log(`【电商数据】 快手：最终找到 ${cards.length} 个卡片`);
                
                for (const card of cards) {
                    // 查找标题，匹配"成交金额" - 使用多种选择器
                    const titleSelectors = [
                        '.title____zWQA',
                        '.kpro-data-indicator-explanation .title____zWQA',
                        '.indicatorTitle___nOA60 .title____zWQA',
                        '[class*="title"]'
                    ];
                    
                    let titleEl = null;
                    for (const selector of titleSelectors) {
                        titleEl = card.querySelector(selector);
                    if (titleEl) {
                        const titleText = titleEl.textContent.trim();
                            if (titleText.includes('成交金额')) {
                                break;
                            }
                            titleEl = null; // 如果标题不匹配，继续查找
                        }
                    }
                    
                    if (titleEl) {
                        const titleText = titleEl.textContent.trim();
                        console.log(`【电商数据】 快手：检查卡片标题: "${titleText}"`);
                        
                        if (titleText.includes('成交金额')) {
                            console.log('【电商数据】 快手：找到成交金额卡片，开始提取金额...');
                            
                            // 方法1：查找带有 _value 类的元素（优先）
                            let valueEl = card.querySelector('.value___rslZ0._value, .value___rslZ0.value_LARGE___GOaup._value');
                            
                            // 方法2：如果方法1没找到，查找所有 value___rslZ0 元素
                            if (!valueEl) {
                                valueEl = card.querySelector('.value___rslZ0');
                            }
                            
                            // 方法3：如果还是没找到，查找包含数字的 value 元素
                            if (!valueEl) {
                                const allValueEls = card.querySelectorAll('[class*="value"]');
                                for (const el of allValueEls) {
                                    const text = el.textContent.trim();
                                    if (text && /^\d+/.test(text)) {
                                        valueEl = el;
                                        console.log('【电商数据】 快手：方法3找到金额元素:', text);
                                        break;
                                    }
                                }
                            }
                            
                            if (valueEl) {
                                const value = valueEl.textContent.trim();
                                console.log(`【电商数据】 快手：提取到原始金额文本: "${value}"`);
                                
                                if (value && value !== '-' && value !== '--') {
                                    // 获取前缀（¥符号）
                                    const prefixEl = card.querySelector('.prefix____AuoG, [class*="prefix"]');
                                    const prefix = prefixEl ? prefixEl.textContent.trim() : '';
                                    
                                    // 获取后缀（单位：万/亿等）
                                    const suffixEl = card.querySelector('.suffix___pooJR, [class*="suffix"]');
                                    const suffix = suffixEl ? suffixEl.textContent.trim() : '';
                                    
                                    // 组合完整的金额文本：前缀 + 数值 + 后缀
                                    const fullValue = prefix + value + suffix;
                                    console.log(`【电商数据】 快手：完整金额文本: "${fullValue}" (前缀: "${prefix}", 数值: "${value}", 后缀: "${suffix}")`);
                                    
                                    data.payAmountRaw = cleanAmountText(fullValue);
                                    data.payAmount = formatAmount(data.payAmountRaw);
                                    console.log('【电商数据】 快手成交金额提取成功:', fullValue, '->', data.payAmountRaw, '->', data.payAmount);
                                    break; // 找到后退出循环
                                } else {
                                    console.warn('【电商数据】 快手：金额值为空或无效:', value);
                                }
                            } else {
                                console.warn('【电商数据】 快手：未找到金额元素，尝试备用方法...');
                                
                                // 备用方法：遍历所有子元素查找包含数字的文本
                                const allElements = card.querySelectorAll('*');
                                for (const el of allElements) {
                                    const text = el.textContent.trim();
                                    if (text && /^\d+/.test(text) && text.length >= 1) {
                                        // 获取前缀（¥符号）
                                        const prefixEl = card.querySelector('.prefix____AuoG, [class*="prefix"]');
                                        const prefix = prefixEl ? prefixEl.textContent.trim() : '';
                                        
                                        // 获取后缀（单位：万/亿等）
                                        const suffixEl = card.querySelector('.suffix___pooJR, [class*="suffix"]');
                                        const suffix = suffixEl ? suffixEl.textContent.trim() : '';
                                        
                                        // 组合完整的金额文本：前缀 + 数值 + 后缀
                                        const fullValue = prefix + text + suffix;
                                        console.log(`【电商数据】 快手：备用方法完整金额文本: "${fullValue}" (前缀: "${prefix}", 数值: "${text}", 后缀: "${suffix}")`);
                                        
                                        data.payAmountRaw = cleanAmountText(fullValue);
                                        data.payAmount = formatAmount(data.payAmountRaw);
                                        console.log('【电商数据】 快手成交金额（备用）提取成功:', fullValue, '->', data.payAmountRaw, '->', data.payAmount);
                                        break;
                                    }
                                }
                            }
                        }
                    } else {
                        console.log('【电商数据】 快手：卡片中未找到标题元素');
                    }
                }
                
                // 如果还是没有找到数据，输出详细的调试信息
                if (!data.payAmountRaw) {
                    console.warn('【电商数据】 快手：未能提取到成交金额数据');
                    console.warn('【电商数据】 快手：页面中的卡片数量:', document.querySelectorAll('.cardItemContain___HzDwb').length);
                    console.warn('【电商数据】 快手：页面中的 overview-card-slim 数量:', document.querySelectorAll('.overview-card-slim').length);
                    
                    // 输出所有可能的金额元素
                    const allValueElements = document.querySelectorAll('[class*="value"]');
                    console.warn('【电商数据】 快手：页面中所有包含 value 的元素:', allValueElements.length);
                    if (allValueElements.length > 0) {
                        allValueElements.forEach((el, index) => {
                            if (index < 5) { // 只输出前5个
                                console.warn(`【电商数据】 快手：value元素${index + 1}:`, el.className, '->', el.textContent.trim());
                            }
                        });
                    }
                }
            }
            
        } catch (error) {
            console.warn('【电商数据】 数据提取失败:', error);
        }
        
        return data;
    }
    
    // 保存数据到存储
async function saveData(data) {
    try {
        // 检查chrome.storage是否可用
        if (!chrome || !chrome.storage || !chrome.storage.local) {
            console.error('【电商数据】 chrome.storage.local 不可用，可能是扩展上下文已失效');
            return;
        }
        
        // 读取现有数据
        const result = await chrome.storage.local.get(STORAGE_KEY);
        const allData = result[STORAGE_KEY] || {};
        
        // 检查数据是否真正变化
        const existingData = allData[data.platform];
        const hasChanged = !existingData || 
                          existingData.payAmountRaw !== data.payAmountRaw ||
                          existingData.payAmount !== data.payAmount;
        
        if (!hasChanged) {
            console.log(`【电商数据】 ${data.name}数据未变化，跳过保存:`, data.payAmount);
            return; // 数据未变化，跳过保存和通知
        }
        
        // 更新对应平台的数据
        allData[data.platform] = data;
        
        // 保存
        await chrome.storage.local.set({ [STORAGE_KEY]: allData });
        
        console.log(`【电商数据】 ${data.name}数据已保存:`, data);
        
        // 通知 popup 刷新（如果打开的话）
        try {
            chrome.runtime.sendMessage({
                type: 'ECOMMERCE_DATA_UPDATED',
                platform: data.platform,
                data: data
            }).catch(() => {
                // popup 未打开时会报错，忽略
            });
        } catch (e) {
            // popup 未打开时会报错，忽略
        }
        
    } catch (error) {
        console.error('【电商数据】 保存失败:', error);
        // 如果是扩展上下文失效错误，记录但不抛出
        if (error.message && error.message.includes('Extension context invalidated')) {
            console.log('【电商数据】 扩展上下文已失效，跳过保存');
        }
    }
}
    
    // 主函数：抓取并保存数据
async function fetchAndSaveData() {
    const platform = getCurrentPlatform();
    if (!platform) {
        return;
    }
    
    // 快速检查开关状态（使用缓存）
    if (!checkSalesRecordsEnabledSync()) {
        console.log('【电商数据】显示销售金额查询:功能关闭了，请在自获取销售数据开启');
        return;
    }
    
    // ========== 多标签页锁检查 ==========
    // 先检查锁状态，获取页面数量信息（性能监控）
    const lockStatus = await performanceLog('锁状态检查', () => checkLockStatus());
    
    // 先尝试获取锁（原子操作，确保只有一个标签页能获取）（性能监控）
    const lockAcquired = await performanceLog('获取内容脚本锁', () => acquireContentLock());
    
    if (!lockAcquired) {
        // 无法获取锁，说明其他标签页正在执行
        // 显示提示信息（多个页面时）
        const totalCount = lockStatus.activeTabCount + 1; // 包括当前页面
        showLockMessage(totalCount, lockStatus.executingTabUrl, false);
        return;
    }
    
    // 成功获取锁，当前标签页可以执行
    try {
        // 注册当前标签页为活跃标签页（标记当前标签页开始执行）（性能监控）
        await performanceLog('注册活跃标签页', () => registerActiveTab());
        
        // 再次检查是否有 background.js 正在执行（优先级更高）（性能监控）
        const bgLock = await performanceLog('检查background.js锁', async () => {
            const lockResult = await chrome.storage.local.get(LOCK_KEY);
            return lockResult[LOCK_KEY];
        });
        if (bgLock) {
            const lockAge = Date.now() - bgLock.timestamp;
            if (lockAge < LOCK_TIMEOUT) {
                // background.js 正在执行，释放当前锁并跳过
                await releaseContentLock();
                const totalCount = lockStatus.activeTabCount + 1; // 包括当前页面
                showLockMessage(totalCount, '自动获取功能', false);
                return;
            }
        }
        
        // 重新检查页面数量（因为当前页面已经注册）（性能监控）
        const finalLockStatus = await performanceLog('最终锁状态检查', () => checkLockStatus());
        const totalCount = finalLockStatus.activeTabCount + 1; // 包括当前页面
        
        if (totalCount === 1) {
            // 只有1个页面，显示首次打开提示
            showLockMessage(1, null, true);
        } else {
            // 多个页面，显示检测到多个页面的提示
            const currentTabUrl = window.location.href;
            showLockMessage(totalCount, currentTabUrl, false);
        }
        
        console.log('【电商数据】 开始获取数据...');
    
        // 提取数据（性能监控）
        const data = await performanceLog('数据提取', () => extractData(platform));
        
        // 如果成功获取到数据，保存（性能监控）
    if (data && (data.payAmount || data.payAmountRaw)) {
            await performanceLog('保存数据', () => saveData(data));
        }
        
        console.log('【电商数据】 数据获取完成');
    } finally {
        // 数据获取完成后，延迟释放锁（给其他标签页时间检测）
        setTimeout(async () => {
            await releaseContentLock();
        }, 3000); // 延迟3秒释放，确保数据已保存
    }
}

// ========== 防抖定时器 ==========
let fetchDebounceTimer = null;
const FETCH_DEBOUNCE_DELAY = 3000; // 3秒防抖延迟

// 启动MutationObserver监听DOM变化
function setupMutationObserver() {
    const platform = getCurrentPlatform();
    if (!platform) {
        return;
    }
    
    // 针对不同平台设置不同的观察目标
    let targetElements = [];
    
    if (platform.key === 'taobao') {
        // 淘宝生意参谋：观察整个dashboard区域
        const dashboard = document.querySelector('.dashboard');
        if (dashboard) targetElements.push(dashboard);
    } else if (platform.key === 'xiaohongshu') {
        // 小红书：观察数据卡片容器
        const container = document.querySelector('.dc-metric-list');
        if (container) targetElements.push(container);
    } else if (platform.key === 'douyin') {
        // 抖音：观察数据卡片容器
        const container = document.querySelector('.ecom-dorami-data-card-wrapper-right');
        if (container) targetElements.push(container);
    } else if (platform.key === 'kuaishou') {
        // 快手：观察卡片容器
        const container = document.querySelector('.cardItemContain___HzDwb');
        if (container) targetElements.push(container);
    }
    
    // 如果没有找到特定元素，观察整个body
    if (targetElements.length === 0) {
        targetElements.push(document.body);
    }
    
    // 创建观察器实例（添加防抖机制）
    const observer = new MutationObserver((mutations) => {
        // 检测是否有相关变化
        let hasRelevantChange = false;
        
        for (const mutation of mutations) {
            if (mutation.type === 'childList' || mutation.type === 'characterData' || mutation.type === 'attributes') {
                hasRelevantChange = true;
                break;
            }
        }
        
        if (hasRelevantChange) {
            // 检查开关状态
            if (!checkSalesRecordsEnabledSync()) {
                return; // 功能关闭，不执行
            }
            
            // 清除之前的防抖定时器
            if (fetchDebounceTimer) {
                clearTimeout(fetchDebounceTimer);
                fetchDebounceTimer = null;
            }
            
            // 防抖执行：延迟执行数据获取，避免频繁触发
            fetchDebounceTimer = setTimeout(() => {
                fetchDebounceTimer = null;
                console.log(`【电商数据】 ${platform.config.name}页面有变化，尝试获取数据...`);
            fetchAndSaveData();
            }, FETCH_DEBOUNCE_DELAY);
        }
    });
    
    // 配置观察选项
    const config = {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true
    };
    
    // 启动观察
    targetElements.forEach(target => {
        observer.observe(target, config);
        console.log(`【电商数据】 已启动${platform.config.name}页面变化监听（防抖延迟：${FETCH_DEBOUNCE_DELAY}ms）`);
    });
    
    // 返回观察器实例，以便在需要时停止观察
    return observer;
}
    
// ========== 定时器管理 ==========
let pollInterval = null; // 轮询定时器
let initTimeout = null; // 初始化延迟定时器
let visibilityTimeout = null; // 可见性变化延迟定时器
let mutationObserver = null; // MutationObserver 实例

// 清理所有定时器和监听器
function cleanupTimers() {
    // 清理防抖定时器
    if (fetchDebounceTimer) {
        clearTimeout(fetchDebounceTimer);
        fetchDebounceTimer = null;
    }
    
    // 清理轮询定时器
    if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
    }
    
    // 清理初始化延迟定时器
    if (initTimeout) {
        clearTimeout(initTimeout);
        initTimeout = null;
    }
    
    // 清理可见性变化定时器
    if (visibilityTimeout) {
        clearTimeout(visibilityTimeout);
        visibilityTimeout = null;
    }
    
    // 断开 MutationObserver
    if (mutationObserver) {
        mutationObserver.disconnect();
        mutationObserver = null;
    }
    
    console.log('【电商数据】 已清理所有定时器和监听器');
}
    
// 延迟执行，等待页面加载完成
function init() {
    const url = window.location.href;
    console.log('【电商数据】 初始化检查，当前URL:', url);
    
    const platform = getCurrentPlatform();
    if (!platform) {
        console.log('【电商数据】 未检测到支持的平台页面，跳过初始化');
        return;
    }
    
    console.log(`【电商数据】 检测到${platform.config.name}数据页面，初始化数据获取机制...`);
    
    // 检查开关状态
    if (!checkSalesRecordsEnabledSync()) {
        console.log('【电商数据】显示销售金额查询:功能关闭了，请在自获取销售数据开启');
        return;
    }
    
    // 页面加载后延迟3秒开始抓取（等待动态内容加载）
    initTimeout = setTimeout(() => {
        initTimeout = null;
        // 再次检查开关状态
        if (!checkSalesRecordsEnabledSync()) {
            console.log('【电商数据】显示销售金额查询:功能关闭了，请在自获取销售数据开启');
            return;
        }
        fetchAndSaveData();
        // 启动MutationObserver监听
        mutationObserver = setupMutationObserver();
    }, 3000);
    
    // 保留每分钟轮询作为 fallback
    pollInterval = setInterval(() => {
        if (checkSalesRecordsEnabledSync()) {
            fetchAndSaveData();
        }
    }, 60000);
    
    // 监听页面可见性变化，切换回来时刷新数据
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && checkSalesRecordsEnabledSync()) {
            // 清理之前的定时器
            if (visibilityTimeout) {
                clearTimeout(visibilityTimeout);
            }
            visibilityTimeout = setTimeout(() => {
                visibilityTimeout = null;
                fetchAndSaveData();
            }, 1000);
        }
    });
    
    // ========== 优化：页面卸载时清理所有定时器 ==========
    window.addEventListener('beforeunload', cleanupTimers);
}
    
    // 监听来自 background.js 的消息
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            if (message.type === 'CHECK_DATA_LOADED') {
                const platform = getCurrentPlatform();
                if (!platform) {
                    sendResponse({ dataLoaded: false });
                    return;
                }
                
                // 检查页面中是否已有数据（通过检查关键元素是否存在）
                let dataLoaded = false;
                
                try {
                    if (platform.key === 'taobao') {
                        // 淘宝：检查支付金额元素是否存在
                        const payAmountEl = document.querySelector('[data-onetrace-index-id="payAmt"]');
                        dataLoaded = !!payAmountEl;
                    } else if (platform.key === 'xiaohongshu') {
                        // 小红书：检查数据卡片是否存在
                        const cards = document.querySelectorAll('.dc-metric-card');
                        dataLoaded = cards.length > 0;
                    } else if (platform.key === 'douyin') {
                        // 抖音：检查数据卡片是否存在
                        const cards = document.querySelectorAll('.ecom-dorami-data-card-wrapper-right');
                        dataLoaded = cards.length > 0;
                    } else if (platform.key === 'kuaishou') {
                        // 快手：检查卡片是否存在
                        const cards = document.querySelectorAll('.cardItemContain___HzDwb');
                        dataLoaded = cards.length > 0;
                    }
                } catch (e) {
                    console.error('【电商数据】 检查数据加载状态失败:', e);
                }
                
                sendResponse({ dataLoaded: dataLoaded });
                return true; // 保持消息通道开放以支持异步响应
        }
    });
}
    
    // 页面加载完成后执行
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    
})();

