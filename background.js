try {
    importScripts('parsing-rules.js');
    importScripts('smart-jumper.js');
} catch (e) {
    console.error('Failed to import scripts', e);
}

// 初始化右键菜单
function initContextMenu() {
    chrome.storage.sync.get('pluginSettings', (result) => {
        const settings = result.pluginSettings || {};
        updateContextMenu(settings);
    });
}

// 更新右键菜单状态
function updateContextMenu(settings) {
    // 兼容旧的设置键值，优先使用新的 smart-jump-enabled
    let enabled = true;
    if (settings['smart-jump-enabled'] !== undefined) {
        enabled = settings['smart-jump-enabled'];
    } else {
        enabled = settings['context-menu-enabled'] !== false;
    }
    
    if (enabled) {
        chrome.contextMenus.create({
            id: "ali-tool-smart-jump",
            title: "阿里巴巴工具智能跳转",
            contexts: ["selection"]
        }, () => {
            if (chrome.runtime.lastError) {
                // 忽略重复创建的错误
            }
        });
    } else {
        chrome.contextMenus.remove("ali-tool-smart-jump", () => {
            if (chrome.runtime.lastError) {
                // 忽略菜单不存在的错误
            }
        });
    }
}

chrome.runtime.onInstalled.addListener(() => {
    initContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
    initContextMenu();
});

// 监听设置变化
chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync' && changes.pluginSettings) {
        const settings = changes.pluginSettings.newValue || {};
        updateContextMenu(settings);
    }
});

// 监听标签页关闭事件，当持有锁的标签页关闭时自动释放锁
chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
    try {
        // 检查是否有 content script 锁
        const lockResult = await chrome.storage.local.get('ecommerce-data-content-lock');
        const contentLock = lockResult['ecommerce-data-content-lock'];
        
        if (contentLock && contentLock.tabId === tabId) {
            // 持有锁的标签页已关闭，释放锁
            await chrome.storage.local.remove('ecommerce-data-content-lock');
            console.log(`【电商数据】 标签页 ${tabId} 已关闭，已释放 content script 锁`);
        }
        
        // 清理活跃标签页记录
        const tabsResult = await chrome.storage.local.get('ecommerce-data-active-tabs');
        const activeTabs = tabsResult['ecommerce-data-active-tabs'] || {};
        if (activeTabs[tabId]) {
            delete activeTabs[tabId];
            await chrome.storage.local.set({ 'ecommerce-data-active-tabs': activeTabs });
        }
    } catch (error) {
        console.error('【电商数据】 处理标签页关闭事件失败:', error);
    }
});

// 处理右键菜单点击
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === "ali-tool-smart-jump") {
        const text = info.selectionText;
        if (typeof SmartJumper !== 'undefined') {
            const actions = SmartJumper.getActions(text);
            if (actions.length > 0) {
                // 优先跳转到识别出的平台
                chrome.tabs.create({ url: actions[0].url });
            } else {
                // 无匹配动作，默认搜索
                chrome.tabs.create({ url: `https://s.1688.com/selloffer/offer_search.htm?keywords=${encodeURIComponent(text)}` });
            }
        }
    }
});

// 监听来自 content script 的消息，更新右键菜单标题
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'UPDATE_CONTEXT_MENU') {
        const { text, actions } = request;
        let title = "老范工具智能跳转";
        
        if (actions && actions.length > 0) {
            // 取第一个动作作为主标题
            const firstAction = actions[0];
            
            if (firstAction.platform === 'web' && firstAction.title === '打开链接') {
                 title = `打开链接: ${text}`;
            } else {
                 const platformName = firstAction.title.replace('打开 ', '').replace('搜索', '');
                 title = `跳转“${text}”到 ${platformName}`;
            }
        }

        chrome.contextMenus.update("ali-tool-smart-jump", {
            title: title
        }, () => {
            if (chrome.runtime.lastError) {
                // 忽略可能的错误
            }
        });
    }
});
