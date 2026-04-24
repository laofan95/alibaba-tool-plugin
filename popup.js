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

// 显示剪切板内容提示
function showClipboardHint(type) {
    const searchContainer = document.querySelector('.search-container');
    if (!searchContainer) return;

    // 移除已存在的提示
    const existingHint = document.getElementById('clipboard-hint');
    if (existingHint) existingHint.remove();

    const hint = document.createElement('div');
    hint.id = 'clipboard-hint';
    hint.title = "如不需要自动粘贴的功能 可以关闭自动识别剪切板开关";
    // 初始状态：高度为0，透明，无边距，实现平滑展开
    hint.style.cssText = `
        font-size: 12px;
        color: rgba(0, 0, 0, 0.85);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: #fffbe6;
        border: 0px solid #ffe58f;
        border-radius: 4px;
        box-sizing: border-box;
        width: 100%;
        box-shadow: 0 1px 2px rgba(0,0,0,0.05);
        overflow: hidden;
        opacity: 0;
        max-height: 0;
        margin-bottom: 0;
        padding: 0 12px;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        cursor: help;
    `;
    
    // 图标 SVG (实心橙色圆圈+白色感叹号)
    const iconSvg = `
    <svg viewBox="64 64 896 896" focusable="false" data-icon="exclamation-circle" width="14px" height="14px" fill="#faad14" aria-hidden="true" style="min-width: 14px;">
        <path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm-32 232c0-4.4 3.6-8 8-8h48c4.4 0 8 3.6 8 8v272c0 4.4-3.6 8-8 8h-48c-4.4 0-8-3.6-8-8V296zm32 440a48.01 48.01 0 0 1 0-96 48.01 48.01 0 0 1 0 96z"></path>
    </svg>`;

    hint.innerHTML = `
        <div style="display: flex; align-items: center; gap: 6px; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${iconSvg}
            <span>自动检测到剪贴板${type}内容，已自动粘贴</span>
        </div>
        <span id="clipboard-hint-close" style="color: #1890ff; cursor: pointer; white-space: nowrap; margin-left: 4px;">我知道了</span>
    `;
    
    // 插入到搜索框之前
    searchContainer.parentNode.insertBefore(hint, searchContainer);

    // 强制重绘，确保过渡动画生效
    hint.offsetHeight;

    // 展开状态
    hint.style.opacity = '1';
    hint.style.maxHeight = '40px'; // 足够容纳一行内容
    hint.style.marginBottom = '8px';
    hint.style.padding = '6px 12px';
    hint.style.borderWidth = '1px';

    // 点击"我知道了"关闭
    const closeBtn = hint.querySelector('#clipboard-hint-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            hint.style.opacity = '0';
            hint.style.maxHeight = '0';
            hint.style.marginBottom = '0';
            hint.style.padding = '0 12px';
            hint.style.borderWidth = '0';
            setTimeout(() => hint.remove(), 300);
        });
    }
}

// 猜测内容类型
function guessContentType(text) {
    if (!text) return '内容';
    
    // 尝试使用 PlatformParser 解析
    if (typeof PlatformParser !== 'undefined') {
        const result = PlatformParser.parse(text);
        if (result && result.name) {
            return result.name; // 例如：1688订单、淘宝商品
        }
    }
    
    // 简单的姓名检测 (2-4个中文字符)
    if (/^[\u4e00-\u9fa5]{2,4}$/.test(text.trim())) {
        return '姓名';
    }
    
    // 纯数字
    if (/^\d+$/.test(text.trim())) {
        if (text.trim().length >= 16) return '订单号';
        return '数字';
    }
    
    return '内容';
}

// 自动检查剪切板并粘贴
async function checkClipboardAndPaste() {
    try {
        const searchInput = document.getElementById('unified-search');
        if (!searchInput) return;

        // 1. 优先尝试检测并识别剪切板中的图片 (OCR)
        // 自动模式下，倒计时统一为 3 秒
        if (window.detectAndOCRImage) {
            const ocrText = await window.detectAndOCRImage(3);
            if (ocrText) {
                // 如果识别到文字，填入输入框
                searchInput.value = ocrText;
                searchInput.focus();
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                
                // 显示提示 (尝试猜测 OCR 内容类型)
                const type = guessContentType(ocrText);
                
                // 检查提示显示限制
                chrome.storage.sync.get(['pluginSettings', 'clipboardHintCount'], (result) => {
                    const settings = result.pluginSettings || {};
                    const count = result.clipboardHintCount || 0;
                    const alwaysShow = settings['always-show-clipboard-hint'];
                    
                    if (alwaysShow || count < 3) {
                        showClipboardHint(type === '内容' ? '图片内容' : type);
                        
                        // 如果不是总是显示，则计数加1
                        if (!alwaysShow) {
                            chrome.storage.sync.set({ clipboardHintCount: count + 1 });
                        }
                    }
                });
                return;
            }
        }

        // 2. 如果没有图片，尝试读取文本
        if (navigator.clipboard && navigator.clipboard.readText) {
            const text = await navigator.clipboard.readText();
            if (text && text.trim()) {
                searchInput.value = text.trim();
                searchInput.focus();
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                // 注意：不自动搜索，只粘贴
                
                // 显示提示
                const type = guessContentType(text.trim());
                
                // 检查提示显示限制
                chrome.storage.sync.get(['pluginSettings', 'clipboardHintCount'], (result) => {
                    const settings = result.pluginSettings || {};
                    const count = result.clipboardHintCount || 0;
                    const alwaysShow = settings['always-show-clipboard-hint'];
                    
                    if (alwaysShow || count < 3) {
                        showClipboardHint(type);
                        
                        // 如果不是总是显示，则计数加1
                        if (!alwaysShow) {
                            chrome.storage.sync.set({ clipboardHintCount: count + 1 });
                        }
                    }
                });
            }
        }
    } catch (e) {
        console.log('自动粘贴剪切板失败:', e);
        // 静默失败，不打扰用户
    }
}

// 初始化开关状态
function initSettings() {
    PerformanceMonitor.logSync('Popup设置初始化', () => {
        // 使用默认设置立即更新UI，避免阻塞
        const defaultSettings = {
            // 默认开启所有功能
            'profit-calculator': true,
            'data-downloader': true,
            'one-click-copy': true,
            'copy-title': true,
            'copy-attributes': true,
            'copy-colors': true,
            'copy-sizes': true,
            'batch-copy': true,
            'link-cleaner': true,
            'auto-copy-on-jump': true,
            'show-order-jump-toast': true, // 订单跳转提示
            'show-product-jump-toast': true, // 商品跳转提示
            'merchant-code-jumper': true,
            'auto-paste-clipboard': false, // 默认关闭自动粘贴
            'always-show-clipboard-hint': false, // 默认不总是显示提示（即显示3次后隐藏）
            'smart-jump-enabled': true,
            'smart-jump-match-only': false, // 默认关闭，显示所有
            'smart-jump-hover-enabled': false // 默认关闭悬停模式
        };
        
        // 立即使用默认设置更新UI
        Object.keys(defaultSettings).forEach(key => {
            const checkbox = document.getElementById(key);
            if (checkbox) {
                checkbox.checked = defaultSettings[key];
            }
        });
        
        // 异步从本地存储加载实际设置，不阻塞UI
        chrome.storage.sync.get('pluginSettings', (result) => {
            PerformanceMonitor.logSync('加载Popup设置', () => {
                const actualSettings = result.pluginSettings || defaultSettings;
                
                // 更新开关状态
                Object.keys(actualSettings).forEach(key => {
                    const checkbox = document.getElementById(key);
                    if (checkbox) {
                        checkbox.checked = actualSettings[key];
                    }
                });
                
                // 保存设置（如果是默认设置则不需要保存）
                if (JSON.stringify(actualSettings) !== JSON.stringify(defaultSettings)) {
                    saveSettings(actualSettings);
                }

                // 检查是否开启自动粘贴
                if (actualSettings['auto-paste-clipboard']) {
                    // 延迟执行确保页面加载完成
                    setTimeout(checkClipboardAndPaste, 200);
                }
            }, { category: 'Popup设置' });
        });
        
        // 加载 OCR 引擎设置
        chrome.storage.sync.get(['ocrEngine', 'umiocrEnabled', 'umiOcrHost', 'umiOcrPort', 'ocrCountdownDuration'], (result) => {
            const umiocrEnabledCheckbox = document.getElementById('umiocr-enabled');
            const umiocrHostInput = document.getElementById('umiocr-host-input');
            const umiocrPortInput = document.getElementById('umiocr-port-input');
            const ocrCountdownInput = document.getElementById('ocr-countdown-input');
            
            // 兼容旧设置：如果存在 ocrEngine，转换为 umiocrEnabled
            if (result.ocrEngine) {
                const enabled = result.ocrEngine === 'umiocr';
                chrome.storage.sync.set({ umiocrEnabled: enabled, ocrEngine: null });
                if (umiocrEnabledCheckbox) {
                    umiocrEnabledCheckbox.checked = enabled;
                }
            } else if (umiocrEnabledCheckbox) {
                umiocrEnabledCheckbox.checked = result.umiocrEnabled || false;
            }
            
            if (umiocrHostInput) {
                umiocrHostInput.value = result.umiOcrHost || '127.0.0.1';
            }
            
            if (umiocrPortInput) {
                umiocrPortInput.value = result.umiOcrPort || 1224;
            }

            if (ocrCountdownInput) {
                ocrCountdownInput.value = result.ocrCountdownDuration || 3;
            }
        });
    }, { category: 'Popup设置' });
}

// 保存设置到本地存储
function saveSettings(settings) {
    chrome.storage.sync.set({ 'pluginSettings': settings });
}

// 切换 Umi-OCR 设置面板显示（悬停显示）
function setupUmiOCRSettingsHover() {
    const umiocrCheckbox = document.getElementById('umiocr-enabled');
    const settingsPanel = document.getElementById('umiocr-settings');
    
    if (!umiocrCheckbox || !settingsPanel) return;
    
    // 找到包含该 checkbox 的 feature-card-item
    const umiocrItem = umiocrCheckbox.closest('.feature-card-item');
    if (!umiocrItem) return;
    
    let hideTimeout = null;
    let testTimeout = null;
    
    // 自动测试连接
    const autoTestConnection = async () => {
        // 清除之前的测试
        if (testTimeout) {
            clearTimeout(testTimeout);
        }
        
        // 延迟100ms后测试，避免频繁测试
        testTimeout = setTimeout(async () => {
            const umiocrHostInput = document.getElementById('umiocr-host-input');
            const umiocrPortInput = document.getElementById('umiocr-port-input');
            const umiocrStatus = document.getElementById('umiocr-status');
            
            if (!umiocrHostInput || !umiocrPortInput || !umiocrStatus) return;
            
            const host = umiocrHostInput.value || '127.0.0.1';
            const port = parseInt(umiocrPortInput.value) || 1224;
            
            // 保存主机和端口设置
            chrome.storage.sync.set({
                umiOcrHost: host,
                umiOcrPort: port
            });
            
            umiocrStatus.textContent = '检测中...';
            umiocrStatus.style.color = '#666';
            
            try {
                const isAvailable = await window.checkUmiOCRService(host, port);
                if (isAvailable) {
                    umiocrStatus.textContent = '连接成功';
                    umiocrStatus.style.color = '#4ade80';
                } else {
                    umiocrStatus.textContent = '连接失败';
                    umiocrStatus.style.color = '#ff6b6b';
                }
            } catch (error) {
                umiocrStatus.textContent = '连接失败';
                umiocrStatus.style.color = '#ff6b6b';
            }
        }, 100);
    };
    
    // 监听输入框变化，保存设置并测试连接
    const umiocrHostInput = document.getElementById('umiocr-host-input');
    const umiocrPortInput = document.getElementById('umiocr-port-input');
    const ocrCountdownInput = document.getElementById('ocr-countdown-input');
    
    if (umiocrHostInput) {
        umiocrHostInput.addEventListener('input', autoTestConnection);
    }
    
    if (umiocrPortInput) {
        umiocrPortInput.addEventListener('input', autoTestConnection);
    }

    if (ocrCountdownInput) {
        ocrCountdownInput.addEventListener('input', (e) => {
            const val = parseInt(e.target.value) || 3;
            chrome.storage.sync.set({ ocrCountdownDuration: val });
        });
    }

    const showPanel = () => {
        if (hideTimeout) {
            clearTimeout(hideTimeout);
            hideTimeout = null;
        }
        settingsPanel.style.display = 'block';
        // 显示面板时自动测试连接
        autoTestConnection();
    };
    
    const hidePanel = () => {
        hideTimeout = setTimeout(() => {
            settingsPanel.style.display = 'none';
        }, 200); // 延迟200ms隐藏，避免鼠标快速移动时闪烁
    };
    
    // 鼠标进入 feature-card-item 时显示
    umiocrItem.addEventListener('mouseenter', showPanel);
    umiocrItem.addEventListener('mouseleave', hidePanel);
    
    // 鼠标进入设置面板时保持显示
    settingsPanel.addEventListener('mouseenter', showPanel);
    settingsPanel.addEventListener('mouseleave', hidePanel);
}

// 切换 Auto Copy 设置面板显示（悬停显示）
function setupAutoCopySettingsHover() {
    const autoCopyCheckbox = document.getElementById('auto-copy-on-jump');
    const settingsPanel = document.getElementById('auto-copy-settings');
    
    if (!autoCopyCheckbox || !settingsPanel) return;
    
    // 找到包含该 checkbox 的 feature-card-item
    const autoCopyItem = autoCopyCheckbox.closest('.feature-card-item');
    if (!autoCopyItem) return;
    
    let hideTimeout = null;
    
    const showPanel = () => {
        if (hideTimeout) {
            clearTimeout(hideTimeout);
            hideTimeout = null;
        }
        settingsPanel.style.display = 'block';
    };
    
    const hidePanel = () => {
        hideTimeout = setTimeout(() => {
            settingsPanel.style.display = 'none';
        }, 200); // 延迟200ms隐藏
    };
    
    // 鼠标进入 feature-card-item 时显示
    autoCopyItem.addEventListener('mouseenter', showPanel);
    autoCopyItem.addEventListener('mouseleave', hidePanel);
    
    // 鼠标进入设置面板时保持显示
    settingsPanel.addEventListener('mouseenter', showPanel);
    settingsPanel.addEventListener('mouseleave', hidePanel);
}

// 切换 Smart Jump 设置面板显示（悬停显示）
function setupSmartJumpSettingsHover() {
    const smartJumpCheckbox = document.getElementById('smart-jump-enabled');
    const settingsPanel = document.getElementById('smart-jump-settings');
    
    if (!smartJumpCheckbox || !settingsPanel) return;
    
    // 找到包含该 checkbox 的 feature-card-item
    const smartJumpItem = smartJumpCheckbox.closest('.feature-card-item');
    if (!smartJumpItem) return;
    
    let hideTimeout = null;
    
    const showPanel = () => {
        if (hideTimeout) {
            clearTimeout(hideTimeout);
            hideTimeout = null;
        }
        settingsPanel.style.display = 'block';
    };
    
    const hidePanel = () => {
        hideTimeout = setTimeout(() => {
            settingsPanel.style.display = 'none';
        }, 200); // 延迟200ms隐藏
    };
    
    // 鼠标进入 feature-card-item 时显示
    smartJumpItem.addEventListener('mouseenter', showPanel);
    smartJumpItem.addEventListener('mouseleave', hidePanel);
    
    // 鼠标进入设置面板时保持显示
    settingsPanel.addEventListener('mouseenter', showPanel);
    settingsPanel.addEventListener('mouseleave', hidePanel);
}

// 切换 Auto Paste 设置面板显示（悬停显示）
function setupAutoPasteSettingsHover() {
    const autoPasteCheckbox = document.getElementById('auto-paste-clipboard');
    const settingsPanel = document.getElementById('auto-paste-settings');
    
    if (!autoPasteCheckbox || !settingsPanel) return;
    
    // 找到包含该 checkbox 的 feature-card-item
    const autoPasteItem = autoPasteCheckbox.closest('.feature-card-item');
    if (!autoPasteItem) return;
    
    let hideTimeout = null;
    
    const showPanel = () => {
        if (hideTimeout) {
            clearTimeout(hideTimeout);
            hideTimeout = null;
        }
        settingsPanel.style.display = 'block';
    };
    
    const hidePanel = () => {
        hideTimeout = setTimeout(() => {
            settingsPanel.style.display = 'none';
        }, 200); // 延迟200ms隐藏
    };
    
    // 鼠标进入 feature-card-item 时显示
    autoPasteItem.addEventListener('mouseenter', showPanel);
    autoPasteItem.addEventListener('mouseleave', hidePanel);
    
    // 鼠标进入设置面板时保持显示
    settingsPanel.addEventListener('mouseenter', showPanel);
    settingsPanel.addEventListener('mouseleave', hidePanel);
}

