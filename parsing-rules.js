// 统一平台解析规则库
// 移植自 DisplayFusion C# 脚本逻辑
// 提供给 popup.js (弹窗) 和 smart-jumper.js (划词) 使用

const PlatformParser = {
    // 提取纯数字
    getPureNumber(text) {
        return text.replace(/\D/g, '');
    },

    // 清理 URL
    cleanUrl(url) {
        return url.replace(/[\/，。\)】）\.]$/, '').trim();
    },

    // 核心解析函数
    parse(text) {
        if (!text) return null;
        text = text.trim();
        const pureNumber = this.getPureNumber(text);
        
        // ================== 1. URL快速打开（优先处理） ==================
        // 简单判断是否为 URL (包含 http/https 且不含空格)
        if (/^https?:\/\/[^\s]+$/i.test(text)) {
            // 这里可以根据具体 URL 做进一步细分，或者直接返回 URL 类型
            // 为了保持现有逻辑，如果是特定平台的 URL，还是返回特定类型
            if (text.includes('item.taobao.com') || text.includes('detail.tmall.com')) {
                const idMatch = text.match(/[?&]id=(\d+)/);
                if (idMatch) {
                    return {
                        type: 'platform_rule',
                        ruleName: '淘宝商品',
                        name: '淘宝商品',
                        value: idMatch[1],
                        url: `https://item.taobao.com/item.htm?id=${idMatch[1]}`,
                        original: text,
                        color: '#ff5000',
                        icon: 'taobao'
                    };
                }
            }
            // 其他 URL 暂不特殊处理，留给 popup.js 或 smart-jumper.js 的默认逻辑
            // 或者如果是纯 URL，可以返回一个通用 URL 类型
        }

        // ================== 2. 淘宝域名优先 (文本中包含) ==================
        if (text.toLowerCase().includes('taobao.com')) {
            const m = text.match(/[?&]id=(\d{10,13})/);
            if (m) {
                return {
                    type: 'platform_rule',
                    ruleName: '淘宝商品',
                    name: '淘宝商品',
                    value: m[1],
                    url: `https://item.taobao.com/item.htm?id=${m[1]}`,
                    original: text,
                    color: '#ff5000',
                    icon: 'taobao'
                };
            }
        }

        // ================== 3. 多平台匹配规则 ==================

        // --- 3.1 快手订单 (16位数字) ---
        // C# 逻辑: 单独16位数字，且 (包含"快手" 或 以25/26开头)
        // 这里的正则要小心，不要匹配到更长的数字的一部分
        const standalone16Match = text.match(/(?<!\d)(\d{16})(?!\d)/);
        if (standalone16Match) {
            const orderId = standalone16Match[1];
            // 排除可能是其他格式的情况 (如 xxx+123...)
            if (!/[a-zA-Z0-9_]+\+\s*\d{16}/.test(text)) {
                let isKuaishou = false;
                if (text.includes('快手')) {
                    isKuaishou = true;
                } else if (orderId.startsWith('25') || orderId.startsWith('26')) {
                    isKuaishou = true;
                }

                if (isKuaishou) {
                    return {
                        type: 'platform_rule',
                        ruleName: '快手订单',
                        name: '快手订单',
                        value: orderId,
                        // 注意：这里用 q= 修正了之前的 orderId=
                        url: `https://s.kwaixiaodian.com/zone/order/list?q=${encodeURIComponent(orderId)}`,
                        original: text,
                        color: '#ff5000',
                        icon: 'kuaishou'
                    };
                }
            }
        }

        // --- 3.2 19位数字 (抖音/阿里/千牛) ---
        // C# 逻辑: 单独19位数字
        const standalone19Match = text.match(/(?<!\d)(\d{19})(?!\d)/);
        if (standalone19Match) {
            const orderId = standalone19Match[1];
            // 排除 xxx+123... 格式
            if (!/[a-zA-Z0-9_]+\+\s*\d{19}/.test(text)) {
                let isDouyin = false;
                let isAlibaba = false;
                let isQianniu = false;

                // 1. 优先根据数字特征判断
                if (orderId.startsWith('69')) {
                    isDouyin = true;
                } else if (orderId.startsWith('50') && orderId.endsWith('440223')) {
                    isAlibaba = true;
                } else if (orderId.startsWith('50')) {
                    // C# 注释: 如果是 50 开头但没匹配上阿里规则，那它肯定是千牛
                    isQianniu = true; 
                } else {
                    // 2. 关键词辅助
                    if (text.includes('抖音')) {
                        isDouyin = true;
                    } else if (text.includes('阿里巴巴') || text.includes('1688')) {
                        isAlibaba = true;
                    } else {
                        // 默认为千牛
                        isQianniu = true;
                    }
                }

                if (isDouyin) {
                    return {
                        type: 'platform_rule',
                        ruleName: '抖音订单',
                        name: '抖音订单',
                        value: orderId,
                        url: `https://fxg.jinritemai.com/ffa/morder/order/list?order_id=${encodeURIComponent(orderId)}`,
                        original: text,
                        color: '#000000',
                        icon: 'douyin'
                    };
                } else if (isAlibaba) {
                    return {
                        type: 'platform_rule',
                        ruleName: '1688订单',
                        name: '1688订单',
                        value: orderId,
                        url: `https://air.1688.com/app/ctf-page/trade-order-list/buyer-order-list.html?id=${encodeURIComponent(orderId)}`,
                        original: text,
                        color: '#ff6a00',
                        icon: '1688'
                    };
                } else {
                    // 千牛订单
                    return {
                        type: 'platform_rule',
                        ruleName: '千牛订单',
                        name: '千牛订单',
                        value: orderId,
                        url: `https://qn.taobao.com/home.htm/trade-platform/tp/sold?q=${encodeURIComponent(orderId)}`,
                        original: text,
                        color: '#ff5000',
                        icon: 'qianniu'
                    };
                }
            }
        }

        // --- 3.3 其他正则规则 ---
        
        // 淘宝短链
        if (/https?:\/\/e\.tb\.cn\/[^\s]+/.test(text)) {
            return {
                type: 'platform_rule',
                ruleName: '淘宝短链',
                name: '淘宝短链',
                value: this.cleanUrl(text.match(/https?:\/\/e\.tb\.cn\/[^\s]+/)[0]),
                url: this.cleanUrl(text.match(/https?:\/\/e\.tb\.cn\/[^\s]+/)[0]),
                original: text,
                color: '#ff5000',
                icon: 'taobao'
            };
        }

        // 1688短链
        if (/https?:\/\/qr\.1688\.com\/s\/[^\s]+/.test(text)) {
            return {
                type: 'platform_rule',
                ruleName: '1688短链',
                name: '1688短链',
                value: this.cleanUrl(text.match(/https?:\/\/qr\.1688\.com\/s\/[^\s]+/)[0]),
                url: this.cleanUrl(text.match(/https?:\/\/qr\.1688\.com\/s\/[^\s]+/)[0]),
                original: text,
                color: '#ff6a00',
                icon: '1688'
            };
        }

        // 1688商品详情
        const m1688 = text.match(/https?:\/\/detail\.1688\.com\/offer\/(\d{10,13})/);
        if (m1688) {
            return {
                type: 'platform_rule',
                ruleName: '1688商品',
                name: '1688商品',
                value: m1688[1],
                url: `https://detail.1688.com/offer/${m1688[1]}.html`,
                original: text,
                color: '#ff6a00',
                icon: '1688'
            };
        }

        // 小红书订单 (P开头)
        const mXhsOrder = text.match(/(?<!\w)P(\w{15,30})(?!\w)/);
        if (mXhsOrder) {
            // 注意：正则匹配的是 P 后面的部分，还是包含 P？
            // C# 脚本中：
            // @"订单\s*P(\d{15,20})" -> "P" + group1
            // @"(?<!\w)P\d{15,20}(?!\d)" -> value
            // @"(?<!\w)P[A-Za-z0-9]{6,30}(?!\w)" -> value
            const fullId = text.match(/(?<!\w)P[A-Za-z0-9]{6,30}(?!\w)/)?.[0];
            if (fullId) {
                return {
                    type: 'platform_rule',
                    ruleName: '小红书订单',
                    name: '小红书订单',
                    value: fullId,
                    url: `https://ark.xiaohongshu.com/app-order/order/query?q=${encodeURIComponent(fullId)}`,
                    original: text,
                    color: '#ff2442',
                    icon: 'xiaohongshu'
                };
            }
        }

        // 千牛订单号 (用户名+订单号)
        const mQnUser = text.match(/([a-zA-Z0-9_\u4e00-\u9fa5]+)\+(\d{19})/); // 支持中文用户名? C# regex was [a-zA-Z0-9_]+
        // C# Regex: @"[a-zA-Z0-9_]+\+(\d{19})"
        const mQnUserStrict = text.match(/[a-zA-Z0-9_]+\+(\d{19})/);
        if (mQnUserStrict) {
            return {
                type: 'platform_rule',
                ruleName: '千牛订单',
                name: '千牛订单',
                value: mQnUserStrict[1],
                url: `https://qn.taobao.com/home.htm/trade-platform/tp/sold?q=${encodeURIComponent(mQnUserStrict[1])}`,
                original: text,
                color: '#ff5000',
                icon: 'qianniu'
            };
        }
        
        // 小红书商品ID (24~28位十六进制)
        // C# Regex: @"(?<![0-9a-f])[0-9a-f]{24,28}"
        const mXhsItem = text.match(/(?<![0-9a-fA-F])[0-9a-fA-F]{24,28}(?![0-9a-fA-F])/);
        if (mXhsItem) {
            return {
                type: 'platform_rule',
                ruleName: '小红书商品',
                name: '小红书商品',
                value: mXhsItem[0],
                url: `https://ark.xiaohongshu.com/app-item/list/all?keywords=${encodeURIComponent(mXhsItem[0])}`,
                original: text,
                color: '#ff2442',
                icon: 'xiaohongshu'
            };
        }

        // --- 3.4 10-13位数字 (千牛ID vs 1688ID) ---
        // C# 逻辑比较复杂，这里完整复刻
        const mItemId = text.match(/(?<!\d)(\d{10,13})(?!\d)/);
        if (mItemId) {
            const id = mItemId[1];
            let isQianniu = false;
            let is1688 = false;

            if (id.length === 13) {
                // 13位数字 -> 千牛ID
                isQianniu = true;
            } else if (id.length === 12) {
                // 12位判断前缀
                if (id.startsWith('10') || 
                    ['998', '999', '997'].some(p => id.startsWith(p)) ||
                    ['806', '809'].some(p => id.startsWith(p))) {
                    isQianniu = true;
                } else if (['6', '7'].some(p => id.startsWith(p)) ||
                           ['821', '824', '820', '847'].some(p => id.startsWith(p)) ||
                           ['992', '977', '994', '985', '984', '981'].some(p => id.startsWith(p))) {
                    is1688 = true;
                } else {
                    // 不确定的默认为 1688 (根据 C# 逻辑 "不确定的也跳转阿里巴巴")
                    is1688 = true;
                }
            } else if (id.length === 10 || id.length === 11) {
                // 10-11位 -> 1688ID
                is1688 = true;
            }

            if (isQianniu) {
                return {
                    type: 'platform_rule',
                    ruleName: '千牛商品',
                    name: '千牛商品',
                    value: id,
                    url: `https://qn.taobao.com/home.htm/SellManage/on_sale?current=1&pageSize=20&queryOuterId=&queryItemId=${encodeURIComponent(id)}`,
                    original: text,
                    color: '#4E84F9', // 千牛蓝
                    icon: 'qianniu'
                };
            } else if (is1688) {
                return {
                    type: 'platform_rule',
                    ruleName: '1688商品',
                    name: '1688商品',
                    value: id,
                    url: `https://detail.1688.com/offer/${id}.html`,
                    original: text,
                    color: '#ff6a00',
                    icon: '1688'
                };
            }
        }

        // 姓名识别 (支持纯中文姓名和脱敏姓名)
        // 必须以百家姓(常见姓氏)开头，减少误判
        const surnames = "赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝坞安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉纽龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴郁胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东殴殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公万俟司马上官欧阳夏侯诸葛闻人东方赫连皇甫尉迟公羊澹台公冶宗政濮阳淳于单于太叔申屠公孙仲孙轩辕令狐钟离宇文长孙慕容鲜于闾丘司徒司空亓官司寇仉督子车颛孙端木巫马公西漆雕乐正壤驷公良拓跋夹谷宰父谷梁晋楚闫法汝鄢涂钦段干百里东郭南门呼延归海羊舌微生岳帅缑亢况后有琴梁丘左丘东门西门商牟佘佴伯赏南宫墨哈谯笪年爱阳佟第五言福百家姓终";
        
        // 检查是否以姓氏开头
        const isSurname = (str) => {
            if (!str) return false;
            // 单字姓
            const first = str.substring(0, 1);
            if (surnames.includes(first)) return true;
            // 复姓
            if (str.length >= 2) {
                const first2 = str.substring(0, 2);
                if (surnames.includes(first2)) return true;
            }
            return false;
        };

        let nameMatch = false;
        
        // 1. 纯中文姓名: 2-4个汉字
        const isPureName = /^[\u4e00-\u9fa5]{2,4}$/.test(text);
        
        // 2. 模糊/脱敏姓名: 
        // 支持: 姓*名 (张*三), 姓* (张*), 姓** (张**), 姓. (张.), 姓*华 (张*华)
        // 规则: 1-2个汉字 + 1-3个通配符(*或.) + 0-2个汉字
        const isFuzzyName = /^[\u4e00-\u9fa5]{1,2}[\*\.]{1,3}[\u4e00-\u9fa5]{0,2}$/.test(text);

        if (isPureName || isFuzzyName) {
            // 进一步校验姓氏
            if (isSurname(text)) {
                nameMatch = true;
            }
        }

        if (nameMatch) {
            return {
                type: 'platform_rule',
                ruleName: '1688搜姓名',
                name: '1688搜姓名',
                value: text,
                url: `https://air.1688.com/app/ctf-page/trade-order-list/buyer-order-list.html?id=${encodeURIComponent(text)}`,
                original: text,
                color: '#ff6a00',
                icon: '1688'
            };
        }

        // 京东
        const mJd = text.match(/https?:\/\/item\.jd\.com\/(\d+)\.html/);
        if (mJd) {
            return {
                type: 'platform_rule',
                ruleName: '京东商品',
                name: '京东商品',
                value: mJd[1],
                url: `https://item.jd.com/${mJd[1]}.html`,
                original: text,
                color: '#E33333',
                icon: 'jd'
            };
        }

        // 兜底：如果只是纯数字，且符合一定长度，但没匹配上特定规则
        // 比如 19位数字，上面已经处理了
        // 如果是 16位数字，上面也处理了
        // 这里可以处理一些漏网之鱼，或者保持 null

        return null;
    }
};

// 兼容性导出：如果是 Node 环境 (测试用) 或 ES Module
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PlatformParser;
} else if (typeof window !== 'undefined') {
    // 浏览器环境，挂载到 window
    window.PlatformParser = PlatformParser;
} else if (typeof self !== 'undefined') {
    // Service Worker 环境，挂载到 self
    self.PlatformParser = PlatformParser;
}
