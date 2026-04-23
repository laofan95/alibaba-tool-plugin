/**
 * 智能跳转核心逻辑
 * 用于识别选中的文本并决定跳转目标
 * 保持与 popup.js 逻辑一致
 */
var SmartJumper = {
    // 统一使用 parsing-rules.js 中的 PlatformParser
    
    cleanUrl: function(url) {
        return url.replace(/[\/，。\)】）\.]+$/, '').trim();
    },

    /**
     * 识别文本内容
     * @param {string} text 选中的文本
     * @returns {object} 识别结果
     */
    identify: function(text) {
        if (!text) return null;
        text = text.trim();
        if (text.length === 0) return null;
        if (text.length > 2000) return null;

        // 排除本地路径
        if (/^[A-Z]:[\/\\]|^[\/\\]{2}/i.test(text)) return null;

        // 1. 使用统一的 PlatformParser 解析
        if (typeof PlatformParser !== 'undefined') {
            const result = PlatformParser.parse(text);
            if (result) {
                return {
                    type: 'platform_rule',
                    label: result.name, // PlatformParser uses name
                    value: result.value,
                    url: result.url,
                    icon: result.icon || 'link',
                    color: result.color
                };
            }
        } else {
            console.error('PlatformParser not found! Please check manifest.json or script loading order.');
        }

        // 2. 通用 URL 识别 (排除纯数字)
        // PlatformParser 可能已经处理了部分 URL，这里处理漏网的通用 URL
        if (!/^\d+$/.test(text)) {
            const urlPattern = /^(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.([a-zA-Z]{2,})([\/\?#][^\s]*)?)$/i;
            const urlMatch = text.match(urlPattern);
            if (urlMatch) {
                let url = text;
                if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
                return {
                    type: 'url',
                    value: url,
                    label: '打开链接',
                    icon: 'link',
                    color: '#409eff'
                };
            }
        }

        // 3. 纯数字 - 不确定 (Order or ID)
        if (/^\d+$/.test(text)) {
            return {
                type: 'order', // 泛指数字
                value: text,
                label: '搜索订单/ID',
                icon: 'order'
            };
        }

        // 姓名识别 (支持纯中文姓名和脱敏姓名)
        const surnames = "赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝坞安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉纽龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴郁胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东殴殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公万俟司马上官欧阳夏侯诸葛闻人东方赫连皇甫尉迟公羊澹台公冶宗政濮阳淳于单于太叔申屠公孙仲孙轩辕令狐钟离宇文长孙慕容鲜于闾丘司徒司空亓官司寇仉督子车颛孙端木巫马公西漆雕乐正壤驷公良拓跋夹谷宰父谷梁晋楚闫法汝鄢涂钦段干百里东郭南门呼延归海羊舌微生岳帅缑亢况后有琴梁丘左丘东门西门商牟佘佴伯赏南宫墨哈谯笪年爱阳佟第五言福百家姓终";
        const isSurname = (str) => {
             if (!str) return false;
             const first = str.substring(0, 1);
             if (surnames.includes(first)) return true;
             if (str.length >= 2) {
                 const first2 = str.substring(0, 2);
                 if (surnames.includes(first2)) return true;
             }
             return false;
        };

        const isPureName = /^[\u4e00-\u9fa5]{2,4}$/.test(text);
         // 2. 模糊/脱敏姓名: 
         // 支持: 姓*名 (张*三), 姓* (张*), 姓** (张**), 姓. (张.), 姓*华 (张*华)
         // 规则: 1-2个汉字 + 1-3个通配符(*或.) + 0-2个汉字
         const isFuzzyName = /^[\u4e00-\u9fa5]{1,2}[\*\.]{1,3}[\u4e00-\u9fa5]{0,2}$/.test(text);
 
         if ((isPureName || isFuzzyName) && isSurname(text)) {
             return {
                 type: 'name',
                 value: text,
                 label: '搜索姓名',
                 icon: 'user'
             };
         }

        // 4. 默认视为关键词
        return {
            type: 'keyword',
            value: text,
            label: '搜索商品',
            icon: 'search'
        };
    },

    /**
     * 获取支持的跳转动作列表
     * @param {string} text 
     */
    getActions: function(text) {
        const info = this.identify(text);
        if (!info) return [];

        const actions = [];

        // 规则匹配成功，直接返回对应跳转
        if (info.type === 'platform_rule') {
            actions.push({
                title: `打开 ${info.label}`,
                url: info.url,
                platform: 'web'
            });
            return actions;
        }

        if (info.type === 'url') {
            actions.push({
                title: '打开链接',
                url: info.value,
                platform: 'web'
            });
            return actions;
        }
        
        // 纯数字 - 不确定
        if (info.type === 'order') {
            // 选项1: 千牛/淘宝
            actions.push({
                title: '淘宝/千牛订单',
                url: `https://qn.taobao.com/home.htm/trade-platform/tp/sold?q=${info.value}`,
                platform: 'taobao'
            });
            
            // 选项2: 1688
            actions.push({
                title: '1688订单',
                url: `https://work.1688.com/?_path_=sellerBase_trade/orderList&keywords=${info.value}`,
                platform: '1688'
            });

            return actions;
        }

        // 姓名搜索
        if (info.type === 'name') {
            actions.push({
                title: '1688搜姓名',
                url: `https://air.1688.com/app/ctf-page/trade-order-list/buyer-order-list.html?id=${encodeURIComponent(info.value)}`,
                platform: '1688'
            });
            return actions;
        }

        // 关键词 - 默认搜 1688 或 淘宝
        actions.push({
            title: '1688找货',
            url: `https://s.1688.com/selloffer/offer_search.htm?keywords=${encodeURIComponent(info.value)}`,
            platform: '1688'
        });
        actions.push({
            title: '淘宝搜索',
            url: `https://s.taobao.com/search?q=${encodeURIComponent(info.value)}`,
            platform: 'taobao'
        });

        return actions;
    }
};

// 兼容不同环境
if (typeof window !== 'undefined') {
    window.SmartJumper = SmartJumper;
}
if (typeof self !== 'undefined') {
    self.SmartJumper = SmartJumper;
}
if (typeof module !== 'undefined') {
    module.exports = SmartJumper;
}