// 添加开关事件监听
function addEventListeners() {
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(checkbox => {
        checkbox.addEventListener('change', function() {
            // 获取当前所有设置
            chrome.storage.sync.get('pluginSettings', (result) => {
                const settings = result.pluginSettings || {};
                // 更新当前设置
                settings[this.id] = this.checked;
                // 保存设置
                saveSettings(settings);
                // 通知内容脚本更新功能状态
                notifyContentScript(settings);
            });
        });
    });
    
    // Umi-OCR 开关
    const umiocrEnabledCheckbox = document.getElementById('umiocr-enabled');
    if (umiocrEnabledCheckbox) {
        umiocrEnabledCheckbox.addEventListener('change', function() {
            chrome.storage.sync.set({ umiocrEnabled: this.checked });
        });
    }
    
    // 设置 Umi-OCR 悬停显示
    setupUmiOCRSettingsHover();

    // 设置 Auto Copy 悬停显示
    setupAutoCopySettingsHover();
    
    // 设置 Smart Jump 悬停显示
    setupSmartJumpSettingsHover();

    // 设置 Auto Paste 悬停显示
    setupAutoPasteSettingsHover();

    // 姓名搜索开关
    const nameSearchCheckbox = document.getElementById('smart-jump-name-search-enabled');
    if (nameSearchCheckbox) {
        nameSearchCheckbox.addEventListener('change', function() {
            // 获取当前所有设置
            chrome.storage.sync.get('pluginSettings', (result) => {
                const settings = result.pluginSettings || {};
                settings['smart-jump-name-search-enabled'] = this.checked;
                saveSettings(settings);
                notifyContentScript(settings);
            });
        });
    }
    
    // Umi-OCR 主机地址
    const umiocrHostInput = document.getElementById('umiocr-host-input');
    if (umiocrHostInput) {
        umiocrHostInput.addEventListener('change', function() {
            chrome.storage.sync.set({ umiOcrHost: this.value });
        });
    }
    
    // Umi-OCR 端口
    const umiocrPortInput = document.getElementById('umiocr-port-input');
    if (umiocrPortInput) {
        umiocrPortInput.addEventListener('change', function() {
            chrome.storage.sync.set({ umiOcrPort: parseInt(this.value) || 1224 });
        });
    }
    
    // 测试 Umi-OCR 连接
    const testUmiocrBtn = document.getElementById('test-umiocr-btn');
    const umiocrStatus = document.getElementById('umiocr-status');
    if (testUmiocrBtn && umiocrStatus) {
        testUmiocrBtn.addEventListener('click', async function() {
            const host = umiocrHostInput?.value || '127.0.0.1';
            const port = parseInt(umiocrPortInput?.value) || 1224;
            
            this.disabled = true;
            this.textContent = '测试中...';
            umiocrStatus.textContent = '检测中...';
            umiocrStatus.style.color = '#666';
            
            try {
                const isAvailable = await window.checkUmiOCRService(host, port);
                if (isAvailable) {
                    umiocrStatus.textContent = '连接成功';
                    umiocrStatus.style.color = '#4ade80';
                } else {
                    umiocrStatus.textContent = '连接失败';
                    umiocrStatus.style.color = '#ff6b6b';
                }
            } catch (error) {
                umiocrStatus.textContent = '连接失败';
                umiocrStatus.style.color = '#ff6b6b';
            } finally {
                this.disabled = false;
                this.textContent = '测试连接';
            }
        });
    }
}

// 通知内容脚本更新功能状态
function notifyContentScript(settings) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs.length > 0) {
            chrome.tabs.sendMessage(tabs[0].id, {
                type: 'UPDATE_SETTINGS',
                settings: settings
            });
        }
    });
}

// 清理URL，移除多余参数
function cleanUrl(url) {
    if (!url) return '';
    // 移除 URL 中的 query string 和 hash
    try {
        const urlObj = new URL(url);
        return urlObj.origin + urlObj.pathname;
    } catch (e) {
        return url.split('?')[0].split('#')[0];
    }
}

// 解析输入内容
function parseInput(text) {
    if (!text) return null;
    
    // 使用统一的 PlatformParser
    if (typeof PlatformParser !== 'undefined') {
        const result = PlatformParser.parse(text);
        if (result) {
            return {
                name: result.name,
                url: result.url,
                original: result.original || text,
                data: result.value,
                value: result.value,
                color: result.color
            };
        }
    } else {
        console.error('PlatformParser not found!');
    }

    return null;
}

