/**
 * 性能监控模块
 * 统一管理所有插件的性能监控功能
 * 用于排查插件问题和性能优化
 * 
 * 使用方式：
 * 1. 异步函数：await PerformanceMonitor.log('操作名称', () => asyncFunction())
 * 2. 同步函数：PerformanceMonitor.logSync('操作名称', () => syncFunction())
 * 3. 装饰器：const monitoredFn = PerformanceMonitor.wrap('操作名称', originalFn)
 */

(function() {
    'use strict';
    
    // 性能监控配置
    const PerformanceMonitorConfig = {
        // 是否启用性能监控（可通过存储配置控制）
        enabled: true,
        // 是否显示详细日志
        verbose: true,
        // 慢操作阈值（毫秒），超过此时间会显示警告
        slowThreshold: 1000,
        // 是否收集性能统计
        collectStats: true,
        // 性能统计存储键名
        statsKey: 'performance-stats'
    };
    
    // 性能统计数据
    let performanceStats = {
        operations: {}, // 操作统计
        slowOperations: [], // 慢操作记录
        errors: [] // 错误记录
    };
    
    /**
     * 性能监控主类
     */
    const PerformanceMonitor = {
        /**
         * 初始化性能监控
         */
        init: async function() {
            // 从存储中读取配置
            try {
                if (typeof chrome !== 'undefined' && chrome.storage) {
                    const result = await chrome.storage.local.get('performanceMonitorEnabled');
                    if (result.performanceMonitorEnabled !== undefined) {
                        PerformanceMonitorConfig.enabled = result.performanceMonitorEnabled;
                    }
                    
                    // 加载历史统计数据
                    if (PerformanceMonitorConfig.collectStats) {
                        const statsResult = await chrome.storage.local.get(PerformanceMonitorConfig.statsKey);
                        if (statsResult[PerformanceMonitorConfig.statsKey]) {
                            performanceStats = statsResult[PerformanceMonitorConfig.statsKey];
                        }
                    }
                }
            } catch (e) {
                console.warn('(性能监控) 初始化配置失败:', e);
            }
            
            // 定期保存统计数据
            if (PerformanceMonitorConfig.collectStats) {
                setInterval(() => {
                    this.saveStats();
                }, 60000); // 每分钟保存一次
            }
        },
        
        /**
         * 性能监控工具函数（异步）
         * @param {string} label - 操作标签
         * @param {Function} fn - 要执行的函数（可以是同步或异步）
         * @param {Object} options - 选项 { category: '分类', threshold: 阈值 }
         * @returns {Promise|*} 返回函数执行结果
         */
        log: async function(label, fn, options = {}) {
            if (!PerformanceMonitorConfig.enabled) {
                return typeof fn === 'function' ? await fn() : fn;
            }
            
            const category = options.category || 'default';
            const threshold = options.threshold || PerformanceMonitorConfig.slowThreshold;
            const start = performance.now();
            let result;
            let error = null;
            let duration = 0;
            
            try {
                // 执行函数（支持同步和异步）
                result = typeof fn === 'function' ? await fn() : fn;
            } catch (e) {
                error = e;
                throw e;
            } finally {
                duration = performance.now() - start;
                
                // 记录统计数据
                if (PerformanceMonitorConfig.collectStats) {
                    this.recordOperation(label, category, duration, error);
                }
                
                // 输出日志
                if (error) {
                    console.log(`(性能) ${label}: ${duration.toFixed(2)}ms (失败)`);
                    if (PerformanceMonitorConfig.verbose) {
                        console.error('(性能监控) 错误详情:', error);
                    }
                } else {
                    const durationStr = duration.toFixed(2);
                    if (duration > threshold) {
                        console.warn(`(性能) ${label}: ${durationStr}ms ⚠️ 慢操作`);
                    } else {
                        console.log(`(性能) ${label}: ${durationStr}ms`);
                    }
                }
            }
            
            return result;
        },
        
        /**
         * 性能监控工具函数（同步）
         * @param {string} label - 操作标签
         * @param {Function} fn - 要执行的函数
         * @param {Object} options - 选项
         * @returns {*} 返回函数执行结果
         */
        logSync: function(label, fn, options = {}) {
            if (!PerformanceMonitorConfig.enabled) {
                return typeof fn === 'function' ? fn() : fn;
            }
            
            const category = options.category || 'default';
            const threshold = options.threshold || PerformanceMonitorConfig.slowThreshold;
            const start = performance.now();
            let result;
            let error = null;
            let duration = 0;
            
            try {
                result = typeof fn === 'function' ? fn() : fn;
            } catch (e) {
                error = e;
                throw e;
            } finally {
                duration = performance.now() - start;
                
                // 记录统计数据
                if (PerformanceMonitorConfig.collectStats) {
                    this.recordOperation(label, category, duration, error);
                }
                
                // 输出日志
                if (error) {
                    console.log(`(性能) ${label}: ${duration.toFixed(2)}ms (失败)`);
                    if (PerformanceMonitorConfig.verbose) {
                        console.error('(性能监控) 错误详情:', error);
                    }
                } else {
                    const durationStr = duration.toFixed(2);
                    if (duration > threshold) {
                        console.warn(`(性能) ${label}: ${durationStr}ms ⚠️ 慢操作`);
                    } else {
                        console.log(`(性能) ${label}: ${durationStr}ms`);
                    }
                }
            }
            
            return result;
        },
        
        /**
         * 包装函数（装饰器模式）
         * @param {string} label - 操作标签
         * @param {Function} fn - 要包装的函数
         * @param {Object} options - 选项
         * @returns {Function} 包装后的函数
         */
        wrap: function(label, fn, options = {}) {
            const self = this;
            return function(...args) {
                if (fn.constructor.name === 'AsyncFunction') {
                    return self.log(label, () => fn.apply(this, args), options);
                } else {
                    return self.logSync(label, () => fn.apply(this, args), options);
                }
            };
        },
        
        /**
         * 记录操作统计
         * @private
         */
        recordOperation: function(label, category, duration, error) {
            const key = `${category}:${label}`;
            
            // 初始化操作统计
            if (!performanceStats.operations[key]) {
                performanceStats.operations[key] = {
                    count: 0,
                    totalTime: 0,
                    minTime: Infinity,
                    maxTime: 0,
                    avgTime: 0,
                    errorCount: 0
                };
            }
            
            const stats = performanceStats.operations[key];
            stats.count++;
            stats.totalTime += duration;
            stats.minTime = Math.min(stats.minTime, duration);
            stats.maxTime = Math.max(stats.maxTime, duration);
            stats.avgTime = stats.totalTime / stats.count;
            
            if (error) {
                stats.errorCount++;
            }
            
            // 记录慢操作
            if (duration > PerformanceMonitorConfig.slowThreshold) {
                performanceStats.slowOperations.push({
                    label: label,
                    category: category,
                    duration: duration,
                    timestamp: Date.now(),
                    error: error ? error.message : null
                });
                
                // 只保留最近100条慢操作记录
                if (performanceStats.slowOperations.length > 100) {
                    performanceStats.slowOperations.shift();
                }
            }
            
            // 记录错误
            if (error) {
                performanceStats.errors.push({
                    label: label,
                    category: category,
                    error: error.message || String(error),
                    timestamp: Date.now()
                });
                
                // 只保留最近50条错误记录
                if (performanceStats.errors.length > 50) {
                    performanceStats.errors.shift();
                }
            }
        },
        
        /**
         * 保存统计数据
         * @private
         */
        saveStats: async function() {
            try {
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    await chrome.storage.local.set({
                        [PerformanceMonitorConfig.statsKey]: performanceStats
                    });
                }
            } catch (e) {
                console.warn('(性能监控) 保存统计数据失败:', e);
            }
        },
        
        /**
         * 获取性能统计
         * @returns {Object} 性能统计数据
         */
        getStats: function() {
            return {
                operations: performanceStats.operations,
                slowOperations: performanceStats.slowOperations.slice(-20), // 最近20条
                errors: performanceStats.errors.slice(-20), // 最近20条
                summary: this.getSummary()
            };
        },
        
        /**
         * 获取性能摘要
         * @returns {Object} 性能摘要
         */
        getSummary: function() {
            const operations = performanceStats.operations;
            const totalOps = Object.keys(operations).length;
            let totalTime = 0;
            let totalCount = 0;
            let slowCount = 0;
            let errorCount = 0;
            
            for (const key in operations) {
                const op = operations[key];
                totalTime += op.totalTime;
                totalCount += op.count;
                errorCount += op.errorCount;
                if (op.avgTime > PerformanceMonitorConfig.slowThreshold) {
                    slowCount++;
                }
            }
            
            return {
                totalOperations: totalOps,
                totalExecutions: totalCount,
                totalTime: totalTime.toFixed(2),
                avgTime: totalCount > 0 ? (totalTime / totalCount).toFixed(2) : 0,
                slowOperations: slowCount,
                errors: errorCount,
                slowRecords: performanceStats.slowOperations.length,
                errorRecords: performanceStats.errors.length
            };
        },
        
        /**
         * 清除统计数据
         */
        clearStats: function() {
            performanceStats = {
                operations: {},
                slowOperations: [],
                errors: []
            };
            this.saveStats();
            console.log('(性能监控) 统计数据已清除');
        },
        
        /**
         * 打印性能报告
         */
        printReport: function() {
            const summary = this.getSummary();
            console.group('(性能监控) 性能报告');
            console.log('总操作数:', summary.totalOperations);
            console.log('总执行次数:', summary.totalExecutions);
            console.log('总耗时:', summary.totalTime + 'ms');
            console.log('平均耗时:', summary.avgTime + 'ms');
            console.log('慢操作数:', summary.slowOperations);
            console.log('错误数:', summary.errors);
            
            // 显示最慢的10个操作
            const sortedOps = Object.entries(performanceStats.operations)
                .sort((a, b) => b[1].avgTime - a[1].avgTime)
                .slice(0, 10);
            
            if (sortedOps.length > 0) {
                console.group('最慢的10个操作:');
                sortedOps.forEach(([key, stats]) => {
                    console.log(`${key}: 平均 ${stats.avgTime.toFixed(2)}ms (执行 ${stats.count} 次)`);
                });
                console.groupEnd();
            }
            
            // 显示最近的慢操作
            if (performanceStats.slowOperations.length > 0) {
                console.group('最近的慢操作:');
                performanceStats.slowOperations.slice(-10).forEach(op => {
                    console.log(`${op.label} (${op.category}): ${op.duration.toFixed(2)}ms`);
                });
                console.groupEnd();
            }
            
            // 显示最近的错误
            if (performanceStats.errors.length > 0) {
                console.group('最近的错误:');
                performanceStats.errors.slice(-10).forEach(err => {
                    console.error(`${err.label} (${err.category}):`, err.error);
                });
                console.groupEnd();
            }
            
            console.groupEnd();
        },
        
        /**
         * 启用/禁用性能监控
         * @param {boolean} enabled - 是否启用
         */
        setEnabled: async function(enabled) {
            PerformanceMonitorConfig.enabled = enabled;
            try {
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    await chrome.storage.local.set({ performanceMonitorEnabled: enabled });
                }
            } catch (e) {
                console.warn('(性能监控) 保存配置失败:', e);
            }
            console.log(`(性能监控) 性能监控已${enabled ? '启用' : '禁用'}`);
        },
        
        /**
         * 检查是否启用
         * @returns {boolean}
         */
        isEnabled: function() {
            return PerformanceMonitorConfig.enabled;
        }
    };
    
    // 自动初始化（如果环境支持）
    if (typeof window !== 'undefined') {
        // Content Script 环境
        if (document.readyState === 'complete') {
            PerformanceMonitor.init();
        } else {
            window.addEventListener('load', () => {
                PerformanceMonitor.init();
            });
        }
    } else if (typeof chrome !== 'undefined' && chrome.runtime) {
        // Background Script 环境
        PerformanceMonitor.init();
    }
    
    // 导出到全局（根据环境）
    if (typeof window !== 'undefined') {
        window.PerformanceMonitor = PerformanceMonitor;
    }
    if (typeof globalThis !== 'undefined') {
        globalThis.PerformanceMonitor = PerformanceMonitor;
    }
    if (typeof self !== 'undefined') {
        self.PerformanceMonitor = PerformanceMonitor;
    }
    
    // 控制台快捷命令
    if (typeof console !== 'undefined') {
        console.perf = {
            report: () => PerformanceMonitor.printReport(),
            stats: () => PerformanceMonitor.getStats(),
            clear: () => PerformanceMonitor.clearStats(),
            enable: () => PerformanceMonitor.setEnabled(true),
            disable: () => PerformanceMonitor.setEnabled(false)
        };
        
        console.log('(性能监控) 性能监控模块已加载');
        console.log('(性能监控) 快捷命令: console.perf.report() - 查看报告, console.perf.stats() - 查看统计, console.perf.clear() - 清除数据');
    }
    
})();