// 统一搜索功能
function setupUnifiedSearchFunction() {
    const searchInput = document.getElementById('unified-search');
    const alibabaSearchButton = document.getElementById('alibaba-search-btn');
    const taobaoSearchButton = document.getElementById('taobao-search-btn');
    const taobaoBtnText = document.getElementById('taobao-btn-text');
    const alibabaBtnText = document.getElementById('alibaba-btn-text');
    const taobaoSearchIcon = document.getElementById('taobao-search-icon');
    const alibabaSearchIcon = document.getElementById('alibaba-search-icon');
    const platformJumpBtn = document.getElementById('platform-jump-btn');
    const platformJumpText = document.getElementById('platform-jump-text');
    const platformJumpIcon = document.getElementById('platform-jump-icon');
    
    // 平台图标映射
    const platformIcons = {
        '淘宝商品': '<img src="https://img.alicdn.com/imgextra/i4/O1CN01UeeTW21MbWUkoQ1Fp_!!6000000001453-2-tps-160-160.png" alt="千牛" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '淘宝短链': '<img src="https://img.alicdn.com/imgextra/i4/O1CN01UeeTW21MbWUkoQ1Fp_!!6000000001453-2-tps-160-160.png" alt="千牛" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '千牛订单': '<img src="https://img.alicdn.com/imgextra/i4/O1CN01UeeTW21MbWUkoQ1Fp_!!6000000001453-2-tps-160-160.png" alt="千牛" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '千牛商品': '<img src="https://img.alicdn.com/imgextra/i4/O1CN01UeeTW21MbWUkoQ1Fp_!!6000000001453-2-tps-160-160.png" alt="千牛" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '1688商品': '<img src="icons/1688.png" alt="1688" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '1688短链': '<img src="icons/1688.png" alt="1688" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '1688店铺': '<img src="icons/1688.png" alt="1688" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '1688搜姓名': '<img src="icons/1688.png" alt="1688" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '小红书': '<img src="https://img.alicdn.com/imgextra/i2/O1CN01ceTMBa1dlux6Ulpa9_!!6000000003777-2-tps-160-160.png" alt="小红书" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '小红书订单': '<img src="https://img.alicdn.com/imgextra/i2/O1CN01ceTMBa1dlux6Ulpa9_!!6000000003777-2-tps-160-160.png" alt="小红书" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '小红书商品': '<img src="https://img.alicdn.com/imgextra/i2/O1CN01ceTMBa1dlux6Ulpa9_!!6000000003777-2-tps-160-160.png" alt="小红书" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '抖音': '<img src="https://img.alicdn.com/imgextra/i3/O1CN01Ngz4gU1vHNczFKwnY_!!6000000006147-2-tps-160-160.png" alt="抖音" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '抖音订单': '<img src="https://img.alicdn.com/imgextra/i3/O1CN01Ngz4gU1vHNczFKwnY_!!6000000006147-2-tps-160-160.png" alt="抖音" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">',
        '快手订单': '<img src="https://img.alicdn.com/imgextra/i1/O1CN010bfczI23mXV0qRdme_!!6000000007298-2-tps-160-160.png" alt="快手" style="width: 16px; height: 16px; vertical-align: middle; margin-bottom: 2px;">'
    };
    
    // 当前识别结果缓存
    let currentPlatformMatch = null;
    
    // 显示默认双按钮模式
    function showDefaultButtons() {
        taobaoSearchButton.style.display = '';
        alibabaSearchButton.style.display = '';
        platformJumpBtn.style.display = 'none';
        if (platformJumpIcon) {
            platformJumpIcon.style.display = 'none';
            platformJumpIcon.innerHTML = '';
        }
        // 清除保存的商品ID
        if (taobaoSearchButton.dataset.productId) {
            delete taobaoSearchButton.dataset.productId;
        }
        if (alibabaSearchButton.dataset.productId) {
            delete alibabaSearchButton.dataset.productId;
        }
        // 恢复默认颜色和提示
        taobaoSearchButton.style.backgroundColor = '';
        alibabaSearchButton.style.backgroundColor = '';
        currentPlatformMatch = null;
    }
    
    // 显示千牛ID双按钮模式（淘宝商品 + 千牛ID搜索）
    function showQianniuIdButtons(productId) {
        // 隐藏平台跳转按钮
        platformJumpBtn.style.display = 'none';
        if (platformJumpIcon) {
            platformJumpIcon.style.display = 'none';
            platformJumpIcon.innerHTML = '';
        }
        currentPlatformMatch = null;
        
        // 显示双按钮
        taobaoSearchButton.style.display = '';
        alibabaSearchButton.style.display = '';
        
        // 设置按钮文字和提示
        taobaoBtnText.textContent = '淘宝商品';
        alibabaBtnText.textContent = '千牛ID搜索';
        taobaoSearchButton.title = '跳转前台商品页面';
        alibabaSearchButton.title = '跳转千牛后台商品管理';
        taobaoSearchIcon.style.display = 'none';
        alibabaSearchIcon.style.display = 'none';
        
        // 设置按钮颜色（千牛ID模式：淘宝商品用淘宝橙色，千牛ID搜索用千牛蓝色）
        taobaoSearchButton.style.backgroundColor = '#E95817'; // 淘宝橙色
        alibabaSearchButton.style.backgroundColor = '#4E84F9'; // 千牛蓝色
        
        // 临时保存商品ID，用于按钮点击事件
        taobaoSearchButton.dataset.productId = productId;
        alibabaSearchButton.dataset.productId = productId;
    }
    
    // 保存原始输入内容
    let originalInputValue = '';
    
    // 获取自动复制开关元素
    const autoCopyCheckbox = document.getElementById('auto-copy-on-jump');
    
    // 根据开关状态更新按钮提示
    function updateJumpButtonTitle() {
        if (currentPlatformMatch) {
            const isCopyEnabled = autoCopyCheckbox && autoCopyCheckbox.checked;
            platformJumpBtn.title = isCopyEnabled ? '快速跳转并复制' : '快速跳转';
        }
    }
    
    // 监听开关变化，实时更新提示
    if (autoCopyCheckbox) {
        autoCopyCheckbox.addEventListener('change', updateJumpButtonTitle);
    }
    
    // 显示平台跳转按钮
    function showPlatformButton(match) {
        taobaoSearchButton.style.display = 'none';
        alibabaSearchButton.style.display = 'none';
        platformJumpBtn.style.display = 'flex';
        platformJumpBtn.style.background = match.color;
        platformJumpText.textContent = match.name;
        
        // 清除保存的商品ID
        if (taobaoSearchButton.dataset.productId) {
            delete taobaoSearchButton.dataset.productId;
        }
        if (alibabaSearchButton.dataset.productId) {
            delete alibabaSearchButton.dataset.productId;
        }
        
        // 设置平台图标
        const iconsContainer = document.getElementById('platform-jump-icons');
        if (platformJumpIcon && platformIcons[match.name]) {
            platformJumpIcon.innerHTML = platformIcons[match.name];
            platformJumpIcon.style.display = 'inline-block';
            // 有图标时，图标和SVG左右对称
            if (iconsContainer) {
                iconsContainer.style.justifyContent = 'center';
                iconsContainer.style.gap = '12px';
            }
        } else {
            platformJumpIcon.style.display = 'none';
            // 没有图标时，SVG居中
            if (iconsContainer) {
                iconsContainer.style.justifyContent = 'center';
            }
        }
        
        currentPlatformMatch = match;
        // 根据开关状态设置title提示
        updateJumpButtonTitle();
    }
    
    // 鼠标移入跳转按钮时，输入框显示识别到的值
    platformJumpBtn.addEventListener('mouseenter', function() {
        if (currentPlatformMatch) {
            originalInputValue = searchInput.value;
            // 优先使用 value，如果没有则使用 data，最后使用 original
            // 防止 undefined 显示
            const displayValue = currentPlatformMatch.value || currentPlatformMatch.data || currentPlatformMatch.original || '';
            searchInput.value = displayValue;
            searchInput.style.color = currentPlatformMatch.color;
            searchInput.style.fontWeight = '600';
        }
    });
    
    // 鼠标移出跳转按钮时，恢复原始内容
    platformJumpBtn.addEventListener('mouseleave', function() {
        if (originalInputValue !== '') {
            searchInput.value = originalInputValue;
            searchInput.style.color = '';
            searchInput.style.fontWeight = '';
        }
    });
    
    // 显示复制成功提示
    function showCopyToast(value) {
        const toast = document.getElementById('copy-toast');
        const content = document.getElementById('copy-toast-content');
        content.textContent = value;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 2000);
    }
    
    // 复制到剪贴板
    async function copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (err) {
            console.error('复制失败:', err);
            return false;
        }
    }
    
    // 智能识别商品ID是千牛还是阿里巴巴
    function identifyProductId(id) {
        // 移除所有非数字字符
        const cleanId = id.replace(/\D/g, '');
        
        // 必须是10-13位数字
        if (!/^\d{10,13}$/.test(cleanId)) {
            return null;
        }
        
        const idLength = cleanId.length;
        const firstDigit = cleanId.charAt(0);
        const firstTwoDigits = cleanId.substring(0, 2);
        const firstThreeDigits = cleanId.substring(0, 3);
        
        // 13位数字：很可能是千牛ID（阿里巴巴ID都是12位）
        if (idLength === 13) {
            return {
                platform: 'qianniu',
                confidence: 'high',
                name: '千牛商品',
                color: '#ff5000',
                url: `https://item.taobao.com/item.htm?id=${cleanId}`
            };
        }
        
        // 12位数字：需要进一步判断
        if (idLength === 12) {
            // 以10开头的12位：很可能是千牛ID
            if (firstTwoDigits === '10') {
                return {
                    platform: 'qianniu',
                    confidence: 'high',
                    name: '千牛商品',
                    color: '#ff5000',
                    url: `https://item.taobao.com/item.htm?id=${cleanId}`
                };
            }
            
            // 以9开头的12位：需要更细致的判断
            if (firstDigit === '9') {
                const firstThree = cleanId.substring(0, 3);
                // 998、999、997开头的：更可能是千牛ID
                if (firstThree === '998' || firstThree === '999' || firstThree === '997') {
                    return {
                        platform: 'qianniu',
                        confidence: 'high',
                        name: '千牛商品',
                        color: '#ff5000',
                        url: `https://item.taobao.com/item.htm?id=${cleanId}`
                    };
                }
                // 992、977、994、985、984、981开头的：更可能是阿里巴巴ID
                if (firstThree === '992' || firstThree === '977' || firstThree === '994' || 
                    firstThree === '985' || firstThree === '984' || firstThree === '981') {
                    return {
                        platform: 'alibaba',
                        confidence: 'high',
                        name: '1688商品',
                        color: '#ff6a00',
                        url: `https://detail.1688.com/offer/${cleanId}.html`
                    };
                }
                // 其他9开头的：不确定
                return null;
            }
            
            // 以8开头的12位：需要更细致的判断
            if (firstDigit === '8') {
                const firstThree = cleanId.substring(0, 3);
                // 806、809开头的：更可能是千牛ID
                if (firstThree === '806' || firstThree === '809') {
                    return {
                        platform: 'qianniu',
                        confidence: 'high',
                        name: '千牛商品',
                        color: '#ff5000',
                        url: `https://item.taobao.com/item.htm?id=${cleanId}`
                    };
                }
                // 821、824、820、847开头的：更可能是阿里巴巴ID
                if (firstThree === '821' || firstThree === '824' || firstThree === '820' || firstThree === '847') {
                    return {
                        platform: 'alibaba',
                        confidence: 'high',
                        name: '1688商品',
                        color: '#ff6a00',
                        url: `https://detail.1688.com/offer/${cleanId}.html`
                    };
                }
                // 844开头的：两者都有可能，不确定
                if (firstThree === '844') {
                    return null;
                }
                // 其他8开头的：不确定
                return null;
            }
            
            // 以6、7开头的12位：更可能是阿里巴巴ID
            if (/^[67]/.test(cleanId)) {
                return {
                    platform: 'alibaba',
                    confidence: 'high',
                    name: '1688商品',
                    color: '#ff6a00',
                    url: `https://detail.1688.com/offer/${cleanId}.html`
                };
            }
            
            // 其他情况：不确定
            return null;
        }
        
        // 10-11位数字：可能是阿里巴巴ID（10-13位都支持）
        if (idLength >= 10 && idLength <= 11) {
            // 10-11位的更可能是阿里巴巴ID
            return {
                platform: 'alibaba',
                confidence: 'medium',
                name: '1688商品',
                color: '#ff6a00',
                url: `https://detail.1688.com/offer/${cleanId}.html`
            };
        }
        
        return null;
    }
    
    // 智能识别输入内容并更新按钮
    function updateButtonText(value) {
        const trimmedValue = value.trim();
        
        // 先尝试多平台解析
        const platformMatch = parseInput(trimmedValue);
        
        if (platformMatch) {
            // 识别到特定平台，显示跳转按钮
            showPlatformButton(platformMatch);
            return;
        }
        
        // 尝试识别商品ID
        if (/^\d{10,13}$/.test(trimmedValue)) {
            const idMatch = identifyProductId(trimmedValue);
            if (idMatch && idMatch.confidence === 'high') {
                if (idMatch.platform === 'qianniu') {
                    // 千牛ID：显示双按钮（淘宝商品 + 千牛ID搜索）
                    showQianniuIdButtons(trimmedValue);
                    return;
                } else if (idMatch.platform === 'alibaba') {
                    // 阿里巴巴ID：显示单个跳转按钮
                    showPlatformButton({
                        name: idMatch.name,
                        color: idMatch.color,
                        value: trimmedValue,
                        url: idMatch.url
                    });
                    return;
                }
            }
        }
        
        // 未识别到平台或不确定，显示默认双按钮
        showDefaultButtons();
        
        if (trimmedValue === '') {
            // 空输入 - 默认状态
            taobaoBtnText.textContent = '淘宝';
            alibabaBtnText.textContent = '阿里';
            taobaoSearchButton.title = '在淘宝/千牛搜索';
            alibabaSearchButton.title = '在阿里巴巴搜索';
            taobaoSearchIcon.style.display = '';
            alibabaSearchIcon.style.display = '';
            // 恢复默认颜色
            taobaoSearchButton.style.backgroundColor = '';
            alibabaSearchButton.style.backgroundColor = '';
        } else if (/^\d{10,13}$/.test(trimmedValue)) {
            // 10-13位纯数字 - 商品ID模式（不确定）
            taobaoBtnText.textContent = '千牛ID';
            alibabaBtnText.textContent = '阿里ID';
            taobaoSearchButton.title = '跳转千牛后台商品管理';
            alibabaSearchButton.title = '跳转1688商品详情页';
            taobaoSearchIcon.style.display = 'none';
            alibabaSearchIcon.style.display = 'none';
            // 设置统一的淡蓝色（不确定模式）
            taobaoSearchButton.style.backgroundColor = '#66B1FF';
            alibabaSearchButton.style.backgroundColor = '#66B1FF';
        } else if (/^\d+$/.test(trimmedValue)) {
            // 其他纯数字
            taobaoBtnText.textContent = '千牛ID';
            alibabaBtnText.textContent = '阿里ID';
            taobaoSearchButton.title = '跳转千牛后台商品管理';
            alibabaSearchButton.title = '跳转1688商品详情页';
            taobaoSearchIcon.style.display = 'none';
            alibabaSearchIcon.style.display = 'none';
            // 设置不同的颜色以区分
            taobaoSearchButton.style.backgroundColor = '#ff5000'; // 橙色（千牛）
            alibabaSearchButton.style.backgroundColor = '#ff6a00'; // 橙红色（1688）
        } else {
            // 关键词模式 - 搜索
            taobaoBtnText.textContent = '淘宝搜索';
            alibabaBtnText.textContent = '阿里搜索';
            taobaoSearchButton.title = '在淘宝/千牛搜索';
            alibabaSearchButton.title = '在阿里巴巴搜索';
            taobaoSearchIcon.style.display = 'none';
            alibabaSearchIcon.style.display = 'none';
            // 恢复默认颜色
            taobaoSearchButton.style.backgroundColor = '';
            alibabaSearchButton.style.backgroundColor = '';
        }
    }
    
    // 平台跳转按钮点击事件
    platformJumpBtn.addEventListener('click', async function() {
        if (currentPlatformMatch && currentPlatformMatch.url) {
            // 检查是否开启自动复制
            const autoCopyCheckbox = document.getElementById('auto-copy-on-jump');
            if (autoCopyCheckbox && autoCopyCheckbox.checked) {
                // 复制识别出的值到剪贴板
                await copyToClipboard(currentPlatformMatch.value);
                // 显示提示
                showCopyToast(currentPlatformMatch.value);
            }
            // 跳转
            chrome.tabs.create({ url: currentPlatformMatch.url });
        }
    });
    
    // OCR 识别进度提示
    function showOCRProgress(message, isError = false) {
        const toast = document.createElement('div');
        toast.className = 'copy-toast';
        const title = isError ? '❌ OCR 识别失败' : '🔍 OCR 识别中';
        const titleColor = isError ? '#ff6b6b' : '#4ade80';
        toast.innerHTML = `<div class="copy-toast-title" style="color: ${titleColor};">${title}</div><div class="copy-toast-content">${message}</div>`;
        document.body.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 10);
        return toast;
    }
    
    function hideOCRProgress(toast) {
        if (toast) {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }
    }
    
    // 显示 OCR 识别结果提示框（在输入框下方）
    function showOCRResultPanel(result, countdownSeconds = 3) {
        // 移除已存在的提示框
        const existingPanel = document.getElementById('ocr-result-panel');
        if (existingPanel) {
            existingPanel.remove();
        }
        
        // 获取输入框和容器
        const searchInput = document.getElementById('unified-search');
        if (!searchInput) return;
        
        const searchContainer = searchInput.parentNode;
        
        // 创建提示框
        const panel = document.createElement('div');
        panel.id = 'ocr-result-panel';
        // 使用相对于 search-container 的绝对定位
        panel.style.cssText = `
            position: absolute;
            top: 100%;
            left: 0;
            width: 100%;
            margin-top: 8px;
            background: white;
            border-radius: 8px;
            box-shadow: rgba(0, 0, 0, 0.15) 0px 4px 16px;
            z-index: 10001;
            opacity: 0;
            transform: translateY(-10px);
            transition: 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            overflow: hidden;
            box-sizing: border-box;
        `;
        
        // 生成图片预览 HTML（如果有图片）
        let imagePreviewHTML = '';
        let imageUrl = null;
        if (result.imageBlob) {
            imageUrl = URL.createObjectURL(result.imageBlob);
            imagePreviewHTML = `
                <div style="display: flex; flex-direction: column; align-items: center; padding: 12px; background: #f8f9fa; border-bottom: 1px solid #e9ecef;">
                    <div style="font-size: 12px; color: #667eea; font-weight: 600; margin-bottom: 8px;">🔍 OCR识别</div>
                    <img src="${imageUrl}" style="max-width: 100%; max-height: 200px; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); object-fit: contain;" alt="OCR识别图片">
                </div>
            `;
        }
        
        // 转义 HTML 以防止 XSS，但保留换行
        const escapedText = result.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
        
        // 内容
        panel.innerHTML = `
            <div style="height: 3px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); position: relative;">
                <div style="position: absolute; top: 6px; right: 6px; width: 20px; height: 20px; z-index: 10;">
                    <div id="ocr-countdown" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; display: flex; justify-content: center; align-items: center; font-size: 10px; color: #909399; background: white; border-radius: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); transition: opacity 0.2s;">3</div>
                    <div id="ocr-close-btn" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; display: flex; justify-content: center; align-items: center; background: #f56c6c; color: white; border-radius: 50%; font-size: 10px; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,0.2); transition: all 0.2s; opacity: 0; pointer-events: none;" title="关闭">✕</div>
                </div>
            </div>
            ${imagePreviewHTML}
            <div id="ocr-text-display" style="padding: 5px 0; background: #F8F9FA; position: relative;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin: 2px 6px; position: relative;">
                    <div style="font-size: 11px; color: #909399; user-select: none;">识别文字（可选中复制）:</div>
                    <div id="ocr-selection-hint" style="visibility: hidden; position: absolute; top: 0; right: 0; padding: 4px 8px; background: rgba(102, 126, 234, 0.7); border-radius: 4px; font-size: 10px; color: white; text-align: center; user-select: none; white-space: nowrap; pointer-events: none; backdrop-filter: blur(4px); box-shadow: 0 1px 4px rgba(0,0,0,0.1); z-index: 10; opacity: 0; transition: opacity 0.25s cubic-bezier(0.4, 0, 0.2, 1), transform 0.25s cubic-bezier(0.4, 0, 0.2, 1); transform: translateY(-2px);">提示：在文本上滑动复制文字</div>
                </div>
                <div id="ocr-text-content" style="font-size: 13px; line-height: 1.6; color: #333; white-space: pre-wrap; word-break: break-all; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; padding: 12px; background: white; border: 1px solid #e0e0e0; border-radius: 6px; max-height: 200px; overflow-y: auto; user-select: text; -webkit-user-select: text; cursor: text; transition: all 0.2s ease; margin: 0 5px;">${escapedText}</div>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 12px; font-size: 12px; background: #F8F9FA;">
                <div style="display: flex; gap: 11px; flex: 1;">
                    <div style="color: #666;"><strong>耗时:</strong> <span style="color: #409eff;">${result.duration}</span></div>
                    <div style="color: #666;"><strong>置信度:</strong> <span style="color: #67c23a;">${result.confidence}%</span></div>
                    <div style="color: #666;"><strong>识别时间:</strong> <span style="color: #909399;">${result.timestamp}</span></div>
                </div>
                <button id="ocr-copy-btn" style="padding: 4px 12px; background: rgb(102, 177, 255); color: white; border: none; border-radius: 5px; cursor: pointer; font-size: 11px; white-space: nowrap; transition: 0.2s; transform: scale(1.05); margin-right: 8px;">📋 复制</button>
            </div>
        `;
        
        // document.body.appendChild(panel);
        searchContainer.appendChild(panel);
        
        // 显示动画
        setTimeout(() => {
            panel.style.opacity = '1';
            panel.style.transform = 'translateY(0)';
        }, 10);
        
        // 倒计时逻辑
        let countdown = countdownSeconds;
        let countdownInterval = null;
        let isPaused = false;
        const countdownEl = document.getElementById('ocr-countdown');
        
        const updateCountdown = () => {
            if (countdownEl) {
                countdownEl.textContent = countdown;
            }
        };
        
        const startCountdown = () => {
            if (countdownInterval) {
                clearInterval(countdownInterval);
            }
            countdownInterval = setInterval(() => {
                if (!isPaused) {
                    countdown--;
                    updateCountdown();
                    if (countdown <= 0) {
                        clearInterval(countdownInterval);
                        // 关闭提示框
                        if (panel.parentNode) {
                            panel.style.opacity = '0';
                            panel.style.transform = 'translateY(-10px)';
                            setTimeout(() => {
                                if (panel.parentNode) {
                                    // 清理图片 URL，避免内存泄漏
                                    if (imageUrl) {
                                        URL.revokeObjectURL(imageUrl);
                                    }
                                    // 清理事件监听器
                                    document.removeEventListener('selectionchange', handleSelectionChange);
                                    document.removeEventListener('mousedown', handleMouseDown);
                                    document.removeEventListener('mouseup', handleMouseUp);
                                    // 清理提示定时器
                                    if (hintTimeout) {
                                        clearTimeout(hintTimeout);
                                        hintTimeout = null;
                                    }
                                    // 清理复制定时器
                                    if (copyTimeout) {
                                        clearTimeout(copyTimeout);
                                        copyTimeout = null;
                                    }
                                    // 清理按钮恢复定时器
                                    if (copyButtonTimeout) {
                                        clearTimeout(copyButtonTimeout);
                                        copyButtonTimeout = null;
                                    }
                                    panel.remove();
                                }
                            }, 300);
                        }
                    }
                }
            }, 1000);
        };
        
        // 鼠标进入提示框时暂停倒计时，并显示关闭按钮
        panel.addEventListener('mouseenter', () => {
            isPaused = true;
            
            // 隐藏倒计时，显示关闭按钮
            const countdownEl = document.getElementById('ocr-countdown');
            if (countdownEl) {
                countdownEl.style.opacity = '0';
            }
            
            const closeBtn = document.getElementById('ocr-close-btn');
            if (closeBtn) {
                closeBtn.style.opacity = '1';
                closeBtn.style.pointerEvents = 'auto';
            }
        });
        
        // 鼠标离开提示框时继续倒计时，并隐藏关闭按钮
        panel.addEventListener('mouseleave', () => {
            isPaused = false;
            
            // 显示倒计时，隐藏关闭按钮
            const countdownEl = document.getElementById('ocr-countdown');
            if (countdownEl) {
                countdownEl.style.opacity = '1';
            }
            
            const closeBtn = document.getElementById('ocr-close-btn');
            if (closeBtn) {
                closeBtn.style.opacity = '0';
                closeBtn.style.pointerEvents = 'none';
            }
        });
        
        // 开始倒计时
        updateCountdown();
        startCountdown();
        
        // 复制按钮
        const copyBtn = document.getElementById('ocr-copy-btn');
        // 确保按钮默认显示"复制"
        copyBtn.textContent = '📋 复制';
        
        copyBtn.addEventListener('click', async () => {
            const selection = window.getSelection();
            const selectedText = selection.toString().trim();
            
            if (selectedText) {
                // 如果有选中文字，复制选中的文字
                await copyToClipboard(selectedText);
                showCopyToast('已复制');
            } else {
                // 如果没有选中，复制全部文字
                await copyToClipboard(result.text);
                showCopyToast('已复制');
            }
        });
        
        // 按钮悬停效果
        copyBtn.addEventListener('mouseenter', () => {
            copyBtn.style.background = '#66b1ff';
            copyBtn.style.transform = 'scale(1.1)';
        });
        copyBtn.addEventListener('mouseleave', () => {
            copyBtn.style.background = 'rgb(102, 177, 255)';
            copyBtn.style.transform = 'scale(1.05)';
        });
        
        // 文字显示区域的交互效果
        const textDisplay = document.getElementById('ocr-text-display');
        const textContent = document.getElementById('ocr-text-content');
        if (textDisplay && textContent) {
            // 鼠标进入文字区域时显示提示
            textContent.addEventListener('mouseenter', () => {
                textContent.style.borderColor = '#667eea';
                // 显示提示框
                showHint();
            });
            
            // 鼠标离开文字区域时
            textContent.addEventListener('mouseleave', () => {
                textContent.style.borderColor = '#e0e0e0';
                // 鼠标移开时，直接隐藏提示
                hideHint();
            });
            
            // 双击全选文字
            textDisplay.addEventListener('dblclick', (e) => {
                const textDiv = textDisplay.querySelector('div:last-child');
                if (textDiv && window.getSelection) {
                    const selection = window.getSelection();
                    const range = document.createRange();
                    range.selectNodeContents(textDiv);
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
            });
        }
        
        // 监听文字选择事件，实现按钮文字更新和提示显示
        let isMouseDown = false;
        let hasCopiedOnMouseUp = false;
        let hintTimeout = null; // 提示自动消失定时器
        let copyTimeout = null; // 复制防抖定时器
        let lastCopiedText = ''; // 上次复制的文字，避免重复复制
        let copyButtonTimeout = null; // 复制按钮恢复定时器
        const selectionHint = document.getElementById('ocr-selection-hint');
        
        const showHint = () => {
            if (selectionHint) {
                // 清除之前的自动消失定时器（不再需要自动消失）
                if (hintTimeout) {
                    clearTimeout(hintTimeout);
                    hintTimeout = null;
                }
                
                // 使用 visibility 和 opacity 代替 display，避免布局抖动
                if (selectionHint.style.visibility === 'hidden') {
                    selectionHint.style.visibility = 'visible';
                    selectionHint.style.opacity = '0';
                    selectionHint.style.transform = 'translateY(-2px)';
                    // 使用 requestAnimationFrame 确保流畅的动画
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            selectionHint.style.opacity = '1';
                            selectionHint.style.transform = 'translateY(0)';
                        });
                    });
                } else {
                    // 如果已经显示，确保可见
                    selectionHint.style.opacity = '1';
                    selectionHint.style.transform = 'translateY(0)';
                }
            }
        };
        
        const hideHint = () => {
            if (selectionHint) {
                if (hintTimeout) {
                    clearTimeout(hintTimeout);
                    hintTimeout = null;
                }
                // 流畅的淡出动画
                selectionHint.style.opacity = '0';
                selectionHint.style.transform = 'translateY(-2px)';
                setTimeout(() => {
                    if (selectionHint) {
                        selectionHint.style.visibility = 'hidden';
                    }
                }, 250); // 与 transition 时间匹配
            }
        };
        
        const handleSelectionChange = () => {
            const selection = window.getSelection();
            const selectedText = selection.toString().trim();
            
            // 检查选中文字是否在OCR面板内
            const isInPanel = panel.contains(selection.anchorNode) || 
                             (selection.rangeCount > 0 && panel.contains(selection.getRangeAt(0).commonAncestorContainer));
            
            if (selectedText && isInPanel) {
                // 有选中文字，保持提示显示（提示已经在 mouseenter 时显示，这里不需要再次调用）
                // 不再在滑动过程中自动复制，只在鼠标松开时复制
            } else {
                // 没有选中文字，不清除提示（让 mouseleave 事件处理）
                // 如果鼠标还在文字区域内，提示应该保持显示
            }
        };
        
        // 监听鼠标按下和松开事件，实现松开后复制
        const handleMouseDown = (e) => {
            // 检查是否在OCR文字内容区域内按下鼠标
            if (textContent && textContent.contains(e.target)) {
                isMouseDown = true;
                hasCopiedOnMouseUp = false;
                // 清除之前的复制定时器，避免在滑动过程中复制
                if (copyTimeout) {
                    clearTimeout(copyTimeout);
                    copyTimeout = null;
                }
            }
        };
        
        const handleMouseUp = async (e) => {
            if (isMouseDown) {
                isMouseDown = false;
                
                // 延迟检查，确保选择已完成
                setTimeout(async () => {
                    const selection = window.getSelection();
                    const selectedText = selection.toString().trim();
                    
                    // 检查选中文字是否在OCR面板内
                    const isInPanel = panel.contains(selection.anchorNode) || 
                                     (selection.rangeCount > 0 && panel.contains(selection.getRangeAt(0).commonAncestorContainer));
                    
                    if (selectedText && isInPanel && !hasCopiedOnMouseUp) {
                        try {
                            await copyToClipboard(selectedText);
                            lastCopiedText = selectedText;
                            
                            // 复制成功后，按钮显示"已复制"
                            copyBtn.textContent = '已复制';
                            copyBtn.style.background = '#67c23a'; // 绿色表示成功
                            
                            // 清除之前的按钮恢复定时器
                            if (copyButtonTimeout) {
                                clearTimeout(copyButtonTimeout);
                            }
                            
                            // 2秒后恢复按钮文字和颜色
                            copyButtonTimeout = setTimeout(() => {
                                copyBtn.textContent = '📋 复制';
                                copyBtn.style.background = 'rgb(102, 177, 255)'; // 恢复蓝色
                            }, 2000);
                            
                            showCopyToast('已复制');
                            hasCopiedOnMouseUp = true;
                        } catch (err) {
                            console.log('复制失败:', err);
                        }
                    }
                }, 50);
            }
        };
        
        // 监听选择变化
        document.addEventListener('selectionchange', handleSelectionChange);
        
        // 监听鼠标事件
        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('mouseup', handleMouseUp);
        
        // 面板销毁时移除监听器
        const originalRemove = panel.remove;
        panel.remove = function() {
            document.removeEventListener('selectionchange', handleSelectionChange);
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('mouseup', handleMouseUp);
            // 清理提示定时器
            if (hintTimeout) {
                clearTimeout(hintTimeout);
                hintTimeout = null;
            }
            // 清理复制定时器
            if (copyTimeout) {
                clearTimeout(copyTimeout);
                copyTimeout = null;
            }
            // 清理按钮恢复定时器
            if (copyButtonTimeout) {
                clearTimeout(copyButtonTimeout);
                copyButtonTimeout = null;
            }
            if (originalRemove) {
                originalRemove.call(this);
            }
        };

        // 绑定关闭按钮事件
        const closeBtn = document.getElementById('ocr-close-btn');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation(); // 防止冒泡
                
                // 停止倒计时
                if (countdownInterval) {
                    clearInterval(countdownInterval);
                }
                
                // 移除面板
                if (panel.parentNode) {
                    // 使用动画移除
                    panel.style.opacity = '0';
                    panel.style.transform = 'translateY(-10px)';
                    setTimeout(() => {
                        // 清理图片资源
                        if (imageUrl) {
                            URL.revokeObjectURL(imageUrl);
                        }
                        panel.remove(); // 这会触发上面重写的 remove 方法，清理监听器
                    }, 300);
                }
            });
            
            // 按钮悬停效果
            closeBtn.addEventListener('mouseenter', () => {
                closeBtn.style.transform = 'scale(1.2)';
            });
            closeBtn.addEventListener('mouseleave', () => {
                closeBtn.style.transform = 'scale(1)';
            });
        }
    }
    
    // 检查 Tesseract.js 是否已加载
    function checkTesseractLoaded() {
        if (typeof Tesseract === 'undefined') {
            console.error('Tesseract.js 未加载，请检查网络连接或 CDN 是否可用');
            return false;
        }
        return true;
    }
    
    // 获取 OCR 引擎设置
    async function getOCREngine() {
        return new Promise((resolve) => {
            chrome.storage.sync.get(['ocrEngine', 'umiocrEnabled', 'umiOcrPort', 'umiOcrHost'], (result) => {
                // 兼容旧设置
                let useUmiOCR = false;
                if (result.ocrEngine) {
                    useUmiOCR = result.ocrEngine === 'umiocr';
                } else {
                    useUmiOCR = result.umiocrEnabled || false;
                }
                
                resolve({
                    engine: useUmiOCR ? 'umiocr' : 'tesseract',
                    port: result.umiOcrPort || 1224,
                    host: result.umiOcrHost || '127.0.0.1'
                });
            });
        });
    }
    
    // 检测 Umi-OCR 服务是否可用（全局函数）
    window.checkUmiOCRService = async function(host = '127.0.0.1', port = 1224) {
        try {
            const response = await fetch(`http://${host}:${port}/api/ocr/get_options`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(3000) // 3秒超时
            });
            return response.ok;
        } catch (error) {
            console.log('Umi-OCR 服务不可用:', error);
            return false;
        }
    };
    
    // 将 Blob 转换为 Base64
    function blobToBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                // 移除 data:image/...;base64, 前缀
                const base64 = reader.result.split(',')[1];
                resolve(base64);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    }
    
    // 使用 Umi-OCR 进行识别
    async function recognizeWithUmiOCR(blob, progressToast) {
        const startTime = Date.now();
        const config = await getOCREngine();
        const url = `http://${config.host}:${config.port}/api/ocr`;
        
        // 检查服务是否可用
        const isAvailable = await checkUmiOCRService(config.host, config.port);
        if (!isAvailable) {
            throw new Error('Umi-OCR 服务未启动，请先启动 Umi-OCR 软件');
        }
        
        // 转换为 Base64
        if (progressToast) {
            progressToast.querySelector('.copy-toast-content').textContent = '正在转换图片...';
        }
        const base64 = await blobToBase64(blob);
        
        // 发送请求
        if (progressToast) {
            progressToast.querySelector('.copy-toast-content').textContent = '正在识别图片中的文字...';
        }
        
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                base64: base64,
                options: {
                    'data.format': 'dict', // 使用 dict 格式以获取置信度等信息
                    'tbpu.parser': 'multi_para' // 多栏-按自然段换行
                }
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP 错误: ${response.status}`);
        }
        
        const result = await response.json();
        const endTime = Date.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);
        
        if (result.code === 100) {
            // 成功 - 提取文本和置信度
            let text = '';
            let avgConfidence = 0;
            let confidenceCount = 0;
            
            if (Array.isArray(result.data)) {
                // 从字典格式中提取文本和置信度
                result.data.forEach(item => {
                    if (item.text) {
                        text += item.text + (item.end || ' ');
                    }
                    if (item.score !== undefined) {
                        avgConfidence += item.score;
                        confidenceCount++;
                    }
                });
                if (confidenceCount > 0) {
                    avgConfidence = (avgConfidence / confidenceCount * 100).toFixed(1);
                }
            } else if (typeof result.data === 'string') {
                text = result.data;
            }
            
            // 格式化时间，去掉年份
            const now = new Date();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const hours = String(now.getHours()).padStart(2, '0');
            const minutes = String(now.getMinutes()).padStart(2, '0');
            const seconds = String(now.getSeconds()).padStart(2, '0');
            const timestamp = `${month}/${day} ${hours}:${minutes}:${seconds}`;
            
            return {
                text: text.trim(),
                duration: duration,
                confidence: avgConfidence || 'N/A',
                timestamp: timestamp,
                time: result.time || duration
            };
        } else if (result.code === 101) {
            // 无文本 - 格式化时间，去掉年份
            const now = new Date();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const hours = String(now.getHours()).padStart(2, '0');
            const minutes = String(now.getMinutes()).padStart(2, '0');
            const seconds = String(now.getSeconds()).padStart(2, '0');
            const timestamp = `${month}/${day} ${hours}:${minutes}:${seconds}`;
            
            return {
                text: '',
                duration: duration,
                confidence: 'N/A',
                timestamp: timestamp,
                time: result.time || duration
            };
        } else {
            // 失败
            throw new Error(result.data || '识别失败');
        }
    }
    
    // 使用 Tesseract.js 进行识别
    async function recognizeWithTesseract(blob, progressToast) {
        if (!checkTesseractLoaded()) {
            throw new Error('Tesseract.js 未加载，请刷新页面重试');
        }
        
        const startTime = Date.now();
        const { data: { text, words } } = await Tesseract.recognize(blob, 'chi_sim+eng', {
            logger: (m) => {
                if (progressToast) {
                    if (m.status === 'recognizing text') {
                        const progress = Math.round(m.progress * 100);
                        progressToast.querySelector('.copy-toast-content').textContent = `识别进度: ${progress}%`;
                    } else if (m.status === 'loading tesseract core') {
                        progressToast.querySelector('.copy-toast-content').textContent = '正在加载 OCR 引擎...';
                    } else if (m.status === 'initializing tesseract') {
                        progressToast.querySelector('.copy-toast-content').textContent = '正在初始化 OCR...';
                    } else if (m.status === 'loading language traineddata') {
                        progressToast.querySelector('.copy-toast-content').textContent = '正在加载语言模型...';
                    }
                }
            }
        });
        
        const endTime = Date.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);
        
        // 计算平均置信度
        let avgConfidence = 0;
        if (words && words.length > 0) {
            const confidences = words.map(w => w.confidence).filter(c => c !== undefined);
            if (confidences.length > 0) {
                avgConfidence = (confidences.reduce((a, b) => a + b, 0) / confidences.length).toFixed(1);
            }
        }
        
        // 格式化时间，去掉年份
        const now = new Date();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const timestamp = `${month}/${day} ${hours}:${minutes}:${seconds}`;
        
        return {
            text: text || '',
            duration: duration,
            confidence: avgConfidence || 'N/A',
            timestamp: timestamp,
            time: duration
        };
    }
    
    // 统一的 OCR 识别函数
    async function recognizeImage(blob, progressToast) {
        const config = await getOCREngine();
        
        if (config.engine === 'umiocr') {
            return await recognizeWithUmiOCR(blob, progressToast);
        } else {
            return await recognizeWithTesseract(blob, progressToast);
        }
    }
    
    // 获取倒计时设置
    function getOCRCountdownDuration() {
        return new Promise((resolve) => {
            chrome.storage.sync.get('ocrCountdownDuration', (result) => {
                resolve(result.ocrCountdownDuration || 3);
            });
        });
    }

    // 检测剪切板中的图片并进行 OCR 识别（全局可访问）
    window.detectAndOCRImage = async function(countdownSeconds) {
        // 如果未指定倒计时，从设置中获取
        if (countdownSeconds === undefined) {
            countdownSeconds = await getOCRCountdownDuration();
        }

        try {
            // 检查是否支持 Clipboard API
            if (!navigator.clipboard || !navigator.clipboard.read) {
                console.log('不支持 Clipboard API，跳过图片检测');
                return null;
            }
            
            // 读取剪切板内容
            const clipboardItems = await navigator.clipboard.read();
            
            // 查找图片
            for (const item of clipboardItems) {
                // 检查是否有图片类型
                const imageTypes = item.types.filter(type => type.startsWith('image/'));
                if (imageTypes.length > 0) {
                    const imageType = imageTypes[0];
                    const blob = await item.getType(imageType);
                    
                    // 检查图片大小（限制在 10MB 以内）
                    if (blob.size > 10 * 1024 * 1024) {
                        const errorToast = showOCRProgress('图片过大，请使用小于 10MB 的图片', true);
                        setTimeout(() => hideOCRProgress(errorToast), 3000);
                        return null;
                    }
                    
                    // 显示识别进度
                    const progressToast = showOCRProgress('正在识别图片中的文字...');
                    
                    try {
                        // 使用统一的 OCR 识别函数
                        const result = await recognizeImage(blob, progressToast);
                        
                        hideOCRProgress(progressToast);
                        
                        // 清理识别结果（去除多余空白和换行）
                        const cleanedText = result.text.trim().replace(/\s+/g, ' ').replace(/\n+/g, ' ');
                        
                        if (cleanedText) {
                            // 显示识别结果面板
                            showOCRResultPanel({
                                text: cleanedText,
                                duration: result.duration,
                                confidence: result.confidence,
                                timestamp: result.timestamp,
                                imageBlob: blob
                            }, countdownSeconds);
                            
                            return cleanedText;
                        } else {
                            const errorToast = showOCRProgress('未识别到文字内容', true);
                            setTimeout(() => hideOCRProgress(errorToast), 2000);
                            return null;
                        }
                    } catch (ocrError) {
                        hideOCRProgress(progressToast);
                        console.error('OCR 识别失败:', ocrError);
                        
                        // 提供更详细的错误信息
                        let errorMessage = 'OCR 识别失败，请重试';
                        if (ocrError.message) {
                            if (ocrError.message.includes('Umi-OCR 服务未启动')) {
                                errorMessage = 'Umi-OCR 服务未启动，请先启动 Umi-OCR 软件';
                            } else if (ocrError.message.includes('network') || ocrError.message.includes('fetch')) {
                                errorMessage = '网络错误，请检查网络连接后重试';
                            } else if (ocrError.message.includes('worker') || ocrError.message.includes('Tesseract')) {
                                errorMessage = 'OCR 引擎加载失败，请刷新页面重试';
                            } else {
                                errorMessage = `识别失败: ${ocrError.message.substring(0, 50)}`;
                            }
                        }
                        
                        const errorToast = showOCRProgress(errorMessage, true);
                        setTimeout(() => hideOCRProgress(errorToast), 3000);
                        return null;
                    }
                }
            }
            
            return null;
        } catch (error) {
            // 如果没有图片或权限不足，静默失败
            console.log('剪切板图片检测失败（可能是文本或其他内容）:', error);
            return null;
        }
    };
    
    // 监听输入事件
    searchInput.addEventListener('input', function() {
        updateButtonText(this.value);
    });
    
    // 处理图片 OCR 识别（全局可访问）
    window.handleImageOCR = async function(blob, countdownSeconds) {
        // 如果未指定倒计时，从设置中获取
        if (countdownSeconds === undefined) {
            countdownSeconds = await getOCRCountdownDuration();
        }

        const searchInput = document.getElementById('unified-search');
        if (!searchInput) return;
        
        // 检查图片大小（限制在 10MB 以内）
        if (blob.size > 10 * 1024 * 1024) {
            const errorToast = showOCRProgress('图片过大，请使用小于 10MB 的图片', true);
            setTimeout(() => hideOCRProgress(errorToast), 3000);
            return;
        }
        
        // 显示识别进度
        const progressToast = showOCRProgress('正在识别图片中的文字...');
        
        try {
            // 使用统一的 OCR 识别函数
            const result = await recognizeImage(blob, progressToast);
            
            hideOCRProgress(progressToast);
            
            // 清理识别结果
            const cleanedText = result.text.trim().replace(/\s+/g, ' ').replace(/\n+/g, ' ');
            
            if (cleanedText) {
                // 填入识别结果
                searchInput.value = cleanedText;
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                
                // 显示识别结果面板
                showOCRResultPanel({
                    text: cleanedText,
                    duration: result.duration,
                    confidence: result.confidence,
                    timestamp: result.timestamp,
                    imageBlob: blob
                }, countdownSeconds);
            } else {
                const errorToast = showOCRProgress('未识别到文字内容', true);
                setTimeout(() => hideOCRProgress(errorToast), 2000);
            }
        } catch (ocrError) {
            hideOCRProgress(progressToast);
            console.error('OCR 识别失败:', ocrError);
            
            // 提供更详细的错误信息
            let errorMessage = 'OCR 识别失败，请重试';
            if (ocrError.message) {
                if (ocrError.message.includes('Umi-OCR 服务未启动')) {
                    errorMessage = 'Umi-OCR 服务未启动，请先启动 Umi-OCR 软件';
                } else if (ocrError.message.includes('network') || ocrError.message.includes('fetch')) {
                    errorMessage = '网络错误，请检查网络连接后重试';
                } else if (ocrError.message.includes('worker') || ocrError.message.includes('Tesseract')) {
                    errorMessage = 'OCR 引擎加载失败，请刷新页面重试';
                } else {
                    errorMessage = `识别失败: ${ocrError.message.substring(0, 50)}`;
                }
            }
            
            const errorToast = showOCRProgress(errorMessage, true);
            setTimeout(() => hideOCRProgress(errorToast), 3000);
        }
    };
    
    // 监听粘贴事件（支持图片 OCR）
    searchInput.addEventListener('paste', async function(e) {
        // 检查是否有图片在剪切板中
        const items = e.clipboardData?.items;
        if (items) {
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.type.indexOf('image') !== -1) {
                    e.preventDefault();
                    
                    const blob = item.getAsFile();
                    if (blob) {
                        // 检查图片大小（限制在 10MB 以内）
                        if (blob.size > 10 * 1024 * 1024) {
                            const errorToast = showOCRProgress('图片过大，请使用小于 10MB 的图片', true);
                            setTimeout(() => hideOCRProgress(errorToast), 3000);
                            return;
                        }
                        
                        // 显示识别进度
                        const progressToast = showOCRProgress('正在识别图片中的文字...');
                        
                        // 使用统一的图片 OCR 处理函数
                        await window.handleImageOCR(blob);
                    }
                    return;
                }
            }
        }
        // 如果没有图片，允许默认的文本粘贴行为
    });
    
    // 右键快速粘贴功能（支持图片 OCR）
    searchInput.addEventListener('contextmenu', async function(e) {
        // 如果按住 Ctrl 键，恢复默认右键功能（用于查看代码等）
        if (e.ctrlKey || e.metaKey) {
            return;
        }
        
        e.preventDefault();
        e.stopPropagation();
        
        // 先聚焦输入框
        searchInput.focus();
        searchInput.select();
        
        // 首先尝试检测并识别剪切板中的图片
        const ocrText = window.detectAndOCRImage ? await window.detectAndOCRImage() : null;
        if (ocrText) {
            // 如果识别到文字，直接填入输入框
            searchInput.value = ocrText;
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }
        
        // 如果没有图片，则尝试读取文本
        // 尝试使用 Clipboard API
        if (navigator.clipboard && navigator.clipboard.readText) {
            navigator.clipboard.readText().then(function(clipboardText) {
                if (clipboardText) {
                    searchInput.value = clipboardText;
                    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                }
            }).catch(function(err) {
                console.log('Clipboard API 失败，尝试 execCommand:', err);
                // 备选方案：使用 document.execCommand
                try {
                    // 清空输入框，准备粘贴
                    searchInput.value = '';
                    document.execCommand('paste');
                    // 触发 input 事件
                    setTimeout(function() {
                        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                    }, 50);
                } catch (e) {
                    console.error('execCommand 也失败了:', e);
                }
            });
        } else {
            // 不支持 Clipboard API，使用 execCommand
            try {
                searchInput.value = '';
                document.execCommand('paste');
                setTimeout(function() {
                    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                }, 50);
            } catch (e) {
                console.error('粘贴失败:', e);
            }
        }
    });
    
    // 阿里巴巴搜索函数
    function searchAlibaba() {
        const searchContent = searchInput.value.trim();
        if (searchContent) {
            let url = '';
            
            // 检查是否有保存的商品ID（千牛ID模式）
            const productId = alibabaSearchButton.dataset.productId;
            if (productId && alibabaBtnText.textContent === '千牛ID搜索') {
                // 千牛ID模式：跳转千牛后台商品管理
                url = `https://qn.taobao.com/home.htm/SellManage/on_sale?current=1&pageSize=20&queryOuterId=&queryItemId=${encodeURIComponent(productId)}`;
            } else if (alibabaBtnText.textContent === '阿里ID' && /^\d{10,13}$/.test(searchContent)) {
                // 不确定模式：跳转1688商品详情页
                url = `https://detail.1688.com/offer/${searchContent}.html`;
            } else if (/^\d+$/.test(searchContent)) {
                // 正则判断：如果是纯数字，则跳转到商品详情页
                url = `https://detail.1688.com/offer/${searchContent}.html`;
            } else {
                // 否则跳转到搜索结果页，使用完整的URL格式，避免中文乱码
                url = `https://www.1688.com/zw/page.html?hpageId=old-sem-pc-list&keywords=${encodeURIComponent(searchContent)}&cosite=360daohang&location=mingzhan&trackid=&spm=a2638t.b_30496503.szyx_head.submit&keywordid=&bt=&exp=pcDacuIconExp%3AA%3BbuyerIntent%3AC%3BpcCpxGuessExp%3AB%3BpcCpxCpsExp%3AB%3BhotBangdanExp%3AB&ptid=017700000006fa43e9bf067e2a2a65c8`;
            }
            
            // 在新标签页中打开URL
            chrome.tabs.create({ url: url });
        } else {
            // 如果输入为空，提示用户
            alert('请输入ID或搜索内容');
        }
    }
    
    // 淘宝搜索函数
    function searchTaobao() {
        const searchContent = searchInput.value.trim();
        if (searchContent) {
            let url = '';
            
            // 检查是否有保存的商品ID（千牛ID模式）
            const productId = taobaoSearchButton.dataset.productId;
            if (productId && taobaoBtnText.textContent === '淘宝商品') {
                // 千牛ID模式：跳转前台商品页面
                url = `https://item.taobao.com/item.htm?id=${productId}`;
            } else if (taobaoBtnText.textContent === '千牛ID' && /^\d{10,13}$/.test(searchContent)) {
                // 不确定模式：跳转千牛后台商品管理
                url = `https://qn.taobao.com/home.htm/SellManage/on_sale?current=1&pageSize=20&queryOuterId=&queryItemId=${encodeURIComponent(searchContent)}`;
            } else if (/^\d+$/.test(searchContent)) {
                // 正则判断：如果是纯数字，则跳转到商品详情页
                url = `https://detail.tmall.com/item.htm?id=${searchContent}`;
            } else {
                // 否则跳转到搜索结果页，保留必要参数
                url = `https://s.taobao.com/search?commend=all&ie=utf8&initiative_id=tbindexz_20170306&page=1&preLoadOrigin=https%3A%2F%2Fwww.taobao.com&q=${encodeURIComponent(searchContent)}&search_type=item&sourceId=tb.index&spm=a21bo.jianhua%2Fa.search_manual.0&ssid=s5-e&tab=all`;
            }
            
            // 在新标签页中打开URL
            chrome.tabs.create({ url: url });
        } else {
            // 如果输入为空，提示用户
            alert('请输入ID或搜索内容');
        }
    }
    
    // 添加阿里巴巴搜索按钮点击事件
    alibabaSearchButton.addEventListener('click', searchAlibaba);
    
    // 添加淘宝搜索按钮点击事件
    taobaoSearchButton.addEventListener('click', searchTaobao);
    
    // 添加回车键事件
    searchInput.addEventListener('keypress', async function(e) {
        if (e.key === 'Enter') {
            // 如果识别到平台，执行平台跳转
            if (currentPlatformMatch && currentPlatformMatch.url) {
                // 检查是否开启自动复制
                const autoCopyCheckbox = document.getElementById('auto-copy-on-jump');
                if (autoCopyCheckbox && autoCopyCheckbox.checked) {
                    // 复制识别出的值到剪贴板
                    await copyToClipboard(currentPlatformMatch.value);
                    // 显示提示
                    showCopyToast(currentPlatformMatch.value);
                }
                // 跳转
                chrome.tabs.create({ url: currentPlatformMatch.url });
            } else {
                // 否则默认执行阿里巴巴搜索
                searchAlibaba();
            }
        }
    });
}

// 获取并显示用户实际设置的快捷键
function updateShortcutDisplay() {
    const shortcutElement = document.getElementById('current-shortcut');
    
    // 使用Chrome API获取用户设置的快捷键
    chrome.commands.getAll(function(commands) {
        for (let command of commands) {
            if (command.name === '_execute_action') {
                // 获取当前操作系统
                const isMac = navigator.userAgent.indexOf('Macintosh') !== -1;
                
                // 显示用户实际设置的快捷键或默认快捷键
                if (command.shortcut && command.shortcut !== '') {
                    // 对不同操作系统做特殊处理，确保显示格式一致
                    const displayShortcut = isMac ? 
                        `Mac: ${command.shortcut}` : 
                        `Windows: ${command.shortcut}`;
                    shortcutElement.textContent = displayShortcut;
                } else {
                    // 如果没有设置自定义快捷键，显示默认快捷键
                    const defaultShortcut = isMac ? 
                        'Mac: Ctrl+Shift+A (默认)' : 
                        'Windows: Alt+Shift+A (默认)';
                    shortcutElement.textContent = defaultShortcut;
                }
                break;
            }
        }
    });
}

// 设置快捷键功能
function setupShortcutFunction() {
    const shortcutButton = document.getElementById('shortcut-setting-btn');
    
    // 延迟更新快捷键显示，避免阻塞初始化
    setTimeout(updateShortcutDisplay, 100);
    
    // 添加按钮点击事件
    shortcutButton.addEventListener('click', function() {
        // 显示如何设置自定义快捷键的提示
        const message = '请在Chrome浏览器中按以下步骤设置自定义快捷键：\n\n1. 点击Chrome菜单 > 更多工具 > 扩展程序\n2. 点击右上角的\'键盘快捷键\'\n3. 找到\'阿里巴巴工具整合插件\'并设置您想要的快捷键';
        alert(message);
        
        // 打开Chrome扩展管理页面
        chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
}

// 设置赞赏码交互功能
function setupDonationInteraction() {
    const donationText = document.getElementById('donation-text');
    const qrcodePopup = document.getElementById('qrcode-popup');
    const closeBtn = document.getElementById('close-qrcode');
    
    // 鼠标悬停在"为爱发电"上时显示二维码
    donationText.addEventListener('mouseenter', function() {
        qrcodePopup.classList.add('show');
    });
    
    // 点击关闭按钮隐藏二维码
    closeBtn.addEventListener('click', function() {
        qrcodePopup.classList.remove('show');
    });
    
    // 阻止冒泡，确保点击关闭按钮时不会触发整个区域的事件
    closeBtn.addEventListener('click', function(e) {
        e.stopPropagation();
    });
    
    // 点击二维码区域外的任意地方不会自动隐藏二维码
    // 只有点击关闭按钮才会隐藏
}

// 设置标题赞赏码交互功能
function setupTitleDonationInteraction() {
    const titleElement = document.getElementById('title-with-donation');
    const titleQrcodePopup = document.getElementById('title-qrcode-popup');
    const closeTitleBtn = document.getElementById('close-title-qrcode');
    
    if (!titleElement || !titleQrcodePopup || !closeTitleBtn) return;
    
    // 鼠标悬停在标题上时显示二维码
    titleElement.addEventListener('mouseenter', function() {
        titleQrcodePopup.classList.add('show');
    });
    
    // 鼠标离开标题时隐藏二维码
    titleElement.addEventListener('mouseleave', function() {
        titleQrcodePopup.classList.remove('show');
    });
    
    // 鼠标悬停在二维码上时保持显示
    titleQrcodePopup.addEventListener('mouseenter', function() {
        titleQrcodePopup.classList.add('show');
    });
    
    // 鼠标离开二维码时隐藏
    titleQrcodePopup.addEventListener('mouseleave', function() {
        titleQrcodePopup.classList.remove('show');
    });
    
    // 点击关闭按钮隐藏二维码
    closeTitleBtn.addEventListener('click', function() {
        titleQrcodePopup.classList.remove('show');
    });
    
    // 阻止冒泡
    closeTitleBtn.addEventListener('click', function(e) {
        e.stopPropagation();
    });
}

// 平台快捷键映射
const platformShortcuts = {
    '1': 'platform-qianniu',
    '2': 'platform-xiaohongshu',
    '3': 'platform-douyin',
    '4': 'platform-kuaishou'
};

// 处理平台点击事件，添加交互效果
function handlePlatformClick(platformId) {
    const platformLink = document.getElementById(platformId);
    if (platformLink) {
        // 添加点击动画效果
        platformLink.style.transform = 'scale(0.95)';
        platformLink.style.backgroundColor = '#e0e0e0';
        
        // 恢复原始状态
        setTimeout(() => {
            platformLink.style.transform = '';
            platformLink.style.backgroundColor = '';
        }, 150);
        
        // 执行跳转
        window.open(platformLink.href, '_blank');
    }
}

// 处理快捷键事件
function handleKeyboardShortcuts(e) {
    // 检查是否按下了Alt键
    if (e.altKey) {
        const key = e.key;
        // 检查是否是数字键1-4
        if (platformShortcuts.hasOwnProperty(key)) {
            // 阻止浏览器默认的Alt快捷键行为
            e.preventDefault();
            e.stopPropagation();
            
            // 处理平台点击
            handlePlatformClick(platformShortcuts[key]);
        }
    }
}

// 设置平台快捷键功能
function setupPlatformShortcuts() {
    // 添加键盘事件监听器
    document.addEventListener('keydown', handleKeyboardShortcuts, { capture: true });
    
    // 为每个平台链接添加点击事件，实现交互效果
    Object.values(platformShortcuts).forEach(platformId => {
        const platformLink = document.getElementById(platformId);
        if (platformLink) {
            platformLink.addEventListener('click', (e) => {
                // 阻止默认跳转行为，使用我们的自定义处理
                e.preventDefault();
                handlePlatformClick(platformId);
            });
        }
    });
}

// 处理首页快捷键事件
function handleHomepageShortcuts(e) {
    // 根据按键打开对应的首页
    switch(e.key.toLowerCase()) {
        case 'l':
            // 打开阿里巴巴首页
            const alibabaLink = document.getElementById('link-alibaba');
            if (alibabaLink) {
                window.open(alibabaLink.href, '_blank');
            }
            break;
        case 'b':
            // 打开淘宝首页
            const taobaoLink = document.getElementById('link-taobao');
            if (taobaoLink) {
                window.open(taobaoLink.href, '_blank');
            }
            break;
        default:
            break;
    }
}

// 设置平台模态框功能
function setupPlatformModals() {
    const platformButtons = document.querySelectorAll('.platform-button');
    const modals = document.querySelectorAll('.platform-modal');
    let currentPlatform = null;
    let hideTimer = null;
    
    // 顶部平台按钮列表（淘宝、小红书、抖音、快手）
    const topPlatforms = ['taobao', 'xiaohongshu', 'douyin', 'kuaishou'];
    
    // 左侧平台按钮列表（阿里巴巴、淘宝首页）
    const leftPlatforms = ['alibaba', 'taobao-icon'];
    
    // 每个平台的主题颜色配置（与模态框头部渐变色一致）
    const platformColors = {
        'taobao': {
            fill: 'rgba(255, 239, 232, 1)',      // 淡橙色填充
            border: 'rgba(255, 80, 0, 0.3)'       // 橙色边框
        },
        'xiaohongshu': {
            fill: 'rgba(255, 235, 235, 1)',      // 淡红色填充
            border: 'rgba(255, 36, 66, 0.3)'     // 红色边框
        },
        'douyin': {
            fill: 'rgba(232, 245, 255, 1)',      // 淡蓝色填充
            border: 'rgba(0, 102, 255, 0.3)'     // 蓝色边框
        },
        'kuaishou': {
            fill: 'rgba(255, 235, 220, 1)',      // 淡橙色填充
            border: 'rgba(255, 80, 0, 0.3)'      // 橙色边框
        },
        'alibaba': {
            fill: 'rgba(255, 248, 245, 1)',      // 1688更淡橙色填充
            border: 'rgba(252, 115, 59, 0.15)'   // 1688更淡橙色边框
        },
        'taobao-icon': {
            fill: 'rgba(255, 250, 248, 1)',      // 淘宝更淡橙色填充
            border: 'rgba(255, 80, 0, 0.15)'     // 淘宝更淡橙色边框
        }
    };
    
    // 更新箭头位置，使其指向按钮中心
    const updateArrowPosition = (platform, modal) => {
        // 安全检查
        if (!platform || !modal) return;
        
        // 获取按钮元素
        const button = document.querySelector(`.platform-button[data-platform="${platform}"]`);
        if (!button) return;
        
        // 获取当前平台的颜色配置
        const colors = platformColors[platform] || { fill: 'white', border: '#e0e0e0' };
        
        // 顶部四个平台的模态框处理（箭头在顶部）
        if (topPlatforms.includes(platform)) {
            // 只在必要时更新类名，减少重排
            if (!modal.classList.contains('top-modal')) {
                modal.classList.add('top-modal');
                modal.classList.remove('left-modal');
            }
            
            // 获取按钮和模态框的位置信息
            const buttonRect = button.getBoundingClientRect();
            const modalRect = modal.getBoundingClientRect();
            
            // 计算按钮中心相对于模态框左边缘的位置
            const buttonCenterX = buttonRect.left + buttonRect.width / 2;
            const modalLeft = modalRect.left;
            const arrowLeft = buttonCenterX - modalLeft - 10;
            
            // 设置样式 - 只在位置变化时更新
            const styleId = `arrow-style-${platform}`;
            let styleElement = document.getElementById(styleId);
            if (!styleElement) {
                styleElement = document.createElement('style');
                styleElement.id = styleId;
                document.head.appendChild(styleElement);
            }
            
            // 检查是否需要更新样式（避免不必要的DOM操作）
            const outerArrowLeft = arrowLeft - 1;
            const newStyle = `
                #modal-${platform}.top-modal::before { 
                    left: ${outerArrowLeft}px; 
                    border-bottom-color: ${colors.border};
                }
                #modal-${platform}.top-modal::after { 
                    left: ${arrowLeft}px; 
                    border-bottom-color: ${colors.fill};
                }
            `;
            
            // 只有当样式变化时才更新，减少重排
            if (styleElement.textContent !== newStyle) {
                styleElement.textContent = newStyle;
            }
        }
        // 左侧两个平台的模态框处理（箭头在左侧）
        else if (leftPlatforms.includes(platform)) {
            // 只在必要时更新类名，减少重排
            if (!modal.classList.contains('left-modal')) {
                modal.classList.add('left-modal');
                modal.classList.remove('top-modal');
            }
            
            // 获取按钮和模态框的位置信息
            const buttonRect = button.getBoundingClientRect();
            const modalRect = modal.getBoundingClientRect();
            
            // 计算按钮中心相对于模态框顶部的位置
            const buttonCenterY = buttonRect.top + buttonRect.height / 2;
            const modalTop = modalRect.top;
            const arrowTop = buttonCenterY - modalTop - 10;
            
            // 设置样式 - 只在位置变化时更新
            const styleId = `arrow-style-${platform}`;
            let styleElement = document.getElementById(styleId);
            if (!styleElement) {
                styleElement = document.createElement('style');
                styleElement.id = styleId;
                document.head.appendChild(styleElement);
            }
            
            // 检查是否需要更新样式（避免不必要的DOM操作）
            const outerArrowTop = arrowTop - 1;
            const newStyle = `
                #modal-${platform}.left-modal::before { 
                    top: ${outerArrowTop}px; 
                    border-right-color: ${colors.border};
                }
                #modal-${platform}.left-modal::after { 
                    top: ${arrowTop}px; 
                    border-right-color: ${colors.fill};
                }
            `;
            
            // 只有当样式变化时才更新，减少重排
            if (styleElement.textContent !== newStyle) {
                styleElement.textContent = newStyle;
            }
        }
    };
    
    // 显示模态框
    const showModal = (platform, button) => {
        // 清除所有定时器
        clearTimeout(hideTimer);
        
        // 隐藏所有模态框
        hideAllModals();
        
        // 显示当前平台的模态框
        const modal = document.getElementById(`modal-${platform}`);
        if (modal) {
            modal.classList.add('show');
            currentPlatform = platform;
            
            // 使用 requestAnimationFrame 延迟更新箭头位置，确保模态框已渲染
            requestAnimationFrame(() => {
                try {
                    updateArrowPosition(platform, modal);
                } catch (e) {
                    console.warn('箭头位置更新失败:', e);
                }
            });
        }
    };
    
    // 隐藏所有模态框
    const hideAllModals = () => {
        modals.forEach(modal => {
            modal.classList.remove('show');
        });
        currentPlatform = null;
    };
    
    // 为每个平台按钮添加事件监听
    platformButtons.forEach(button => {
        const platform = button.dataset.platform;
        
        // 鼠标进入按钮，立即显示模态框
        button.addEventListener('mouseenter', () => {
            showModal(platform, button);
        });
        
        // 鼠标离开按钮，延迟隐藏模态框
        button.addEventListener('mouseleave', () => {
            hideTimer = setTimeout(() => {
                // 检查鼠标是否在任何模态框上
                const isMouseOnModal = Array.from(modals).some(modal => {
                    return modal.matches(':hover');
                });
                if (!isMouseOnModal) {
                    hideAllModals();
                }
            }, 100);
        });
        
        // 为左侧图标按钮添加点击事件，确保能跳转
        const link = button.querySelector('a');
        if (link && (platform === 'alibaba' || platform === 'taobao-icon')) {
            button.addEventListener('click', (e) => {
                // 阻止事件冒泡，避免触发其他事件
                e.stopPropagation();
                // 执行跳转
                window.open(link.href, '_blank');
            });
        }
    });
    
    // 为每个模态框添加事件监听
    modals.forEach(modal => {
        // 鼠标进入模态框，清除隐藏定时器
        modal.addEventListener('mouseenter', () => {
            clearTimeout(hideTimer);
        });
        
        // 鼠标离开模态框，立即隐藏
        modal.addEventListener('mouseleave', () => {
            hideTimer = setTimeout(() => {
                hideAllModals();
            }, 100);
        });
    });
    
    // 为整个插件面板添加鼠标离开事件，确保模态框正确隐藏
    const pluginBody = document.body;
    pluginBody.addEventListener('mouseleave', () => {
        hideAllModals();
    });
}

// 电商数据显示功能
function setupEcommerceDataDisplay() {
    const STORAGE_KEY = 'ecommerceData';
    
    // 平台ID到显示元素ID的映射
    const platformMapping = {
        'taobao': 'ecommerce-value-taobao',
        'xiaohongshu': 'ecommerce-value-xiaohongshu',
        'douyin': 'ecommerce-value-douyin',
        'kuaishou': 'ecommerce-value-kuaishou'
    };
    
    // 判断数据是否实时（5分钟内算实时）
    function isDataRealTime(updateTimeISO) {
        if (!updateTimeISO) return false;
        try {
            const updateTime = new Date(updateTimeISO);
            const now = new Date();
            const diffMinutes = (now - updateTime) / (1000 * 60);
            return diffMinutes <= 5; // 5分钟内算实时
        } catch (e) {
            return false;
        }
    }
    
    // 存储当前显示的数据，用于检测变化
    const currentDisplayedData = {
        taobao: null,
        xiaohongshu: null,
        douyin: null,
        kuaishou: null
    };
    
    // 更新单个平台的数据显示
    function updatePlatformDisplay(platform, data) {
        const elementId = platformMapping[platform];
        if (!elementId) return;
        
        const valueEl = document.getElementById(elementId);
        if (!valueEl) return;
        
        // 获取标签元素
        const labelId = elementId.replace('ecommerce-value-', 'ecommerce-label-');
        const labelEl = document.getElementById(labelId);
        
        // 只有当有有效数据时才更新显示
        if (data && data.payAmount && data.payAmount !== '--') {
            // 检查数据是否真正变化
            const existingData = currentDisplayedData[platform];
            const hasChanged = !existingData || 
                              existingData.payAmount !== data.payAmount ||
                              existingData.updateTime !== data.updateTime;
            
            if (!hasChanged) {
                console.log(`[电商数据] ${platform}数据未变化，跳过UI更新:`, data.payAmount);
                return; // 数据未变化，跳过UI更新
            }
            
            valueEl.textContent = '¥' + data.payAmount;
            valueEl.classList.remove('ecommerce-data-empty');
            
            // 更新标签文本，根据时间范围和实时性显示
            if (labelEl) {
                let displayLabel = '';
                const timeRangeLabel = data.timeRangeLabel || '实时';
                const isRealTime = isDataRealTime(data.updateTime);
                
                // 逻辑：
                // 1. 如果数据是实时更新的，直接显示"实时"
                // 2. 否则，如果已经确定了具体时间范围（昨日、本周、本月、上月、或具体日期），直接显示
                // 3. 否则，根据时间范围标签显示
                if (isRealTime) {
                    // 如果数据是实时更新的，直接显示"实时"
                    displayLabel = '实时';
                } else if (timeRangeLabel === '昨日' || timeRangeLabel === '本周' || timeRangeLabel === '本月' || 
                    timeRangeLabel === '上月' || timeRangeLabel.includes('日')) {
                    // 如果已经确定了具体时间范围，直接显示
                    displayLabel = timeRangeLabel;
                } else if (timeRangeLabel === '实时') {
                    // 如果时间范围标签为"实时"但数据不是实时的，显示"今日"
                    displayLabel = '今日';
                } else {
                    // 否则显示原始标签
                    displayLabel = timeRangeLabel;
                }
                
                labelEl.textContent = displayLabel + ':';
                
                // 根据实时性设置标签颜色
                labelEl.classList.remove('real-time', 'not-real-time');
                labelEl.classList.add(isRealTime ? 'real-time' : 'not-real-time');
            }
            
            // 更新 title 显示更新时间和时间范围
            const containerEl = valueEl.parentElement;
            if (containerEl && data.updateTimeDisplay) {
                const realTimeText = isDataRealTime(data.updateTime) ? '实时' : '非实时';
                const userSelectedRange = data.timeRangeLabel || '实时';
                const actualDisplayLabel = (userSelectedRange === '实时' && !isDataRealTime(data.updateTime)) ? '今日' : userSelectedRange;
                
                containerEl.title = `${actualDisplayLabel}支付金额: ¥${data.payAmount}\n更新时间: ${data.updateTimeDisplay} (${realTimeText})\n用户选择范围: ${userSelectedRange}\n(访问数据页面自动更新)`;
            }
            
            // 更新当前显示的数据记录
            currentDisplayedData[platform] = { ...data };
        } else {
            // 如果没有有效数据，保留之前的显示，不做任何更新
            console.log(`[电商数据] ${platform}未获取到有效数据，保留之前的显示`);
        }
    }
    
    // 加载所有平台数据（异步，使用 requestIdleCallback 避免阻塞主线程）
    function loadAllData() {
        if ('requestIdleCallback' in window) {
            requestIdleCallback(() => {
                chrome.storage.local.get(STORAGE_KEY, (result) => {
                    const allData = result[STORAGE_KEY] || {};
                    
                    // 更新每个平台的显示
                    Object.keys(platformMapping).forEach(platform => {
                        const data = allData[platform];
                        updatePlatformDisplay(platform, data);
                    });
                });
            });
        } else {
            // 浏览器不支持 requestIdleCallback，使用 setTimeout 延迟执行
            setTimeout(() => {
                chrome.storage.local.get(STORAGE_KEY, (result) => {
                    const allData = result[STORAGE_KEY] || {};
                    
                    // 更新每个平台的显示
                    Object.keys(platformMapping).forEach(platform => {
                        const data = allData[platform];
                        updatePlatformDisplay(platform, data);
                    });
                });
            }, 100);
        }
    }
    
    // 初始加载 - 延迟执行，避免阻塞主线程
    setTimeout(loadAllData, 100);
    
    // 监听数据更新消息
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.type === 'ECOMMERCE_DATA_UPDATED') {
            updatePlatformDisplay(message.platform, message.data);
            // 只更新相关平台的数据，不再重新加载所有数据，减少不必要的DOM操作
        }
        
        // 处理数据清零消息
        if (message.type === 'ECOMMERCE_DATA_RESET') {
            console.log('[电商数据] 收到数据清零消息:', message.message);
            // 清零所有平台的显示
            Object.keys(platformMapping).forEach(platform => {
                const elementId = platformMapping[platform];
                const valueEl = document.getElementById(elementId);
                const labelId = elementId.replace('ecommerce-value-', 'ecommerce-label-');
                const labelEl = document.getElementById(labelId);
                const containerEl = valueEl?.parentElement;
                
                if (valueEl) {
                    valueEl.textContent = '--';
                    valueEl.classList.add('ecommerce-data-empty');
                }
                
                if (labelEl) {
                    labelEl.textContent = '今日:';
                    labelEl.classList.remove('real-time', 'not-real-time');
                }
                
                if (containerEl) {
                    containerEl.title = '今日支付金额（点击生意参谋更新）';
                }
                
                // 清零当前显示的数据记录
                currentDisplayedData[platform] = null;
            });
            
            // 如果日历正在显示，刷新日历数据
            const calendarModal = document.getElementById('sales-calendar-modal');
            if (calendarModal && calendarModal.style.display === 'flex') {
                // 触发日历刷新
                const calendarRefreshEvent = new CustomEvent('calendar-refresh');
                document.dispatchEvent(calendarRefreshEvent);
            }
        }
    });
    
    // 手动获取按钮事件
    const manualFetchBtn = document.getElementById('manual-fetch-btn');
    const btnTextSpan = manualFetchBtn?.querySelector('span:last-child');
    let countdownTimer = null;
    
    // 更新倒计时显示
    function updateCountdown() {
        chrome.storage.sync.get('pluginSettings', (result) => {
            const settings = result.pluginSettings || {};
            const autoFetchEnabled = settings['auto-fetch-ecommerce-data'];
            
            if (!autoFetchEnabled) {
                // 关闭自动获取，只显示"获取销售数据"
                if (btnTextSpan) btnTextSpan.textContent = '获取销售数据';
                if (countdownTimer) {
                    clearInterval(countdownTimer);
                    countdownTimer = null;
                }
                return;
            }
            
            // 开启自动获取，从 alarm 获取下次执行时间
            chrome.alarms.get('ecommerce-data-fetch', (alarm) => {
                if (alarm && alarm.scheduledTime) {
                    const now = Date.now();
                    const remaining = Math.max(0, Math.floor((alarm.scheduledTime - now) / 60000));
                    
                    if (remaining > 0) {
                        if (btnTextSpan) btnTextSpan.textContent = `${remaining}分后获取`;
                    } else {
                        if (btnTextSpan) btnTextSpan.textContent = '即将获取';
                    }
                } else {
                    // 没有 alarm，可能刚开启还没创建
                    chrome.storage.local.get('fetchInterval', (localResult) => {
                        const interval = localResult.fetchInterval || 60;
                        if (btnTextSpan) btnTextSpan.textContent = `${interval}分后获取`;
                    });
                }
            });
        });
    }
    
    // 初始化倒计时（稍微延迟确保页面加载完成）
    setTimeout(updateCountdown, 200);
    // 每分钟更新一次倒计时
    countdownTimer = setInterval(updateCountdown, 60000);
    
    if (manualFetchBtn) {
        manualFetchBtn.addEventListener('click', function() {
            // 更新按钮状态
            this.disabled = true;
            if (btnTextSpan) btnTextSpan.textContent = '正在获取...';
            
            // 发送消息给 background 执行获取
            chrome.runtime.sendMessage({ type: 'MANUAL_FETCH_DATA' }, (response) => {
                // 30秒后恢复按钮
                setTimeout(() => {
                    manualFetchBtn.disabled = false;
                    updateCountdown();
                    // 重新加载数据
                    loadAllData();
                }, 30000);
            });
            
            // 提示用户
            alert('正在后台获取数据，请稍候...\n\n注意：需要保持各平台的登录状态');
        });
    }
    
    // 自动获取开关事件
    const autoFetchCheckbox = document.getElementById('auto-fetch-ecommerce-data');
    if (autoFetchCheckbox) {
        autoFetchCheckbox.addEventListener('change', function() {
            const isEnabled = this.checked;
            chrome.runtime.sendMessage({
                type: 'TOGGLE_AUTO_FETCH',
                enabled: isEnabled
            }, () => {
                // 等待 alarm 创建完成后再更新倒计时
                setTimeout(updateCountdown, 500);
            });
        });
    }
    
    // 自动获取设置面板交互
    const autoFetchItem = autoFetchCheckbox?.closest('.feature-card-item');
    const settingsPanel = document.getElementById('auto-fetch-settings');
    const intervalInput = document.getElementById('fetch-interval-input');
    const lastFetchTimeEl = document.getElementById('last-fetch-time');
    const autoFetchCountEl = document.getElementById('auto-fetch-count');
    
    let settingsPanelTimer = null;
    
    if (autoFetchItem && settingsPanel) {
        // 鼠标进入功能项或设置面板时显示
        const showPanel = () => {
            if (settingsPanelTimer) {
                clearTimeout(settingsPanelTimer);
                settingsPanelTimer = null;
            }
            settingsPanel.style.display = 'block';
        };
        
        // 鼠标离开时延迟隐藏
        const hidePanel = () => {
            settingsPanelTimer = setTimeout(() => {
                settingsPanel.style.display = 'none';
            }, 200);
        };
        
        // 功能项的 hover 事件
        autoFetchItem.addEventListener('mouseenter', showPanel);
        autoFetchItem.addEventListener('mouseleave', hidePanel);
        
        // 设置面板的 hover 事件（保持显示）
        settingsPanel.addEventListener('mouseenter', showPanel);
        settingsPanel.addEventListener('mouseleave', hidePanel);
    }
    
    // 加载保存的间隔时间和自动更新次数
    chrome.storage.local.get(['fetchInterval', 'lastFetchTime', 'autoFetchCount'], (result) => {
        if (intervalInput && result.fetchInterval) {
            intervalInput.value = result.fetchInterval;
        }
        if (lastFetchTimeEl && result.lastFetchTime) {
            lastFetchTimeEl.textContent = result.lastFetchTime;
        }
        if (autoFetchCountEl) {
            autoFetchCountEl.textContent = result.autoFetchCount || 0;
        }
    });
    
    // 实时保存间隔时间
    if (intervalInput) {
        intervalInput.addEventListener('input', function() {
            let value = parseInt(this.value) || 60;
            // 限制范围 5-1440 分钟
            if (value < 5) value = 5;
            if (value > 1440) value = 1440;
            
            chrome.storage.local.set({ fetchInterval: value });
            
            // 通知 background 更新定时器
            chrome.runtime.sendMessage({
                type: 'UPDATE_FETCH_INTERVAL',
                interval: value
            });
        });
    }
}

// 控制销售记录功能的显示/隐藏
function setupSalesRecordsVisibility() {
    const showSalesRecordsCheckbox = document.getElementById('show-sales-records');
    
    // 控制显示/隐藏的函数
    function toggleSalesRecords(show) {
        const body = document.body;
        if (show) {
            body.classList.remove('sales-records-hidden');
        } else {
            body.classList.add('sales-records-hidden');
        }
    }
    
    // 加载保存的设置
    chrome.storage.sync.get('showSalesRecords', (result) => {
        const showSalesRecords = result.showSalesRecords !== undefined ? result.showSalesRecords : true; // 默认启用
        if (showSalesRecordsCheckbox) {
            showSalesRecordsCheckbox.checked = showSalesRecords;
        }
        toggleSalesRecords(showSalesRecords);
    });
    
    // 监听开关变化
    if (showSalesRecordsCheckbox) {
        showSalesRecordsCheckbox.addEventListener('change', function() {
            const isEnabled = this.checked;
            chrome.storage.sync.set({ showSalesRecords: isEnabled });
            toggleSalesRecords(isEnabled);
        });
    }
}

// 销售日历功能
function setupSalesCalendar() {
    const calendarBtn = document.getElementById('sales-calendar-btn');
    const calendarModal = document.getElementById('sales-calendar-modal');
    const closeBtn = document.getElementById('calendar-close-btn');
    const prevMonthBtn = document.getElementById('calendar-prev-month');
    const nextMonthBtn = document.getElementById('calendar-next-month');
    const monthTitle = document.getElementById('calendar-month-title');
    const calendarGrid = document.getElementById('calendar-grid');
    
    let currentYear = new Date().getFullYear();
    let currentMonth = new Date().getMonth();
    let selectedDateKeys = []; // 选中的日期数组（支持多选）
    
    const DAILY_SALES_KEY = 'dailySalesHistory';
    
    // 格式化日期为 YYYY-MM-DD
    function formatDate(year, month, day) {
        return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    
    // 解析金额字符串（支持万、亿单位）
    function parseAmount(str) {
        if (!str || str === '--') return 0;
        
        // 移除¥符号和逗号
        let cleanStr = str.replace(/[¥,]/g, '').trim();
        
        // 检查是否包含单位
        let amount = 0;
        if (cleanStr.includes('万')) {
            // 提取数字部分
            const match = cleanStr.match(/[\d.]+/);
            if (match) {
                amount = parseFloat(match[0]) * 10000;
            }
        } else if (cleanStr.includes('亿')) {
            // 提取数字部分
            const match = cleanStr.match(/[\d.]+/);
            if (match) {
                amount = parseFloat(match[0]) * 100000000;
            }
        } else {
            // 纯数字
            amount = parseFloat(cleanStr) || 0;
        }
        
        return amount;
    }
    
    // 格式化日期显示（YYYY-MM-DD -> 12月24日）
    function formatDateDisplay(dateKey) {
        const date = new Date(dateKey);
        const month = date.getMonth() + 1;
        const day = date.getDate();
        return `${month}月${day}日`;
    }
    
    // 格式化日期范围显示
    function formatDateRangeDisplay(dateKeys) {
        if (dateKeys.length === 0) return '';
        if (dateKeys.length === 1) {
            return formatDateDisplay(dateKeys[0]);
        }
        
        // 排序日期
        const sortedDates = [...dateKeys].sort();
        const startDate = new Date(sortedDates[0]);
        const endDate = new Date(sortedDates[sortedDates.length - 1]);
        
        const startMonth = startDate.getMonth() + 1;
        const startDay = startDate.getDate();
        const endMonth = endDate.getMonth() + 1;
        const endDay = endDate.getDate();
        
        const dayCount = dateKeys.length;
        
        // 如果同一个月，只显示日期范围
        if (startMonth === endMonth) {
            return `${startMonth}月${startDay}日-${endDay}日 共${dayCount}天`;
        } else {
            return `${startMonth}月${startDay}日-${endMonth}月${endDay}日 共${dayCount}天`;
        }
    }
    
    // 更新当日汇总显示（支持多日期汇总）
    function updateDailySummary(salesData) {
        const dayTotals = {
            taobao: 0,
            xiaohongshu: 0,
            douyin: 0,
            kuaishou: 0
        };
        
        // 汇总所有选中日期的数据
        selectedDateKeys.forEach(dateKey => {
            const dayData = salesData[dateKey] || {};
            dayTotals.taobao += parseAmount(dayData.taobao);
            dayTotals.xiaohongshu += parseAmount(dayData.xiaohongshu);
            dayTotals.douyin += parseAmount(dayData.douyin);
            dayTotals.kuaishou += parseAmount(dayData.kuaishou);
        });
        
        document.getElementById('calendar-daily-taobao').textContent = `¥${dayTotals.taobao.toFixed(2)}`;
        document.getElementById('calendar-daily-xiaohongshu').textContent = `¥${dayTotals.xiaohongshu.toFixed(2)}`;
        document.getElementById('calendar-daily-douyin').textContent = `¥${dayTotals.douyin.toFixed(2)}`;
        document.getElementById('calendar-daily-kuaishou').textContent = `¥${dayTotals.kuaishou.toFixed(2)}`;
        
        const dailyTotal = dayTotals.taobao + dayTotals.xiaohongshu + dayTotals.douyin + dayTotals.kuaishou;
        
        // 更新标题显示
        const summaryTitle = document.getElementById('calendar-daily-summary-title');
        const dailyTotalTitle = document.querySelector('#calendar-daily-total').parentElement.querySelector('div:first-child');
        
        if (selectedDateKeys.length > 1) {
            const dateRange = formatDateRangeDisplay(selectedDateKeys);
            if (summaryTitle) summaryTitle.textContent = `${dateRange}汇总`;
            if (dailyTotalTitle) dailyTotalTitle.textContent = `${selectedDateKeys.length}日总计`;
        } else if (selectedDateKeys.length === 1) {
            const dateDisplay = formatDateDisplay(selectedDateKeys[0]);
            if (summaryTitle) summaryTitle.textContent = `${dateDisplay}汇总`;
            if (dailyTotalTitle) dailyTotalTitle.textContent = '当日总计';
        } else {
            if (summaryTitle) summaryTitle.textContent = '当日汇总';
            if (dailyTotalTitle) dailyTotalTitle.textContent = '当日总计';
        }
        
        document.getElementById('calendar-daily-total').textContent = `¥${dailyTotal.toFixed(2)}`;
    }
    
    // 渲染日历
    function renderCalendar(salesData) {
        const firstDay = new Date(currentYear, currentMonth, 1);
        const lastDay = new Date(currentYear, currentMonth + 1, 0);
        const startDay = firstDay.getDay();
        const daysInMonth = lastDay.getDate();
        
        monthTitle.textContent = `${currentYear}年${currentMonth + 1}月`;
        calendarGrid.innerHTML = '';
        
        // 填充日期
        const today = new Date();
        const todayKey = formatDate(today.getFullYear(), today.getMonth(), today.getDate());
        
        // 过滤掉不在当前月份的选中日期
        const currentMonthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
        selectedDateKeys = selectedDateKeys.filter(key => key.startsWith(currentMonthPrefix));
        
        // 如果过滤后没有选中日期，且今天在当前显示的月份，则默认选中今天
        if (selectedDateKeys.length === 0 && today.getFullYear() === currentYear && today.getMonth() === currentMonth) {
            selectedDateKeys = [todayKey];
        }
        
        // 月度统计
        let monthTotals = { taobao: 0, xiaohongshu: 0, douyin: 0, kuaishou: 0 };
        
        // 填充前面的空白
        for (let i = 0; i < startDay; i++) {
            const emptyCell = document.createElement('div');
            emptyCell.style.cssText = 'padding: 4px; text-align: center;';
            calendarGrid.appendChild(emptyCell);
        }
        
        // 更新选中日期的汇总显示
        updateDailySummary(salesData);
        
        // 计算选中范围的起始和结束日期
        let rangeStart = null;
        let rangeEnd = null;
        if (selectedDateKeys.length > 0) {
            const sortedKeys = [...selectedDateKeys].sort();
            rangeStart = sortedKeys[0];
            rangeEnd = sortedKeys[sortedKeys.length - 1];
        }
        
        for (let day = 1; day <= daysInMonth; day++) {
            const dateKey = formatDate(currentYear, currentMonth, day);
            const dayData = salesData[dateKey] || {};
            const dayTotal = (parseAmount(dayData.taobao) + parseAmount(dayData.xiaohongshu) + 
                            parseAmount(dayData.douyin) + parseAmount(dayData.kuaishou));
            
            // 累加月度统计
            monthTotals.taobao += parseAmount(dayData.taobao);
            monthTotals.xiaohongshu += parseAmount(dayData.xiaohongshu);
            monthTotals.douyin += parseAmount(dayData.douyin);
            monthTotals.kuaishou += parseAmount(dayData.kuaishou);
            
            const isToday = today.getFullYear() === currentYear && 
                           today.getMonth() === currentMonth && 
                           today.getDate() === day;
            
            const isSelected = selectedDateKeys.includes(dateKey);
            
            // 判断在范围中的位置
            let positionInRange = 'none'; // 'start', 'end', 'between', 'single', 'none'
            if (isSelected && selectedDateKeys.length === 1) {
                positionInRange = 'single';
            } else if (isSelected && selectedDateKeys.length > 1) {
                if (dateKey === rangeStart && dateKey === rangeEnd) {
                    positionInRange = 'single';
                } else if (dateKey === rangeStart) {
                    positionInRange = 'start';
                } else if (dateKey === rangeEnd) {
                    positionInRange = 'end';
                } else {
                    positionInRange = 'between';
                }
            }
            
            // 判断是否在范围内（用于显示范围背景）
            const isInRange = selectedDateKeys.length > 1 && 
                             dateKey >= rangeStart && 
                             dateKey <= rangeEnd;
            
            // 创建日期单元格容器（使用flex布局实现范围背景）
            const dayCellWrapper = document.createElement('div');
            dayCellWrapper.style.cssText = `
                display: flex;
                align-items: stretch;
                min-height: 40px;
            `;
            
            // 判断左右space是否显示范围背景（用于连接效果）
            // 左侧space：在范围内但不是起始日期时显示
            const showLeftBg = isInRange && positionInRange !== 'start' && positionInRange !== 'single';
            // 右侧space：在范围内但不是结束日期时显示
            const showRightBg = isInRange && positionInRange !== 'end' && positionInRange !== 'single';
            
            // 左侧范围填充（连接背景）
            const leftSpace = document.createElement('div');
            leftSpace.className = 'calendar-range-left';
            leftSpace.style.cssText = `
                flex: 1;
                background: ${showLeftBg ? '#e6f7ff' : 'transparent'};
                transition: background 0.2s;
            `;
            dayCellWrapper.appendChild(leftSpace);
            
            // 日期单元格
            const dayCell = document.createElement('div');
            let cellBg = 'transparent';
            let cellColor = '#333';
            let borderRadius = '4px';
            let fontWeight = 'normal';
            
            if (positionInRange === 'single') {
                // 单选：渐变蓝色背景，白色文字
                cellBg = 'linear-gradient(135deg, #409eff 0%, #66b1ff 100%)';
                cellColor = '#fff';
                fontWeight = '600';
            } else if (positionInRange === 'start') {
                // 范围起始：渐变蓝色背景，白色文字，左边圆角
                cellBg = 'linear-gradient(135deg, #409eff 0%, #66b1ff 100%)';
                cellColor = '#fff';
                borderRadius = '4px 0 0 4px';
                fontWeight = '600';
            } else if (positionInRange === 'end') {
                // 范围结束：渐变蓝色背景，白色文字，右边圆角
                cellBg = 'linear-gradient(135deg, #409eff 0%, #66b1ff 100%)';
                cellColor = '#fff';
                borderRadius = '0 4px 4px 0';
                fontWeight = '600';
            } else if (positionInRange === 'between') {
                // 范围中间：浅蓝色背景
                cellBg = '#e6f7ff';
                cellColor = '#333';
            } else if (isToday) {
                cellBg = '#f0f0f0';
                cellColor = '#666';
            } else if (dayTotal > 0) {
                cellBg = '#fff';
            }
            
            // 根据背景颜色设置金额颜色，确保对比明显
            let amountColor = '#666'; // 默认深灰色
            if (positionInRange === 'single' || positionInRange === 'start' || positionInRange === 'end') {
                // 选中日期：蓝色渐变背景，金额用白色
                amountColor = '#fff';
            } else if (positionInRange === 'between') {
                // 范围中间：浅蓝色背景，金额用深蓝色形成对比
                amountColor = '#1890ff';
            } else if (isToday) {
                // 今天：浅灰色背景，金额用深灰色
                amountColor = '#333';
            } else if (dayTotal > 0) {
                // 有数据的普通日期：白色背景，金额用深灰色
                amountColor = '#333';
            }
            
            dayCell.className = 'calendar-day-cell';
            dayCell.dataset.dateKey = dateKey;
            dayCell.style.cssText = `
                padding: 4px 2px; 
                text-align: center; 
                border-radius: ${borderRadius}; 
                cursor: pointer;
                background: ${cellBg};
                color: ${cellColor};
                transition: all 0.2s;
                flex-shrink: 0;
                min-width: 32px;
            `;
            dayCell.innerHTML = `
                <div style="font-size: 14px; color: ${cellColor}; font-weight: ${fontWeight};">${day}</div>
                ${dayTotal > 0 ? `<div class="day-amount" style="font-size: 11px; color: ${amountColor}; margin-top: 2px; font-weight: 500;">¥${dayTotal.toFixed(0)}</div>` : ''}
            `;
            
            // 保存原始背景色和金额颜色用于hover恢复
            const originalBg = cellBg;
            const originalAmountColor = amountColor;
            
            // 获取金额元素（如果存在）
            const amountElement = dayCell.querySelector('.day-amount');
            
            // 添加hover效果（预选颜色）
            dayCell.addEventListener('mouseenter', function() {
                if (!isSelected) {
                    // 未选中时显示预选颜色（浅蓝色）
                    this.style.background = '#e6f7ff';
                    // hover时金额用深蓝色，与浅蓝色背景形成对比
                    if (amountElement) {
                        amountElement.style.color = '#1890ff';
                    }
                }
            });
            
            dayCell.addEventListener('mouseleave', function() {
                if (!isSelected) {
                    // 恢复原始背景和金额颜色
                    this.style.background = originalBg;
                    if (amountElement) {
                        amountElement.style.color = originalAmountColor;
                    }
                }
            });
            
            dayCellWrapper.appendChild(dayCell);
            
            // 右侧范围填充（连接背景）
            const rightSpace = document.createElement('div');
            rightSpace.className = 'calendar-range-right';
            rightSpace.style.cssText = `
                flex: 1;
                background: ${showRightBg ? '#e6f7ff' : 'transparent'};
                transition: background 0.2s;
            `;
            dayCellWrapper.appendChild(rightSpace);
            
            // 点击日期事件（支持Ctrl和Shift多选）
            dayCell.addEventListener('click', (e) => {
                e.stopPropagation();
                const index = selectedDateKeys.indexOf(dateKey);
                
                if (e.shiftKey && selectedDateKeys.length > 0) {
                    // Shift 键按下，范围选择模式
                    // 获取上次选中的日期（最后一个）
                    const lastSelectedKey = selectedDateKeys[selectedDateKeys.length - 1];
                    const lastDate = new Date(lastSelectedKey);
                    const currentDate = new Date(dateKey);
                    
                    // 确保 lastDate 在 currentDate 之前
                    let startDate, endDate;
                    if (lastDate <= currentDate) {
                        startDate = new Date(lastDate);
                        endDate = new Date(currentDate);
                    } else {
                        startDate = new Date(currentDate);
                        endDate = new Date(lastDate);
                    }
                    
                    // 清空当前选择，重新选择范围
                    selectedDateKeys = [];
                    
                    // 添加范围内的所有日期
                    const tempDate = new Date(startDate);
                    while (tempDate <= endDate) {
                        const rangeKey = formatDate(tempDate.getFullYear(), tempDate.getMonth(), tempDate.getDate());
                        selectedDateKeys.push(rangeKey);
                        tempDate.setDate(tempDate.getDate() + 1);
                    }
                } else if (e.ctrlKey || e.metaKey) {
                    // Ctrl/Cmd 键按下，多选模式
                    if (index > -1) {
                        // 已选中，取消选中
                        selectedDateKeys.splice(index, 1);
                    } else {
                        // 未选中，添加到选中列表
                        selectedDateKeys.push(dateKey);
                    }
                } else {
                    // 普通点击，单选模式（清空之前的选择）
                    selectedDateKeys = [dateKey];
                }
                
                // 更新汇总显示
                updateDailySummary(salesData);
                // 重新渲染以更新选中状态
                renderCalendar(salesData);
            });
            
            // 悬停提示
            if (dayTotal > 0) {
                dayCell.title = `${dateKey}\n淘宝: ¥${dayData.taobao || 0}\n小红书: ¥${dayData.xiaohongshu || 0}\n抖音: ¥${dayData.douyin || 0}\n快手: ¥${dayData.kuaishou || 0}\n\n提示：Ctrl+点击可多选，Shift+点击可范围选择`;
            } else {
                dayCell.title = `${dateKey}\n无数据\n\n提示：Ctrl+点击可多选，Shift+点击可范围选择`;
            }
            
            calendarGrid.appendChild(dayCellWrapper);
        }
        
        // 更新月度统计
        document.getElementById('calendar-taobao-total').textContent = `¥${monthTotals.taobao.toFixed(2)}`;
        document.getElementById('calendar-xiaohongshu-total').textContent = `¥${monthTotals.xiaohongshu.toFixed(2)}`;
        document.getElementById('calendar-douyin-total').textContent = `¥${monthTotals.douyin.toFixed(2)}`;
        document.getElementById('calendar-kuaishou-total').textContent = `¥${monthTotals.kuaishou.toFixed(2)}`;
        
        const grandTotal = monthTotals.taobao + monthTotals.xiaohongshu + monthTotals.douyin + monthTotals.kuaishou;
        document.getElementById('calendar-month-total').textContent = `¥${grandTotal.toFixed(2)}`;
        
        // 更新当月总计（在当日汇总区域显示）
        document.getElementById('calendar-month-summary-total').textContent = `¥${grandTotal.toFixed(2)}`;
    }
    
    // 从模态框DOM元素获取当前显示的销售数据
    function getCurrentDisplayData() {
        const getValue = (elementId) => {
            const el = document.getElementById(elementId);
            if (!el) return null;
            const text = el.textContent.trim();
            if (text === '--' || !text) return null;
            // 移除¥符号和逗号，返回纯数字字符串
            return text.replace(/[¥,]/g, '');
        };
        
        return {
            taobao: getValue('ecommerce-value-taobao'),
            xiaohongshu: getValue('ecommerce-value-xiaohongshu'),
            douyin: getValue('ecommerce-value-douyin'),
            kuaishou: getValue('ecommerce-value-kuaishou')
        };
    }
    
    // 加载销售数据并渲染
    function loadAndRender() {
        // 同时加载历史数据、存储数据和DOM显示的实时数据
        chrome.storage.local.get([DAILY_SALES_KEY, 'ecommerceData'], (result) => {
            const salesData = result[DAILY_SALES_KEY] || {};
            const currentData = result.ecommerceData || {};
            
            // 从DOM元素获取当前显示的实时数据（优先级最高）
            const displayData = getCurrentDisplayData();
            
            // 将当前最新数据合并到当天的历史记录中
            const today = new Date();
            const todayKey = formatDate(today.getFullYear(), today.getMonth(), today.getDate());
            
            if (!salesData[todayKey]) {
                salesData[todayKey] = {};
            }
            
            // 获取各个平台的标签文本，用于判断时间范围
            const getLabel = (platform) => {
                const labelId = `ecommerce-label-${platform}`;
                const labelEl = document.getElementById(labelId);
                if (!labelEl) return null;
                return labelEl.textContent.trim();
            };
            
            const taobaoLabel = getLabel('taobao');
            const xiaohongshuLabel = getLabel('xiaohongshu');
            const douyinLabel = getLabel('douyin');
            const kuaishouLabel = getLabel('kuaishou');
            
            // 优先使用DOM显示的实时数据，其次使用存储的数据
            // 但只保存"今日"或"实时"的数据，忽略"本周"、"本月"等其他时间范围的数据
            if (displayData.taobao && (taobaoLabel === '今日:' || taobaoLabel === '实时:')) {
                salesData[todayKey].taobao = displayData.taobao;
            } else if (currentData.taobao?.payAmount && 
                      (currentData.taobao.timeRangeLabel === '今日' || currentData.taobao.timeRangeLabel === '实时')) {
                salesData[todayKey].taobao = currentData.taobao.payAmount;
            }
            
            if (displayData.xiaohongshu && (xiaohongshuLabel === '今日:' || xiaohongshuLabel === '实时:')) {
                salesData[todayKey].xiaohongshu = displayData.xiaohongshu;
            } else if (currentData.xiaohongshu?.payAmount && 
                      (currentData.xiaohongshu.timeRangeLabel === '今日' || currentData.xiaohongshu.timeRangeLabel === '实时')) {
                salesData[todayKey].xiaohongshu = currentData.xiaohongshu.payAmount;
            }
            
            if (displayData.douyin && (douyinLabel === '今日:' || douyinLabel === '实时:')) {
                salesData[todayKey].douyin = displayData.douyin;
            } else if (currentData.douyin?.payAmount && 
                      (currentData.douyin.timeRangeLabel === '今日' || currentData.douyin.timeRangeLabel === '实时')) {
                salesData[todayKey].douyin = currentData.douyin.payAmount;
            }
            
            if (displayData.kuaishou && (kuaishouLabel === '今日:' || kuaishouLabel === '实时:')) {
                salesData[todayKey].kuaishou = displayData.kuaishou;
            } else if (currentData.kuaishou?.payAmount && 
                      (currentData.kuaishou.timeRangeLabel === '今日' || currentData.kuaishou.timeRangeLabel === '实时')) {
                salesData[todayKey].kuaishou = currentData.kuaishou.payAmount;
            }
            
            // 保存修改后的销售数据到本地存储
            chrome.storage.local.set({ [DAILY_SALES_KEY]: salesData });
            
            renderCalendar(salesData);
        });
    }
    
    // 定时刷新日历数据（每5秒检查一次DOM变化）
    let calendarRefreshTimer = null;
    
    // 监听数据更新
    chrome.runtime.onMessage.addListener((message) => {
        if (message.type === 'ECOMMERCE_DATA_UPDATED' && calendarModal.style.display === 'flex') {
            // 如果日历正在显示，刷新数据
            loadAndRender();
        }
        
        // 处理数据清零消息，刷新日历
        if (message.type === 'ECOMMERCE_DATA_RESET' && calendarModal.style.display === 'flex') {
            // 如果日历正在显示，刷新数据
            loadAndRender();
        }
    });
    
    // 监听自定义日历刷新事件
    document.addEventListener('calendar-refresh', () => {
        if (calendarModal && calendarModal.style.display === 'flex') {
            loadAndRender();
        }
    });
    
    // 启动定时刷新
    function startCalendarRefresh() {
        if (calendarRefreshTimer) {
            clearInterval(calendarRefreshTimer);
        }
        calendarRefreshTimer = setInterval(() => {
            if (calendarModal && calendarModal.style.display === 'flex') {
                loadAndRender();
            }
        }, 5000); // 每5秒刷新一次
    }
    
    // 停止定时刷新
    function stopCalendarRefresh() {
        if (calendarRefreshTimer) {
            clearInterval(calendarRefreshTimer);
            calendarRefreshTimer = null;
        }
    }
    
    // 显示日历
    if (calendarBtn) {
        calendarBtn.addEventListener('click', () => {
            currentYear = new Date().getFullYear();
            currentMonth = new Date().getMonth();
            // 默认选中今天
            const today = new Date();
            const todayKey = formatDate(today.getFullYear(), today.getMonth(), today.getDate());
            selectedDateKeys = [todayKey];
            calendarModal.style.display = 'flex';
            loadAndRender();
            startCalendarRefresh(); // 启动定时刷新
        });
    }
    
    // 关闭日历
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            calendarModal.style.display = 'none';
            stopCalendarRefresh(); // 停止定时刷新
        });
    }
    
    // 点击遮罩关闭
    if (calendarModal) {
        calendarModal.addEventListener('click', (e) => {
            if (e.target === calendarModal) {
                calendarModal.style.display = 'none';
                stopCalendarRefresh(); // 停止定时刷新
            }
        });
    }
    
    // 上个月
    if (prevMonthBtn) {
        prevMonthBtn.addEventListener('click', () => {
            currentMonth--;
            if (currentMonth < 0) {
                currentMonth = 11;
                currentYear--;
            }
            loadAndRender();
        });
    }
    
    // 下个月
    if (nextMonthBtn) {
        nextMonthBtn.addEventListener('click', () => {
            currentMonth++;
            if (currentMonth > 11) {
                currentMonth = 0;
                currentYear++;
            }
            loadAndRender();
        });
    }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    // 关键功能：优先执行，确保插件核心功能快速可用
    PerformanceMonitor.logSync('Popup页面关键功能初始化', () => {
        initSettings();
        setupUnifiedSearchFunction(); // 搜索功能是核心，优先初始化
        
        // 让统一搜索输入框自动获取焦点
        const unifiedSearchInput = document.getElementById('unified-search');
        if (unifiedSearchInput) {
            unifiedSearchInput.focus();
        }
        
        // 关键事件监听器：只添加必要的事件监听器
        addEventListeners();
        
        // 添加首页快捷键监听器
        document.addEventListener('keydown', handleHomepageShortcuts);
    }, { category: 'Popup初始化' });
    
    // 非关键功能：延迟执行，避免阻塞主线程
    const initNonCriticalFeatures = () => {
        PerformanceMonitor.logSync('Popup页面非关键功能初始化', () => {
            // 平台相关功能
            setupPlatformShortcuts();
            setupPlatformModals();
            
            // 辅助功能
            setupShortcutFunction();
            setupDonationInteraction();
            setupTitleDonationInteraction();
            setupSalesRecordsVisibility();
            updateSmartJumpTooltip();
            
            // 数据显示相关功能
            setupEcommerceDataDisplay();
            setupSalesCalendar();
            
            // 拖拽和右键粘贴功能
            setupGlobalDragAndPaste();
            
            // 版本信息点击事件
            const versionInfo = document.getElementById('version-info');
            if (versionInfo) {
                versionInfo.addEventListener('click', () => {
                    chrome.tabs.create({ url: chrome.runtime.getURL('changelog.html') });
                });
            }
        }, { category: 'Popup初始化' });
    };
    
    // 使用 requestIdleCallback 或 setTimeout 延迟执行非关键功能
    // 优先使用 requestIdleCallback，如果浏览器不支持则使用 setTimeout
    if ('requestIdleCallback' in window) {
        requestIdleCallback(initNonCriticalFeatures, { timeout: 500 });
    } else {
        setTimeout(initNonCriticalFeatures, 100);
    }
});

// 更新智能跳转功能的提示信息，显示支持的解析规则
function updateSmartJumpTooltip() {
    const label = document.querySelector('label[for="smart-jump-enabled"]');
    if (!label) return;

    // 按平台分组规则
    const platformMap = {};
    
    // 1. 处理 platformRules (显式列出所有规则名称)
    if (typeof platformRules !== 'undefined') {
        platformRules.forEach(rule => {
            // 尝试从名称中提取平台名
            let platform = rule.name;
            // 简单的启发式分组
            if (rule.name.includes('淘宝')) platform = '淘宝';
            else if (rule.name.includes('1688')) platform = '1688';
            else if (rule.name.includes('小红书')) platform = '小红书';
            else if (rule.name.includes('抖音')) platform = '抖音';
            else if (rule.name.includes('快手')) platform = '快手';
            else if (rule.name.includes('千牛')) platform = '千牛';
            else if (rule.name.includes('京东')) platform = '京东';
            else if (rule.name.includes('拼多多')) platform = '拼多多';
            else if (rule.name.includes('B站')) platform = 'B站';
            
            if (!platformMap[platform]) {
                platformMap[platform] = new Set();
            }
            
            // 直接使用规则名称，不进行简化，确保完整显示
            let type = rule.name;
            
            // 稍微优化一下描述，加上括号说明关键特征，方便用户区分
            if (rule.name === '淘宝商品') type = '淘宝商品链接(id=...)';
            else if (rule.name === '淘宝短链') type = '淘宝短链/淘口令(e.tb.cn)';
            else if (rule.name === '1688短链') type = '1688短链(qr.1688.com)';
            else if (rule.name === '1688商品') type = '1688商品详情链接';
            else if (rule.name === '1688店铺') type = '1688店铺链接';
            else if (rule.name === '抖音') type = '抖音短链(v.douyin.com)';
            else if (rule.name === '小红书') type = '小红书短链(xhslink.com)';
            else if (rule.name === '小红书订单') type = '小红书售后订单(P开头)';
            else if (rule.name === '抖音订单') type = '抖音订单号(抖音+19位数字...)';
            else if (rule.name === '快手订单') type = '快手订单号(快手+16-30位数字...)';
            else if (rule.name === '千牛订单') type = '千牛订单号(用户名+19位数字)';
            else if (rule.name === '小红书商品') type = '小红书商品ID(24-28位十六进制)';
            else if (rule.name === '京东') type = '京东商品链接';
            else if (rule.name === '拼多多') type = '拼多多短链(p.pinduoduo.com)';
            else if (rule.name === 'B站') type = 'B站视频链接';

            platformMap[platform].add(type);
        });
    }

    // 2. 补充纯数字规则支持说明 (基于 parseInput 中的逻辑)
    // 确保这里的描述与 parseInput 中的逻辑完全一致
    
    // 抖音
    if (!platformMap['抖音']) platformMap['抖音'] = new Set();
    // parseInput line 534: const isDouyinByPrefix = orderPrefix === '69';
    platformMap['抖音'].add('纯数字订单号(19位, 69开头)');
    
    // 千牛
    if (!platformMap['千牛']) platformMap['千牛'] = new Set();
    // parseInput line 535: const isQianniuByPrefix = orderPrefix === '49' || orderPrefix === '31';
    // parseInput line 577: 其他情况：默认判断为千牛订单号
    platformMap['千牛'].add('纯数字订单号(19位, 49/31开头或默认)');
    
    // 快手
    if (!platformMap['快手']) platformMap['快手'] = new Set();
    // parseInput line 509: match(/(?<!\d)((?:25|26)\d{14,28})(?!\d)/)
    platformMap['快手'].add('纯数字订单号(16-30位, 25/26开头)');

    // 3. 构建提示文本
    let tooltip = '开启后，在网页中划选文字将显示快捷操作气泡，并在右键菜单中显示工具选项\n\n支持的功能设置：\n• 仅显示匹配项：只在符合解析条件时显示气泡\n• 鼠标悬停模式：鼠标悬停在链接或文本上时自动显示气泡\n\n支持的解析规则：';
    
    // 固定的顺序，常用平台在前
    const orderedPlatforms = ['淘宝', '1688', '抖音', '快手', '小红书', '千牛', '京东', '拼多多', 'B站'];
    
    orderedPlatforms.forEach(platform => {
        if (platformMap[platform] && platformMap[platform].size > 0) {
            const types = Array.from(platformMap[platform]).join('\n  - ');
            tooltip += `\n• ${platform}：\n  - ${types}`;
        }
    });
    
    // 添加剩余的平台（如果有的话）
    Object.keys(platformMap).forEach(platform => {
        if (!orderedPlatforms.includes(platform) && platformMap[platform].size > 0) {
             const types = Array.from(platformMap[platform]).join('\n  - ');
            tooltip += `\n• ${platform}：\n  - ${types}`;
        }
    });
    
    // 补充通用链接规则 (parseInput line 491)
    tooltip += `\n• 通用：\n  - http/https/www开头的通用链接`;

    label.title = tooltip;
}

// 设置整个插件的拖拽和右键粘贴功能
function setupGlobalDragAndPaste() {
    const body = document.body;
    let dragOverlay = null;
    
    // 创建拖拽提示覆盖层（懒加载）
    function createDragOverlay() {
        if (dragOverlay) return dragOverlay;
        
        dragOverlay = document.createElement('div');
        dragOverlay.id = 'ocr-drag-overlay';
        dragOverlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(102, 126, 234, 0.1);
            border: 3px dashed #667eea;
            border-radius: 12px;
            z-index: 10000;
            display: none;
            align-items: center;
            justify-content: center;
            pointer-events: none;
        `;
        dragOverlay.innerHTML = `
            <div style="background: white; padding: 20px 30px; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.2); text-align: center;">
                <div style="font-size: 48px; margin-bottom: 12px;">🔍</div>
                <div style="font-size: 16px; font-weight: 600; color: #667eea; margin-bottom: 8px;">拖拽图片进行 OCR 识别</div>
                <div style="font-size: 12px; color: #999;">松开鼠标开始识别</div>
            </div>
        `;
        document.body.appendChild(dragOverlay);
        return dragOverlay;
    }
    
    // 拖拽进入 - 只在需要时创建拖拽覆盖层
    body.addEventListener('dragenter', function(e) {
        e.preventDefault();
        e.stopPropagation();
        // 使用 requestIdleCallback 延迟创建拖拽覆盖层，避免阻塞主线程
        requestIdleCallback(() => {
            const overlay = createDragOverlay();
            overlay.style.display = 'flex';
        });
    });
    
    // 拖拽悬停
    body.addEventListener('dragover', function(e) {
        e.preventDefault();
        e.stopPropagation();
    });
    
    // 拖拽离开
    body.addEventListener('dragleave', function(e) {
        e.preventDefault();
        e.stopPropagation();
        // 只有当离开整个插件窗口时才隐藏提示
        if (!e.relatedTarget || !body.contains(e.relatedTarget)) {
            if (dragOverlay) {
                dragOverlay.style.display = 'none';
            }
        }
    });
    
    // 拖拽放下
    body.addEventListener('drop', async function(e) {
        e.preventDefault();
        e.stopPropagation();
        
        if (dragOverlay) {
            dragOverlay.style.display = 'none';
        }
        
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            for (let i = 0; i < files.length; i++) {
                    const file = files[i];
                if (file.type.startsWith('image/')) {
                    if (window.handleImageOCR) {
                        await window.handleImageOCR(file);
                    }
                    break; // 只处理第一个图片
                }
            }
        }
    });
    
    // 整个插件右键粘贴（支持图片 OCR） - 防抖处理
    let rightClickTimeout = null;
    body.addEventListener('contextmenu', async function(e) {
        // 如果点击的是输入框，不处理（输入框有自己的右键处理）
        if (e.target.closest('#unified-search')) {
            return;
        }
        
        // 如果按住 Ctrl 键，恢复默认右键功能（用于查看代码等）
        if (e.ctrlKey || e.metaKey) {
            return;
        }
        
        e.preventDefault();
        e.stopPropagation();
        
        // 防抖：避免频繁触发右键菜单
        clearTimeout(rightClickTimeout);
        rightClickTimeout = setTimeout(async () => {
            // 先尝试检测并识别剪切板中的图片
            const ocrText = window.detectAndOCRImage ? await window.detectAndOCRImage() : null;
            if (ocrText) {
                // 如果识别到文字，直接填入输入框
                const searchInput = document.getElementById('unified-search');
                if (searchInput) {
                    searchInput.value = ocrText;
                    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                }
                return;
            }
            
            // 如果没有图片，则尝试读取文本
            if (navigator.clipboard && navigator.clipboard.readText) {
                try {
                    const clipboardText = await navigator.clipboard.readText();
                    if (clipboardText) {
                        const searchInput = document.getElementById('unified-search');
                        if (searchInput) {
                            searchInput.value = clipboardText;
                            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                            searchInput.focus();
                        }
                    }
                } catch (err) {
                    console.log('读取剪切板文本失败:', err);
                }
            }
        }, 50);
    });
}